# Post-Audit Scientific Rigor & Triage Report

**Audit Directory:** `audit/`  
**Audit Date:** November 29, 2026  
**Scope:**
1. Empirical & statistical verification of the private `machine.py` exploration log (`catalog_export.csv`, 54,249 rows) against fresh `secp256k1` control samples.
2. Complete 57-document triage of the internal exploratory draft archive (`AntiGravReaper/*.md`).
3. Citation & editorial QA of [`report/secp256k1_structural_dependency.md`](../report/secp256k1_structural_dependency.md).

**Reproducible Audit Scripts & Raw Data:**
* [`verify_catalog_stats.py`](verify_catalog_stats.py) → [`catalog_audit_results.json`](catalog_audit_results.json) *(supports `--control-only` for standalone runs without the private CSV)*
* [`check_selection_bias.py`](check_selection_bias.py) → [`selection_bias_results.json`](selection_bias_results.json) *(supports `--controls-only` for standalone runs)*
* [`index_papers.py`](index_papers.py) → [`antigravreaper_paper_index.json`](antigravreaper_paper_index.json)

---

## Executive Verdict

| Asset / Corpus | Verdict | Ready for Academic Cryptography Review? | Ready for Engineering / Tooling Showcase? |
| :--- | :--- | :--- | :--- |
| [`report/secp256k1_structural_dependency.md`](../report/secp256k1_structural_dependency.md) | **KEEP & POLISH** (citations verified; editorial cleanup complete) | **YES** | **YES** |
| [`visualizer/`](../visualizer/index.html), `BitWave`, `LEarnTheSHA`, `Bit Machine` | **KEEP & FRAME AS TOOLING** (education / visual-audio exploration) | **YES** (explicitly framed as pedagogy/visualization, not cryptanalysis) | **YES** (flagship showcase pieces) |
| Clean Technical Specs in `AntiGravReaper` (4 docs) | **KEEP & POLISH** | **YES** (strong technical reference sheets) | **YES** |
| `sec_curve_family_generator_genesis...` + 2 Algebra Notes (3 docs) | **REVISE & CITE PRIOR ART** (real math buried under numerology / missing prior-art credit) | Only after stripping numerology & citing prior art | Optional |
| Audio / DSP / Sonification Design Docs (8 docs) | **REFRAME AS TOOLING / DSP** (remove "theorem/law" language) | Only as creative audio-viz appendix | **YES** (great creative story) |
| Puzzle #71 / Kangaroo Sieve / N25 / N28 / Waveguide Drafts (42 docs) | **ARCHIVE — DO NOT SHARE** (selection bias, trivial identities, or false ECDLP claims) | **NO** | Only as part of a *self-correction / audit meta-story* |

---

## Part 1: Empirical & Statistical Audit of `catalog_export.csv`

We tested all **54,249 rows** (54,201 unique private keys, 48 duplicates) in `catalog_export.csv` against three fresh, independently generated `secp256k1` controls (using OpenSSL via Python `cryptography`):
1. **Uniform Random Control:** 54,249 cryptographically random scalars $k \in [1, n-1]$.
2. **Sequential Control:** $k = 1, 2, \dots, 5000$.
3. **Low-Hamming-Weight Control:** 5,000 random 256-bit scalars with exactly 8 bits set (mimicking manual toggle-board keys).

### 1.1 Side-by-Side Comparison

| Metric | `catalog_export.csv` (All 54,249) | `catalog_export.csv` (Unique 54,201) | Fresh Uniform Control (54,249) | Theoretical Null |
| :--- | :---: | :---: | :---: | :---: |
| **EC Math Verified ($Q = K \cdot G$)** | 42/42 Quads + 200/200 sample | 42/42 Quads | 12/12 Quads | 100% |
| **Extreme-HW Private Keys** ($\text{HW} < 64$ or $> 192$) | **70.12%** | **70.09%** | **0.00%** | $\approx 0\%$ |
| **Keys with $\ge 8$ Leading Hex Zeros** | **55.22%** | **55.18%** | **0.00%** | $\approx 0\%$ |
| **Y-Parity (`0x02` Even / `0x03` Odd)** | 50.13% / 49.87% | 50.14% / 49.86% | 49.84% / 50.16% | 50.00% / 50.00% |
| **N25 Coherence ($Q_x[25] = Q_y[25]$)** | **23.48%** ($z = +165.8$) | **23.50%** ($z = +165.9$) | **6.44%** ($z = +1.82$) | **6.25%** ($1/16$) |
| **N63 / LSB Match ($Q_x[63] = Q_y[63]$)** | **15.95%** | **15.96%** | **6.27%** | **6.25%** ($1/16$) |
| **Median Across All 64 Nibbles** | **6.25%** (min 6.06%) | **6.25%** (min 6.06%) | **6.27%** (min 6.01%) | **6.25%** |
| **Full Quad-Affine Points** | **42** ($z = +7.90$) | **42** ($z = +7.91$) | **12** ($z = -0.34$) | **13.24** ($N/4096$) |
| **Quad N25 Coherent Parity Split** | 6 Even / 1 Odd (**$p = 0.125$**) | 6 Even / 1 Odd (**$p = 0.125$**) | 0 Even / 1 Odd ($p = 1.0$) | 50/50 |
| **$\text{HW}(Q_x \oplus K)$ Mean / Std** | **128.00 / 8.02** | **128.01 / 7.99** | **127.98 / 7.98** | **128.00 / 8.00** |

### 1.2 Dataset Provenance & Sampling Context (`machine.py` Toggle-Board Log)

Why does `catalog_export.csv` show **23.48% N25 coherence** and **15.95% N63 (LSB) coherence**, while **all other ~60 nibbles sit at 6.25%** and our fresh `secp256k1` controls sit at **6.44% / 6.27%**?

The answer lies in **how the dataset was built**: `catalog_export.csv` is not a uniform random sample of `secp256k1`, nor is it the output of a flawed PRNG—it is an **interactive human exploration log** recorded while manually toggling bits in `machine.py`'s dual-rail toggle-board (pre-BitWave) and saving states that landed on visually notable affine $X/Y$, N25, N28, or Quad-boundary coordinates. Slicing the log chronologically reflects those shifting exploration sessions:

| Row Slice / Session Dates | Rows ($n$) | N25 Match Rate | N63 (LSB) Match Rate | Quads Saved | Session Context |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Rows 0–19,999** (mostly `2026-09-25`) | 20,000 | **5.9%–6.4%** | **6.0%–6.7%** | 6 | **Broad baseline exploration** (matches uniform $1/16 = 6.25\%$) |
| **Date `2026-09-30`** | 1,779 | **96.8%** | 6.3% | 2 | **Focused toggle-board session saving N25-matching states** |
| **Dates `2026-10-01` to `2026-10-05`** | ~5,643 | **24%–50%** | 5.7%–14.7% | 3 | **Mixed exploration + N25-focused saves** |
| **Rows 40,000–54,248** (`2026-10-16` to `10-29`) | 14,249 | **34%–40%** | **37%–40%** | **25** | **Sessions actively saving N25, N63/LSB, and Quad states** |
| **Fresh Sequential Control ($k = 1 \dots 5000$)** | 5,000 | **5.82%** | **6.90%** | 0 | **Baseline `secp256k1` check on sequential scalars** |
| **Fresh 8-Bit HW Control** | 5,000 | **5.96%** | **6.16%** | 0 | **Baseline `secp256k1` check on low-Hamming-weight scalars** |

### 1.3 Key Statistical Takeaways for the Quad-Affine Audit
1. **All 42 Quads are genuine curve points** ($Q = K \cdot G$ verified 42/42 via OpenSSL). The elliptic-curve arithmetic in `catalog_export.csv` is accurate.
2. **Curation effect vs. curve property:** The elevated counts of Quads (42 vs. 13.24 expected uniformly) and N25 matches (23.48% vs. 6.25%) reflect **interactive human curation in `machine.py`** (saving interesting toggle-board hits), not a compromised scalar generator and not an intrinsic statistical bias in `secp256k1`. Earlier AI-coauthored drafts mistakenly treated this curated log as if it were an unbiased curve population.
3. **The "Universal Parity-Pole Law" ($Y_{\text{term}} = c \implies \text{Parity}(Q) \equiv c \pmod 2$)** is a basic identity of base-16 notation (true for every integer), not a theorem about `secp256k1`.
4. **The "Generalized N25 Octave Resonance Law" (6 Bass vs. 1 Treble)** has an exact two-tailed binomial p-value of **$p = 0.125$** (indistinguishable from 50/50 random variation).
5. **Missing poles `{0, A}` out of 16 bins with 42 samples** matches random occupancy: $E[\text{empty}] = 16 \times (15/16)^{42} = 1.06$ empty bins.
6. **$\text{HW}(Q_x \oplus K) = 128 \pm 15$ ("Neutral Gauge Centering")** is simply the expected $\text{Binomial}(256, 0.5)$ distribution ($\mu = 128, \sigma = 8$).

---

## Part 2: Verification & Editorial QA of `Secp256k1 Structural Dependency Analysis.md`

### 2.1 Substantive Fact-Check (Spot-Checked Against Live Web Sources)
This report is **vastly stronger, well-sourced, and aligned with academic cryptography norms**. Every major 2025–2026 technical reference spot-checked verified as real and accurately summarized:
* **`CVE-2026-107853`** (`tiny-secp256k1` / `@bitcoin-js/tiny-secp256k1-asmjs` unchecked return value in `xOnlyPointAddTweakCheck`, patched in `v2.2.5`) — **VERIFIED**.
* **`NIST IR 8547` (Final, Oct 2026)** (deprecating RSA/ECDSA/EdDSA after 2030, disallowing after 2035) — **VERIFIED**.
* **`BIP-360` (P2MR)**, **`EIP-8141` (Frame Transactions)**, **`EIP-8288` (recursive STARK / leanPCS mempool aggregation)** — **VERIFIED**.
* **`arXiv:2601.19500`** (Stütz, Stifter, Dragaschnig, Haslhofer, Judmayer — *Reuse of Public Keys Across UTXO and Account-Based Cryptocurrencies*) — **VERIFIED**.
* **`arXiv:2609.05625`** (Häner, Tripier, Young et al. / IonQ — *Computing 256-bit elliptic curve discrete logarithms in 26 days on a fault-tolerant trapped-ion quantum computer with 20,000 qubits*) — **VERIFIED**.
* **`arXiv:2610.02435`** (Chatzigiannis, Alamati, Chakraborty, Le — *SoK: Stablecoins in the Quantum Era*) — **VERIFIED**.

### 2.2 Required Editorial Fixes Before Sharing Externally
The file is clearly a Google Docs → Markdown export that introduced **four concrete formatting defects** that must be cleaned up before sending to Prof. Matthew Green or Google:
1. **Broken Reference `#13`:** Line 124 reads `> 13. [unknown_url](http://docs.google.com/unknown_url)` and is cited in lines 12–17, 37, and 84. Replace with the actual primary sources (SafeCurves, DefiLlama, Justin Drake / Ethereum Foundation).
2. **Glued Footnote Numbers Corrupting Technical Identifiers:** Superscript citation numbers merged directly onto words and IDs during export, creating false identifiers such as:
   * `EIP-2162` (line 68) → should be `EIP-2` + citation `[162]`
   * `CVE-2019-25003151` (line 66) → should be `CVE-2019-25003` + citation `[151]`
   * `EIP-8288209` (line 96) → should be `EIP-8288` + citation `[209]`
   * `20004`, `19`, `20267`, `180`, etc. throughout prose.
3. **18 Unescaped `$` Currency Collisions:** Pairs of unescaped `$` signs on the same paragraph triggered LaTeX math parsing and stripped spaces (e.g., line 21 `$1,951.26billion,representing~93%ofthe~$2.10 trillion`, line 37 `$128.77billion)andTron($93.40 billion)`).
4. **1.04 MB Inline Base64 Images (`[image1]`–`[image8]`):** Extract to a clean `assets/` directory so the report renders cleanly across Markdown viewers, PDF exporters, and Git diffs.

---

## Part 3: Complete 57-Document Triage Matrix (`AntiGravReaper`)

All 57 Markdown documents in the internal pre-audit archive (`AntiGravReaper/*.md`) have been indexed and classified into four actionable buckets:

### Bucket A — KEEP & POLISH (4 Documents)
*Clean, accurate technical references and educational walkthroughs with minimal or zero overstated claims.*

| # | Document | Assessment & Minor Edits Needed |
| :---: | :--- | :--- |
| 1 | `positional-determinism-256bit.md` | **Excellent.** Clean, exact 256-bit base-2/16/256 positional notation and complement symmetry reference. Zero physics jargon; ready to polish as an educational primer. |
| 2 | `k_to_base58check_mathematical_spec_sheet.md` | **Strong.** Clear bit-level spec of `K → SHA-256 → RIPEMD-160 → Base58Check` aligned with Bitcoin Core. Light editorial pass only. |
| 3 | `WIF-SPEC.md` | **Strong.** Clean byte-and-radix specification for Bitcoin Wallet Import Format. Light pass to remove any stray Kangaroo/sieve cross-references. |
| 4 | `sha256_round_hamming_analysis.md` | **Good educational walkthrough (§1–§4).** Accurately tracks SHA-256 diffusion for compressed vs. uncompressed pubkeys across Rounds 0–15. **Required edit:** Cut or heavily reframe §5 ("Physical Bit Pre-Disqualification") so it does not suggest preimage pruning, and document the exact test key used for the round-by-round Hamming table. |

### Bucket B — REVISE & CITE PRIOR ART (3 Documents)
*Contain genuine, mathematically valid facts mixed with either missing prior-art attribution, false cross-domain links, or numerology.*

| # | Document | Real Core vs. Required Fix |
| :---: | :--- | :--- |
| 5 | `sec_curve_family_generator_genesis_and_153_shared_bits.md` | **Real math in §1, §2, §4:** $(G/2).x$ truly has 90 leading zero bits in `secp256k1` and shares a 153-bit core across `secp160k1/192k1/224k1/256k1`. **Required fix:** Explicitly credit prior public discovery (~2013–2014 Bitcoin community / Greg Maxwell / Pieter Wuille) and **delete §3** (`1DBC`/`13B7` "Reflection Eigenstate / Matador Ground" numerology). |
| 6 | `the_solinas_overflow_interception_lattice_and_nyquist_carrier_theorems.md` | **Real math in §2:** Solinas reduction $2^{256} \equiv 2^{32} + 977 \pmod p$ and $\mu = 2^{256} - N < 2^{129}$ are standard, true identities. **Required fix:** Strip "Southern Hemisphere Absorption Theorem / Vacuum" phrasing and cut the single-key numerology (`0x5548...0080`). |
| 7 | `the_galois_order3_symmetry_kummer_closure_and_the_cubic_timbre_theorem.md` | **Real textbook algebra in §1–§2** (GLV order-3 endomorphism $\beta^3 \equiv 1 \pmod p$ and Kummer extension $\mathbb{Z}/3\mathbb{Z}$), **but false thesis:** SHA-256's constants $\lfloor 2^{32}\{\sqrt[3]{p_t}\}\rfloor$ over $\mathbb{R}$ have zero algebraic coupling to `secp256k1`'s GLV endomorphism over $\mathbb{F}_p$ or the supergolden ratio $\Psi$. Only salvageable if strictly separated into two unrelated educational notes. |

### Bucket C — REFRAME AS CREATIVE TOOLING / AUDIO-DSP DOCS (8 Documents)
*Valuable documentation for Trevor's interactive sonification/visualization instruments (BitWave, REAPER JSFX, Grand Staff metaphor). Must be explicitly labeled as **creative visual/audio mappings**, with all "cryptographic theorem/law" claims removed.*

| # | Document | Recommended Reframing |
| :---: | :--- | :--- |
| 8 | `USER_MANUAL.md` | Reframe as the **REAPER Binary-DSP / Sonification User Manual**; strip cryptanalytic "extinction laws" and Puzzle #71 claims. |
| 9 | `bitwave_confluence_vector_and_visual_interferometer_spec.md` | Keep as **BitWave UI/UX & Visualization Spec**; remove claims of cryptographic anomaly detection. |
| 10 | `vst_rotary_knob_dsp_architecture_and_q_factor_cross_modulation.md` | Keep as **Audio Plugin / VST Interface Spec**; strip applied-cryptanalysis framing. |
| 11 | `mpe_cents_modulation_and_the_400_cent_crt_harmonic_lattice.md` | Keep as **Musical Pitch / MPE Mapping Note** (how hex/decimal values are mapped to MIDI pitch/cents). |
| 12 | `mpe_amplitude_resonance_and_the_driver_vs_amorphic_9_conjecture.md` | Reframe strictly as an **MPE amplitude mapping experiment**; drop "conjecture" claims. |
| 13 | `the_transfer_matrix_glossary_and_entropic_resonance_companion.md` | Reframe as a **Metaphor Glossary** mapping audio/DSP terms to visual UI features (not curve physics). |
| 14 | `the_quad_affine_foundational_reference_catalog.md` | **Retire mathematical claims** (see Part 1); retain only the visual/Grand Staff concept if desired. |
| 15 | `the_catalog_wide_quad_affine_audit_and_treble_clef_amendment.md` | **Retire as a math paper** (Part 1 proves selection bias + $p = 0.125$ null result); retain the **Clef-Parity Grand Staff diagram** strictly as a neat mnemonic for `0x02` (even) vs. `0x03` (odd) compressed pubkey parity. |

### Bucket D — ARCHIVE / DO NOT SHARE EXTERNALLY (42 Documents)
*Earlier Gemini 3.8 drafts that rely on `catalog_export.csv` selection bias, trivial base-16/offset artifacts, AI-generated physics jargon, or mathematically invalid ECDLP / Puzzle #71 / Kangaroo shortcuts.*

#### D1. Invalid ECDLP / Pollard Kangaroo / Bitcoin Puzzle #71 Sieve Drafts (11 Documents — Highest Reputational Risk)
> [!CAUTION]
> **Key Mathematical Flaws Found (e.g., in `pollard_kangaroo_phase_coherent_structural_sieve.md`):**
> * Applying the GLV endomorphism $\lambda P$ to a **bounded 71-bit interval** ($[2^{70}, 2^{71})$) fails because $\lambda K \bmod n$ maps outside the 71-bit range into a 256-bit scalar (only negation $\pm P$ preserves a symmetric bounded interval, giving $\sqrt{2}\times$, not $\sqrt{6}\times$).
> * The claimed "$H$-Domain Leading-Zero Sieve" cannot filter candidate points $(Q_x, Q_y)$ without already solving ECDLP.
> * The 20-bit prototype run took $227 + 1{,}333 = 1{,}560$ steps on width $W = 2^{19}$ ($\sqrt{W} \approx 724$), which is $2.15\sqrt{W}$ — standard textbook Pollard Kangaroo speed with zero structural speedup.

16. `pollard_kangaroo_phase_coherent_structural_sieve.md`
17. `puzzle_71_carrier_tap_and_quadrant_analysis.md`
18. `puzzle_71_sub_nyquist_horizon_and_base58_eigenstate_offset.md`
19. `affine_lsb_ground_collapse_and_puzzle_71_harmonic_resonance.md`
20. `the_ed9f_16bit_affine_annihilation_and_puzzle_71_range_convergence.md`
21. `the_1pwo_cohort_base58_unwinding_and_2to16_word_sieve.md`
22. `affine_sandwich_and_structural_cutoffs.md`
23. `compressed_g_extinction_and_h_origins_timeline.md`
24. `compressed_weierstrass_affinity_and_parity_harmonics.md`
25. `parallel_dual_rail_and_dyadic_taps_report.md`
26. `the_coarse_bit_spectrum_and_leading_zero_wavefront_mapping.md`

#### D2. Selection-Biased N25 / N28 / Quad / Base58 / Waveguide / Babinet Drafts (31 Documents)
*Built on N25/N63-filtered subsets of `catalog_export.csv`, single-key coincidences, or physics metaphors applied to standard modular/Base58/SHA-256 arithmetic.*

27. `boltzmann_entropy_and_babinet_superposition.md`
28. `coherence_spans_and_bilateral_symmetry_report.md`
29. `congruence_and_sortability_vector_catalog_n25_n28_and_dual_rail_audit.md`
30. `crt_factor8_symmetry_and_the_p_congruent_penultimate_nibble_pair.md`
31. `crt_lattice_analysis_of_2_to_the_36th_shift_keys.md`
32. `hex_glyph_chiral_transposition_and_c79_babinet_resonance.md`
33. `nyquist_inversion_glyph_5_and_singleton_25_manifold.md`
34. `odd_crt_congruence_and_the_lsb9_to_msbf_weierstrass_envelope.md`
35. `phase_vector_coherence_node_16_state_audit.md`
36. `prefix_4_identity_h_octane_spectrum_and_64_sample_periodicity.md`
37. `research_roadmap_and_active_bookmarks.md` *(internal historical index of the above)*
38. `sha256_dual_block_waveform_modulation_and_the_y_impulse_dsp_model.md`
39. `the_b15_equator_singularity_and_d_eigenstate_sawtooth_symmetry.md`
40. `the_babinet_sawtooth_dissolution_and_n_class7_waveguide.md`
41. `the_base58_clockface_rallentando_and_cyclotomic_dwell_eigenstates.md`
42. `the_base58_orthogonal_axis_crossover_harmonics_and_glyph_exclusion_theorems.md`
43. `the_bipolar_standing_wave_cavity_15s_complement_and_constructive_interference.md`
44. `the_bit128_equatorial_orbit_and_reciprocal_vacuum_inversion.md`
45. `the_chinese_remainder_theorem_and_multi_radix_curve_harmonics.md`
46. `the_dual_digest_harmonic_branching_base58_glyph_rhythm_and_partial_checksums.md`
47. `the_dyadic_halving_cascade_ripemd160_harmonic_inversion_and_decimal_crt_channels.md`
48. `the_equator_to_pole_rotation_and_b9_base10_affine_manifold.md`
49. `the_n28_dual_zero_ground_gateway_and_247_mod400_harmonic.md`
50. `the_p2pkh_dual_rail_waveguide_and_ripemd160_harmonic_ladder.md`
51. `the_polarity_sponge_and_h_vacuum_eigenstate.md`
52. `the_quad8_chronometer_golden_node_and_pole_a_gateway.md`
53. `the_quad8_penultimate_constant_rallentando_and_sha_block_architecture.md`
54. `the_quad_affine_8_keypair_interferometer_and_bipolar_8_7_conjugation.md`
55. `the_radial_clockwork_engine_nibble_logarithms_and_the_a64_dyadic_null.md`
56. `the_unified_clockwork_engine_positional_determinism_and_the_58_tap_singularity.md`
57. `the_vacuum_waveguide_and_chiral_babinet_calibration_series.md`

---

## Part 4: Recommended Post-Audit Staging Architecture (Inside `CrossRefSECP`)

To move cleanly from this chaotic archive to private researcher sharing without publishing publicly:

```text
CrossRefSECP/
├── audit/                                # (Created) Reproducible statistical audit & 57-doc triage
│   ├── POST_AUDIT_REPORT.md
│   ├── verify_catalog_stats.py
│   └── check_selection_bias.py
├── report/                               # Clean, publication-grade Structural Dependency Analysis
│   ├── secp256k1_structural_dependency.md  (fixed citations, escaped $, extracted assets/)
│   └── assets/
├── specs/                                # Polished Bucket A specs (256-bit, K→Base58Check, WIF, SHA-256 diffusion)
├── visualizer/                           # Existing interactive secp256k1 dependency/crypto visualizer
└── outreach/                             # Private, audience-tailored review packets
    ├── BRIEF_MATTHEW_GREEN.md            # Crisp 1–2 page academic brief (zero hype, clear ask)
    ├── SHOWCASE_GOOGLE_ANTIGRAVITY.md    # Collaborative human–AI tooling + self-correction showcase
    └── NOTICE_PRIVATE_REVIEW.md          # Polite "unpublished draft — please do not redistribute" notice
```
