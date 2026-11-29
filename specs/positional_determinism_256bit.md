# Positional Determinism in the 256-Bit Register

**Reference sheet and visual specifications — 256-bit native.**

Scope: the arithmetic of a 256-bit register as positional notation in base 2, base 16, and base 256; the uniqueness and parity theorems that follow from it; the complement symmetry; and the exact law governing the magnitude of a change. All numeric claims in this document were produced with exact integer arithmetic and are reproducible via the commands in §7.

Audience note: §2, §3, §6 are written for readers comfortable with notation. §5 is written to be drawable and needs no notation. The distinction between *value space* and *decimal rendering* (§2, L5) is the load-bearing idea of the whole document.

---

## §1 Notation and register map

| Quantity | Count | Index |
|---|---|---|
| Bits | 256 | *i* = 0…255 |
| Nibbles (hex digits) | 64 | *k* = 0…63 |
| Bytes (octets) | 32 | *j* = 0…31 |

**Canonical display:** big-endian, MSB first, four rows of eight bytes. This is the convention used throughout, and in the interactive 256-bit register toggleboard.

```
row   0  (bits 255..192)  bytes 0..7
row  64  (bits 191..128)  bytes 8..15
row 128  (bits 127.. 64)  bytes 16..23
row 192  (bits  63..  0)  bytes 24..31
```

**Index conversions.** Every claim below depends on these.

- Nibble *k* covers bits 4*k* … 4*k*+3
- Byte *j* covers bits 8*j* … 8*j*+7
- Display byte index = 31 − ⌊*k*/2⌋
- Hex digit position *k* is counted **from the right**; *k* = 0 is the final digit.

---

## §2 The five laws

### L1 — Place value (one law, three radices)

$$V=\sum_{i=0}^{255}b_i\,2^{i}=\sum_{k=0}^{63}\mathrm{nib}_k\,16^{k}=\sum_{j=0}^{31}\mathrm{byte}_j\,256^{j}$$

Hex is not a second arithmetic. It is the nibble radix of the same number. The identity that ties them together:

$$16^{k}=2^{4k},\qquad 256^{j}=2^{8j}$$

**Consequence:** "the `8` in the leading (MSB) nibble" and "2^255" are the same token under two radices, because 8 · 16^63 = 2^3 · 2^252 = 2^255.

### L2 — No collision (superincreasing)

$$2^{k}=\sum_{i<k}2^{i}+1\quad\Longrightarrow\quad 2^{k}>\sum_{i<k}2^{i}$$

Doubling is the *tightest possible* rule preserving uniqueness. Consequently all 2^256 bit patterns map to distinct values, and the image is exactly the interval [0, 2^256 − 1] — no collisions, no gaps. This is the formal content of "determinism."

### L3 — Parity

$$V \bmod 2 = b_0$$

Exactly **2^255 states are even and 2^255 are odd**. Proof: the involution *V* ↦ *V* ⊕ 1 pairs every even value with a unique odd value and is its own inverse. Equal cardinality follows; no counting is required.

Generalization: *V* mod 2^m is determined entirely by bits 0…*m*−1. Only bit 0 affects parity; bits 255…1 contribute nothing.

### L4 — Complement reflection

$$V+\lnot V=2^{256}-1,\qquad \lnot V=(2^{256}-1)-V,\qquad -V=\lnot V+1$$

Bitwise complement is a mirror about the midpoint (2^256 − 1)/2. The sum is constant for every state. Popcount is the dual coordinate under this symmetry:

$$\mathrm{popcount}(\lnot V)=256-\mathrm{popcount}(V)$$

Because the midpoint falls at a half-integer, two's complement is asymmetric by exactly one state: the signed range is −2^255 … 2^255 − 1.

### L5 — Change law and dispersion bound

For an edit changing hex digit at position *k* by Δ*d*:

$$\Delta V=\sum_{k}\Delta d_k\cdot 16^{k}$$

The magnitude is fixed by **edited position and digit delta only**. It is independent of every other nibble.

The number of decimal digits the change occupies:

$$\mathrm{digits}(\Delta V)=\left\lfloor \log_{10}(16)\cdot k+\log_{10}\Delta d\right\rfloor+1,\qquad \log_{10}16=1.20412$$

For a single bit flip at position *p*:

$$\mathrm{digits}(\Delta V)=\left\lfloor 0.30103\,p\right\rfloor+1$$

### Corollary — the impossibility result

> **Popcount is position-blind.** Bit 0 and bit 255 each contribute exactly 1 to popcount, though their values differ by 2^255. Therefore no function of popcount alone can determine a change in magnitude.

Demonstrated concretely in §6, Demo B: two edits with identical Δpop differing by 384×.

### Two spaces (the consequence of L5)

| | Value space | Decimal rendering |
|---|---|---|
| Operation | weighted sum | base conversion with carries |
| Context dependence | **none** — bits independent | **full** — carries couple digits |
| Determinism | exact, closed form | depends on the whole number |
| Transparency | one digit = one nibble | local change smears |

Δ*V* is context-free. The appearance of interdependence between nibbles belongs entirely to the base-10 rendering, where carry propagation couples digits. This is why hexadecimal is the transparent readout and decimal is a lossy, coupled projection.

---

## §3 Verified study set

| State | Edit relative to base | Decimal | digits | popcount |
|---|---|---|---|---|
| **S0** | bit 255 only | 57896044618658097711785492504343953926634992332820282019728792003956564819968 | 77 | 1 |
| **S1** | bit 255 + bit 0 | 57896044618658097711785492504343953926634992332820282019728792003956564819969 | 77 | 2 |
| **S2** | base `0x0F37` | 16728897617920 | 14 | 9 |
| **S3** | `3`→`1` at *k* = 9 | 16591458664448 | 14 | 8 |
| **S4** | `F`→`6` at *k* = 10 | 6833292967936 | 13 | 7 |
| **S5** | `7`→`1` at *k* = 8 | 16703127814144 | 14 | 7 |

Full 64-hex-digit forms (copy-paste exact):

```text
S0  0x8000000000000000000000000000000000000000000000000000000000000000
S1  0x8000000000000000000000000000000000000000000000000000000000000001
S2  0x00000000000000000000000000000000000000000000000000000F3700000000
S3  0x00000000000000000000000000000000000000000000000000000F1700000000
S4  0x0000000000000000000000000000000000000000000000000000063700000000
S5  0x00000000000000000000000000000000000000000000000000000F3100000000
```

Reference constants:

```text
2^256 - 1 = 115792089237316195423570985008687907853269984665640564039457584007913129639935
2^255     =  57896044618658097711785492504343953926634992332820282019728792003956564819968
```

Note: several environments (including PowerShell's `BigInteger` hex parser) will display S0 and S1 as *negative*, because a 64-digit hex literal with the top bit set is read as two's complement. That behaviour is itself an instance of L4.

---

## §4 Worked single-bit dispersion pair ($2^{73}$)

Two recorded 256-bit register states converted from decimal back to 256-bit hexadecimal. The difference is **exactly 2^73**.

```text
S6  0x00000000000000000EAA00000000000000000000000000000000000019090230
S7  0x00000000000000000EAA00000000000000000000000002000000000019090230
                                                      ^^ bit 73
```

Decimal forms:

```text
S6  359561766275659173392327171245141292206546666542747681328
S7  359561766275659173392327171245141301651279632282038108720
```

Byte decomposition, four rows of eight bytes:

| | Row 0 (255..192) | Row 64 (191..128) | Row 128 (127..64) | Row 192 (63..0) |
|---|---|---|---|---|
| **S6** | `00 00 00 00 00 00 00 00` | `0E AA 00 00 00 00 00 00` | `00 00 00 00 00 00 00 00` | `00 00 00 00 19 09 02 30` |
| **S7** | `00 00 00 00 00 00 00 00` | `0E AA 00 00 00 00 00 00` | `00 00 00 00 00 00 02 00` | `00 00 00 00 19 09 02 30` |

Bit-level audit:

```text
S6 bits set = 4,5,9,16,19,24,27,28,177,179,181,183,185,186,187
S7 bits set = 4,5,9,16,19,24,27,28,73,177,179,181,183,185,186,187
difference  = {73}
```

Verification of the dispersion bound:

$$\Delta V=2^{73}=9\,444\,732\,965\,739\,290\,427\,392\quad(22\text{ digits})$$
$$\left\lfloor 0.30103\times 73\right\rfloor+1=21+1=22\quad\checkmark$$

Δpop = +1, Δ*V* = 2^73 → 22 digits of decimal movement from a single bit. That contrast is the pedagogical payload.

---

## §5 Visual specifications

### V1 — The weight ladder (position, not magnitude)

Anchor identity: **16^*k* = 2^(4*k*)**. Sixteen bit-steps equal one nibble-step. Draw as a staircase with 16:1 treads.

```
bit p      2^p                     hex digit k     nibble weight 16^k
 255   5.789e76  ──┐
 254   2.895e76    │  nibble 63      16^63  = 2^252 ≈ 7.237e75
 253   1.447e76    │
 252   7.237e75  ──┘
  ...       ...                      ...
  47   1.407e14  ──┐
  44   1.759e13    │  nibble 11      16^11  = 17,592,186,044,416
  40   1.100e12    │  nibble 10      16^10  =  1,099,511,627,776
  36   6.872e10    │  nibble  9      16^9   =     68,719,476,736
  32   4.295e9     │  nibble  8      16^8   =      4,294,967,296
   0   1         ──┘  nibble  0      16^0   =                  1
```

### V2 — Register grid header (canonical display, annotated)

```
        byte  0   1   2   3   4   5   6   7
row   0 |#### #### #### #### #### #### #### ####|  bits 255..192
        |   8   9  10  11  12  13  14  15
row  64 |#### #### #### #### #### #### #### ####|  bits 191..128
        |  16  17  18  19  20  21  22  23
row 128 |#### #### #### #### #### #### #### ####|  bits 127..64
        |  24  25  26  27  28  29  30  31
row 192 |#### #### #### #### #### #### #### ####|  bits  63..0
```

### V3 — Change-impact map (headline visual)

All three nibble edits live in **two adjacent bytes** — row 192, columns 2 and 3 — yet their impacts span **384×**.

```
row 192:  00   00  | 0F | 37 |  00   00   00   00
                   col 2   col 3
                  ┌─────┴─────┬─────┴─────┐
    F → 6  ───────┤ low  nib  │ bits 40-43 │ k=10 │ Δd=9 │ 9×16^10 = 9,895,604,649,984
    3 → 1  ───────┼───── high nib ────────┤ k= 9 │ Δd=2 │ 2×16^9  =   137,438,953,472
    7 → 1  ───────┼───── low  nib ────────┤ k= 8 │ Δd=6 │ 6×16^8  =    25,769,803,776
                  └───────────────────────┘
```

> **Caption.** Three edits, twelve contiguous bits, one neighbourhood — and impacts differing by 384×. Position decides; neighbourhood does not.

Anatomy of the affected region:

| *k* | 16^*k* | Δ*d* | Δ*V* |
|---|---|---|---|
| 10 | 1,099,511,627,776 | 9 | **9,895,604,649,984** |
| 9 | 68,719,476,736 | 2 | **137,438,953,472** |
| 8 | 4,294,967,296 | 6 | **25,769,803,776** |

### V4 — Complement mirror

```
0 ──────────────────── M ──────────────────── 2^256 − 1
                       │
       V ──────────────┼────────────── ¬V       V + ¬V = 2^256 − 1
                       │                       (constant for every V)
        −V = ¬V + 1     ↑  shift the mirror by one unit
```

M = (2^256 − 1)/2 = (2^255 − 1) + 0.5. The midpoint falls between two integers, which is exactly why two's complement is asymmetric by one state.

### V5 — Parity pairing (scale-free; valid at n = 256)

```
(0,1) (2,3) (4,5) (6,7) … (2^256−2, 2^256−1)
  ↑     ↑     ↑     ↑              ↑
even  odd   even  odd      …    even  odd

2^255 pairs  ⇒  2^255 even states, 2^255 odd states
```

The involution is *V* ↦ *V* ⊕ 1. It is its own inverse and never leaves the space. This is the entire proof of L3 — no counting required.

### V6 — The no-overflow staircase (no-notation version)

```
|<-- 1/2 -->|
|<---- 1/4 ---->|
|<------ 1/8 ------>|
|<-------- 1/16 -------->|
|<----------- 1/32 ------------>|      ← always one unit short
```

Σ_{i<k} 2^i = 2^k − 1. The leftover corner never closes. This is the same fact as ½ + ¼ + ⅛ + … < 1, and it is why no bit can ever carry into the next position.

---

## §6 Worked verification

### Demo A — 72×, single digit, one place apart

| | *k* | Δ*d* | Δ*V* | digits predicted | observed |
|---|---|---|---|---|---|
| `3`→`1` | 9 | 2 | 137,438,953,472 | ⌊11.14⌋+1 = 12 | 12 ✓ |
| `F`→`6` | 10 | 9 | 9,895,604,649,984 | ⌊12.99⌋+1 = 13 | 13 ✓ |

Ratio: (9/2) × 16 = **72**. The entire difference is one place to the left (16×) and a larger digit delta (9/2).

### Demo B — 384× at identical popcount

| | *k* | Δ*d* | Δ*V* | Δpop |
|---|---|---|---|---|
| `F`→`6` | 10 | 9 | 9,895,604,649,984 | **−2** |
| `7`→`1` | 8 | 6 | 25,769,803,776 | **−2** |

**Same popcount change. 384× different value impact.** (16^10 / 16^8 × 9/6 = 256 × 1.5.)

This row is the refutation of any popcount-based dispersion theory, and it states without arithmetic: *both edits remove exactly two set bits; one is worth 384 times the other.*

---

## §7 Verify-it-yourself appendix

Python (arbitrary precision, so a 256-bit register is simply an int):

```python
MASK = (1 << 256) - 1
hx  = lambda v: "0x%064X" % (v & MASK)
nib = lambda v, k: (v >> (4*k)) & 0xF

S2, S3, S4, S5 = 0x0F3700000000, 0x0F1700000000, 0x063700000000, 0x0F3100000000

for name, v in [("S0", 1 << 255), ("S1", (1 << 255) | 1),
                ("S2", S2), ("S3", S3), ("S4", S4), ("S5", S5)]:
    print(name, hx(v), v, bin(v).count("1"))

print("A:", S2 - S3, len(str(S2 - S3)), (S2 - S3) == 2 * 16**9)
print("B:", S2 - S4, len(str(S2 - S4)), (S2 - S4) == 9 * 16**10)
print("C:", S2 - S5, len(str(S2 - S5)), (S2 - S5) == 6 * 16**8)
print("ratio B/A:", (S2 - S4) // (S2 - S3))      # 72
print("ratio B/C:", (S2 - S4) // (S2 - S5))      # 384

# screenshot pair
S6 = 359561766275659173392327171245141292206546666542747681328
S7 = 359561766275659173392327171245141301651279632282038108720
print(hx(S6)); print(hx(S7))
print("diff == 2^73:", S7 - S6 == 2**73)         # True

# laws
print("V + ~V == 2^256-1:", (S2 + (~S2 & MASK)) == MASK)
print("parity split:", sum(1 for v in range(1 << 20) if v % 2 == 0) == 1 << 19)
print("digit bound p=73:", len(str(2**73)) == (int(0.30103 * 73) + 1))
```

PowerShell equivalent:

```powershell
function PV([string]$h) { [System.Numerics.BigInteger]::Parse($h, 'HexNumber') }
$a = PV '0F3700000000'
"$($a - (PV '0F1700000000')) `n$($a - (PV '063700000000')) `n$($a - (PV '0F3100000000'))"
```

Excel / hand check of the three deltas:

```text
2 × 68,719,476,736        = 137,438,953,472
9 × 1,099,511,627,776     = 9,895,604,649,984
6 × 4,294,967,296         =    25,769,803,776
```

---

## §8 Slide captions (drop-in)

1. **Radix is presentation.** *One number, three representations — base 2, 16, 256. The register's determinism is invariant under the choice.*
2. **Uniqueness.** *Each place is worth more than all places below it combined. Hence no collisions, no gaps — 2^256 states, 2^256 values.*
3. **Parity.** *Bit 0 decides even/odd. Bits 255…1 cannot touch it. The smallest place governs a global property.*
4. **Parity split.** *Exactly half the states are even. Proof: flipping bit 0 is a perfect pairing.*
5. **Polarity, defined.** *Complement is reflection about the midpoint: V + ¬V = 2^256 − 1, constant.*
6. **Change law.** *ΔV = Σ Δd_k · 16^k. Position and digit delta. Nothing else.*
7. **The impossibility.** *Popcount is position-blind; it cannot determine magnitude. Counterexample: identical Δpop, 384× different ΔV.*
8. **Two spaces.** *The register is additive and context-free. Decimal is a coupled projection — carries manufacture the interdependence. Hex is the transparent readout.*
9. **Constraint.** *The register admits all 2^256 states. Encodings — BCD, MIDI, UTF-8 — are subgraphs imposed above it. The board never moves; only the edge set does.*

---

## §9 Quick Reference Summary

- Digit position *k* has weight $16^k = 2^{4k}$.
- $\Delta\mathrm{pop}$ is orthogonal to magnitude; $\Delta V = \sum \Delta d_k \cdot 16^k$.
- $\Delta V$ is context-free in value space; decimal *rendering* couples digits via carries.
- An encoding layer (BCD, UTF-8, MIDI) constrains valid states; the raw register does not.
- Total states = $2^{256}$; states with exact Hamming weight *k* = $\binom{256}{k}$.

---

## Appendix — teaching notes

**The two claims that defend themselves.**

- *Both edits remove exactly two set bits; one is worth 384 times the other.* Requires no arithmetic to state, and cannot be refuted.
- *Bit 0 and bit 255 each contribute 1 to popcount, though their values differ by 2^255.* A one-sentence impossibility argument.


**Exact musical correspondences that do hold.**

- One octave = ×2 = `v << 1`. Transposing *n* octaves = `v << n`.
- A semitone is 2^(1/12); MIDI note *n* → 440 · 2^((n−69)/12). Interval size *is* the exponent.
- Pitch class = note mod 12: a residue class, structurally identical to *V* mod 16 yielding the final hex digit.
- Guitar fret spacing shrinks by a constant ratio — a physical object exhibiting the ratio structure.

**Provenance.** Every numeric value in this document was computed with exact integer arithmetic and round-trips through the commands in §7. The pair in §4 was reconstructed from recorded decimal register states; the recovered hexadecimal reproduces the original bit layout byte-for-byte, and the difference is exactly 2^73.
