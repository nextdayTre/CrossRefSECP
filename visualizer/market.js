/**
 * market.js — Live hourly market feed (2026) + annual EOY historical snapshots (2009–2025)
 * for the SECP256K1 Keystone Graph.
 *
 * - Years 2009..2025 use concise End-of-Year (EOY) figures; chains only appear
 *   starting in their launch year.
 * - Year 2026 ("Present Day") uses CoinGecko's public markets API cached in
 *   localStorage with a strict 1-hour TTL, with graceful baseline fallback.
 */
(function (global) {
  'use strict';

  const CACHE_KEY = 'secp256k1_constellation_market_v1';
  const TTL_MS = 60 * 60 * 1000; // 1 hour
  const LIVE_YEAR = 2026;
  const YEARS = [
    2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017,
    2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026,
  ];

  // Canonical node metadata + launch year + 2026 fallback
  const NODES_META = [
    {
      id: 'btc',
      symbol: 'BTC',
      name: 'Bitcoin',
      cgId: 'bitcoin',
      launchYear: 2009,
      color: '#F7931A',
      glow: 'rgba(247, 147, 26, 0.42)',
      scheme: 'SHA-256 → RIPEMD-160 → Base58Check (0x00)',
      pubkeyType: 'Compressed 33-byte (02/03 || X)',
      angleDeg: -90,
      fallback: { price: 59600, marketCap: 1182700000000, volume24h: 34200000000, change24h: 1.42 },
    },
    {
      id: 'eth',
      symbol: 'ETH',
      name: 'Ethereum',
      cgId: 'ethereum',
      launchYear: 2015,
      color: '#7B93FF',
      glow: 'rgba(123, 147, 255, 0.42)',
      scheme: 'Keccak-256(X || Y)[12..31] → EIP-55 Hex',
      pubkeyType: 'Uncompressed 64-byte (X || Y)',
      angleDeg: -45,
      fallback: { price: 1645, marketCap: 198000000000, volume24h: 18600000000, change24h: -0.84 },
    },
    {
      id: 'bnb',
      symbol: 'BNB',
      name: 'BNB Chain',
      cgId: 'binancecoin',
      launchYear: 2017,
      color: '#F3BA2F',
      glow: 'rgba(243, 186, 47, 0.40)',
      scheme: 'Keccak-256(X || Y)[12..31] → EVM Hex',
      pubkeyType: 'Uncompressed 64-byte (X || Y)',
      angleDeg: 0,
      fallback: { price: 522, marketCap: 74500000000, volume24h: 2150000000, change24h: 0.65 },
    },
    {
      id: 'xrp',
      symbol: 'XRP',
      name: 'XRP Ledger',
      cgId: 'ripple',
      launchYear: 2013,
      color: '#B8C9DC',
      glow: 'rgba(184, 201, 220, 0.36)',
      scheme: 'SHA-256 → RIPEMD-160 → XRP-Base58Check',
      pubkeyType: 'Compressed 33-byte (secp256k1 account)',
      angleDeg: 45,
      fallback: { price: 1.01, marketCap: 57780000000, volume24h: 3820000000, change24h: 2.18 },
    },
    {
      id: 'trx',
      symbol: 'TRX',
      name: 'TRON',
      cgId: 'tron',
      launchYear: 2017,
      color: '#FF3B4E',
      glow: 'rgba(255, 59, 78, 0.42)',
      scheme: 'Keccak-256(X || Y)[12..31] → Base58Check (0x41)',
      pubkeyType: 'Uncompressed 64-byte (X || Y)',
      angleDeg: 90,
      fallback: { price: 0.29, marketCap: 25000000000, volume24h: 1940000000, change24h: 0.91 },
    },
    {
      id: 'hype',
      symbol: 'HYPE',
      name: 'Hyperliquid',
      cgId: 'hyperliquid',
      launchYear: 2024,
      color: '#4CE8C6',
      glow: 'rgba(76, 232, 198, 0.42)',
      scheme: 'Keccak-256(X || Y)[12..31] → EIP-712 / EVM',
      pubkeyType: 'Uncompressed 64-byte (X || Y)',
      angleDeg: 135,
      fallback: { price: 46.1, marketCap: 15360000000, volume24h: 1480000000, change24h: 3.74 },
    },
    {
      id: 'atom',
      symbol: 'ATOM',
      name: 'Cosmos Hub',
      cgId: 'cosmos',
      launchYear: 2019,
      color: '#A78BFA',
      glow: 'rgba(167, 139, 250, 0.42)',
      scheme: 'SHA-256 → RIPEMD-160 → Bech32 (cosmos1...)',
      pubkeyType: 'Compressed 33-byte (02/03 || X)',
      angleDeg: 180,
      fallback: { price: 3.42, marketCap: 1350000000, volume24h: 245000000, change24h: -1.12 },
    },
    {
      id: 'zec',
      symbol: 'ZEC',
      name: 'Zcash (t-addr)',
      cgId: 'zcash',
      launchYear: 2016,
      color: '#E8C547',
      glow: 'rgba(232, 197, 71, 0.44)',
      scheme: 'SHA-256 → RIPEMD-160 → Base58Check (0x1CB8)',
      pubkeyType: 'Compressed 33-byte (transparent pool)',
      angleDeg: -135,
      fallback: { price: 54.8, marketCap: 930000000, volume24h: 185000000, change24h: 1.88 },
    },
  ];

  // Annual EOY historical snapshots (2009–2025) — simple end-of-year reference figures
  // Each entry contains a brief milestone note + active chain EOY stats { price, marketCap, volume24h, yoy }
  const HISTORY_EOY = {
    2009: {
      note: 'Bitcoin launches — a single chain on secp256k1',
      assets: {
        btc: { price: 0.0009, marketCap: 1500, volume24h: 50, change24h: 0 },
      },
    },
    2010: {
      note: 'First Bitcoin exchanges establish market discovery',
      assets: {
        btc: { price: 0.30, marketCap: 1500000, volume24h: 35000, change24h: 33200 },
      },
    },
    2011: {
      note: 'First cycle peak & consolidation — still 1 chain',
      assets: {
        btc: { price: 4.72, marketCap: 37800000, volume24h: 1200000, change24h: 1473 },
      },
    },
    2012: {
      note: 'First Bitcoin halving; secp256k1 enters global wallets',
      assets: {
        btc: { price: 13.51, marketCap: 143000000, volume24h: 2500000, change24h: 186.2 },
      },
    },
    2013: {
      note: 'XRP Ledger enters live markets with secp256k1 accounts',
      assets: {
        btc: { price: 754, marketCap: 9200000000, volume24h: 48000000, change24h: 5481 },
        xrp: { price: 0.027, marketCap: 215000000, volume24h: 1400000, change24h: 0 },
      },
    },
    2014: {
      note: 'Post-Mt. Gox hardening; libsecp256k1 development accelerates',
      assets: {
        btc: { price: 320, marketCap: 4380000000, volume24h: 22000000, change24h: -57.6 },
        xrp: { price: 0.024, marketCap: 745000000, volume24h: 2900000, change24h: -11.1 },
      },
    },
    2015: {
      note: 'Ethereum adopts secp256k1 — smart-contract gravity begins',
      assets: {
        btc: { price: 430, marketCap: 6460000000, volume24h: 46000000, change24h: 34.4 },
        eth: { price: 0.93, marketCap: 70600000, volume24h: 450000, change24h: 0 },
        xrp: { price: 0.006, marketCap: 202000000, volume24h: 420000, change24h: -75.0 },
      },
    },
    2016: {
      note: 'Zcash launches with Bitcoin-derived transparent secp256k1 pool',
      assets: {
        btc: { price: 964, marketCap: 15500000000, volume24h: 99000000, change24h: 124.2 },
        eth: { price: 7.97, marketCap: 698000000, volume24h: 10800000, change24h: 757.0 },
        xrp: { price: 0.0065, marketCap: 236000000, volume24h: 1100000, change24h: 8.3 },
        zec: { price: 47.9, marketCap: 17200000, volume24h: 1800000, change24h: 0 },
      },
    },
    2017: {
      note: 'BNB & TRON join — EVM/secp256k1 monoculture scales past $300B',
      assets: {
        btc: { price: 14156, marketCap: 237500000000, volume24h: 12100000000, change24h: 1368.5 },
        eth: { price: 756.7, marketCap: 73100000000, volume24h: 2550000000, change24h: 9394.4 },
        bnb: { price: 8.64, marketCap: 855000000, volume24h: 95000000, change24h: 0 },
        xrp: { price: 2.30, marketCap: 89100000000, volume24h: 4600000000, change24h: 35284 },
        trx: { price: 0.045, marketCap: 2940000000, volume24h: 310000000, change24h: 0 },
        zec: { price: 505.5, marketCap: 1490000000, volume24h: 155000000, change24h: 955.3 },
      },
    },
    2018: {
      note: 'Bear reset — secp256k1 hardware wallets & tooling consolidate',
      assets: {
        btc: { price: 3743, marketCap: 65300000000, volume24h: 4660000000, change24h: -73.6 },
        eth: { price: 133.4, marketCap: 13900000000, volume24h: 2360000000, change24h: -82.4 },
        bnb: { price: 6.17, marketCap: 806000000, volume24h: 22000000, change24h: -28.6 },
        xrp: { price: 0.353, marketCap: 14400000000, volume24h: 460000000, change24h: -84.7 },
        trx: { price: 0.019, marketCap: 1260000000, volume24h: 112000000, change24h: -57.8 },
        zec: { price: 56.6, marketCap: 315000000, volume24h: 165000000, change24h: -88.8 },
      },
    },
    2019: {
      note: 'Cosmos Hub launches defaulting user accounts to secp256k1',
      assets: {
        btc: { price: 7194, marketCap: 130400000000, volume24h: 21200000000, change24h: 92.2 },
        eth: { price: 129.6, marketCap: 14100000000, volume24h: 8930000000, change24h: -2.8 },
        bnb: { price: 13.73, marketCap: 2130000000, volume24h: 185000000, change24h: 122.5 },
        xrp: { price: 0.193, marketCap: 8360000000, volume24h: 1120000000, change24h: -45.3 },
        trx: { price: 0.0133, marketCap: 886000000, volume24h: 980000000, change24h: -30.0 },
        atom: { price: 4.22, marketCap: 805000000, volume24h: 145000000, change24h: 0 },
        zec: { price: 27.9, marketCap: 229000000, volume24h: 168000000, change24h: -50.7 },
      },
    },
    2020: {
      note: 'DeFi summer & GLV patent expiry accelerate secp256k1 TVL',
      assets: {
        btc: { price: 29002, marketCap: 539000000000, volume24h: 46800000000, change24h: 303.1 },
        eth: { price: 737.8, marketCap: 84100000000, volume24h: 13900000000, change24h: 469.3 },
        bnb: { price: 37.38, marketCap: 5390000000, volume24h: 430000000, change24h: 172.2 },
        xrp: { price: 0.220, marketCap: 9980000000, volume24h: 4200000000, change24h: 14.0 },
        trx: { price: 0.0268, marketCap: 1920000000, volume24h: 810000000, change24h: 101.5 },
        atom: { price: 6.49, marketCap: 1350000000, volume24h: 345000000, change24h: 53.8 },
        zec: { price: 63.9, marketCap: 690000000, volume24h: 520000000, change24h: 129.0 },
      },
    },
    2021: {
      note: 'Bitcoin Taproot retains secp256k1; ring crosses $1.4T',
      assets: {
        btc: { price: 46306, marketCap: 875900000000, volume24h: 36900000000, change24h: 59.7 },
        eth: { price: 3683, marketCap: 438000000000, volume24h: 14100000000, change24h: 399.2 },
        bnb: { price: 511.7, marketCap: 85400000000, volume24h: 1950000000, change24h: 1268.9 },
        xrp: { price: 0.831, marketCap: 39500000000, volume24h: 1850000000, change24h: 277.7 },
        trx: { price: 0.0754, marketCap: 7680000000, volume24h: 960000000, change24h: 181.3 },
        atom: { price: 32.47, marketCap: 7350000000, volume24h: 1180000000, change24h: 400.3 },
        zec: { price: 146.9, marketCap: 1970000000, volume24h: 280000000, change24h: 129.9 },
      },
    },
    2022: {
      note: 'Cycle drawdown; stablecoin rails concentrate on ETH & TRON',
      assets: {
        btc: { price: 16547, marketCap: 318500000000, volume24h: 11200000000, change24h: -64.3 },
        eth: { price: 1197, marketCap: 146400000000, volume24h: 3020000000, change24h: -67.5 },
        bnb: { price: 246.3, marketCap: 39400000000, volume24h: 340000000, change24h: -51.9 },
        xrp: { price: 0.340, marketCap: 17100000000, volume24h: 490000000, change24h: -59.1 },
        trx: { price: 0.0545, marketCap: 5010000000, volume24h: 195000000, change24h: -27.7 },
        atom: { price: 9.35, marketCap: 2680000000, volume24h: 82000000, change24h: -71.2 },
        zec: { price: 37.3, marketCap: 598000000, volume24h: 36000000, change24h: -74.6 },
      },
    },
    2023: {
      note: 'Recovery & decentralized social (Nostr / Bluesky) adopt k256',
      assets: {
        btc: { price: 42265, marketCap: 827800000000, volume24h: 16400000000, change24h: 155.4 },
        eth: { price: 2281, marketCap: 274200000000, volume24h: 6900000000, change24h: 90.6 },
        bnb: { price: 312.4, marketCap: 47400000000, volume24h: 840000000, change24h: 26.8 },
        xrp: { price: 0.615, marketCap: 33300000000, volume24h: 920000000, change24h: 80.9 },
        trx: { price: 0.1077, marketCap: 9510000000, volume24h: 255000000, change24h: 97.6 },
        atom: { price: 10.60, marketCap: 4030000000, volume24h: 210000000, change24h: 13.4 },
        zec: { price: 27.1, marketCap: 443000000, volume24h: 58000000, change24h: -27.3 },
      },
    },
    2024: {
      note: 'Hyperliquid L1 adopts secp256k1; ETF era lifts ring past $2.5T',
      assets: {
        btc: { price: 93429, marketCap: 1850000000000, volume24h: 43600000000, change24h: 121.1 },
        eth: { price: 3332, marketCap: 401500000000, volume24h: 18900000000, change24h: 46.1 },
        bnb: { price: 702.3, marketCap: 101100000000, volume24h: 1750000000, change24h: 124.8 },
        xrp: { price: 2.08, marketCap: 119400000000, volume24h: 5100000000, change24h: 238.2 },
        trx: { price: 0.255, marketCap: 22000000000, volume24h: 910000000, change24h: 136.8 },
        hype: { price: 24.10, marketCap: 8050000000, volume24h: 420000000, change24h: 0 },
        atom: { price: 6.24, marketCap: 2440000000, volume24h: 165000000, change24h: -41.1 },
        zec: { price: 56.4, marketCap: 918000000, volume24h: 138000000, change24h: 108.1 },
      },
    },
    2025: {
      note: 'L2 rollups & institutional custody deepen shared curve lock-in',
      assets: {
        btc: { price: 88400, marketCap: 1762000000000, volume24h: 38200000000, change24h: -5.4 },
        eth: { price: 2980, marketCap: 359200000000, volume24h: 19400000000, change24h: -10.6 },
        bnb: { price: 645.0, marketCap: 92800000000, volume24h: 2050000000, change24h: -8.2 },
        xrp: { price: 1.88, marketCap: 108500000000, volume24h: 4300000000, change24h: -9.6 },
        trx: { price: 0.272, marketCap: 23500000000, volume24h: 1450000000, change24h: 6.7 },
        hype: { price: 34.50, marketCap: 11520000000, volume24h: 920000000, change24h: 43.2 },
        atom: { price: 4.85, marketCap: 1900000000, volume24h: 215000000, change24h: -22.3 },
        zec: { price: 49.2, marketCap: 810000000, volume24h: 142000000, change24h: -12.8 },
      },
    },
  };

  function buildFallbackData() {
    const map = {};
    for (const n of NODES_META) {
      map[n.id] = { ...n.fallback };
    }
    return {
      source: 'baseline',
      fetchedAt: Date.now(),
      assets: map,
    };
  }

  function readCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.assets || !parsed.fetchedAt) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function writeCache(payload) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    } catch (_) {
      // ignore storage quota errors
    }
  }

  async function fetchLiveFromCoinGecko() {
    const ids = NODES_META.map((n) => n.cgId).join(',');
    const url =
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids)}` +
      `&order=market_cap_desc&per_page=20&page=1&sparkline=false&price_change_percentage=24h`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7500);
    try {
      const resp = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const list = await resp.json();
      if (!Array.isArray(list) || list.length === 0) throw new Error('Empty payload');

      const byCgId = {};
      for (const item of list) {
        if (item && item.id) byCgId[item.id] = item;
      }

      const assets = {};
      for (const n of NODES_META) {
        const live = byCgId[n.cgId];
        if (live && typeof live.current_price === 'number') {
          assets[n.id] = {
            price: live.current_price,
            marketCap: live.market_cap || n.fallback.marketCap,
            volume24h: live.total_volume || n.fallback.volume24h,
            change24h: typeof live.price_change_percentage_24h === 'number'
              ? live.price_change_percentage_24h
              : 0,
          };
        } else {
          assets[n.id] = { ...n.fallback };
        }
      }
      const payload = {
        source: 'live',
        fetchedAt: Date.now(),
        assets,
      };
      writeCache(payload);
      return payload;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Returns a normalized year snapshot payload:
   *  - For 2026: uses live/cached market payload
   *  - For 2009..2025: returns historical EOY payload with only launched chains active
   */
  function getYearPayload(year, livePayload) {
    if (year >= LIVE_YEAR) {
      return {
        year: LIVE_YEAR,
        isLive: true,
        source: livePayload?.source || 'baseline',
        fetchedAt: livePayload?.fetchedAt || Date.now(),
        note: 'Present Day — live hourly feed across all 8 secp256k1 nodes',
        assets: livePayload?.assets || buildFallbackData().assets,
      };
    }
    const snap = HISTORY_EOY[year] || HISTORY_EOY[2009];
    return {
      year,
      isLive: false,
      source: 'eoy',
      fetchedAt: null,
      note: snap.note,
      assets: snap.assets,
    };
  }

  /**
   * Computes normalized node weights, shares, and relative radii for active chains in a year.
   */
  function computeProportions(yearPayload, mode = 'cap') {
    const assets = yearPayload.assets;
    const activeNodes = NODES_META.filter((n) => Boolean(assets[n.id]));

    let totalCap = 0;
    let totalVol = 0;
    for (const n of activeNodes) {
      totalCap += assets[n.id].marketCap || 0;
      totalVol += assets[n.id].volume24h || 0;
    }

    const metricVals = activeNodes.map((n) => {
      const a = assets[n.id];
      return mode === 'vol' ? Math.max(1, a.volume24h) : Math.max(1, a.marketCap);
    });
    const logs = metricVals.map((v) => Math.log10(v));
    const minLog = logs.length ? Math.min(...logs) : 0;
    const maxLog = logs.length ? Math.max(...logs) : 1;
    const span = Math.max(0.001, maxLog - minLog);

    const out = {};
    const activeIds = new Set(activeNodes.map((n) => n.id));

    NODES_META.forEach((n) => {
      if (!activeIds.has(n.id)) {
        out[n.id] = {
          active: false,
          price: 0,
          marketCap: 0,
          volume24h: 0,
          change24h: 0,
          capShare: 0,
          volShare: 0,
          norm: 0,
          radius: 0,
          edgeWidth: 0,
          totalCap,
          totalVol,
        };
        return;
      }

      const a = assets[n.id];
      const idx = activeNodes.indexOf(n);
      const capShare = totalCap > 0 ? a.marketCap / totalCap : 1 / activeNodes.length;
      const volShare = totalVol > 0 ? a.volume24h / totalVol : 1 / activeNodes.length;

      // When only 1 node exists (2009–2012), give Bitcoin a strong prominent hero radius
      let norm;
      if (mode === 'equal') {
        norm = 0.45;
      } else if (activeNodes.length === 1) {
        // Gently grow BTC's lone node radius from 2009 -> 2012 as cap grows
        norm = Math.max(0.25, Math.min(0.88, (Math.log10(Math.max(1000, a.marketCap)) - 3) / 6.5));
      } else {
        norm = (logs[idx] - minLog) / span;
      }

      const radius = mode === 'equal' ? 31 : 23 + norm * 21;
      const edgeWidth = mode === 'equal' ? 1.6 : 1.1 + norm * 2.1;

      out[n.id] = {
        active: true,
        ...a,
        capShare,
        volShare,
        norm,
        radius,
        edgeWidth,
        totalCap,
        totalVol,
      };
    });

    return {
      year: yearPayload.year,
      isLive: yearPayload.isLive,
      note: yearPayload.note,
      activeCount: activeNodes.length,
      totalCap,
      totalVol,
      byId: out,
    };
  }

  function formatCompactUsd(num) {
    if (!isFinite(num)) return '—';
    const abs = Math.abs(num);
    if (abs >= 1e12) return '$' + (num / 1e12).toFixed(2) + 'T';
    if (abs >= 1e9) return '$' + (num / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return '$' + (num / 1e6).toFixed(2) + 'M';
    if (abs >= 1e3) return '$' + (num / 1e3).toFixed(1) + 'K';
    if (abs > 0) return '$' + num.toFixed(0);
    return '$0';
  }

  function formatPrice(p) {
    if (!isFinite(p)) return '—';
    if (p >= 1000) return '$' + p.toLocaleString('en-US', { maximumFractionDigits: 0 });
    if (p >= 10) return '$' + p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (p >= 0.01) return '$' + p.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 4 });
    return '$' + p.toFixed(4);
  }

  function formatRatio(a, b) {
    if (!a || !b) return '—';
    const r = a / b;
    if (r >= 100) return r.toFixed(0) + '×';
    if (r >= 10) return r.toFixed(1) + '×';
    if (r >= 1) return r.toFixed(2) + '×';
    return '1 / ' + (b / a >= 100 ? (b / a).toFixed(0) : (b / a).toFixed(1)) + '×';
  }

  async function loadMarket(forceRefresh = false) {
    const cached = readCache();
    const now = Date.now();
    if (!forceRefresh && cached && now - cached.fetchedAt < TTL_MS) {
      return { ...cached, fromCache: true };
    }
    try {
      const live = await fetchLiveFromCoinGecko();
      return { ...live, fromCache: false };
    } catch (_) {
      if (cached) {
        return { ...cached, fromCache: true, stale: true };
      }
      return buildFallbackData();
    }
  }

  global.SecpMarket = {
    TTL_MS,
    LIVE_YEAR,
    YEARS,
    NODES_META,
    HISTORY_EOY,
    loadMarket,
    getYearPayload,
    computeProportions,
    formatCompactUsd,
    formatPrice,
    formatRatio,
  };
})(typeof window !== 'undefined' ? window : globalThis);
