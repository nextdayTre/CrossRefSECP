"""Index markdown research drafts in a directory for structured triage."""
import argparse
import json
import re
from pathlib import Path

OUT = Path(__file__).resolve().parent / "antigravreaper_paper_index.json"


def main():
    parser = argparse.ArgumentParser(description="Index exploratory markdown drafts for audit triage.")
    parser.add_argument("--corpus-dir", type=Path, required=True, help="Directory containing *.md drafts to index.")
    args = parser.parse_args()

    out = []
    for p in sorted(args.corpus_dir.glob("*.md")):
        txt = p.read_text(encoding="utf-8", errors="replace")
        lines = txt.splitlines()
        title = next((l.lstrip("# ").strip() for l in lines if l.startswith("#")), p.stem)
        headings = [l.strip() for l in lines if re.match(r"^#{2,3}\s+", l)][:12]
        low = txt.lower()
        flags = {
            "puzzle_71": ("puzzle 71" in low) or ("puzzle_71" in low) or ("puzzle #71" in low),
            "kangaroo_ecdlp": ("kangaroo" in low) or ("ecdlp" in low) or ("sieve" in low) or ("search space" in low),
            "physics_jargon": sum(
                low.count(w)
                for w in [
                    "eigenstate", "waveguide", "singularity", "standing wave", "babinet",
                    "pauli", "quantum", "vacuum", "interferometer", "sawtooth", "nyquist",
                    "lissajous", "harmonic", "resonance", "chiral", "rallentando",
                ]
            ),
            "theorem_law_claims": sum(
                low.count(w)
                for w in ["theorem", "law", "proof", "conjecture", "invariant", "proven"]
            ),
            "dsp_audio_reaper": sum(
                low.count(w)
                for w in ["reaper", "jsfx", "vst", "serum", "audio", "cents", "midi", "clef", "mpe", "bitwave"]
            ),
            "sha_ripemd_base58": sum(
                low.count(w) for w in ["sha-256", "sha256", "ripemd", "base58", "wif"]
            ),
            "glv_endomorphism_crt": sum(
                low.count(w) for w in ["endomorphism", "glv", "galois", "kummer", "crt", "chinese remainder", "solinas"]
            ),
        }
        out.append({
            "file": p.name,
            "bytes": p.stat().st_size,
            "lines": len(lines),
            "title": title,
            "headings": headings,
            "flags": flags,
        })

    OUT.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"Indexed {len(out)} files -> {OUT}")


if __name__ == "__main__":
    main()
