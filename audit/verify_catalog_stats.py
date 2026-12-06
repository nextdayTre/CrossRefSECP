"""
verify_catalog_stats.py
Independent statistical & cryptographic audit of catalog_export.csv vs. a
freshly generated uniform random secp256k1 control sample of identical size.

Outputs: audit/catalog_audit_results.json and concise stdout report.
"""

import argparse
import csv
import json
import math
import os
import secrets
import statistics
import time
from collections import Counter
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric import ec

OUT_JSON = Path(__file__).resolve().parent / "catalog_audit_results.json"

SECP256K1_P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F
SECP256K1_N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141


def norm_hex64(s: str) -> str:
    s = (s or "").strip().lower()
    if s.startswith("0x"):
        s = s[2:]
    return s.zfill(64)


def derive_xy(k_int: int) -> tuple[str, str]:
    priv = ec.derive_private_key(k_int, ec.SECP256K1())
    nums = priv.public_key().public_numbers()
    return f"{nums.x:064x}", f"{nums.y:064x}"


def two_tailed_binom_p(k: int, n: int, p: float = 0.5) -> float:
    """Exact two-tailed binomial p-value for small n (e.g. n <= 200)."""
    obs_prob = math.comb(n, k) * (p ** k) * ((1 - p) ** (n - k))
    total = 0.0
    for i in range(n + 1):
        prob = math.comb(n, i) * (p ** i) * ((1 - p) ** (n - i))
        if prob <= obs_prob + 1e-15:
            total += prob
    return min(1.0, total)


def z_test_prop(count: int, n: int, p0: float) -> tuple[float, float]:
    """Two-tailed normal approximation z-score and p-value."""
    phat = count / n
    se = math.sqrt(p0 * (1.0 - p0) / n)
    z = (phat - p0) / se
    pval = math.erfc(abs(z) / math.sqrt(2.0))
    return z, pval


def analyze_records(records: list[tuple[str, str, str, str]], label: str, verify_ec_limit: int = 200) -> dict:
    """
    records: list of (name, k_hex64, qx_hex64, qy_hex64)
    """
    n = len(records)
    even_y = 0
    odd_y = 0

    nibble_matches = [0] * 64
    n25_even = 0
    n25_odd = 0

    quads = []
    quad_poles = Counter()
    quad_n25_even = 0
    quad_n25_odd = 0

    unique_k = set()
    unique_qx = set()
    low_hw_k = 0  # keys with Hamming weight < 64 or > 192 (strong non-uniformity indicator)
    leading_zero_bytes_ge4 = 0  # keys < 2^224 (i.e. >= 8 leading hex zeros)

    hw_z_list = []

    for name, k_hex, qx, qy in records:
        unique_k.add(k_hex)
        unique_qx.add(qx)

        k_int = int(k_hex, 16)
        qx_int = int(qx, 16)
        qy_int = int(qy, 16)

        hw_k = k_int.bit_count()
        if hw_k < 64 or hw_k > 192:
            low_hw_k += 1
        if k_hex.startswith("00000000"):
            leading_zero_bytes_ge4 += 1

        hw_z_list.append((qx_int ^ k_int).bit_count())

        is_even = (qy_int % 2 == 0)
        if is_even:
            even_y += 1
        else:
            odd_y += 1

        for idx in range(64):
            if qx[idx] == qy[idx]:
                nibble_matches[idx] += 1

        if qx[25] == qy[25]:
            if is_even:
                n25_even += 1
            else:
                n25_odd += 1

        if qx[0] == qx[63] == qy[0] == qy[63]:
            c = qx[0]
            quad_poles[c] += 1
            n25_coh = (qx[25] == qy[25])
            if n25_coh:
                if is_even:
                    quad_n25_even += 1
                else:
                    quad_n25_odd += 1
            quads.append({
                "name": name,
                "pole": c,
                "k_hex": k_hex,
                "qx_hex": qx,
                "qy_hex": qy,
                "parity": "02" if is_even else "03",
                "n25_x": qx[25],
                "n25_y": qy[25],
                "n25_coherent": n25_coh,
            })

    # Verify EC math for all quads + first verify_ec_limit rows
    ec_verified_quads = 0
    ec_failed_quads = []
    for q in quads:
        k_int = int(q["k_hex"], 16)
        if 1 <= k_int < SECP256K1_N:
            vx, vy = derive_xy(k_int)
            if vx == q["qx_hex"] and vy == q["qy_hex"]:
                ec_verified_quads += 1
            else:
                ec_failed_quads.append(q["name"])
        else:
            ec_failed_quads.append(q["name"])

    sample_ec_ok = 0
    sample_ec_bad = 0
    for name, k_hex, qx, qy in records[:verify_ec_limit]:
        k_int = int(k_hex, 16)
        if 1 <= k_int < SECP256K1_N:
            vx, vy = derive_xy(k_int)
            if vx == qx and vy == qy:
                sample_ec_ok += 1
            else:
                sample_ec_bad += 1
        else:
            sample_ec_bad += 1

    n25_total = nibble_matches[25]
    n25_z, n25_p = z_test_prop(n25_total, n, 1.0 / 16.0)
    quad_z, quad_p = z_test_prop(len(quads), n, 1.0 / 4096.0)

    nibble_rates = [m / n for m in nibble_matches]
    top_nibbles = sorted(
        [(idx, nibble_matches[idx], nibble_matches[idx] / n) for idx in range(64)],
        key=lambda t: t[1],
        reverse=True,
    )[:10]

    hw_mean = statistics.fmean(hw_z_list)
    hw_std = statistics.stdev(hw_z_list) if len(hw_z_list) > 1 else 0.0
    missing_poles = sorted(set("0123456789abcdef") - set(quad_poles.keys()))

    quad_coh_total = quad_n25_even + quad_n25_odd
    quad_coh_binom_p = (
        two_tailed_binom_p(quad_n25_even, quad_coh_total, 0.5)
        if quad_coh_total > 0
        else None
    )

    return {
        "label": label,
        "total_rows": n,
        "unique_keys": len(unique_k),
        "unique_qx": len(unique_qx),
        "duplicate_keys": n - len(unique_k),
        "private_key_structure": {
            "extreme_hamming_weight_keys_lt64_or_gt192": low_hw_k,
            "extreme_hw_pct": round(100.0 * low_hw_k / n, 3),
            "keys_with_ge8_leading_hex_zeros": leading_zero_bytes_ge4,
            "leading_zeros_pct": round(100.0 * leading_zero_bytes_ge4 / n, 3),
        },
        "parity": {
            "even_02": even_y,
            "odd_03": odd_y,
            "even_pct": round(100.0 * even_y / n, 3),
            "odd_pct": round(100.0 * odd_y / n, 3),
        },
        "n25_coherence": {
            "count": n25_total,
            "pct": round(100.0 * n25_total / n, 3),
            "expected_uniform_count": round(n / 16.0, 2),
            "expected_uniform_pct": 6.25,
            "z_vs_uniform": round(n25_z, 3),
            "p_vs_uniform": n25_p,
            "even_02": n25_even,
            "odd_03": n25_odd,
            "even_pct_of_n25": round(100.0 * n25_even / n25_total, 3) if n25_total else 0.0,
        },
        "all_64_nibble_match_stats": {
            "min_rate_pct": round(100.0 * min(nibble_rates), 3),
            "median_rate_pct": round(100.0 * statistics.median(nibble_rates), 3),
            "max_rate_pct": round(100.0 * max(nibble_rates), 3),
            "top_10_nibbles": [
                {"nibble_idx": idx, "count": cnt, "pct": round(100.0 * rate, 3)}
                for idx, cnt, rate in top_nibbles
            ],
        },
        "quad_affine": {
            "count": len(quads),
            "expected_uniform_count": round(n / 4096.0, 2),
            "z_vs_uniform": round(quad_z, 3),
            "p_vs_uniform": quad_p,
            "ec_verified_quads": ec_verified_quads,
            "ec_failed_quads": ec_failed_quads,
            "poles_counts": dict(sorted(quad_poles.items())),
            "missing_poles": missing_poles,
            "expected_empty_poles_given_k": round(16.0 * ((15.0 / 16.0) ** len(quads)), 3) if quads else 16.0,
            "n25_coherent_total": quad_coh_total,
            "n25_coherent_even": quad_n25_even,
            "n25_coherent_odd": quad_n25_odd,
            "n25_coherent_parity_binom_p": quad_coh_binom_p,
        },
        "hw_z_qx_xor_k": {
            "mean": round(hw_mean, 3),
            "std": round(hw_std, 3),
            "expected_uniform_mean": 128.0,
            "expected_uniform_std": 8.0,
        },
        "ec_sample_spotcheck": {
            "checked": sample_ec_ok + sample_ec_bad,
            "ok": sample_ec_ok,
            "bad": sample_ec_bad,
        },
    }


def main():
    parser = argparse.ArgumentParser(
        description="Audit a secp256k1 key catalog against a fresh uniform random secp256k1 control sample."
    )
    parser.add_argument(
        "--catalog",
        type=Path,
        default=Path(os.environ.get("SECP_CATALOG_CSV", "")) if os.environ.get("SECP_CATALOG_CSV") else None,
        help="Path to catalog_export.csv (or set SECP_CATALOG_CSV). Omit with --control-only to run standalone.",
    )
    parser.add_argument(
        "--control-only",
        action="store_true",
        help="Generate and analyze only a fresh uniform random secp256k1 control sample (no CSV required).",
    )
    parser.add_argument(
        "--n",
        type=int,
        default=5000,
        help="Control sample size when running with --control-only (default: 5000).",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=None,
        help="Optional path to write JSON results (defaults to catalog_audit_results.json in full mode).",
    )
    args = parser.parse_args()

    results = {}

    if not args.control_only:
        if not args.catalog or not args.catalog.exists():
            raise SystemExit(
                "No catalog CSV found. Pass --catalog /path/to/catalog_export.csv, "
                "or run standalone controls with: python audit/verify_catalog_stats.py --control-only --n 5000"
            )

        t0 = time.time()
        print(f"Loading {args.catalog.name}...")
        catalog_records = []
        name_prefixes = Counter()
        invalid_rows = 0

        with open(args.catalog, "r", encoding="utf-8", errors="replace") as f:
            reader = csv.DictReader(f)
            for row in reader:
                name = (row.get("Name") or "").strip()
                k_raw = row.get("Key_Hex") or ""
                qx_raw = row.get("Qx_Hex") or ""
                qy_raw = row.get("Qy_Hex") or ""
                try:
                    k_hex = norm_hex64(k_raw)
                    qx_hex = norm_hex64(qx_raw)
                    qy_hex = norm_hex64(qy_raw)
                    int(k_hex, 16)
                    int(qx_hex, 16)
                    int(qy_hex, 16)
                except ValueError:
                    invalid_rows += 1
                    continue
                prefix = name.split()[0] if name else "(blank)"
                name_prefixes[prefix] += 1
                catalog_records.append((name, k_hex, qx_hex, qy_hex))

        n = len(catalog_records)
        print(f"Loaded {n} valid rows ({invalid_rows} invalid) in {time.time() - t0:.2f}s.")

        t1 = time.time()
        cat_stats = analyze_records(catalog_records, "catalog_export.csv")
        cat_stats["invalid_rows_skipped"] = invalid_rows
        cat_stats["top_label_prefixes"] = name_prefixes.most_common(15)
        print(f"Analyzed catalog in {time.time() - t1:.2f}s.")

        seen_k = set()
        dedup_records = []
        for rec in catalog_records:
            if rec[1] not in seen_k:
                seen_k.add(rec[1])
                dedup_records.append(rec)
        dedup_stats = analyze_records(dedup_records, "catalog_export_dedup_unique_keys")
        results["catalog"] = cat_stats
        results["catalog_dedup"] = dedup_stats
    else:
        n = max(1, args.n)

    # Generate fresh uniform random control of size n
    t2 = time.time()
    print(f"Generating {n} fresh cryptographically random secp256k1 control keys...")
    control_records = []
    for i in range(n):
        k_int = secrets.randbelow(SECP256K1_N - 1) + 1
        qx, qy = derive_xy(k_int)
        control_records.append((f"rand_{i}", f"{k_int:064x}", qx, qy))
    print(f"Generated {n} control keys in {time.time() - t2:.2f}s.")

    t3 = time.time()
    ctrl_stats = analyze_records(control_records, "uniform_random_secp256k1_control", verify_ec_limit=50)
    print(f"Analyzed control in {time.time() - t3:.2f}s.")
    results["uniform_control"] = ctrl_stats

    out_path = args.out or (None if args.control_only else OUT_JSON)
    if out_path:
        out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
        print(f"Wrote {out_path}")

    for key, s in results.items():
        print(f"\n=== {s['label']} (N={s['total_rows']}, unique_k={s['unique_keys']}, dup={s['duplicate_keys']}) ===")
        print(f"  Extreme HW keys: {s['private_key_structure']['extreme_hw_pct']}% | >=8 leading 0-nibbles: {s['private_key_structure']['leading_zeros_pct']}%")
        print(f"  Parity: {s['parity']['even_pct']}% Even (02) / {s['parity']['odd_pct']}% Odd (03)")
        print(f"  N25 Coherent: {s['n25_coherence']['count']} ({s['n25_coherence']['pct']}%, expected 6.25%, z={s['n25_coherence']['z_vs_uniform']})")
        print(f"  All-64 nibble match rates: min={s['all_64_nibble_match_stats']['min_rate_pct']}%, median={s['all_64_nibble_match_stats']['median_rate_pct']}%, max={s['all_64_nibble_match_stats']['max_rate_pct']}%")
        print(f"  Top 5 nibbles: {s['all_64_nibble_match_stats']['top_10_nibbles'][:5]}")
        print(f"  Quads: {s['quad_affine']['count']} (expected {s['quad_affine']['expected_uniform_count']}, z={s['quad_affine']['z_vs_uniform']}, EC-verified={s['quad_affine']['ec_verified_quads']}/{s['quad_affine']['count']})")
        print(f"  Quad N25 coherent: {s['quad_affine']['n25_coherent_total']} ({s['quad_affine']['n25_coherent_even']} Even / {s['quad_affine']['n25_coherent_odd']} Odd, exact 2-tailed binom p={s['quad_affine']['n25_coherent_parity_binom_p']})")
        print(f"  HW(Qx ^ K): mean={s['hw_z_qx_xor_k']['mean']} std={s['hw_z_qx_xor_k']['std']} (expected 128.0 / 8.0)")


if __name__ == "__main__":
    main()
