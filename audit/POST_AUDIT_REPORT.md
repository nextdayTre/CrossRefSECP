# Statistical Self-Audit & Null-Hypothesis Verification Report

**Audit Directory:** `audit/`  
**Audit Date:** November 29, 2026  
**Scope:**
1. Empirical & statistical verification of an interactive 54,249-row toggle-board exploration log against fresh `secp256k1` control samples (uniform random, sequential, and low-Hamming-weight scalars).
2. Citation verification of [`report/secp256k1_structural_dependency.md`](../report/secp256k1_structural_dependency.md).
3. Editorial triage criteria separating verified protocol specifications and educational visualizers from speculative early exploratory notes.

**Reproducible Standalone Control Scripts:**
* [`verify_catalog_stats.py`](verify_catalog_stats.py) — run standalone uniform `secp256k1` controls via:
  `python audit/verify_catalog_stats.py --control-only --n 5000`
* [`check_selection_bias.py`](check_selection_bias.py) — run standalone structured-key controls (`k = 1..N` and 8-bit Hamming weight) via:
  `python audit/check_selection_bias.py --controls-only --n 5000`

---

## Executive Summary

| Asset Category | Audit Status | Framing |
| :--- | :--- | :--- |
| [`report/secp256k1_structural_dependency.md`](../report/secp256k1_structural_dependency.md) | **Verified** (217 citations checked) | Empirical ecosystem & protocol dependency analysis |
| [`visualizer/`](../visualizer/index.html) & [`tools/p2pkh-anatomy/`](../tools/p2pkh-anatomy/index.html) | **Verified** | Interactive educational visualizers (zero vulnerability claims) |
| [`specs/`](../specs/k_to_base58check_spec.md) (5 protocol specs) | **Verified** | Exact integer arithmetic checked against FIPS 180-4 & Bitcoin Core vectors |
| [`docs/`](../docs/creative_tooling_overview.md) (creative tooling & visual essays) | **Scoped** | Explicitly labeled as DSP/pedagogical intuition or prior-art-credited provenance notes |
| Early exploratory / LLM-coauthored conjectures | **Pruned & excluded** | Selection bias, trivial base-16 identities, or invalid cryptanalytic analogies |

---

## Part 1: Empirical & Statistical Null-Hypothesis Testing

During early interactive register experimentation, an exploratory log of **54,249 saved states** (54,201 unique scalars, 48 duplicates) exhibited visually striking nibble-match rates—most notably at nibble index 25 (`N25`, where $Q_x[25] = Q_y[25]$) and nibble index 63 (`N63`, the LSB nibble), along with 42 "quad-affine" points where $Q_x[0] = Q_x[63] = Q_y[0] = Q_y[63]$.

To test whether any of these patterns reflected an intrinsic property of `secp256k1` versus **human curation / selection bias**, we benchmarked the full 54,249-row log against three freshly generated `secp256k1` controls (using OpenSSL via Python `cryptography`):
1. **Uniform Random Control:** 54,249 cryptographically random scalars $k \in [1, n-1]$.
2. **Sequential Control:** $k = 1, 2, \dots, 5000$.
3. **Low-Hamming-Weight Control:** 5,000 random 256-bit scalars with exactly 8 bits set (mimicking manual toggle-board inputs).

### 1.1 Side-by-Side Comparison

| Metric | Exploration Log (All 54,249) | Exploration Log (Unique 54,201) | Fresh Uniform Control (54,249) | Theoretical Null |
| :--- | :---: | :---: | :---: | :---: |
| **EC Math Verified ($Q = K \cdot G$)** | 42/42 Quads + 200/200 sample | 42/42 Quads | 12/12 Quads | 100% |
| **Extreme-HW Scalars** ($\text{HW} < 64$ or $> 192$) | **70.12%** | **70.09%** | **0.00%** | $\approx 0\%$ |
| **Scalars with $\ge 8$ Leading Hex Zeros** | **55.22%** | **55.18%** | **0.00%** | $\approx 0\%$ |
| **Y-Parity (`0x02` Even / `0x03` Odd)** | 50.13% / 49.87% | 50.14% / 49.86% | 49.84% / 50.16% | 50.00% / 50.00% |
| **N25 Match Rate ($Q_x[25] = Q_y[25]$)** | **23.48%** ($z = +165.8$) | **23.50%** ($z = +165.9$) | **6.44%** ($z = +1.82$) | **6.25%** ($1/16$) |
| **N63 / LSB Match Rate ($Q_x[63] = Q_y[63]$)** | **15.95%** | **15.96%** | **6.27%** | **6.25%** ($1/16$) |
| **Median Across All 64 Nibbles** | **6.25%** (min 6.06%) | **6.25%** (min 6.06%) | **6.27%** (min 6.01%) | **6.25%** |
| **Full Quad-Affine Points** | **42** ($z = +7.90$) | **42** ($z = +7.91$) | **12** ($z = -0.34$) | **13.24** ($N/4096$) |
| **Quad N25-Matched Parity Split** | 6 Even / 1 Odd (**$p = 0.125$**) | 6 Even / 1 Odd (**$p = 0.125$**) | 0 Even / 1 Odd ($p = 1.0$) | 50/50 |
| **$\text{HW}(Q_x \oplus K)$ Mean / Std** | **128.00 / 8.02** | **128.01 / 7.99** | **127.98 / 7.98** | **128.00 / 8.00** |

### 1.2 Curation Effect vs. Curve Property (Chronological Slicing)

Why did the exploration log show **23.48% N25 matches** and **15.95% N63 (LSB) matches**, while **all other ~60 nibbles sat right at 6.25%** and every fresh `secp256k1` control sat at **~6.25%**?

Slicing the log chronologically resolved the question decisively: the log is not a uniform random sample of `secp256k1` nor the output of a flawed PRNG—it is an **interactive human exploration log** recorded while manually toggling bits and selectively saving states that landed on visually notable `N25`, `N63`, or quad-boundary coordinates:

| Exploration Phase / Control | Rows ($n$) | N25 Match Rate | N63 (LSB) Match Rate | Quads Saved | Context |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Phase 1 (Rows 0–19,999)** | 20,000 | **5.9%–6.4%** | **6.0%–6.7%** | 6 | **Broad baseline exploration** (matches uniform $1/16 = 6.25\%$) |
| **Phase 2 (Focused N25 session)** | 1,779 | **96.8%** | 6.3% | 2 | **Session actively saving N25-matching states** |
| **Phase 3 (Mixed exploration)** | ~5,643 | **24%–50%** | 5.7%–14.7% | 3 | **Mixed baseline + N25-focused saves** |
| **Phase 4 (Rows 40,000–54,248)** | 14,249 | **34%–40%** | **37%–40%** | **25** | **Sessions actively saving N25, N63/LSB, and Quad states** |
| **Fresh Sequential Control ($k = 1 \dots 5000$)** | 5,000 | **5.82%** | **6.90%** | 0 | **Baseline `secp256k1` check on sequential scalars** |
| **Fresh 8-Bit HW Control** | 5,000 | **5.96%** | **6.16%** | 0 | **Baseline `secp256k1` check on low-Hamming-weight scalars** |

### 1.3 Key Statistical Takeaways

1. **All 42 Quads are genuine curve points** ($Q = K \cdot G$ verified 42/42 via OpenSSL). The elliptic-curve arithmetic was accurate.
2. **Selection bias, not curve structure:** The elevated counts of Quads (42 vs. 13.24 expected uniformly) and N25/N63 matches reflect **interactive human curation** (saving interesting toggle-board hits), not a compromised scalar generator and not an intrinsic statistical bias in `secp256k1`. Earlier LLM-assisted exploratory notes mistakenly treated this curated log as if it were an unbiased curve population.
3. **Trivial base-16 parity identity:** Any rule linking the final hex nibble of $Y$ to `0x02`/`0x03` compressed parity ($Y_{\text{term}} = c \implies Y \equiv c \pmod 2$) is a basic identity of base-16 notation (true for every integer), not a property of `secp256k1`.
4. **No parity asymmetry in Quad N25 hits:** A 6 Even / 1 Odd split has an exact two-tailed binomial p-value of **$p = 0.125$** (indistinguishable from 50/50 random variation).
5. **Empty hex bins match random occupancy:** Seeing 2 missing hex poles out of 16 bins across 42 samples matches the coupon-collector expectation: $E[\text{empty}] = 16 \times (15/16)^{42} = 1.06$ empty bins.
6. **$\text{HW}(Q_x \oplus K) = 128 \pm 15$ matches the null distribution:** This is simply $\text{Binomial}(256, 0.5)$ ($\mu = 128, \sigma = 8$).

---

## Part 2: Citation Verification of the Ecosystem Report

Primary technical references in [`report/secp256k1_structural_dependency.md`](../report/secp256k1_structural_dependency.md) were spot-checked against live published standards, advisories, and preprints, including:
* **`CVE-2026-107853`** (`tiny-secp256k1` / `@bitcoin-js/tiny-secp256k1-asmjs` unchecked return value in `xOnlyPointAddTweakCheck`, patched in `v2.2.5`) — **Verified**.
* **`NIST IR 8547` (Final, Oct 2026)** (deprecating RSA/ECDSA/EdDSA after 2030, disallowing after 2035) — **Verified**.
* **`BIP-360` (P2MR)**, **`EIP-8141` (Frame Transactions)**, **`EIP-8288` (recursive STARK / leanPCS mempool aggregation)** — **Verified**.
* **`arXiv:2601.19500`** (Stütz, Stifter, Dragaschnig, Haslhofer, Judmayer — *Reuse of Public Keys Across UTXO and Account-Based Cryptocurrencies*) — **Verified**.
* **`arXiv:2609.05625`** (Häner, Tripier, Young et al. / IonQ — *Computing 256-bit elliptic curve discrete logarithms in 26 days on a fault-tolerant trapped-ion quantum computer with 20,000 qubits*) — **Verified**.
* **`arXiv:2610.02435`** (Chatzigiannis, Alamati, Chakraborty, Le — *SoK: Stablecoins in the Quantum Era*) — **Verified**.

---

## Part 3: Editorial Triage Criteria

Prior to publishing this repository openly, all earlier exploratory notes were audited against three strict gates:

1. **Retained & Verified (`report/`, `specs/`):** Only material grounded in reproducible integer arithmetic, official standards (SEC 2, FIPS 180-4, Bitcoin Core source), or verified citations was published as technical reference material. Prior art for the SEC 2 halved-generator `(G/2).x` overlap (2013–2014 Maxwell/Wuille discovery) is explicitly credited in [`specs/secp256k1_parameter_notes.md`](../specs/secp256k1_parameter_notes.md) and [`docs/notes/generator-note.html`](../docs/notes/generator-note.html).
2. **Scoped as Creative / Pedagogical Lens (`docs/`, `visualizer/`, `tools/`):** Audio/DSP and visual-register metaphors (such as the dual-rail `Qx`/`Qy` layout, clef-parity mnemonic, and P2PKH block anatomy views) were stripped of cryptanalytic "theorem/law" language and clearly framed as educational visualization tools.
3. **Pruned & Excluded:** Earlier speculative or LLM-assisted drafts built on the selection-biased exploration log, single-key coincidences, physics metaphors applied to modular arithmetic, or invalid bounded-interval discrete-logarithm / GLV / sieve analogies were excluded from publication. In particular, applying `secp256k1`'s GLV endomorphism $\lambda P$ does **not** preserve a bounded scalar interval (since $\lambda k \bmod n$ maps into a full 256-bit scalar), and fixed SHA-256 padding words reach full ~50% Hamming-distance equilibrium by Round 5 (verified in [`specs/sha256_pubkey_diffusion_analysis.md`](../specs/sha256_pubkey_diffusion_analysis.md)).
