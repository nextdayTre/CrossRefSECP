# SHA-256 Round-by-Round Hamming Distance & State Divergence Analysis
## Bit-Level Diffusion of Compressed vs. Uncompressed secp256k1 Public Keys

**Authors:** Trevor & Antigravity  
**Status:** Verified Technical Specification & Pedagogical Walkthrough  
**Test Vector:** `secp256k1` Base Generator $G$ ($k = 1$), independently verified against FIPS 180-4 (see §6).

---

## Abstract

For any private key $k \in [1, n-1]$ on the `secp256k1` elliptic curve, the public point $Q = k \cdot G = (X, Y) \in \mathbb{F}_p^2$ admits two standard byte serializations prior to SHA-256 hashing in Bitcoin P2PKH address derivation:

* **Compressed ($P_c$):** $33\text{ bytes} = \text{prefix} \parallel X$, where $\text{prefix} \in \{\mathtt{0x02}, \mathtt{0x03}\}$ encodes $Y \bmod 2$.
* **Uncompressed ($P_u$):** $65\text{ bytes} = \mathtt{0x04} \parallel X \parallel Y$.

This document traces the bit-level state divergence between $\text{SHA256}(P_c)$ and $\text{SHA256}(P_u)$ across the first 16 rounds of Block 1. Because both inputs share Words $W_1 \dots W_7$ identically (224 bits of $X$) and differ initially only in the top byte of $W_0$, the two compression states begin with a small Hamming distance (9 of 256 bits after Round 0 for Generator $G$) before saturating to the expected ~50% random-diffusion equilibrium ($\approx 128$ bits) by Round 5—well before the remaining 59 rounds of SHA-256 execute.

---

## 1. Pre-Round Input Layout (512-Bit Block 1)

SHA-256 parses each 64-byte block into sixteen 32-bit big-endian words ($W_0 \dots W_{15}$).

* **$P_c$ (33 bytes / 264 bits):** Appending the FIPS 180-4 delimiter (`0x80`), 22 zero bytes, and 64-bit bit-length (`0x0000000000000108`) yields **exactly one 64-byte block**.
* **$P_u$ (65 bytes / 520 bits):** Exceeds the 448-bit single-block ceiling and spans **two 64-byte blocks** (64 bytes in Block 1; final byte `Y[31]`, delimiter `0x80`, 54 zero bytes, and bit-length `0x0000000000000208` in Block 2).

### Word-by-Word Alignment in Block 1

| Word | Compressed ($P_c$) | Uncompressed ($P_u$, Block 1) | Relationship |
| :---: | :--- | :--- | :--- |
| **$W_0$** | $\text{prefix} \parallel X[0..2]$ | $\mathtt{0x04} \parallel X[0..2]$ | **Differs only in Byte 0** (bits 31..24) |
| **$W_1$** | $X[3..6]$ | $X[3..6]$ | **Identical (32 bits)** |
| **$W_2$** | $X[7..10]$ | $X[7..10]$ | **Identical (32 bits)** |
| **$W_3$** | $X[11..14]$ | $X[11..14]$ | **Identical (32 bits)** |
| **$W_4$** | $X[15..18]$ | $X[15..18]$ | **Identical (32 bits)** |
| **$W_5$** | $X[19..22]$ | $X[19..22]$ | **Identical (32 bits)** |
| **$W_6$** | $X[23..26]$ | $X[23..26]$ | **Identical (32 bits)** |
| **$W_7$** | $X[27..30]$ | $X[27..30]$ | **Identical (32 bits)** |
| **$W_8$** | $X[31] \parallel \mathtt{0x800000}$ | $X[31] \parallel Y[0..2]$ | Top byte identical; padding vs. $Y[0..2]$ |
| **$W_9 \dots W_{13}$** | $\mathtt{0x00000000}$ (160 zero-pad bits) | $Y[3..22]$ | Zero padding vs. $Y$ coordinate |
| **$W_{14}$** | $\mathtt{0x00000000}$ ($L_{64}$ high 32 bits) | $Y[23..26]$ | Upper 32 bits of 64-bit length vs. $Y$ coordinate |
| **$W_{15}$** | $\mathtt{0x00000108}$ ($L_{64}$ low 32 bits = 264) | $Y[27..30]$ | Lower 32 bits of 64-bit length vs. $Y$ coordinate |

Between bit indices 32 and 255 of Block 1 ($W_1 \dots W_7$), **224 consecutive bits of $X$ enter both compression pipelines identically**.

---

## 2. Exact Round 0 Algebra

The SHA-256 working state consists of eight 32-bit registers:
$$\mathbf{S}_t = (a_t, b_t, c_t, d_t, e_t, f_t, g_t, h_t) \in (\mathbb{Z}/2^{32}\mathbb{Z})^8$$

Starting from $\mathbf{S}_0 = \mathbf{IV}$ (the FIPS 180-4 initial hash values) and round constant $K_0 = \mathtt{0x428a2f98}$:
$$T_1 = h_0 + \Sigma_1(e_0) + \mathrm{Ch}(e_0, f_0, g_0) + K_0 + W_0 \pmod{2^{32}}$$
$$T_2 = \Sigma_0(a_0) + \mathrm{Maj}(a_0, b_0, c_0) \pmod{2^{32}}$$

Because $\mathbf{S}_0$ and $K_0$ are fixed constants:
1. $T_2 = \text{const}_2$ is identical for all inputs.
2. $T_1 = W_0 + \text{const}_1 \pmod{2^{32}}$ is strictly an additive offset of $W_0$.

After Round 0 ($t = 1$):
$$a_1 = W_0 + (\text{const}_1 + \text{const}_2) \pmod{2^{32}}, \qquad e_1 = W_0 + (d_0 + \text{const}_1) \pmod{2^{32}}$$
$$b_1 = a_0,\quad c_1 = b_0,\quad d_1 = c_0,\quad f_1 = e_0,\quad g_1 = f_0,\quad h_1 = g_0$$

### Consequence at Round 0
* Six of the eight registers ($b_1, c_1, d_1, f_1, g_1, h_1$) have **zero difference** ($\Delta = 0$).
* Only $a_1$ and $e_1$ differ, both shifted by the exact top-byte modular difference:
  $$\Delta W_0 = W_0^{(u)} - W_0^{(c)} = (\mathtt{0x04} - \text{prefix}) \ll 24 \pmod{2^{32}}$$
* Because $\Delta W_0$ is zero in bits $0 \dots 23$, carries can propagate only upward across bits $24 \dots 31$ (wrapping at bit 31). For Generator $G$ ($k = 1$, $\text{prefix} = \mathtt{0x02}$), this produces **9 differing bits out of 256** (3.5%).

---

## 3. Verified Hamming Distance Trajectory (Generator $G$, Rounds 0–15)

Defining the inter-state Hamming distance after round $t$ as
$$\mathcal{H}_t = \sum_{i=0}^{7} \mathrm{popcount}\!\left(S_{t,i}^{(c)} \oplus S_{t,i}^{(u)}\right),$$
the exact values for `secp256k1` Generator $G$ ($k = 1$) across Block 1 Rounds 0–15 are:

| Round $t$ | Message Word | Input Relation ($P_c$ vs. $P_u$) | $\mathcal{H}_t$ (bits / 256) | Diff % | Diffusion Stage |
| :---: | :---: | :--- | :---: | :---: | :--- |
| **0** | $W_0$ | $\Delta W_0 = \mathtt{0x02000000}$ | **9 / 256** | **3.5%** | Top-byte modular difference in $a_1, e_1$ only; 6 words identical |
| **1** | $W_1$ | Identical ($X[3..6]$) | **27 / 256** | **10.5%** | Shift $a_1 \to b_2, e_1 \to f_2$; first $\Sigma_0/\Sigma_1$ rotations |
| **2** | $W_2$ | Identical ($X[7..10]$) | **59 / 256** | **23.0%** | Differences spread across 4 of 8 registers |
| **3** | $W_3$ | Identical ($X[11..14]$) | **90 / 256** | **35.2%** | Non-linear $\mathrm{Ch}/\mathrm{Maj}$ mixing widens bit divergence |
| **4** | $W_4$ | Identical ($X[15..18]$) | **114 / 256** | **44.5%** | 6 of 8 registers carry diffused differences |
| **5** | $W_5$ | Identical ($X[19..22]$) | **125 / 256** | **48.8%** | **Avalanche equilibrium reached ($\approx 50\%$)** |
| **6** | $W_6$ | Identical ($X[23..26]$) | **123 / 256** | **48.0%** | Fluctuation around $\mathrm{Binomial}(256, 0.5)$ mean (128 ± 8) |
| **7** | $W_7$ | Identical ($X[27..30]$) | **127 / 256** | **49.6%** | Last shared $X$-coordinate word |
| **8** | $W_8$ | Padding vs. $Y[0..2]$ | **122 / 256** | **47.7%** | Second input divergence ($Y$ enters uncompressed pipeline) |
| **9** | $W_9$ | Zero vs. $Y[3..6]$ | **129 / 256** | **50.4%** | Equilibrium maintained |
| **10** | $W_{10}$ | Zero vs. $Y[7..10]$ | **138 / 256** | **53.9%** | Equilibrium maintained |
| **11** | $W_{11}$ | Zero vs. $Y[11..14]$ | **133 / 256** | **52.0%** | Equilibrium maintained |
| **12** | $W_{12}$ | Zero vs. $Y[15..18]$ | **135 / 256** | **52.7%** | Equilibrium maintained |
| **13** | $W_{13}$ | Zero vs. $Y[19..22]$ | **128 / 256** | **50.0%** | Exact 50.0% midpoint |
| **14** | $W_{14}$ | $L_{64}$ high word (`0`) vs. $Y[23..26]$ | **124 / 256** | **48.4%** | Upper 32 bits of 64-bit bit-length in compressed block |
| **15** | $W_{15}$ | $L_{64}$ low word (`0x108`) vs. $Y[27..30]$ | **128 / 256** | **50.0%** | End of direct input words; message schedule $W_{16..63}$ begins |

---

## 4. Pedagogical Takeaway: Why Diffusion Takes ~5 Rounds (and Why SHA-256 Has 64)

1. **Measurable early-round ramp (Rounds 0–4):** Even though $W_1 \dots W_4$ introduce zero additional differences, SHA-256's internal rotations ($\Sigma_0, \Sigma_1$), modular carries, and boolean mixing ($\mathrm{Ch}, \mathrm{Maj}$) expand a single top-byte prefix difference from 9 bits to 114 bits in five rounds.
2. **Full saturation by Round 5:** By Round 5 ($\mathcal{H}_5 = 125$, within $0.4\sigma$ of the $\mu = 128, \sigma = 8$ binomial mean), the compressed and uncompressed internal states are statistically uncorrelated—*before* $W_8$ even introduces the $Y$-coordinate divergence.
3. **Security margin:** SHA-256 executes **59 additional rounds** after Round 5, plus the non-linear message schedule $W_{16..63}$ and Davies–Meyer feed-forward addition, and Bitcoin then applies RIPEMD-160 (80 steps) to the output.

---

## 5. Single-Round Invertibility & Fixed Input Constraints (Security Clarification)

Two structural facts are useful when studying SHA-256 formally (e.g., in SAT/SMT or reduced-round differential analysis), and should be kept strictly separated from full-round preimage claims:

1. **Single-round bijectivity given $W_t$:** Knowing $W_t$ and $\mathbf{S}_{t+1}$, a single SHA-256 step is invertible:
   $$a_t = b_{t+1},\quad b_t = c_{t+1},\quad c_t = d_{t+1},\quad e_t = f_{t+1},\quad f_t = g_{t+1},\quad g_t = h_{t+1}$$
   $$T_2 = \Sigma_0(a_t) + \mathrm{Maj}(a_t, b_t, c_t) \pmod{2^{32}}, \qquad T_1 = a_{t+1} - T_2 \pmod{2^{32}}$$
   $$d_t = e_{t+1} - T_1 \pmod{2^{32}}, \qquad h_t = T_1 - \left(\Sigma_1(e_t) + \mathrm{Ch}(e_t, f_t, g_t) + K_t + W_t\right) \pmod{2^{32}}$$
2. **Fixed padding & length fields in compressed pubkeys:** In $P_c$, 248 bits of the 512-bit block are format constants (`W0[31:24] ∈ {0x02, 0x03}`, `W8[23:0] = 0x800000`, `W9..W13 = 0`, `W14..W15 = L64 = 0x0000000000000108`).
3. **Why this does *not* weaken full SHA-256:** While fixing padding constants reduces the free input bits from 512 to 257 (256 bits of $X$ plus 1 parity bit), the Davies–Meyer feed-forward ($\mathbf{H}_{\text{out}} = \mathbf{IV} + \mathbf{S}_{64}$), the 64-round non-linear diffusion, and the subsequent RIPEMD-160 compression prevent working backward from a P2PKH address to $Q$ or $k$.

---

## 6. Reproducible Verification Script

```python
import struct

K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
]
IV = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]
M = 0xFFFFFFFF
rotr = lambda x, n: ((x >> n) | (x << (32 - n))) & M

def pad(msg: bytes) -> bytes:
    ml = len(msg) * 8
    msg += b"\x80"
    while len(msg) % 64 != 56:
        msg += b"\x00"
    return msg + struct.pack(">Q", ml)

def trace_block0(msg: bytes):
    w = list(struct.unpack(">16I", pad(msg)[:64]))
    for t in range(16, 64):
        s0 = rotr(w[t-15], 7) ^ rotr(w[t-15], 18) ^ (w[t-15] >> 3)
        s1 = rotr(w[t-2], 17) ^ rotr(w[t-2], 19) ^ (w[t-2] >> 10)
        w.append((w[t-16] + s0 + w[t-7] + s1) & M)
    a, b, c, d, e, f, g, h = IV
    out = []
    for t in range(64):
        S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
        ch = (e & f) ^ ((~e & M) & g)
        T1 = (h + S1 + ch + K[t] + w[t]) & M
        S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
        maj = (a & b) ^ (a & c) ^ (b & c)
        T2 = (S0 + maj) & M
        h, g, f, e, d, c, b, a = g, f, e, (d + T1) & M, c, b, a, (T1 + T2) & M
        out.append((a, b, c, d, e, f, g, h))
    return out

gx = bytes.fromhex("79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798")
gy = bytes.fromhex("483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8")
sc, su = trace_block0(b"\x02" + gx), trace_block0(b"\x04" + gx + gy)
for t in range(16):
    hd = sum((sc[t][i] ^ su[t][i]).bit_count() for i in range(8))
    print(f"Round {t:2d}: {hd:3d} / 256 ({100*hd/256:5.1f}%)")
```
