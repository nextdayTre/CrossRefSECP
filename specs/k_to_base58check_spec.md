# K → Base58Check — Mathematical Spec-Sheet

**Authors:** Trevor & Antigravity Collaborative Research Initiative  
**Date:** October 2026  
**Purpose:** The bit-level mathematics of the Bitcoin Core pubkey system, in series, hex stripped down to the operations. Companion to `bitcoin/src/crypto/sha256.cpp` and the core-adjacent headers it cites.

**Provenance:** Every formula, constant, and table in this document was independently re-implemented from raw bitwise operations and checked against reference vectors (see §5). Nothing here is transcribed from memory.

**Convention:** All words are 32-bit. Bit 31 = leftmost (MSB), bit 0 = rightmost (LSB). `¬x` denotes bitwise NOT, `⊞` denotes addition mod 2³².

---

## §0 — The Bit Vocabulary (Shared by SHA-256 and RIPEMD-160)

### Boolean Gates (Applied bit-by-bit, no carry)

| gate | notation | meaning |
|---|---|---|
| AND | `x ∧ y` | out = 1 iff both bits are 1 |
| OR | `x ∨ y` | out = 1 iff either bit is 1 |
| XOR | `x ⊕ y` | out = 1 iff the bits **differ** |
| NOT | `¬x` | flips every bit (`= 2³²−1−x`) |

Truth table per bit position:

```text
a b | a∧b  a∨b  a⊕b
0 0 |  0    0    0
0 1 |  0    1    1
1 0 |  0    1    1
1 1 |  1    1    0
```

### Shifts and Rotations

**SHRⁿ — logical right shift** (zeros enter from the top; low bits are *discarded*):

$$\text{SHR}^n(x) = \lfloor x / 2^n \rfloor$$

**ROTRⁿ — right rotate** (circular; the $n$ bits that fall off the right re-enter on the left):

$$\text{ROTR}^n(x) = ( x \gg n ) \mid ( x \ll (32 − n) )$$

Worked, in pure binary, with `x` having bits 7, 1, 0 set:

```text
x      = 00000000 00000000 00000000 10000011
ROTR⁷  = 00000110 00000000 00000000 00000001
         ^bit7→0   ^bit1→26 (wrapped)     ^bit0→25 (wrapped)
```

Rotation **preserves every bit** — it is a permutation, lossless and reversible.  
A shift **destroys** bits at the tail. This distinction matters: SHA-256's `σ` functions mix one destructive shift with two lossless rotations.

**ROLⁿ — left rotate** (RIPEMD-160's direction):

$$\text{ROL}^n(x) = \text{ROTR}^{32−n}(x)$$

### ADD⊞ — Modular Addition Mod $2^{32}$, and the Carry Chain

Addition is where bit locality dies. Carry recurrence, per bit position $i$:

$$\begin{aligned}
s_i &= a_i \oplus b_i \oplus c_i \\
c_{i+1} &= ( a_i \wedge b_i ) \vee ( c_i \wedge ( a_i \oplus b_i ) )
\end{aligned}$$

A carry is **generated** when both input bits are 1, and **propagated** when one input bit is 1 and a carry arrives. Because $c_{i+1}$ depends on $c_i$, a single set bit in position 0 can ripple all the way to position 31. Every `⊞` in SHA-256 and RIPEMD-160 is this operator. Rotations are local and reversible; `⊞` is where that locality ends.

---

## §1 — SHA-256

### Byte Order — Big-Endian Packing

Four bytes become one word MSB-first:

$$W = b_0 \cdot 2^{24} + b_1 \cdot 2^{16} + b_2 \cdot 2^8 + b_3$$

**The first byte of the message lands in the top 8 bits of `W0`.** This is why a pubkey prefix `02`/`03`/`04` is the leading byte of the very first word.

### Padding

A message $M$ of length $L$ bits becomes:

$$M \parallel 1 \parallel 0^k \parallel L_{64} \qquad \text{where } k = (448 − L − 1) \bmod 512$$

$L_{64}$ is the original bit-length as a 64-bit **big-endian** integer. The result is a whole number of 512-bit blocks.

For a public key the padding is therefore constant:

| input | bytes | bits | zeros added | blocks | length field |
|---|---|---|---|---|---|
| `02/03 ‖ x` | 33 | 264 | 183 | **1** | `0x0000000000000108` |
| `04 ‖ x ‖ y` | 65 | 520 | 439 | **2** | `0x0000000000000208` |

### Initial State

Eight words seeded from constants derived from the fractional parts of the square roots of the first eight primes:

$$h_i = \lfloor \text{frac}(\sqrt{p_i}) \cdot 2^{32} \rfloor \qquad p = 2, 3, 5, 7, 11, 13, 17, 19$$

```text
h0 = 6a09e667   h1 = bb67ae85   h2 = 3c6ef372   h3 = a54ff53a
h4 = 510e527f   h5 = 9b05688c   h6 = 1f83d9ab   h7 = 5be0cd19
```

### Message Schedule — Words 16…63 are Derived

$$\begin{aligned}
\sigma_0(x) &= \text{ROTR}^7(x) \oplus \text{ROTR}^{18}(x) \oplus \text{SHR}^3(x) \\
\sigma_1(x) &= \text{ROTR}^{17}(x) \oplus \text{ROTR}^{19}(x) \oplus \text{SHR}^{10}(x) \\
W_t &= \sigma_1(W_{t−2}) \boxplus W_{t−7} \boxplus \sigma_0(W_{t−15}) \boxplus W_{t−16} \quad \text{for } t = 16\dots 63 \\
W_t &= M_t \quad \text{for } t = 0\dots 15
\end{aligned}$$

### Compression — Mixing Functions and the Round

$$\begin{aligned}
\Sigma_0(x) &= \text{ROTR}^2(x) \oplus \text{ROTR}^{13}(x) \oplus \text{ROTR}^{22}(x) \\
\Sigma_1(x) &= \text{ROTR}^6(x) \oplus \text{ROTR}^{11}(x) \oplus \text{ROTR}^{25}(x) \\
\text{Ch}(x,y,z) &= (x \wedge y) \oplus (\neg x \wedge z) \qquad \text{(MUX: bit x selects y or z)} \\
\text{Maj}(x,y,z) &= (x \wedge y) \oplus (x \wedge z) \oplus (y \wedge z) \qquad \text{(Majority: 1 iff } \ge 2 \text{ of 3 bits are 1)}
\end{aligned}$$

For $t = 0\dots 63$:
$$\begin{aligned}
T_1 &= h \boxplus \Sigma_1(e) \boxplus \text{Ch}(e,f,g) \boxplus K_t \boxplus W_t \\
T_2 &= \Sigma_0(a) \boxplus \text{Maj}(a,b,c) \\
(a, b, c, d, e, f, g, h) &\leftarrow (T_1 \boxplus T_2, \ a, \ b, \ c, \ d \boxplus T_1, \ e, \ f, \ g)
\end{aligned}$$

After 64 rounds: $h_i \leftarrow h_i \boxplus (a\dots h)$, then chain into the next block.

Round constants:
$$K_t = \lfloor \text{frac}(\sqrt[3]{p_t}) \cdot 2^{32} \rfloor \qquad p_t = \text{the first 64 primes}$$

---

## §2 — RIPEMD-160

RIPEMD-160 is SHA's mirror-twin. The differences are the design characteristics:

| property | SHA-256 | RIPEMD-160 |
|---|---|---|
| working words | 8 | **5** (a,b,c,d,e) |
| lines | 1 | **2 parallel** (left + right) |
| steps | 64 | **80** = 5 rounds × 16 |
| endianness | **big** | **little** (words, length, output) |
| schedule | derived `W` | **none** — message words used directly, permuted per step |
| output | 256 bits | 160 bits |

### The Five Round Functions

$$\begin{aligned}
f_1 &= x \oplus y \oplus z && (\text{steps } 0–15) \\
f_2 &= (x \wedge y) \oplus (\neg x \wedge z) && (16–31) \quad = \text{SHA's Ch} \\
f_3 &= (x \vee \neg y) \oplus z && (32–47) \\
f_4 &= (x \wedge z) \oplus (y \wedge \neg z) && (48–63) \\
f_5 &= x \oplus (y \vee \neg z) && (64–79)
\end{aligned}$$

### Constants — Same $\sqrt{p} / \sqrt[3]{p}$ Recipe

$$\begin{aligned}
KL &= [0, \ \lfloor 2^{30}\sqrt{2} \rfloor, \ \lfloor 2^{30}\sqrt{3} \rfloor, \ \lfloor 2^{30}\sqrt{5} \rfloor, \ \lfloor 2^{30}\sqrt{7} \rfloor] \\
   &= [\mathtt{00000000}, \ \mathtt{5A827999}, \ \mathtt{6ED9EBA1}, \ \mathtt{8F1BBCDC}, \ \mathtt{A953FD4E}] \\
KR &= [\lfloor 2^{30}\sqrt[3]{2} \rfloor, \ \lfloor 2^{30}\sqrt[3]{3} \rfloor, \ \lfloor 2^{30}\sqrt[3]{5} \rfloor, \ \lfloor 2^{30}\sqrt[3]{7} \rfloor, \ 0] \\
   &= [\mathtt{50A28BE6}, \ \mathtt{5C4DD124}, \ \mathtt{6D703EF3}, \ \mathtt{7A6D76E9}, \ \mathtt{00000000}]
\end{aligned}$$

### The Step — Left Line

$$T = \text{ROL}^{s_j}( a \boxplus f(j, b, c, d) \boxplus X[r_j] \boxplus KL_{\lfloor j/16 \rfloor} ) \boxplus e$$
$$(a, b, c, d, e) \leftarrow ( e, \ T, \ b, \ \text{ROL}^{10}(c), \ d )$$

### The Step — Right Line

Same shape, but the round functions are walked **in reverse** ($f(79−j)$), with the right-hand tables and constants:

$$T = \text{ROL}^{s'_j}( a' \boxplus f(79−j, b', c', d') \boxplus X[r'_j] \boxplus KR_{\lfloor j/16 \rfloor} ) \boxplus e'$$
$$(a', b', c', d', e') \leftarrow ( e', \ T, \ b', \ \text{ROL}^{10}(c'), \ d' )$$

### Final Combine — The Two Lines Cross-Stitch

$$\begin{aligned}
T  &= h_1 \boxplus c  \boxplus d' \\
h_1 &= h_2 \boxplus d  \boxplus e' \\
h_2 &= h_3 \boxplus e  \boxplus a' \\
h_3 &= h_4 \boxplus a  \boxplus b' \\
h_4 &= h_5 \boxplus b  \boxplus c' \\
h_5 &= T
\end{aligned}$$

### Permutation Tables

```text
r_j (left word order):
 0, 1, 2, 3, 4, 5, 6, 7, 8, 9,10,11,12,13,14,15
 7, 4,13, 1,10, 6,15, 3,12, 0, 9, 5, 2,14,11, 8
 3,10,14, 4, 9,15, 8, 1, 2, 7, 0, 6,13,11, 5,12
 1, 9,11,10, 0, 8,12, 4,13, 3, 7,15,14, 5, 6, 2
 4, 0, 5, 9, 7,12, 2,10,14, 1, 3, 8,11, 6,15,13

r'_j (right word order):
 5,14, 7, 0, 9, 2,11, 4,13, 6,15, 8, 1,10, 3,12
 6,11, 3, 7, 0,13, 5,10,14,15, 8,12, 4, 9, 1, 2
15, 5, 1, 3, 7,14, 6, 9,11, 8,12, 2,10, 0, 4,13
 8, 6, 4, 1, 3,11,15, 0, 5,12, 2,13, 9, 7,10,14
12,15,10, 4, 1, 5, 8, 7, 6, 2,13,14, 0, 3, 9,11
```

---

## §3 — HASH256 Checksum and Base58Check

P2PKH address serialization concludes in two stages: **double-SHA-256 (`HASH256`)** to compute a 4-byte error-detection checksum over the 21-byte payload, followed by **Base58 radix conversion** of the resulting 25-byte unsigned big-endian integer.

```mermaid
flowchart TD
    subgraph Pass1 ["Pass 1: SHA-256(Payload) → D₁"]
        P["Payload P = 0x00 || HASH160<br>(21 Bytes / 168 Bits)"] --> Blk1["Single 64-Byte Block<br>W₀ = 0x00 || P[1..3]<br>W₁..W₄ = HASH160 Body<br>W₅ = P[20] || 0x800000"]
        Blk1 --> Pad1["Zero Padding: W₆..W₁₃ = 0x00000000<br>Length Field L₆₄: W₁₄ = 0, W₁₅ = 0x000000a8 (168 bits)"]
        Pad1 --> D1["Intermediate Digest D₁ (32 Bytes)"]
    end

    subgraph Pass2 ["Pass 2: SHA-256(D₁) → Checksum C"]
        D1 --> Blk2["Single 64-Byte Block<br>W₀..W₇ = D₁<br>W₈ = 0x80000000"]
        Blk2 --> Pad2["Zero Padding: W₉..W₁₃ = 0x00000000<br>Length Field L₆₄: W₁₄ = 0, W₁₅ = 0x00000100 (256 bits)"]
        Pad2 --> Engine["64-Round Compression + Feed-Forward<br>H_final = H₀ ⊞ [a₆₄..h₆₄]"]
        Engine --> Trunc["32-Bit Truncation: C = h₀ = 0x6a09e667 ⊞ a₆₄<br>(Discard h₁..h₇)"]
    end

    Trunc --> Base58["Base58Check: V = P · 2³² + C → divmod 58"]
```

### §3.1 — Two-Pass HASH256 Block Anatomy

The checksum is defined (`class CHash256` in Bitcoin Core's `hash.h`) as:
$$C = \mathrm{SHA256}(\mathrm{SHA256}(P))[0:4], \qquad P = \mathtt{0x00} \parallel \mathrm{HASH160}(Q)$$

Both passes fit cleanly inside a single 64-byte SHA-256 block:

* **Pass 1 (21 bytes / 168 bits):**
  * $W_0 = \mathtt{0x00} \parallel P[1..3]$, $W_1 \dots W_4 = P[4..19]$, $W_5 = P[20] \parallel \mathtt{0x800000}$.
  * $W_6 \dots W_{13} = \mathtt{0x00000000}$ (eight zero-padded words), $W_{14} = \mathtt{0x00000000}$ and $W_{15} = \mathtt{0x000000a8}$ (64-bit length $L_{64} = 168$ bits).
  * In message expansion, the zero words simplify the first two derived words:
    $$W_{16} = \sigma_0(W_1) \boxplus W_0, \qquad W_{17} = \sigma_1(\mathtt{0x000000a8}) \boxplus \sigma_0(W_2) \boxplus W_1$$
* **Pass 2 (32 bytes / 256 bits):**
  * $W_0 \dots W_7 = D_1[0..31]$, $W_8 = \mathtt{0x80000000}$, $W_9 \dots W_{13} = \mathtt{0x00000000}$ (five zero-padded words), $W_{14} = \mathtt{0x00000000}$ and $W_{15} = \mathtt{0x00000100}$ (64-bit length $L_{64} = 256$ bits).
  * First two derived words:
    $$W_{16} = \sigma_0(W_1) \boxplus W_0, \qquad W_{17} = \sigma_1(\mathtt{0x00000100}) \boxplus \sigma_0(W_2) \boxplus W_1$$

### §3.2 — 32-Bit Checksum Truncation & Modular Residue Identities

At the end of Pass 2, the 32-bit checksum is strictly the first output word:
$$C = h_0 = \mathtt{0x6a09e667} \boxplus a_{64} \pmod{2^{32}}$$
where $\mathtt{0x6a09e667} = \lfloor \mathrm{frac}(\sqrt{2}) \cdot 2^{32} \rfloor \equiv 7 \pmod{32}$. Consequently:
$$C \equiv 1 \oplus \mathrm{LSB}(a_{64}) \pmod 2, \qquad C \equiv a_{64} + 7 \pmod{32}$$

*(Note: $\mathtt{0x6a09e667} \equiv 7 \pmod{32}$ is simply a numerical property of $\sqrt{2}$ in FIPS 180-4 and is algebraically independent of `secp256k1`'s curve constant $b = 7$.)*

### §3.3 — Base58Check Radix Conversion & Boundary Arithmetic

The 25-byte buffer is treated as an unsigned big-endian integer $V = P \cdot 2^{32} + C$ and converted to base 58 using repeated `divmod(V, 58)` against:
```text
alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
```
Each leading `0x00` byte in the 25-byte buffer prepends `'1'`.

Two exact radix properties follow directly from $58 = 2 \times 29$ and $58^5 < 2^{32} < 58^6$:

1. **Checksum–Payload Boundary ($58^5 = 656{,}356{,}768 < 2^{32} < 58^6$):**
   * The 32-bit checksum occupies $32 / \log_2(58) \approx 5.4626$ Base58 characters.
   * The trailing 5 digits $c_0, c_1, c_2, c_3, c_4$ depend solely on $V \bmod 58^5$; at digit $c_5$, the checksum quotient $\lfloor C / 58^5 \rfloor \in \{0..6\}$ blends with the payload.
2. **Exact Modulo-32 Checksum Identity:**
   * Since $58^5 = 32 \times 20{,}511{,}149 \equiv 0 \pmod{32}$ and $2^{32} \equiv 0 \pmod{32}$, reducing $V = P \cdot 2^{32} + C$ modulo 32 eliminates $P$ and all Base58 digits above $c_4$:
     $$(c_0 + 26 c_1 + 4 c_2 + 8 c_3 + 16 c_4) \equiv C \equiv a_{64} + 7 \pmod{32}$$
     $$c_0 \equiv C \equiv 1 \oplus \mathrm{LSB}(a_{64}) \pmod 2$$

---

## §4 — Parallel Serialization Pipeline (Compressed vs. Uncompressed)

A single scalar $k \in [1, n-1]$ defines one curve point $Q = k \cdot G = (X, Y)$, which branches into two independent P2PKH address derivations depending on whether $Q$ is serialized in 33-byte compressed form or 65-byte uncompressed form:

| Stage | Compressed P2PKH | Uncompressed P2PKH |
| :--- | :--- | :--- |
| **Serialized Pubkey** | `02/03 ‖ X` (33 bytes) | `04 ‖ X ‖ Y` (65 bytes) |
| **SHA-256 Blocks** | 1 block (`W9–W13` zero-pad, `W14–W15` `L64 = 0x108`) | 2 blocks (Block 2: `W1–W13` zero-pad, `W14–W15` `L64 = 0x208`) |
| **RIPEMD-160** | 1 block (2 parallel 80-step lines) | 1 block (2 parallel 80-step lines) |
| **Payload + HASH256** | `0x00 ‖ HASH160` (21 B) + 4 B checksum | `0x00 ‖ HASH160` (21 B) + 4 B checksum |
| **Base58Check Output** | Independent P2PKH address (26–34 chars) | Independent P2PKH address (26–34 chars) |

---

## §5 — Verified Reference Vectors

### SHA-256 Reference
```text
SHA256("")    = e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
SHA256("abc") = ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
```

### RIPEMD-160 Reference
```text
RIPEMD160("")    = 9c1185a5c5e9fc54612808977ee8f548b2258d31
RIPEMD160("abc") = 8eb208f7e05d987a9b044a8e98c6b087f15a0bfc
```

### The Full Chain, $k = 1$ (Generator $G$)

```text
x = 79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798
y = 483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8

compressed   = 02 ‖ x                          (33 bytes; y is even → 02)
SHA256       = 0f715baf5d4c2ed329785cef29e562f73488c8a2bb9dbc5700b361d54b9b0554
HASH160      = 751e76e8199196d454941c45d1b3a323f1433bd6
P2PKH addr   = 1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH

uncompressed = 04 ‖ x ‖ y                      (65 bytes)
SHA256       = 50929b74c1a04954b78b4b6035e97a5e078a5a0f28ec96d547bfee9ace803ac0
HASH160      = 91b24bf9f5288532960ac687abb035127b1d28a5
P2PKH addr   = 1EHNa6Q4Jz2uvNExL497mE43ikXhwF6kZm
```

### Shared-Prefix Structure (The Visible Anchor)

`W0` differs only in its top byte; `W1`–`W7` are bit-identical; divergence starts at `W8`:

```text
             W0        W1 … W7                   W8
compressed   0279BE66  7EF9DCBB … 5B16F817      98800000   ← x ends, 0x80 padding delimiter begins
uncompressed 0479BE66  7EF9DCBB … 5B16F817      98483ADA   ← x ends, y begins
             ↑only     ◄──── IDENTICAL ────►      ↑diverge
             byte 0
```

---

## §6 — Bitcoin Core Symbol Map

Verified against upstream Bitcoin Core source (`bitcoin/src/`).

| step | Core symbol | location |
|---|---|---|
| SHA-256 | `class CSHA256` — `Write()`, `Finalize()` | `crypto/sha256.h:13,24,25` |
| double SHA-256 | `class CHash256` | `hash.h` |
| SHA256 → RIPEMD160 | `class CHash160` | `hash.h` |
| pubkey type | `class CPubKey` — `IsCompressed()`, `GetID()` | `pubkey.h`, `key.h` |
| Base58Check | `EncodeBase58Check` | `base58.h` |
