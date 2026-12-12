/**
 * crypto.js — Pure-JS, zero-dependency cryptographic engine for secp256k1
 * and simultaneous multi-chain address derivation from a single 256-bit integer K.
 *
 * Implements:
 *  - secp256k1 field & Jacobian elliptic curve multiplication (BigInt)
 *  - SHA-256 (synchronous, FIPS 180-4)
 *  - RIPEMD-160 (synchronous)
 *  - Keccak-256 (Ethereum / TRON / BNB / Hyperliquid, original Keccak padding 0x01)
 *  - Base58Check (Bitcoin, Zcash transparent, TRON, XRP custom alphabet)
 *  - Bech32 (Cosmos, Bitcoin SegWit)
 *  - EIP-55 checksummed EVM addresses
 */
(function (global) {
  'use strict';

  // =========================================================================
  // 1. secp256k1 Curve Parameters (SEC 2 v2.0)
  // =========================================================================
  const P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn;
  const N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
  const GX = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n;
  const GY = 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n;

  function mod(a, m = P) {
    const r = a % m;
    return r >= 0n ? r : r + m;
  }

  function modInv(a, m = P) {
    let t = 0n, newT = 1n;
    let r = m, newR = mod(a, m);
    while (newR !== 0n) {
      const q = r / newR;
      [t, newT] = [newT, t - q * newT];
      [r, newR] = [newR, r - q * newR];
    }
    if (r > 1n) throw new Error('Non-invertible element');
    return t < 0n ? t + m : t;
  }

  // Jacobian coordinates: (X, Y, Z) represents affine (X / Z^2, Y / Z^3)
  function pointDouble(p) {
    const [X1, Y1, Z1] = p;
    if (Z1 === 0n || Y1 === 0n) return [0n, 1n, 0n];
    const Y1sq = mod(Y1 * Y1);
    const S = mod(4n * X1 * Y1sq);
    const M = mod(3n * X1 * X1); // a = 0 for secp256k1
    const X3 = mod(M * M - 2n * S);
    const Y3 = mod(M * (S - X3) - 8n * Y1sq * Y1sq);
    const Z3 = mod(2n * Y1 * Z1);
    return [X3, Y3, Z3];
  }

  function pointAdd(p1, p2) {
    const [X1, Y1, Z1] = p1;
    const [X2, Y2, Z2] = p2;
    if (Z1 === 0n) return p2;
    if (Z2 === 0n) return p1;

    const Z1sq = mod(Z1 * Z1);
    const Z2sq = mod(Z2 * Z2);
    const U1 = mod(X1 * Z2sq);
    const U2 = mod(X2 * Z1sq);
    const S1 = mod(Y1 * Z2 * Z2sq);
    const S2 = mod(Y2 * Z1 * Z1sq);

    if (U1 === U2) {
      if (S1 !== S2) return [0n, 1n, 0n];
      return pointDouble(p1);
    }

    const H = mod(U2 - U1);
    const R = mod(S2 - S1);
    const H2 = mod(H * H);
    const H3 = mod(H * H2);
    const U1H2 = mod(U1 * H2);

    const X3 = mod(R * R - H3 - 2n * U1H2);
    const Y3 = mod(R * (U1H2 - X3) - S1 * H3);
    const Z3 = mod(H * Z1 * Z2);
    return [X3, Y3, Z3];
  }

  // Precompute 256 powers of 2 * G for blazing-fast (<0.4ms) scalar multiplication
  const G_TABLE = (() => {
    const tbl = new Array(256);
    let cur = [GX, GY, 1n];
    for (let i = 0; i < 256; i++) {
      tbl[i] = cur;
      cur = pointDouble(cur);
    }
    return tbl;
  })();

  function scalarMultG(kBig) {
    // Clamp / fold into valid scalar range [1, N-1]
    let k = kBig % N;
    if (k <= 0n) k = 1n;

    let acc = [0n, 1n, 0n];
    for (let bit = 0; bit < 256; bit++) {
      if ((k >> BigInt(bit)) & 1n) {
        acc = pointAdd(acc, G_TABLE[bit]);
      }
    }
    const [X, Y, Z] = acc;
    if (Z === 0n) throw new Error('Point at infinity');
    const zInv = modInv(Z);
    const zInv2 = mod(zInv * zInv);
    const zInv3 = mod(zInv2 * zInv);
    return {
      x: mod(X * zInv2),
      y: mod(Y * zInv3),
      effectiveK: k,
    };
  }

  // =========================================================================
  // 2. Byte Utilities
  // =========================================================================
  function bigIntToBytes32(v) {
    const out = new Uint8Array(32);
    let tmp = v;
    for (let i = 31; i >= 0; i--) {
      out[i] = Number(tmp & 0xFFn);
      tmp >>= 8n;
    }
    return out;
  }

  function bytesToHex(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) {
      s += bytes[i].toString(16).padStart(2, '0');
    }
    return s;
  }

  function concatBytes(...arrays) {
    let total = 0;
    for (const a of arrays) total += a.length;
    const out = new Uint8Array(total);
    let off = 0;
    for (const a of arrays) {
      out.set(a, off);
      off += a.length;
    }
    return out;
  }

  // =========================================================================
  // 3. Synchronous SHA-256 (FIPS 180-4)
  // =========================================================================
  const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  function rotr(x, n) {
    return (x >>> n) | (x << (32 - n));
  }

  function sha256(data) {
    const len = data.length;
    const bitLen = len * 8;
    const paddedLen = Math.ceil((len + 9) / 64) * 64;
    const buf = new Uint8Array(paddedLen);
    buf.set(data);
    buf[len] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(paddedLen - 4, bitLen >>> 0, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

    const w = new Uint32Array(64);
    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    const out = new Uint8Array(32);
    const outView = new DataView(out.buffer);
    outView.setUint32(0, h0, false); outView.setUint32(4, h1, false);
    outView.setUint32(8, h2, false); outView.setUint32(12, h3, false);
    outView.setUint32(16, h4, false); outView.setUint32(20, h5, false);
    outView.setUint32(24, h6, false); outView.setUint32(28, h7, false);
    return out;
  }

  // =========================================================================
  // 4. Synchronous RIPEMD-160
  // =========================================================================
  const RMD_RL = [
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    7, 4, 13, 1, 10, 6, 15, 3, 12, 0, 9, 5, 2, 14, 11, 8,
    3, 10, 14, 4, 9, 15, 8, 1, 2, 7, 0, 6, 13, 11, 5, 12,
    1, 9, 11, 10, 0, 8, 12, 4, 13, 3, 7, 15, 14, 5, 6, 2,
    4, 0, 5, 9, 7, 12, 2, 10, 14, 1, 3, 8, 11, 6, 15, 13,
  ];
  const RMD_RR = [
    5, 14, 7, 0, 9, 2, 11, 4, 13, 6, 15, 8, 1, 10, 3, 12,
    6, 11, 3, 7, 0, 13, 5, 10, 14, 15, 8, 12, 4, 9, 1, 2,
    15, 5, 1, 3, 7, 14, 6, 9, 11, 8, 12, 2, 10, 0, 4, 13,
    8, 6, 4, 1, 3, 11, 15, 0, 5, 12, 2, 13, 9, 7, 10, 14,
    12, 15, 10, 4, 1, 5, 8, 7, 6, 2, 13, 14, 0, 3, 9, 11,
  ];
  const RMD_SL = [
    11, 14, 15, 12, 5, 8, 7, 9, 11, 13, 14, 15, 6, 7, 9, 8,
    7, 6, 8, 13, 11, 9, 7, 15, 7, 12, 15, 9, 11, 7, 13, 12,
    11, 13, 6, 7, 14, 9, 13, 15, 14, 8, 13, 6, 5, 12, 7, 5,
    11, 12, 14, 15, 14, 15, 9, 8, 9, 14, 5, 6, 8, 6, 5, 12,
    9, 15, 5, 11, 6, 8, 13, 12, 5, 12, 13, 14, 11, 8, 5, 6,
  ];
  const RMD_SR = [
    8, 9, 9, 11, 13, 15, 15, 5, 7, 7, 8, 11, 14, 14, 12, 6,
    9, 13, 15, 7, 12, 8, 9, 11, 7, 7, 12, 7, 6, 15, 13, 11,
    9, 7, 15, 11, 8, 6, 6, 14, 12, 13, 5, 14, 13, 13, 7, 5,
    15, 5, 8, 11, 14, 14, 6, 14, 6, 9, 12, 9, 12, 5, 15, 8,
    8, 5, 12, 9, 12, 5, 14, 6, 8, 13, 6, 5, 15, 13, 11, 11,
  ];
  const RMD_KL = [0x00000000, 0x5a827999, 0x6ed9eba1, 0x8f1bbcdc, 0xa953fd4e];
  const RMD_KR = [0x50a28be6, 0x5c4dd124, 0x6d703ef3, 0x7a6d76e9, 0x00000000];

  function rotl(x, n) {
    return (x << n) | (x >>> (32 - n));
  }

  function rmdF(j, x, y, z) {
    if (j < 16) return x ^ y ^ z;
    if (j < 32) return (x & y) | (~x & z);
    if (j < 48) return (x | ~y) ^ z;
    if (j < 64) return (x & z) | (y & ~z);
    return x ^ (y | ~z);
  }

  function ripemd160(data) {
    const len = data.length;
    const bitLen = len * 8;
    const paddedLen = Math.ceil((len + 9) / 64) * 64;
    const buf = new Uint8Array(paddedLen);
    buf.set(data);
    buf[len] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(paddedLen - 8, bitLen >>> 0, true);
    view.setUint32(paddedLen - 4, Math.floor(bitLen / 0x100000000), true);

    let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
    const x = new Uint32Array(16);

    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i++) x[i] = view.getUint32(offset + i * 4, true);
      let al = h0, bl = h1, cl = h2, dl = h3, el = h4;
      let ar = h0, br = h1, cr = h2, dr = h3, er = h4;

      for (let j = 0; j < 80; j++) {
        const r = Math.floor(j / 16);
        let tl = (al + rmdF(j, bl, cl, dl) + x[RMD_RL[j]] + RMD_KL[r]) >>> 0;
        tl = (rotl(tl, RMD_SL[j]) + el) >>> 0;
        al = el; el = dl; dl = rotl(cl, 10) >>> 0; cl = bl; bl = tl;

        let tr = (ar + rmdF(79 - j, br, cr, dr) + x[RMD_RR[j]] + RMD_KR[r]) >>> 0;
        tr = (rotl(tr, RMD_SR[j]) + er) >>> 0;
        ar = er; er = dr; dr = rotl(cr, 10) >>> 0; cr = br; br = tr;
      }

      const t = (h1 + cl + dr) >>> 0;
      h1 = (h2 + dl + er) >>> 0;
      h2 = (h3 + el + ar) >>> 0;
      h3 = (h4 + al + br) >>> 0;
      h4 = (h0 + bl + cr) >>> 0;
      h0 = t;
    }

    const out = new Uint8Array(20);
    const outView = new DataView(out.buffer);
    outView.setUint32(0, h0, true); outView.setUint32(4, h1, true);
    outView.setUint32(8, h2, true); outView.setUint32(12, h3, true);
    outView.setUint32(16, h4, true);
    return out;
  }

  function hash160(data) {
    return ripemd160(sha256(data));
  }

  // =========================================================================
  // 5. Synchronous Keccak-256 (BigInt 64-bit lanes — clean & exact)
  // =========================================================================
  const MASK64 = (1n << 64n) - 1n;
  const KECCAK_RC = [
    0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
    0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
    0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
    0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
    0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
    0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
  ];
  const KECCAK_ROTC = [
    1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14,
    27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44,
  ];
  const KECCAK_PILN = [
    10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4,
    15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1,
  ];

  function rotl64(x, s) {
    const sb = BigInt(s);
    return ((x << sb) | (x >> (64n - sb))) & MASK64;
  }

  function keccakF1600(st) {
    const bc = new Array(5);
    for (let round = 0; round < 24; round++) {
      // Theta
      for (let i = 0; i < 5; i++) {
        bc[i] = st[i] ^ st[i + 5] ^ st[i + 10] ^ st[i + 15] ^ st[i + 20];
      }
      for (let i = 0; i < 5; i++) {
        const t = bc[(i + 4) % 5] ^ rotl64(bc[(i + 1) % 5], 1);
        for (let j = 0; j < 25; j += 5) st[j + i] ^= t;
      }
      // Rho & Pi
      let t = st[1];
      for (let i = 0; i < 24; i++) {
        const j = KECCAK_PILN[i];
        const tmp = st[j];
        st[j] = rotl64(t, KECCAK_ROTC[i]);
        t = tmp;
      }
      // Chi
      for (let j = 0; j < 25; j += 5) {
        for (let i = 0; i < 5; i++) bc[i] = st[j + i];
        for (let i = 0; i < 5; i++) {
          st[j + i] ^= (~bc[(i + 1) % 5] & MASK64) & bc[(i + 2) % 5];
        }
      }
      // Iota
      st[0] ^= KECCAK_RC[round];
    }
  }

  function keccak256(data) {
    const rate = 136; // 1088 bits
    const st = new Array(25).fill(0n);

    // Pad with Keccak domain separator 0x01 ... 0x80
    const rem = data.length % rate;
    const padLen = rate - rem;
    const padded = new Uint8Array(data.length + padLen);
    padded.set(data);
    padded[data.length] = 0x01;
    padded[padded.length - 1] |= 0x80;

    for (let off = 0; off < padded.length; off += rate) {
      for (let i = 0; i < rate / 8; i++) {
        let lane = 0n;
        for (let b = 0; b < 8; b++) {
          lane |= BigInt(padded[off + i * 8 + b]) << BigInt(b * 8);
        }
        st[i] ^= lane;
      }
      keccakF1600(st);
    }

    const out = new Uint8Array(32);
    for (let i = 0; i < 4; i++) {
      let lane = st[i];
      for (let b = 0; b < 8; b++) {
        out[i * 8 + b] = Number((lane >> BigInt(b * 8)) & 0xFFn);
      }
    }
    return out;
  }

  // =========================================================================
  // 6. Base58Check & Bech32 Encoders
  // =========================================================================
  const B58_BTC = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const B58_XRP = 'rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz';

  function base58Encode(bytes, alphabet = B58_BTC) {
    let val = 0n;
    for (let i = 0; i < bytes.length; i++) {
      val = (val << 8n) | BigInt(bytes[i]);
    }
    let out = '';
    while (val > 0n) {
      out = alphabet[Number(val % 58n)] + out;
      val /= 58n;
    }
    for (let i = 0; i < bytes.length && bytes[i] === 0; i++) {
      out = alphabet[0] + out;
    }
    return out;
  }

  function base58Check(payload, alphabet = B58_BTC) {
    const chk = sha256(sha256(payload)).slice(0, 4);
    return base58Encode(concatBytes(payload, chk), alphabet);
  }

  const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
  const BECH32_GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

  function bech32Polymod(values) {
    let chk = 1;
    for (const v of values) {
      const b = chk >>> 25;
      chk = ((chk & 0x1ffffff) << 5) ^ v;
      for (let i = 0; i < 5; i++) {
        if ((b >>> i) & 1) chk ^= BECH32_GEN[i];
      }
    }
    return chk;
  }

  function bech32HrpExpand(hrp) {
    const ret = [];
    for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) >>> 5);
    ret.push(0);
    for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) & 31);
    return ret;
  }

  function convertBits(data, fromBits, toBits, pad) {
    let acc = 0, bits = 0;
    const ret = [];
    const maxv = (1 << toBits) - 1;
    for (const value of data) {
      acc = (acc << fromBits) | value;
      bits += fromBits;
      while (bits >= toBits) {
        bits -= toBits;
        ret.push((acc >>> bits) & maxv);
      }
    }
    if (pad && bits > 0) ret.push((acc << (toBits - bits)) & maxv);
    return ret;
  }

  function bech32Encode(hrp, data5bit) {
    const combined = bech32HrpExpand(hrp).concat(data5bit).concat([0, 0, 0, 0, 0, 0]);
    const polymod = bech32Polymod(combined) ^ 1;
    const chk = [];
    for (let p = 0; p < 6; p++) chk.push((polymod >>> (5 * (5 - p))) & 31);
    return hrp + '1' + data5bit.concat(chk).map((d) => BECH32_CHARSET[d]).join('');
  }

  function toEip55(addrBytes20) {
    const lower = bytesToHex(addrBytes20);
    const ascii = new Uint8Array(lower.length);
    for (let i = 0; i < lower.length; i++) ascii[i] = lower.charCodeAt(i);
    const hashHex = bytesToHex(keccak256(ascii));
    let out = '0x';
    for (let i = 0; i < lower.length; i++) {
      const ch = lower[i];
      if (ch >= 'a' && ch <= 'f' && parseInt(hashHex[i], 16) >= 8) {
        out += ch.toUpperCase();
      } else {
        out += ch;
      }
    }
    return out;
  }

  // =========================================================================
  // 7. Unified Multi-Chain Derivation from One Scalar K
  // =========================================================================
  function deriveAll(kBig) {
    const { x, y, effectiveK } = scalarMultG(kBig);
    const xBytes = bigIntToBytes32(x);
    const yBytes = bigIntToBytes32(y);

    const prefix = (y & 1n) === 0n ? 0x02 : 0x03;
    const pubCompressed = concatBytes(new Uint8Array([prefix]), xBytes);
    const pubUncompressed = concatBytes(new Uint8Array([0x04]), xBytes, yBytes);
    const pubXY = concatBytes(xBytes, yBytes); // 64 bytes for Keccak-256

    // Shared hashes
    const h160c = hash160(pubCompressed);
    const h160u = hash160(pubUncompressed);
    const kec20 = keccak256(pubXY).slice(12); // last 20 bytes

    // Bitcoin
    const btcP2PKH = base58Check(concatBytes(new Uint8Array([0x00]), h160c));
    const btcP2PKH_u = base58Check(concatBytes(new Uint8Array([0x00]), h160u));
    const btcBech32 = bech32Encode('bc', [0].concat(convertBits(h160c, 8, 5, true)));

    // EVM family (ETH, BNB, Hyperliquid L1)
    const evmAddr = toEip55(kec20);

    // TRON (0x41 + Keccak20 -> Base58Check)
    const trxAddr = base58Check(concatBytes(new Uint8Array([0x41]), kec20));

    // Zcash transparent P2PKH (0x1C 0xB8 + HASH160(pubkey))
    const zecAddr = base58Check(concatBytes(new Uint8Array([0x1c, 0xb8]), h160c));
    const zecAddr_u = base58Check(concatBytes(new Uint8Array([0x1c, 0xb8]), h160u));

    // Cosmos Hub (Bech32 'cosmos' + HASH160(compressed))
    const atomAddr = bech32Encode('cosmos', convertBits(h160c, 8, 5, true));

    // XRP Ledger (0x00 + HASH160(compressed) -> XRP Base58Check)
    const xrpAddr = base58Check(concatBytes(new Uint8Array([0x00]), h160c), B58_XRP);

    // Nostr (Bech32 'npub' + 32-byte x-only pubkey)
    const nostrNpub = bech32Encode('npub', convertBits(xBytes, 8, 5, true));

    return {
      k: effectiveK,
      kHex: '0x' + effectiveK.toString(16).padStart(64, '0'),
      xHex: bytesToHex(xBytes),
      yHex: bytesToHex(yBytes),
      pubCompressedHex: bytesToHex(pubCompressed),
      pubUncompressedHex: bytesToHex(pubUncompressed),
      addresses: {
        btc: btcP2PKH,
        btc_uncompressed: btcP2PKH_u,
        btc_segwit: btcBech32,
        eth: evmAddr,
        bnb: evmAddr,
        hype: evmAddr,
        trx: trxAddr,
        zec: zecAddr,
        zec_uncompressed: zecAddr_u,
        atom: atomAddr,
        xrp: xrpAddr,
        nostr: nostrNpub,
      },
    };
  }

  function randomScalar256() {
    const bytes = new Uint8Array(32);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 32; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    let v = 0n;
    for (let i = 0; i < 32; i++) v = (v << 8n) | BigInt(bytes[i]);
    v = v % (N - 1n) + 1n;
    return v;
  }

  // =========================================================================
  // 8. Real ECDSA Signing & Cross-Chain Nonce-Reuse Delta Recovery
  // =========================================================================
  function bytesToBigInt(bytes) {
    let v = 0n;
    for (let i = 0; i < bytes.length; i++) v = (v << 8n) | BigInt(bytes[i]);
    return v;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str);
    }
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xFF;
    return out;
  }

  /**
   * Hash a transaction payload through each chain's signing digest model:
   *  - EVM / TRON chains -> Keccak-256
   *  - Cosmos Hub -> single SHA-256
   *  - Bitcoin -> Double SHA-256 (SHA-256²)
   *  - Zcash (legacy transparent) / XRP (simplified sim; native XRPL uses SHA-512Half)
   */
  function hashTxForChain(chainId, payloadText) {
    const raw = utf8Bytes(payloadText);
    const isKeccak = chainId === 'eth' || chainId === 'bnb' || chainId === 'hype' || chainId === 'trx';
    let digest;
    let hashName;
    if (isKeccak) {
      digest = keccak256(raw);
      hashName = 'Keccak-256';
    } else if (chainId === 'atom') {
      digest = sha256(raw);
      hashName = 'SHA-256';
    } else if (chainId === 'xrp') {
      digest = sha256(raw);
      hashName = 'SHA-256 (sim; native SHA-512Half)';
    } else if (chainId === 'zec') {
      digest = sha256(sha256(raw));
      hashName = 'SHA-256² (legacy t-addr)';
    } else {
      digest = sha256(sha256(raw));
      hashName = 'SHA-256²';
    }
    const z = mod(bytesToBigInt(digest), N);
    return {
      hashName,
      digestBytes: digest,
      z,
      zHex: '0x' + bytesToHex(digest),
    };
  }

  /**
   * Deterministic RFC-6979-style nonce derived from BOTH private key K and message hash z.
   * Guarantees distinct nonces for distinct messages across chains.
   */
  function deriveUniqueNonce(kPriv, zBig, domainTag = '') {
    const material = concatBytes(
      bigIntToBytes32(mod(kPriv, N)),
      bigIntToBytes32(mod(zBig, N)),
      utf8Bytes(domainTag)
    );
    const digest = sha256(material);
    let nonce = bytesToBigInt(digest) % (N - 1n) + 1n;
    return nonce;
  }

  /**
   * Canonical low-S ECDSA signature over secp256k1:
   *  R = kNonce * G, r = R.x mod N
   *  s = kNonce^-1 * (z + r * kPriv) mod N  (normalized to low-S per BIP-62 / EIP-2)
   */
  function ecdsaSign(kPriv, zBig, kNonce) {
    const k = mod(kPriv, N);
    const kn = mod(kNonce, N) || 1n;
    const R = scalarMultG(kn);
    const r = mod(R.x, N);
    const knInv = modInv(kn, N);
    let s = mod(knInv * mod(zBig + mod(r * k, N), N), N);
    const halfN = N >> 1n;
    if (s > halfN) {
      s = N - s; // canonical low-S
    }
    return {
      r,
      s,
      rHex: '0x' + r.toString(16).padStart(64, '0'),
      sHex: '0x' + s.toString(16).padStart(64, '0'),
    };
  }

  /**
   * Cross-Chain Phase-Cancellation Delta Recovery:
   * Given two signatures (r, s1) on z1 (Chain A) and (r, s2) on z2 (Chain B)
   * sharing the same public r = (k*G)_x, checks canonical +/- s pairs to solve:
   *   k = (z1 - z2) * (s1 - s2)^-1 mod N
   *   K = r^-1 * (s1 * k - z1) mod N
   * and verifies K * G matches the expected public key X coordinate.
   */
  function recoverCrossChainKey(sigA, zA, sigB, zB, expectedPubX) {
    if (sigA.r !== sigB.r) {
      return {
        collided: false,
        reason: 'r_mismatch',
        recoveredNonce: null,
        recoveredKey: null,
        verified: false,
      };
    }

    const r = sigA.r;
    const rInv = modInv(r, N);
    const sCandidates = [
      [sigA.s, sigB.s],
      [sigA.s, N - sigB.s],
      [N - sigA.s, sigB.s],
      [N - sigA.s, N - sigB.s],
    ];

    for (const [sa, sb] of sCandidates) {
      const ds = mod(sa - sb, N);
      if (ds === 0n) continue;
      const dz = mod(zA - zB, N);
      const kRec = mod(dz * modInv(ds, N), N);
      if (kRec === 0n) continue;
      const privRec = mod(rInv * mod(mod(sa * kRec, N) - zA, N), N);
      if (privRec === 0n) continue;
      const checkPt = scalarMultG(privRec);
      if (checkPt.x === expectedPubX) {
        return {
          collided: true,
          recoveredNonce: kRec,
          recoveredNonceHex: '0x' + kRec.toString(16).padStart(64, '0'),
          recoveredKey: privRec,
          recoveredKeyHex: '0x' + privRec.toString(16).padStart(64, '0'),
          deltaS: ds,
          deltaZ: dz,
          verified: true,
        };
      }
    }

    return {
      collided: true,
      recoveredNonce: null,
      recoveredKey: null,
      verified: false,
    };
  }

  const api = {
    P,
    N,
    GX,
    GY,
    scalarMultG,
    sha256,
    ripemd160,
    hash160,
    keccak256,
    deriveAll,
    randomScalar256,
    hashTxForChain,
    deriveUniqueNonce,
    ecdsaSign,
    recoverCrossChainKey,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.SecpCrypto = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
