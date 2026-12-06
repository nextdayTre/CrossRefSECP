# K<sub>WIF</sub> → Base58Check — Mathematical Spec-Sheet

**Purpose:** the byte-and-radix mathematics of Bitcoin's **Wallet Import Format**, in
series, with the same Base58Check skin as an address but an entirely different payload
inside it. Companion to `k_to_base58check_spec.md` — that sheet ends at `EncodeBase58Check`; this
sheet starts there.

**Provenance:** every formula, constant, and string in this document was
independently re-computed from raw integer arithmetic and cross-checked against
upstream Bitcoin Core (`bitcoin/src/base58.cpp`, `bitcoin/src/key_io.cpp`, and
`bitcoin/src/kernel/chainparams.cpp`). No value is transcribed from memory.

**Convention:** `‖` = concatenation. `2^n` = left-shift by *n* bits. Byte offsets are
counted from the **most significant** byte. `SHA256d(x) = SHA256(SHA256(x))`.
`[a:b]` = byte slice, half-open.

---

## §0 — WIF is not an address, and the difference is the payload

Both strings are `Base58Check(payload)`. The functions are byte-identical. What differs
is what you hand the function:

| | address (P2PKH) | **WIF** |
|---|---|---|
| payload | `0x00 ‖ HASH160(Q)` | `0x80 ‖ k` (+`0x01`) |
| what the payload *is* | a **commitment** to a pubkey | the **secret scalar itself** |
| payload length | always 21 (fixed by format) | 33 or 34 (fixed per shape) |
| input entropy | 160 bits (hash) | 256 bits (key) |
| string length | **varies** 26–34 | **constant** 51 or 52 |
| can start with `'1'`? | yes (leading `0x00` → `'1'`) | **no** (leading byte is `0x80`) |
| diffusion | total — the hash avalanches | **none** — pure radix conversion |

That last row is the structural headline. An address is radix-encoded *hash output*, so a
1-bit change to the pubkey randomizes the whole string. A WIF is radix-encoded *raw key*,
so a change to the low bits of `k` changes only the **tail** of the string. WIF has zero
avalanche. This is why the 4-byte checksum exists: for an address the hash already
provides error detection as a side effect; for a WIF the checksum is the *only* integrity
mechanism that exists.

---

## §1 — Payload anatomy

Four canonical shapes. Nothing else is a WIF.

| network | compression | payload | len | +cksum | final len | first char |
|---|---|---|---|---|---|---|
| mainnet | uncompressed | `80 ‖ k` | 33 | 37 | **51** | `5` (always) |
| mainnet | **compressed** | `80 ‖ k ‖ 01` | 34 | 38 | **52** | `K` or `L` |
| testnet¹ | uncompressed | `EF ‖ k` | 33 | 37 | **51** | `9` (always) |
| testnet¹ | **compressed** | `EF ‖ k ‖ 01` | 34 | 38 | **52** | `c` (always) |

¹ testnet, signet, and regtest all share `0xEF`.

### Byte-level layout, compressed (the 38-byte case)

```
byte  0        1 … 32                33      34 … 37
      ┌──┐  ┌─────────────────┐   ┌──┐   ┌──────────┐
      │80│  │  k  (32 bytes)  │   │01│   │ checksum │
      └──┘  └─────────────────┘   └──┘   └──────────┘
      ver ─────── secret ───────  flag ─── SHA256d ──
      │                            │
      │                            └─ "the pubkey this key produces is compressed"
      └─ "this key belongs to mainnet"
```

### The version bytes come from `CChainParams`

`kernel/chainparams.cpp:178` (main) and `:292` (test):

```cpp
base58Prefixes[SECRET_KEY] = std::vector<unsigned char>(1,128);   // mainnet  → 0x80
base58Prefixes[SECRET_KEY] = std::vector<unsigned char>(1,239);   // testnet  → 0xEF
```

These are *vectors*, not scalars — altcoins use multi-byte version prefixes and therefore
have WIFs of other lengths. Nothing in the Base58Check layer knows how long a version
field should be; that is a chain-parameter decision.

---

## §2 — The checksum

Identical machinery to the address, applied to a different input:

```
checksum = SHA256d(payload)[0:4]
data     = payload ‖ checksum
```

Worked, for `k = 1` (`0x00…0001`):

| shape | payload (hex) | `SHA256d(payload)` | `[0:4]` |
|---|---|---|---|
| uncompressed | `80` `00`×31 `01` | `a85aa87e9879f34d…` | **`a85aa87e`** |
| compressed | `80` `00`×31 `01` `01` | `4671fc3f80de85b5…` | **`4671fc3f`** |

Note that the two payloads differ by a single trailing byte and the checksums are
completely different — the hash *does* avalanche, even though the radix conversion around
it does not. The checksum is the only diffusing element in the entire WIF pipeline.

**Single vs double.** Using one SHA-256 is wrong, and wrong in a way that still produces
a plausible-looking string:

```
single SHA256(payload)[0:4]  = 96c3d2aa   ← produces a valid-looking but WRONG WIF
double SHA256(payload)[0:4]  = 4671fc3f   ← correct
```

**What the checksum does *not* do.** It is 32 bits of transmission-integrity check. It
says nothing about whether `k` is a valid secp256k1 scalar. `k = 0` and `k ≥ N` both
produce checksum-valid WIFs. Key validity is a *separate, later* gate (§4).

---

## §3 — Base58 radix conversion, and the numeric anchor

The alphabet, unchanged:

```
123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz
```

58 characters, excluding `0`, `O`, `I`, `l`. Encoding is `divmod` by 58, prepending each
remainder, then prepending one `'1'` per leading `0x00` byte of the input.

**WIF can never start with `'1'`** — structurally, before base58 even runs: the leading
byte is `0x80` or `0xEF`, never `0x00`, so there are no leading zero bytes to convert.

### The integer, spelled out

Because the version byte is fixed, `n` occupies a narrow band of the number line. That
band is what pins the first character.

**Uncompressed** — 37 bytes total, 32 bits below the key are checksum:

```
n = 0x80 · 2²⁸⁸  +  k · 2³²  +  checksum
```

**Compressed** — 38 bytes total, 40 bits below the key are flag + checksum:

```
n = 0x80 · 2²⁹⁶  +  k · 2⁴⁰  +  1 · 2³²  +  checksum
```

### Length is provable, not observed

| shape | `n` range | vs `58⁵⁰` | vs `58⁵¹` | vs `58⁵²` | digits |
|---|---|---|---|---|---|
| uncompressed | `6.36574e88` … `6.41547e88` | above | below | — | **51 always** |
| compressed | `1.62963e91` … `1.64236e91` | — | above | below | **52 always** |

with

```
58⁵⁰ = 1.4838830640714295e88
58⁵¹ = 8.606521771614291e89
58⁵² = 4.991782627536289e91
```

Neither range crosses a power of 58. **WIF length is constant** — a fact no address
enjoys, because an address's 160-bit hash spans the whole interval and therefore varies
between 26 and 34 characters.

### First-character theorem

The first character is `⌊n / 58^(len−1)⌋` indexed into the alphabet.

| shape | `n / 58^(len−1)` range | digit | char | verdict |
|---|---|---|---|---|
| main uncompressed | `4.28992` … `4.32343` | 4 | `5` | **always `5`** |
| main compressed | `18.93481` … `19.08274` | 18 or 19 | `K`/`L` | **`K` or `L`** |
| test uncompressed | `8.01008` … `8.04360` | 8 | `9` | **always `9`** |
| test compressed | `35.35485` … `35.50277` | 35 | `c` | **always `c`** |

So the first character alone is a complete decode of **network × compression × length**.
That is the practical reading of a WIF at a glance:

```
5…  →  mainnet,  uncompressed, 51 chars
K…  →  mainnet,  compressed,   52 chars
L…  →  mainnet,  compressed,   52 chars
9…  →  testnet,  uncompressed, 51 chars
c…  →  testnet,  compressed,   52 chars
```

### The K/L Crossover Boundary

Compressed mainnet is the only shape whose leading digit can move, because its band
straddles `19 · 58⁵¹ = 1.6352391366067153e91`. Keys below that boundary render as `K…`;
keys at or above it render as `L…`. The split point, found exactly:

```
k* = 0x70cfa0d40309798a5bd144a396478b5b5ae3305b7413601b18767666bdb2f800
```

| k | WIF |
|---|---|
| `k* − 1` | `KzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzWK7YY3s` |
| `k*` | `L111111111111111111111111111111111111111111111CbeH6a` |
| `k* + 1` | `L11111111111111111111111111111111111111111111W4EWiAv` |

The band measured against a power of 58:

```
L fraction = (hi − 19·58⁵¹) / (hi − lo) = 0.5593318445580399
```

So **~55.93 % of compressed mainnet keys are `L…` and ~44.07 % are `K…`** — the same
kind of radix-boundary crossover documented for addresses at the 5.46-character mark, just
with one movable digit instead of a floating length.

### No diffusion, illustrated

Two keys differing only in their last two bytes:

```
k = 0x00×31 … 0001        →  5HpHagT65TZzG1PH3CSu63k8DbpvD8s5ip4nEB3kEsreAnchuDf
k = 0x00×30 0101          →  5HpHagT65TZzG1PH3CSu63k8DbpvD8s5ip4nEB3kEsrefhvB5QZ
                             └─────────── 44 identical characters ───────────┘
```

44 characters of shared prefix. A key with **two leading `0x00` bytes** is still a
perfectly normal `5…` WIF — the `0x80` version byte absorbs the leading zeros, so the
32-byte key length is preserved by construction rather than by `'1'` padding. (This is the
opposite of the address case, where a leading `0x00` version byte *must* be re-injected on
decode because the radix conversion destroys it. In WIF, no such re-injection is ever
needed, and any implementation that prepends `'1'`s is buggy.)

### §3.1 — The CRT Orthogonal Decomposition: Modulo 2 and Modulo 29

Because $58 = 2 \times 29$, the ring $\mathbb{Z}_{58}$ decomposes via CRT into two independent channels:
$$\mathbb{Z}_{58} \cong \mathbb{Z}_2 \times \mathbb{Z}_{29}$$

Evaluating the serialized WIF integer $V$ across both channels:

#### Channel 2 (Parity Lock):
Because $2^{288} \equiv 2^{296} \equiv 2^{40} \equiv 2^{32} \equiv 0 \pmod 2$:
$$V \equiv C \pmod 2 \implies \mathbf{c_0 \equiv C \equiv 1 \oplus \text{LSB}(a_{64}) \pmod 2}$$
The parity of the lowest character $c_0$ of both compressed and uncompressed WIF strings is **100% identical to the parity of the Checksum $C$**, with zero dependence on the secret scalar $k$!

#### Channel 29 (Scalar Coupler):
By Fermat's Little Theorem, $2^{28} \equiv 1 \pmod{29}$.  
Evaluating the WIF components modulo 29 ($2^{32} \equiv 16$, $2^{40} \equiv 7$, $\mathtt{0x80} = 128 \equiv 12$):
- **Uncompressed WIF ($V = \mathtt{0x80} \cdot 2^{288} + k \cdot 2^{32} + C$):**
  $$\mathtt{0x80} \cdot 2^{288} \equiv 12 \times 24 = 288 \equiv -2 \pmod{29}$$
  $$c_0 \equiv \mathbf{16 k + C - 2 \pmod{29}} \iff \mathbf{k \equiv 20 \cdot (c_0 - C + 2) \pmod{29}}$$
- **Compressed WIF ($V = \mathtt{0x80} \cdot 2^{296} + k \cdot 2^{40} + 1 \cdot 2^{32} + C$):**
  $$\mathtt{0x80} \cdot 2^{296} + 1 \cdot 2^{32} \equiv (12 \times 25) + 16 = 316 \equiv -3 \pmod{29}$$
  $$c_0 \equiv \mathbf{7 k + C - 3 \pmod{29}} \iff \mathbf{k \equiv 25 \cdot (c_0 - C + 3) \pmod{29}}$$


---

### §3.2 — Modulo-32 Checksum Identity ($V \equiv C \pmod{32}$)

Because $58^5 = 32 \times 20,511,149 \equiv 0 \pmod{32}$ and all powers of 2 above the checksum in $V$ are multiples of $32$:
$$V \equiv C \pmod{32}$$
Substituting Satoshi's Checksum operator $C = h_0 = \mathtt{0x6a09e667} \boxplus a_{64}$ where $\mathtt{0x6a09e667} \equiv 7 \pmod{32}$:

$$\mathbf{(c_0 + 26 c_1 + 4 c_2 + 8 c_3 + 16 c_4) \equiv C \equiv (a_{64} + 7) \pmod{32}}$$

This holds identically for both compressed (52-char) and uncompressed (51-char) WIF formats. The lowest 5 Base58 digits are universally anchored to the internal state register $a_{64}$ of Satoshi's HASH256 engine!

---

## §4 — Decoding: the four gates

`key_io.cpp:214`:

```cpp
CKey DecodeSecret(const std::string& str)
{
    CKey key;
    std::vector<unsigned char> data;
    if (DecodeBase58Check(str, data, 34)) {                       // gate 1
        const std::vector<unsigned char>& privkey_prefix =
            Params().Base58Prefix(CChainParams::SECRET_KEY);
        if ((data.size() == 32 + privkey_prefix.size() ||          // gate 2
             (data.size() == 33 + privkey_prefix.size() && data.back() == 1)) &&
            std::equal(privkey_prefix.begin(), privkey_prefix.end(), data.begin())) {  // gate 3
            bool compressed = data.size() == 33 + privkey_prefix.size();
            key.Set(data.begin() + privkey_prefix.size(),
                    data.begin() + privkey_prefix.size() + 32, compressed);           // gate 4
        }
    }
    …
    return key;   // invalid/empty CKey on ANY failure — silent, no exception
}
```

| gate | test | rejects |
|---|---|---|
| 1a | every char ∈ alphabet | `0`, `O`, `I`, `l`, punctuation, NUL |
| 1b | decoded length ≤ `34 + 4` | oversized payloads (this is how an `xprv` is refused here) |
| 1c | `SHA256d(data[:-4])[:4] == data[-4:]` | any single-char typo (~`1 − 2⁻³²` of them) |
| 2 | `len == 33`, or `len == 34 ∧ last == 0x01` | 32-byte and 35-byte payloads; a `0x02`/`0x03` flag |
| 3 | leading bytes equal the chain's `SECRET_KEY` prefix | testnet WIF on a mainnet node, and vice versa |
| 4 | `key.Set(...)` → `1 ≤ k < N` | `k = 0`, `k ≥ N` |

Two properties of gate 1 worth naming:

- **`max_ret_len = 34` is the format's maximum payload size**, passed by the call site.
  The same `DecodeBase58Check` is called with `78` for `xprv`/`xpub` and `34` here. The
  length limit is not a field in the format — it is an argument at the boundary.
- **Trailing whitespace is tolerated**, leading and interior whitespace is not
  (`base58.cpp:58,75–78`): the loop stops at `IsSpace`, then trailing spaces are skipped
  and a non-NUL byte after them fails. So a pasted-with-newline WIF imports; one with a
  leading space does not.

Failure is **silent**: `DecodeSecret` returns a default-constructed `CKey`, whose
`IsValid()` is false. Every caller must test that. There is no error string, no exception,
no distinction between "bad checksum" and "wrong network".

---

## §5 — The `0x01` flag: one byte, two addresses

Inside the format there is **no ambiguity** — length settles it. 33 bytes after the prefix
means uncompressed; 34 bytes with a trailing `0x01` means compressed. A "33-byte key" is
not a thing, so the flag can never be mistaken for key material.

The flag nonetheless carries an outsize consequence, because it changes which pubkey the
wallet derives:

```
k  →  K_comp = 02/03 ‖ x        →  different HASH160  →  different address
k  →  K_uncomp = 04 ‖ x ‖ y     →  different HASH160  →  different address
```

| property | value |
|---|---|
| flag is part of the key? | **no** — identical 256-bit scalar either way |
| flag is covered by the checksum? | **yes** — flipping it breaks the WIF with probability `1 − 2⁻³²` |
| flag is validated? | **yes** — `data.back() == 1`, exact value, no `0x02`/`0x03` |
| consequence of getting it wrong | funds to a valid address you cannot spend from |

Because the flag *is* inside the checksummed region, a corrupted flag cannot silently
reinterpret a key. The danger is not corruption — it is a *legal* flag on the *wrong*
key, i.e. a correct WIF for the wrong pubkey serialization. Re-encoding the same `k`
without the flag yields a shorter string and a different address; neither is recoverable
from the other except by keeping `k`.

Third-party tools historically wrote no flag, or `0x02`/`0x03`. Bitcoin Core rejects those
outright at gate 2. If you are writing a decoder and want to be liberal, note that you are
then accepting payloads Core would reject — a consensus-relevant disagreement about which
key a string names.

---

## §6 — The two Base58Check series, side by side

```
ADDRESS                                     WIF
─────────────────────────────────────────────────────────────────────────
k  32 bytes  ← starts here                  k  32 bytes  ← starts here
│                                           │
▼ EC ladder (secp256k1)                     │  (no EC)
Q = (x,y)                                   │
│                                           │
▼ serialize  02/03‖x  04‖x‖y                │  (no serialization decision
│                                               until the flag, which is
│                                               the SAME decision, 1 bit)
▼ SHA-256        ── DIFFUSE ──              │
▼ RIPEMD-160     ── DIFFUSE ──              │
▼ prefix 0x00                               ▼ prefix 0x80
│                                           │
├────────────── Base58Check ────────────────┤
▼ SHA256d [0:4] checksum                    ▼ SHA256d [0:4] checksum
▼ radix-58                                  ▼ radix-58
"1BgGZ…"  (26–34, variable)                 "5HpH…" / "KwDi…"  (51/52, fixed)
```

| | address | WIF |
|---|---|---|
| hash applications | **4** (SHA, RIPEMD, SHA, SHA) | **2** (SHA, SHA) |
| one-way machines | EC ladder **+** hash | radix only |
| compression bit lives in | the pubkey prefix `02`/`03` | the trailing `0x01` |
| the compression bit is | *structural* (selects ±y) | *informational* (a hint to serialize) |
| leading-zero handling | `'1'` per leading `0x00` — **required** | impossible — version byte is nonzero |
| length | variable | constant |

Both formats encode **the same one bit of information** — compressed or not — in
completely different places: the address expresses it in the pubkey's first byte, the WIF
in its last byte. The two must agree or the WIF names an address that the address string
does not.

### Entropy density

```
log₂(58) = 5.8580 bits per character
52 chars × 5.8580 = 304.6 bits of capacity
actual payload          304 bits (256 key + 8 version + 8 flag + 32 checksum)
```

Base58 wastes ~0.6 bits on a compressed WIF — within one character of optimal. Every one
of the 48 non-key bits is overhead you pay for: `0x80` and `0x01` for disambiguation,
32 bits for integrity.

---

## §7 — The neighbouring prefix space

WIF does not exist in isolation; these strings are all Base58Check or base58 and all are
easy to confuse at a glance.

| prefix | length | format | what it is |
|---|---|---|---|
| `5…` | 51 | Base58Check | **WIF, mainnet, uncompressed** |
| `K…`, `L…` | 52 | Base58Check | **WIF, mainnet, compressed** |
| `9…` | 51 | Base58Check | **WIF, testnet, uncompressed** |
| `c…` | 52 | Base58Check | **WIF, testnet, compressed** |
| `6P…` | 58 | Base58Check | BIP38 **encrypted** private key (passphrase-protected) |
| `S…` | 30 | base58 | Mini private key — starts `S`, last char chosen so `SHA256(key‖"?")` begins `0x00` |
| `1…`, `3…` | 26–34 | Base58Check | P2PKH / P2SH address |
| `xprv`/`xpub` | 111 | Base58Check | BIP32 mainnet extended key (78-byte payload) |
| `yprv`/`zprv` | 111 | Base58Check | BIP32 mainnet, segwit / slip-132 |
| `tprv`/`tpub` | 111 | Base58Check | BIP32 testnet extended key |
| `bc1…` | 14–74 | **bech32** | segwit address — *not* base58 at all |

The `6P` case is the one that matters operationally: it is the same Base58Check envelope,
but the payload is `0x0142` + flag + 4-byte address hash + 32-byte ciphertext, so
`DecodeSecret` fails at gate 3 (prefix) *and* gate 2 (length). An encrypted key and a WIF
are not interchangeable and must never be treated as such.

---

## §8 — Verified reference vectors

All produced by a from-scratch `divmod`-58 encoder and cross-checked against
`EncodeBase58Check`. Use these to test your implementation line by line.

### `k = 1` — the generator point's scalar

```
mainnet uncompressed  5HpHagT65TZzG1PH3CSu63k8DbpvD8s5ip4nEB3kEsreAnchuDf
mainnet compressed    KwDiBf89QgGbjEhKnhXJuH7LrciVrZi3qYjgd9M7rFU73sVHnoWn
testnet uncompressed  91avARGdfge8E4tZfYLoxeJ5sGBdNJQH4kvjJoQFacbgwmaKkrx
testnet compressed    cMahea7zqjxrtgAbB7LSGbcQUr1uX1ojuat9jZodMN87JcbXMTcA
```

Payloads and checksums:

```
compressed    payload  80000000 00000000 00000000 00000000 00000000 00000000 00000000 00000001 01
              SHA256d  4671fc3f 80de85b5 0cc4d7d7 18fbe440 800b885d ba9e2b4c 2cf930d1 e4682401
              cksum    4671fc3f

uncompressed  payload  80000000 00000000 00000000 00000000 00000000 00000000 00000000 00000001
              SHA256d  a85aa87e 9879f34d 1449e35c 58e64d93 25733ca2 efb4577e 6720ec42 c3625783
              cksum    a85aa87e
```

### Reference key from the Bitcoin wiki

```
k        = 0C28FCA3 86C7A227 600B2FE5 0B7CAE11 EC86D3BF 1FBE471B E89827E1 9D72AA1D
uncomp   5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ
comp     KwdMAjGmerYanjeui5SHS7JkmpZvVipYvB2LJGU1ZxJwYvP98617
```

### Boundary conditions

```
k = N − 1  = FFFFFFFF FFFFFFFF FFFFFFFF FFFFFFFE BAAEDCE6 AF48A03B BFD25E8C D0364140
compressed  L5oLkpV3aqBjhki6LmvChTCV6odsp4SXM6FfU2Gppt5kFLaHLuZ9      ← valid, maximum key

k = 2²⁵⁶ − 1                                                          ← NOT a valid scalar
compressed  L5oLkpV3aqBjhki6LmvChTCq73v9gyymzzMpBbhDLjDpKCuAXpsi
            └─ checksum-valid, radix-valid, and rejected only at gate 4
```

Note how closely these two sit: identical through 23 characters. A random 4-byte checksum passes by chance with probability `1` in `2³²`, whereas a random 256-bit integer falls *outside* the valid scalar range `[1, N − 1]` with probability `(2²⁵⁶ − N + 1) / 2²⁵⁶ ≈ 1` in `2¹²⁷·⁶⁴` (over 99.999999999999999999999999999999999999% of 256-bit integers are valid scalars). The two gates check completely different invariants.

### Leading-zero keys

```
k = 0x00…0001   uncompressed  5HpHagT65TZzG1PH3CSu63k8DbpvD8s5ip4nEB3kEsreAnchuDf
k = 0x00×30 0101 uncompressed 5HpHagT65TZzG1PH3CSu63k8DbpvD8s5ip4nEB3kEsrefhvB5QZ
                 both 51 chars, both leading '5', no '1' padding anywhere
```

---

## §9 — Bitcoin Core symbol map

Verified against upstream Bitcoin Core source (`bitcoin/src/`).

| step | symbol | location |
|---|---|---|
| radix conversion | `EncodeBase58` / `DecodeBase58` | `base58.cpp:89, 129` |
| alphabet | `pszBase58` (58 chars) | `base58.cpp:20` |
| inverse table | `mapBase58[256]` | `base58.cpp:21` |
| checksum append | `EncodeBase58Check` → `Hash(vch)` + 4 bytes | `base58.cpp:137–144` |
| checksum verify | `DecodeBase58Check` → `memcmp` on last 4 | `base58.cpp:146–161` |
| **WIF encode** | `EncodeSecret(const CKey&)` | `key_io.cpp:232` |
| **WIF decode** | `DecodeSecret(const std::string&)` | `key_io.cpp:214` |
| version byte | `base58Prefixes[SECRET_KEY]` | `kernel/chainparams.cpp:178, 292` |
| key validity gate | `CKey::Set(…, compressed)` → `IsValid()` | `key.h` |

Core-side invariants worth noting: `EncodeSecret` opens with `assert(key.IsValid())` —
it will not emit a WIF for an out-of-range scalar — while `DecodeSecret` never throws and
returns an invalid `CKey` on any failure.

---

## §10 — Self-test checklist

Run your encoder against every row before trusting it.

```
[ ] alphabet is 58 chars, excludes 0 O I l, and index('1') == 0
[ ] k=1 mainnet uncompressed → 5HpHagT65TZzG1PH3CSu63k8DbpvD8s5ip4nEB3kEsreAnchuDf
[ ] k=1 mainnet compressed   → KwDiBf89QgGbjEhKnhXJuH7LrciVrZi3qYjgd9M7rFU73sVHnoWn
[ ] k=1 testnet uncompressed → 91avARGdfge8E4tZfYLoxeJ5sGBdNJQH4kvjJoQFacbgwmaKkrx
[ ] k=1 testnet compressed   → cMahea7zqjxrtgAbB7LSGbcQUr1uX1ojuat9jZodMN87JcbXMTcA
[ ] output length is 51 for uncompressed, 52 for compressed — for ALL keys
[ ] output never begins with '1'
[ ] a key with two leading 0x00 bytes still yields 51 chars and begins with '5'
[ ] single SHA-256 checksum produces 96c3d2aa for the k=1 compressed payload (i.e. wrong)
[ ] k* = 0x70cfa0d4…bdb2f800 rounds to L111…, k*−1 renders as Kzzzz…
[ ] flipping the trailing 0x01 invalidates the checksum
[ ] decoding a 34-byte payload whose last byte is 0x02 is rejected (not silently accepted)
[ ] k = 2²⁵⁶−1 passes the checksum but fails scalar validation
```

---

*Cross-checked against upstream Bitcoin Core source (`bitcoin/src/`) and verified by from-scratch
reimplementation. Companion to `k_to_base58check_spec.md` §3 — the Base58Check layer itself is
identical; only the payload changes.*
