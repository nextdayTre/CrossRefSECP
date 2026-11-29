"""
check_selection_bias.py
Slices a catalog_export.csv exploration log chronologically by row block and
Created_At date, and benchmarks N25 / N63 / Quad rates against fresh
structured-key secp256k1 controls (sequential k=1..N and 8-bit Hamming weight).

Standalone usage (no private CSV required):
    python audit/check_selection_bias.py --controls-only --n 5000
"""
import argparse
import csv
import json
import os
import secrets
from collections import Counter
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric import ec

OUT_JSON = Path(__file__).resolve().parent / "selection_bias_results.json"


def main():
    parser = argparse.ArgumentParser(description="Check chronological curation context & structured-key secp256k1 controls.")
    parser.add_argument(
        "--catalog",
        type=Path,
        default=Path(os.environ.get("SECP_CATALOG_CSV", "")) if os.environ.get("SECP_CATALOG_CSV") else None,
        help="Path to catalog_export.csv (optional if --controls-only is set).",
    )
    parser.add_argument("--controls-only", action="store_true", help="Run only the fresh structured-key secp256k1 controls.")
    parser.add_argument("--n", type=int, default=5000, help="Sample size for each structured control (default: 5000).")
    args = parser.parse_args()

    blocks_out = []
    dates_out = []

    if not args.controls_only:
        if not args.catalog or not args.catalog.exists():
            raise SystemExit(
                "No catalog CSV found. Pass --catalog /path/to/catalog_export.csv, "
                "or run standalone controls with: python audit/check_selection_bias.py --controls-only --n 5000"
            )

        block_stats = []
        dates = Counter()
        date_n25 = Counter()
        date_n63 = Counter()
        date_quad = Counter()

        with open(args.catalog, "r", encoding="utf-8", errors="replace") as f:
            r = csv.DictReader(f)
            for i, row in enumerate(r):
                qx = row["Qx_Hex"].strip().lower().removeprefix("0x").zfill(64)
                qy = row["Qy_Hex"].strip().lower().removeprefix("0x").zfill(64)
                d = (row.get("Created_At") or "").strip()[:10] or "(blank)"
                dates[d] += 1
                is_n25 = qx[25] == qy[25]
                is_n63 = qx[63] == qy[63]
                is_quad = qx[0] == qx[63] == qy[0] == qy[63]
                if is_n25:
                    date_n25[d] += 1
                if is_n63:
                    date_n63[d] += 1
                if is_quad:
                    date_quad[d] += 1
                blk = i // 5000
                while len(block_stats) <= blk:
                    block_stats.append([0, 0, 0, 0, row["Name"][:35]])
                block_stats[blk][0] += 1
                if is_n25:
                    block_stats[blk][1] += 1
                if is_n63:
                    block_stats[blk][2] += 1
                if is_quad:
                    block_stats[blk][3] += 1

        print("=== N25 & N63 match rates by 5,000-row slice ===")
        for idx, (tot, n25, n63, quad, sample_name) in enumerate(block_stats):
            entry = {
                "row_range": f"{idx*5000}-{(idx+1)*5000-1}",
                "n": tot,
                "n25_pct": round(100.0 * n25 / tot, 2),
                "n63_pct": round(100.0 * n63 / tot, 2),
                "quads": quad,
                "first_name": sample_name,
            }
            blocks_out.append(entry)
            print(
                f"Rows {idx*5000:5d}-{(idx+1)*5000-1:5d} (n={tot:4d}): "
                f"N25={entry['n25_pct']:5.1f}% | N63={entry['n63_pct']:5.1f}% | quads={quad:2d} | first={sample_name}"
            )

        print("\n=== Top 15 Created_At dates ===")
        for d, tot in dates.most_common(15):
            entry = {
                "date": d,
                "n": tot,
                "n25_pct": round(100.0 * date_n25[d] / tot, 2),
                "n63_pct": round(100.0 * date_n63[d] / tot, 2),
                "quads": date_quad[d],
            }
            dates_out.append(entry)
            print(
                f"{d:12s}: n={tot:5d} | N25={entry['n25_pct']:5.1f}% | N63={entry['n63_pct']:5.1f}% | quads={date_quad[d]:2d}"
            )

    # Structured-key controls
    n_ctrl = max(1, args.n)
    n25_seq = n63_seq = quad_seq = 0
    for k in range(1, n_ctrl + 1):
        nums = ec.derive_private_key(k, ec.SECP256K1()).public_key().public_numbers()
        qx, qy = f"{nums.x:064x}", f"{nums.y:064x}"
        if qx[25] == qy[25]:
            n25_seq += 1
        if qx[63] == qy[63]:
            n63_seq += 1
        if qx[0] == qx[63] == qy[0] == qy[63]:
            quad_seq += 1

    n25_lhw = n63_lhw = quad_lhw = 0
    rng = secrets.SystemRandom()
    for _ in range(n_ctrl):
        k = 0
        for b in rng.sample(range(256), 8):
            k |= 1 << b
        nums = ec.derive_private_key(k, ec.SECP256K1()).public_key().public_numbers()
        qx, qy = f"{nums.x:064x}", f"{nums.y:064x}"
        if qx[25] == qy[25]:
            n25_lhw += 1
        if qx[63] == qy[63]:
            n63_lhw += 1
        if qx[0] == qx[63] == qy[0] == qy[63]:
            quad_lhw += 1

    controls = {
        f"sequential_1_to_{n_ctrl}": {
            "n": n_ctrl,
            "n25_count": n25_seq,
            "n25_pct": round(100.0 * n25_seq / n_ctrl, 2),
            "n63_count": n63_seq,
            "n63_pct": round(100.0 * n63_seq / n_ctrl, 2),
            "quads": quad_seq,
        },
        f"low_hamming_weight_8bits_{n_ctrl}": {
            "n": n_ctrl,
            "n25_count": n25_lhw,
            "n25_pct": round(100.0 * n25_lhw / n_ctrl, 2),
            "n63_count": n63_lhw,
            "n63_pct": round(100.0 * n63_lhw / n_ctrl, 2),
            "quads": quad_lhw,
        },
    }

    print("\n=== Structured-Key Control Tests (expected 6.25% each) ===")
    for k_name, v in controls.items():
        print(f"{k_name:34s}: N25={v['n25_pct']:5.2f}% ({v['n25_count']}/{n_ctrl}) | N63={v['n63_pct']:5.2f}% ({v['n63_count']}/{n_ctrl}) | quads={v['quads']}")

    if not args.controls_only:
        OUT_JSON.write_text(
            json.dumps({"blocks": blocks_out, "dates": dates_out, "structured_controls": controls}, indent=2),
            encoding="utf-8",
        )


if __name__ == "__main__":
    main()
