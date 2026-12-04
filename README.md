# CrossRefSECP — Open Research & Visualization Resource

> **Open Research Resource:**  
> This project is an **open, static-web research and visualization resource** published for educational exploration, engineering feedback, and cross-protocol auditing. Companion public tooling (such as **BitWave**) is maintained separately—see [`NOTICE.md`](NOTICE.md) for attribution and scope details.

---

## Why This Exists (A Cross-Disciplinary Perspective)

Decentralized systems replaced institutional intermediaries with shared cryptographic primitives—converging overwhelmingly onto **`secp256k1`** and its surrounding serialization, hashing, and encoding stacks.

This silo examines that **interdependence across layers**—from multi-trillion-dollar ecosystem concentration down to padded SHA-256 input words—through the lens of an **audio and DSP engineer**. Much like Temple Grandin's perspective on different cognitive and visual learning styles, modern LLMs functioned here as a **transfer function**: allowing signal-chain and visual-register intuition to explore cryptographic specifications, build interactive inspection instruments, and then rigorously null-test and prune early conjectures.

**Explicit Scope (Zero Alarmism):**
* **What this IS:** An empirical ecosystem dependency study, five verified byte-level protocol specs, an interactive graph & 256-bit register visualizer, and a transparent statistical self-audit.
* **What this IS NOT:** A vulnerability report or claim of any break, bias, or shortcut against `secp256k1`, `SHA-256`, or `RIPEMD-160`. Fixed prefix, `0x80`, zero-pad, and `L64` fields are standard SEC 1 / FIPS 180-4 protocol invariants.

---

## 5-Minute Guided Tour

1. **Launch the Unified Showcase (zero build step, from the `CrossRefSECP` repo root):**
   * **One-click (Windows):** Double-click [`launch.bat`](launch.bat) *(or run `python open_showcase.py` on Windows/macOS/Linux)* to start the local server and open **`http://localhost:8008/`** automatically.
   * **Manual:**
     ```bash
     python -m http.server 8008
     ```
     Then open **`http://localhost:8008/`** in your browser *(do not open `index.html` directly over `file://`, as browsers block local Markdown `fetch()` calls)* to launch both flagship interactive instruments, the built-in Markdown/KaTeX document reader (`viewer.html`), and the visual essays from one dark-telemetry hub:
   * **SECP256K1 Keystone Graph + 256-Bit Register Toggleboard** (`visualizer/`) — hover the central `SECP256K1` monolith (click **Pin**) to open the clickable register adapted from *The Bit Machine* (`machine.py`), or try **`ETH ↔ ZEC`** and **`NONCE DELTA`**.
   * **P2PKH & SHA-256 Block Anatomy** (`tools/p2pkh-anatomy/`) — inspect 1-block compressed vs. 2-block uncompressed padding, `RIPEMD-160` endianness, `Curve → Base58` dual-rail dial, and step straight into `W16–W63` expansion *(built atop open-source `dmarman/sha256algorithm` by `@manceraio`, attributed in the global footer)*.
   * **153 Shared Bits Visual Essays** (`docs/notes/generator-note.html` & `heads.html`) — controlled comparison crediting the 2013–2014 Maxwell/Wuille prior discovery.
   * **Historical Design Archive** (`tools/dual-rail-matrix/`) — preserved pre-audit origin prototype (`Qx` over `Qy`).
2. **Read the Ecosystem Report:**  
   Open [`report/secp256k1_structural_dependency.md`](report/secp256k1_structural_dependency.md) *(or click directly from `http://localhost:8008/` to render figures in [`report/assets/`](report/assets/) and 217 cited references in-browser)*.
3. **Inspect Any Byte-Level Protocol Spec:**  
   Browse [`specs/`](specs/)—each verified programmatically against exact integer arithmetic and FIPS 180-4 / Bitcoin Core vectors.
4. **Review the Creative Lineage, Personal Viewpoints & Statistical Self-Audit:**  
   Read [`docs/creative_tooling_overview.md`](docs/creative_tooling_overview.md), [`docs/personal_viewpoints_and_open_questions.md`](docs/personal_viewpoints_and_open_questions.md) *(personal DSP/harmonic perspective and open questions—offered for consideration, not proof)*, and [`audit/POST_AUDIT_REPORT.md`](audit/POST_AUDIT_REPORT.md), or run the standalone `secp256k1` null-hypothesis control benchmarks yourself (Python 3.10+, requires only `cryptography`):
   ```bash
   pip install -r requirements.txt
   python audit/verify_catalog_stats.py --control-only --n 5000
   python audit/check_selection_bias.py --controls-only --n 5000
   ```

---

## Silo Structure

```text
CrossRefSECP/
├── launch.bat                                    # One-click Windows launcher (starts server & opens browser)
├── open_showcase.py                              # Cross-platform zero-dependency local server launcher
├── index.html                                    # Unified Dark-Telemetry Showcase Launcher
├── viewer.html                                   # Local Markdown + KaTeX Document Reader
├── requirements.txt                              # Minimal audit dependency (cryptography)
├── README.md                                     # 5-minute guided showcase & scope (this file)
├── NOTICE.md                                     # Open research scope & upstream attribution notice
├── visualizer/                                   # Interactive Keystone Graph + 256-bit Register Toggleboard
│   └── index.html
├── tools/                                        # Bundled Self-Contained Interactive Tools
│   ├── p2pkh-anatomy/                            # Compiled P2PKH & SHA-256 Block Anatomy (relative build)
│   └── dual-rail-matrix/                         # Archived pre-audit Dual-Rail Hex Matrix UI prototype
├── report/                                       # Layer 1 — Macro Ecosystem Interdependence
│   ├── secp256k1_structural_dependency.md        # Citation-verified analysis (217 refs)
│   └── assets/                                   # 5 high-resolution publication figures
├── specs/                                        # Layer 2 — Verified Byte-Level & Curve Specifications
│   ├── positional_determinism_256bit.md          # 256-bit base-2 / base-16 / base-256 reference
│   ├── k_to_base58check_spec.md                  # K → SHA-256 → RIPEMD-160 → HASH256 → Base58Check
│   ├── wif_base58check_spec.md                   # Wallet Import Format & Bitcoin Core 4-gate decoder
│   ├── sha256_pubkey_diffusion_analysis.md       # Verified Round 0–15 diffusion (Generator G)
│   └── secp256k1_parameter_notes.md              # G/2 provenance (credited), Solinas, & GLV dual-rail
├── docs/                                         # Layer 3 — Creative Instrumentation & Visual Notes
│   ├── creative_tooling_overview.md              # DSP/visual lineage (Matrix, Bit Machine, BitWave)
│   ├── personal_viewpoints_and_open_questions.md # Personal harmonic intuition, 3/4 Gx note & open questions
│   ├── assets/                                   # Visual aid diagrams (P2PKH harmonic waveguide)
│   └── notes/                                    # Interactive HTML visual essays (153 shared bits / heads)
└── audit/                                        # Layer 4 — Empirical Rigor & Self-Correction
    ├── POST_AUDIT_REPORT.md                      # Statistical audit + 57-draft triage matrix
    ├── verify_catalog_stats.py                   # Portable uniform secp256k1 control verifier
    └── check_selection_bias.py                   # Chronological curation-context & structured controls
```

### Companion Instruments Outside This Silo
* **BitWave:** Standalone public project maintained in its own GitHub repository with its own README and license (distinct from this silo and unrelated to any Grand Staff / clef-parity metaphors).
* **The Bit Machine (`machine.py`):** Local interactive Python register workbench whose toggleboard design directly inspired `visualizer/`'s clickable 256-bit register.

---

## Publishing as a Static Website

Every page, visualizer, Markdown document, and figure in `CrossRefSECP` uses **relative paths** with zero backend or build step required. To host it on your own website (root domain, subdomain, or subpath such as `/crossrefsecp/`):

* **Upload:** `index.html`, `viewer.html`, `README.md`, `NOTICE.md`, `visualizer/`, `tools/`, `report/`, `specs/`, `docs/`, and `audit/`.
* **Keep local / omit from public web upload:** `outreach/` (personal outreach notes), `archive/` (1 MB raw export backup), `launch.bat`, and `open_showcase.py` (local-only convenience scripts).

---

## Invitation: Cross-Protocol Visual Auditing

Real-world cryptographic failures typically emerge at the **seams between layers**—serialization ambiguity (`BIP-66`), unchecked wrapper edge cases (`CVE-2026-107853`), cofactor mismatches (`Ed25519` / `ZIP-215`), cross-chain key reuse (`arXiv:2601.19500`), and complex post-quantum transitions.

This resource is published openly in the hope that visual, hands-on inspection of the `secp256k1` / P2PKH stack motivates similar educational transparency across `Ed25519`, `NIST P-256`, `Keccak-256`, `Bech32m`, and emerging post-quantum formats (`ML-DSA`, `SLH-DSA`, `SHRINCS`).
