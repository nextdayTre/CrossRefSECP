/**
 * app.js — Interactive Arkham-style SECP256K1 Constellation, 256-Bit Register Toggleboard,
 * and Chronological Timeline (2009 EOY -> 2026 Live Hourly Feed).
 */
(function () {
  'use strict';

  const Crypto = window.SecpCrypto;
  const Market = window.SecpMarket;
  const NODES = Market.NODES_META;
  const YEARS = Market.YEARS;
  const LIVE_YEAR = Market.LIVE_YEAR;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Years when new outer nodes join the secp256k1 ring (+ Present Day)
  const MILESTONE_YEARS = new Set([2009, 2013, 2015, 2016, 2017, 2019, 2024, 2026]);
  // Labels displayed cleanly beneath the 18-year track
  const LABELED_YEARS = new Set([2009, 2012, 2015, 2017, 2019, 2021, 2024, 2026]);

  // =========================================================================
  // Application State
  // =========================================================================
  const state = {
    k: 3n, // Iconic Bit Machine default (0x...0003, bits 254 & 255 ON)
    derived: null,
    liveMarket: null, // live / cached 2026 CoinGecko payload
    yearPayload: null, // active year snapshot (2009..2025 EOY or 2026 Live)
    proportions: null,
    year: LIVE_YEAR,
    playing: false,
    playTimer: null,
    mode: 'cap', // 'cap' | 'vol' | 'equal'
    pubkeyFormat: 'compressed', // 'compressed' | 'uncompressed'
    activeTab: 'details', // 'details' | 'delta'
    deltaMode: 'shared', // 'shared' | 'rfc6979'
    deltaNonce: Crypto.randomScalar256(),
    deltaTxSeq: 1,
    deltaRevealed: false,
    selectedIds: [], // [] = overview, [id] = single inspect, [idA, idB] = dual compare
    boardOpen: false,
    boardPinned: false,
    closeTimer: null,
    painting: false,
    paintTargetVal: 1,
    center: { x: 500, y: 400 },
    radii: { rx: 360, ry: 260 },
    nodePos: {}, // id -> { x, y, baseX, baseY, offsetX, offsetY, r, targetR, presence, targetPresence, phase, speed }
    draggingNode: null,
    dragStart: null,
    dragMoved: false,
    pulses: [],
    waves: [],
    lastSyncTimer: null,
    lastRefreshClick: 0,
  };

  // DOM References
  const dom = {
    stage: document.getElementById('stage'),
    svg: document.getElementById('constellation-svg'),
    layerRings: document.getElementById('layer-rings'),
    layerEdges: document.getElementById('layer-edges'),
    layerPulses: document.getElementById('layer-pulses'),
    layerNodes: document.getElementById('layer-nodes'),
    epicenter: document.getElementById('epicenter'),
    epicenterCompact: document.getElementById('epicenter-compact'),
    registerBoard: document.getElementById('register-board'),
    epiBitsCompact: document.getElementById('epi-bits-compact'),
    epiKPreview: document.getElementById('epi-k-preview'),
    regPopcount: document.getElementById('reg-popcount'),
    bitGrid: document.getElementById('bit-grid'),
    inputHex: document.getElementById('input-hex'),
    readoutDec: document.getElementById('readout-dec'),
    bitHoverInfo: document.getElementById('bit-hover-info'),
    btnPin: document.getElementById('btn-pin-board'),
    btnPubFmtBoard: document.getElementById('btn-pubfmt-board'),
    tabDetails: document.getElementById('tab-details'),
    tabDelta: document.getElementById('tab-delta'),
    detailsBody: document.getElementById('details-body'),
    btnClearSelection: document.getElementById('btn-clear-selection'),
    btnCompareEthZec: document.getElementById('btn-compare-eth-zec'),
    syncDot: document.getElementById('sync-dot'),
    syncLabel: document.getElementById('sync-label'),
    syncPill: document.getElementById('sync-pill'),
    btnRefresh: document.getElementById('btn-refresh'),
    timelineDock: document.getElementById('timeline-dock'),
    timelineNote: document.getElementById('timeline-note'),
    timelineCount: document.getElementById('timeline-count'),
    timelineSlider: document.getElementById('timeline-slider'),
    tlTicks: document.getElementById('tl-ticks'),
    tlYearNum: document.getElementById('tl-year-num'),
    tlYearTag: document.getElementById('tl-year-tag'),
    btnTimelinePlay: document.getElementById('btn-timeline-play'),
    tlIconPlay: document.getElementById('tl-icon-play'),
    tlIconPause: document.getElementById('tl-icon-pause'),
    toast: document.getElementById('toast'),
  };

  const svgRefs = {
    rings: [],
    edges: {},
    nodes: {},
  };

  const bitCells = new Array(256);
  const tickEls = {};

  // =========================================================================
  // Helpers
  // =========================================================================
  function elSvg(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    return node;
  }

  function popcount256(v) {
    let count = 0;
    let tmp = v;
    while (tmp > 0n) {
      tmp &= tmp - 1n;
      count++;
    }
    return count;
  }

  function truncateAddr(addr, head = 6, tail = 4) {
    if (!addr || addr.length <= head + tail + 3) return addr || '';
    return addr.slice(0, head) + '…' + addr.slice(-tail);
  }

  function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => dom.toast.classList.remove('show'), 1800);
  }

  async function copyText(text, label = 'Copied') {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label}: ${truncateAddr(text, 10, 8)}`);
    } catch (_) {
      showToast(label);
    }
  }

  function buildChainIcon(id, color) {
    const g = elSvg('g', { 'pointer-events': 'none' });
    if (id === 'btc') {
      const t = elSvg('text', { x: 0, y: 1, fill: color, 'font-size': 16, 'font-weight': 700, 'font-family': 'Inter, sans-serif', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
      t.textContent = '₿';
      g.appendChild(t);
    } else if (id === 'eth') {
      g.appendChild(elSvg('polygon', { points: '0,-10 7,0 0,3.5 -7,0', fill: color, opacity: 0.92 }));
      g.appendChild(elSvg('polygon', { points: '0,5.2 7,1.6 0,10 -7,1.6', fill: color, opacity: 0.65 }));
    } else if (id === 'bnb') {
      g.appendChild(elSvg('polygon', { points: '0,-9 4.5,-4.5 0,0 -4.5,-4.5', fill: color }));
      g.appendChild(elSvg('polygon', { points: '0,0 4.5,4.5 0,9 -4.5,4.5', fill: color }));
      g.appendChild(elSvg('polygon', { points: '-6.5,0 -3.5,-3 -0.5,0 -3.5,3', fill: color, opacity: 0.85 }));
      g.appendChild(elSvg('polygon', { points: '6.5,0 3.5,-3 0.5,0 3.5,3', fill: color, opacity: 0.85 }));
    } else if (id === 'trx') {
      g.appendChild(elSvg('polygon', { points: '-8,-7 9,-3 -1,9', fill: 'none', stroke: color, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }));
      g.appendChild(elSvg('line', { x1: -8, y1: -7, x2: 2, y2: -1, stroke: color, 'stroke-width': 1.4 }));
      g.appendChild(elSvg('line', { x1: 2, y1: -1, x2: -1, y2: 9, stroke: color, 'stroke-width': 1.4 }));
    } else if (id === 'hype') {
      g.appendChild(elSvg('path', { d: 'M-8,1 C-8,-6 -2,-6 0,0 C2,6 8,6 8,-1 C8,-6 3,-6 0,0 C-3,6 -8,6 -8,1 Z', fill: color, opacity: 0.92 }));
    } else if (id === 'zec') {
      const t = elSvg('text', { x: 0, y: 1, fill: color, 'font-size': 15, 'font-weight': 700, 'font-family': 'JetBrains Mono, monospace', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
      t.textContent = 'ⓩ';
      g.appendChild(t);
    } else if (id === 'atom') {
      g.appendChild(elSvg('circle', { cx: 0, cy: 0, r: 2.3, fill: color }));
      g.appendChild(elSvg('ellipse', { cx: 0, cy: 0, rx: 9, ry: 3.5, fill: 'none', stroke: color, 'stroke-width': 1.3, transform: 'rotate(30)' }));
      g.appendChild(elSvg('ellipse', { cx: 0, cy: 0, rx: 9, ry: 3.5, fill: 'none', stroke: color, 'stroke-width': 1.3, transform: 'rotate(-30)' }));
      g.appendChild(elSvg('ellipse', { cx: 0, cy: 0, rx: 9, ry: 3.5, fill: 'none', stroke: color, 'stroke-width': 1.3, transform: 'rotate(90)' }));
    } else if (id === 'xrp') {
      g.appendChild(elSvg('path', { d: 'M-7,-6 L-2,-1.5 C-0.8,-0.5 0.8,-0.5 2,-1.5 L7,-6 M-7,6 L-2,1.5 C-0.8,0.5 0.8,0.5 2,1.5 L7,6', fill: 'none', stroke: color, 'stroke-width': 1.9, 'stroke-linecap': 'round' }));
    }
    return g;
  }

  // =========================================================================
  // 1. Build the 4x64 (256-Bit) Register Toggleboard DOM
  // =========================================================================
  function buildBitGrid() {
    dom.bitGrid.innerHTML = '';
    const rowOffsets = [0, 64, 128, 192];

    for (let r = 0; r < 4; r++) {
      const rowEl = document.createElement('div');
      rowEl.className = 'bit-row';

      const lbl = document.createElement('span');
      lbl.className = 'bit-row-label';
      lbl.textContent = String(rowOffsets[r]);

      const sep = document.createElement('span');
      sep.className = 'bit-row-sep';
      sep.textContent = '|';

      const bytesWrap = document.createElement('div');
      bytesWrap.className = 'bit-bytes';

      for (let b = 0; b < 8; b++) {
        const byteEl = document.createElement('div');
        byteEl.className = 'bit-byte';

        for (let bitInByte = 0; bitInByte < 8; bitInByte++) {
          const idx = rowOffsets[r] + b * 8 + bitInByte;
          const cell = document.createElement('span');
          cell.className = 'bit-cell';
          cell.dataset.idx = String(idx);
          cell.textContent = '0';

          cell.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const currentBit = getBit(state.k, idx);
            state.painting = true;
            state.paintTargetVal = currentBit ? 0 : 1;
            setBit(idx, state.paintTargetVal);
          });

          cell.addEventListener('pointerenter', () => {
            const pow = 255 - idx;
            const byteIdx = Math.floor(idx / 8);
            const cur = getBit(state.k, idx);
            dom.bitHoverInfo.textContent = `bit ${idx} · byte ${byteIdx} · 2^${pow} = ${cur}`;
            if (state.painting) {
              setBit(idx, state.paintTargetVal);
            }
          });

          byteEl.appendChild(cell);
          bitCells[idx] = cell;
        }
        bytesWrap.appendChild(byteEl);
      }

      rowEl.appendChild(lbl);
      rowEl.appendChild(sep);
      rowEl.appendChild(bytesWrap);
      dom.bitGrid.appendChild(rowEl);
    }

    window.addEventListener('pointerup', () => {
      state.painting = false;
    });

    dom.bitGrid.addEventListener('pointerleave', () => {
      dom.bitHoverInfo.textContent = 'click or drag bits to toggle';
    });
  }

  function getBit(kBig, idx) {
    return Number((kBig >> BigInt(255 - idx)) & 1n);
  }

  function setBit(idx, val) {
    const mask = 1n << BigInt(255 - idx);
    let next = val ? (state.k | mask) : (state.k & ~mask);
    if (next <= 0n) next = 1n;
    if (next >= Crypto.N) next = next % Crypto.N || 1n;
    if (next !== state.k) {
      updateKey(next, { pulse: true });
    }
  }

  function renderBitGrid() {
    const k = state.k;
    for (let idx = 0; idx < 256; idx++) {
      const on = ((k >> BigInt(255 - idx)) & 1n) === 1n;
      const cell = bitCells[idx];
      if (cell.classList.contains('on') !== on) {
        cell.classList.toggle('on', on);
        cell.textContent = on ? '1' : '0';
      }
    }
    const pop = popcount256(k);
    dom.epiBitsCompact.textContent = `${pop} / 256`;
    dom.regPopcount.textContent = `${pop} / 256 ON`;

    const decStr = k.toString(10);
    dom.readoutDec.textContent = decStr;
    dom.inputHex.value = state.derived.kHex;
    dom.epiKPreview.textContent = decStr.length <= 12
      ? `K = ${decStr}`
      : `K = ${state.derived.kHex.slice(0, 10)}…${state.derived.kHex.slice(-6)}`;
  }

  // =========================================================================
  // 2. Build Chronological Timeline (2009 -> 2026)
  // =========================================================================
  function buildTimelineTicks() {
    dom.tlTicks.innerHTML = '';
    YEARS.forEach((yr) => {
      const tick = document.createElement('div');
      tick.className = 'tl-tick' + (MILESTONE_YEARS.has(yr) ? ' milestone' : '');
      tick.dataset.year = String(yr);
      tick.title = yr === LIVE_YEAR
        ? `${yr} · Present Day (Live)`
        : `${yr} EOY · ${Market.HISTORY_EOY[yr]?.note || ''}`;

      const dot = document.createElement('span');
      dot.className = 'tl-tick-dot';

      const lbl = document.createElement('span');
      lbl.className = 'tl-tick-lbl';
      lbl.textContent = LABELED_YEARS.has(yr)
        ? (yr === 2009 || yr === 2026 ? String(yr) : "'" + String(yr).slice(2))
        : '';

      tick.appendChild(dot);
      tick.appendChild(lbl);
      tick.addEventListener('click', (e) => {
        e.stopPropagation();
        stopPlayback();
        setYear(yr);
      });

      dom.tlTicks.appendChild(tick);
      tickEls[yr] = tick;
    });
  }

  function setYear(yr, { silent = false } = {}) {
    const clamped = Math.max(YEARS[0], Math.min(LIVE_YEAR, Number(yr)));
    const prevActive = new Set(
      NODES.filter((n) => state.proportions?.byId[n.id]?.active).map((n) => n.id)
    );

    state.year = clamped;
    state.yearPayload = Market.getYearPayload(clamped, state.liveMarket);
    state.proportions = Market.computeProportions(state.yearPayload, state.mode);

    // Update timeline controls
    dom.timelineSlider.value = String(clamped);
    dom.tlYearNum.textContent = String(clamped);
    const isLive = clamped >= LIVE_YEAR;
    dom.tlYearTag.textContent = isLive ? 'LIVE' : 'EOY';
    dom.tlYearTag.classList.toggle('live', isLive);
    dom.timelineNote.textContent = state.proportions.note;
    dom.timelineCount.textContent = `${state.proportions.activeCount} / ${NODES.length} ${state.proportions.activeCount === 1 ? 'CHAIN' : 'CHAINS'}`;

    YEARS.forEach((y) => {
      tickEls[y]?.classList.toggle('active', y === clamped);
    });

    updateNodeTargets();
    updateSyncBadge();
    renderDetailsPanel();

    // Emit celebratory birth pulses for any newly launched chains entering this year
    if (!silent) {
      const newlyBorn = NODES.filter(
        (n) => state.proportions.byId[n.id].active && !prevActive.has(n.id)
      );
      if (newlyBorn.length > 0) {
        emitKeyPulses(newlyBorn.map((n) => n.id));
        newlyBorn.forEach((n) => {
          const ref = svgRefs.nodes[n.id];
          if (ref) {
            ref.flashRing.classList.remove('flashing');
            void ref.flashRing.getBoundingClientRect();
            ref.flashRing.classList.add('flashing');
          }
        });
      }
    }
  }

  function startPlayback() {
    if (state.playing) return;
    if (state.year >= LIVE_YEAR) {
      setYear(YEARS[0]);
    }
    state.playing = true;
    dom.btnTimelinePlay.classList.add('playing');
    dom.tlIconPlay.hidden = true;
    dom.tlIconPause.hidden = false;

    state.playTimer = setInterval(() => {
      if (state.year >= LIVE_YEAR) {
        stopPlayback();
        return;
      }
      setYear(state.year + 1);
    }, 1050);
  }

  function stopPlayback() {
    if (!state.playing) return;
    state.playing = false;
    clearInterval(state.playTimer);
    state.playTimer = null;
    dom.btnTimelinePlay.classList.remove('playing');
    dom.tlIconPlay.hidden = false;
    dom.tlIconPause.hidden = true;
  }

  // =========================================================================
  // 3. Build & Layout Constellation SVG
  // =========================================================================
  function computeStageGeometry() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const detailsW = w <= 1180 ? 312 : 374;
    const availW = Math.max(420, w - detailsW);

    state.center.x = Math.round(availW * 0.50);
    // Shifted gently upward to give the bottom chronological dock clean breathing room
    state.center.y = Math.round(h * 0.465);

    state.radii.rx = Math.max(220, Math.min(availW * 0.395, 435));
    state.radii.ry = Math.max(175, Math.min(h * 0.345, 290));

    dom.epicenter.style.left = state.center.x + 'px';
    dom.epicenter.style.top = state.center.y + 'px';

    dom.timelineDock.style.left = state.center.x + 'px';
    dom.timelineDock.style.width = Math.min(670, Math.max(360, availW - 44)) + 'px';

    const boardScale = availW < 860 ? Math.max(0.74, availW / 900) : 1;
    dom.registerBoard.style.setProperty('--board-scale', String(boardScale));
  }

  function initConstellationSvg() {
    dom.layerRings.innerHTML = '';
    dom.layerEdges.innerHTML = '';
    dom.layerNodes.innerHTML = '';

    [0.64, 1.0].forEach((mult) => {
      const ell = elSvg('ellipse', { class: 'orbit-ring' });
      dom.layerRings.appendChild(ell);
      svgRefs.rings.push({ el: ell, mult });
    });

    NODES.forEach((n, idx) => {
      const rad = (n.angleDeg * Math.PI) / 180;
      const bx = state.center.x + Math.cos(rad) * state.radii.rx;
      const by = state.center.y + Math.sin(rad) * state.radii.ry;

      state.nodePos[n.id] = {
        x: bx,
        y: by,
        baseX: bx,
        baseY: by,
        offsetX: 0,
        offsetY: 0,
        r: 30,
        targetR: 30,
        presence: 1,
        targetPresence: 1,
        phase: idx * 0.85,
        speed: 0.42 + (idx % 3) * 0.11,
      };

      const edgeGroup = elSvg('g');
      const echoPath = elSvg('path', {
        class: 'spoke-edge',
        stroke: n.color,
        'stroke-opacity': '0.16',
        'stroke-width': '1',
      });
      const mainPath = elSvg('path', {
        class: 'spoke-edge',
        stroke: n.color,
        'stroke-opacity': '0.46',
        'stroke-width': '1.6',
      });
      edgeGroup.appendChild(echoPath);
      edgeGroup.appendChild(mainPath);
      dom.layerEdges.appendChild(edgeGroup);
      svgRefs.edges[n.id] = { group: edgeGroup, main: mainPath, echo: echoPath };

      const g = elSvg('g', { class: 'node-group', 'data-id': n.id });

      const flashRing = elSvg('circle', {
        class: 'node-ring-flash',
        cx: 0,
        cy: 0,
        r: 32,
        stroke: n.color,
      });

      const shareArc = elSvg('circle', {
        class: 'node-share-arc',
        cx: 0,
        cy: 0,
        r: 35,
        stroke: n.color,
        'stroke-width': '2.2',
        transform: 'rotate(-90)',
      });

      const circleBg = elSvg('circle', {
        class: 'node-circle-bg',
        cx: 0,
        cy: 0,
        r: 30,
        stroke: n.color,
        'stroke-opacity': '0.55',
        'stroke-width': '1.6',
      });

      const rimDot = elSvg('circle', {
        cx: 21,
        cy: 21,
        r: 4.2,
        fill: n.color,
        stroke: '#070a10',
        'stroke-width': '1.8',
      });

      const iconGroup = buildChainIcon(n.id, n.color);
      const metaLine = elSvg('text', { class: 'node-meta-line', x: 0, y: 46 });

      const pillBg = elSvg('rect', {
        class: 'node-addr-pill-bg',
        x: -56,
        y: 54,
        width: 112,
        height: 19,
        rx: 5,
      });
      const addrText = elSvg('text', {
        class: 'node-addr-text',
        x: 0,
        y: 63.5,
      });

      g.appendChild(flashRing);
      g.appendChild(shareArc);
      g.appendChild(circleBg);
      g.appendChild(iconGroup);
      g.appendChild(rimDot);
      g.appendChild(metaLine);
      g.appendChild(pillBg);
      g.appendChild(addrText);
      dom.layerNodes.appendChild(g);

      svgRefs.nodes[n.id] = {
        g,
        flashRing,
        shareArc,
        circleBg,
        rimDot,
        iconGroup,
        metaLine,
        pillBg,
        addrText,
      };

      g.addEventListener('pointerdown', (e) => {
        if (!state.proportions?.byId[n.id]?.active) return;
        e.stopPropagation();
        state.draggingNode = n.id;
        state.dragMoved = false;
        state.dragStart = {
          clientX: e.clientX,
          clientY: e.clientY,
          offX: state.nodePos[n.id].offsetX,
          offY: state.nodePos[n.id].offsetY,
        };
        g.setPointerCapture?.(e.pointerId);
      });

      g.addEventListener('click', (e) => {
        if (!state.proportions?.byId[n.id]?.active) return;
        e.stopPropagation();
        if (state.dragMoved) return;
        handleNodeClick(n.id, e.shiftKey);
      });

      g.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        state.nodePos[n.id].offsetX = 0;
        state.nodePos[n.id].offsetY = 0;
        showToast(`${n.symbol} snapped back to orbit`);
      });
    });

    window.addEventListener('pointermove', (e) => {
      if (!state.draggingNode) return;
      const dx = e.clientX - state.dragStart.clientX;
      const dy = e.clientY - state.dragStart.clientY;
      if (Math.hypot(dx, dy) > 4) state.dragMoved = true;
      const pos = state.nodePos[state.draggingNode];
      pos.offsetX = state.dragStart.offX + dx;
      pos.offsetY = state.dragStart.offY + dy;
    });

    window.addEventListener('pointerup', () => {
      state.draggingNode = null;
    });

    dom.svg.addEventListener('click', () => {
      if (state.selectedIds.length > 0) {
        setSelection([]);
      }
      if (state.boardPinned) {
        setBoardPinned(false);
        closeBoard(true);
      }
    });
  }

  function updateNodeTargets() {
    if (!state.proportions) return;
    NODES.forEach((n) => {
      const p = state.proportions.byId[n.id];
      const pos = state.nodePos[n.id];
      const ref = svgRefs.nodes[n.id];
      const edge = svgRefs.edges[n.id];

      const rad = (n.angleDeg * Math.PI) / 180;
      pos.baseX = state.center.x + Math.cos(rad) * state.radii.rx;
      pos.baseY = state.center.y + Math.sin(rad) * state.radii.ry;

      pos.targetPresence = p.active ? 1 : 0;
      if (p.active) {
        pos.targetR = p.radius;
        const share = state.mode === 'vol'
          ? p.volShare
          : (state.mode === 'cap' ? p.capShare : 1 / Math.max(1, state.proportions.activeCount));
        const pctStr = state.mode === 'equal'
          ? ''
          : ` · ${(share * 100).toFixed(share < 0.01 ? 2 : (share >= 0.999 ? 0 : 1))}%`;
        const priceTxt = (state.year === 2009 && n.id === 'btc')
          ? 'Pre-mkt'
          : Market.formatPrice(p.price);
        ref.metaLine.textContent = `${n.symbol}  ${priceTxt}${pctStr}`;
        edge.main.setAttribute('stroke-width', p.edgeWidth.toFixed(2));
      }
    });
  }

  function getAddressForNode(id, fmt = state.pubkeyFormat) {
    if (!state.derived) return '';
    if (fmt === 'uncompressed') {
      if (id === 'btc') return state.derived.addresses.btc_uncompressed;
      if (id === 'zec') return state.derived.addresses.zec_uncompressed;
    }
    return state.derived.addresses[id];
  }

  function setPubkeyFormat(fmt) {
    if (fmt !== 'compressed' && fmt !== 'uncompressed') return;
    if (fmt === state.pubkeyFormat) return;
    state.pubkeyFormat = fmt;
    document.querySelectorAll('.seg-btn[data-pubfmt]').forEach((b) => {
      b.classList.toggle('active', b.dataset.pubfmt === fmt);
    });
    if (dom.btnPubFmtBoard) {
      const isUncomp = fmt === 'uncompressed';
      dom.btnPubFmtBoard.textContent = isUncomp ? 'Uncomp' : 'Comp';
      dom.btnPubFmtBoard.classList.toggle('is-uncomp', isUncomp);
    }
    updateNodeAddresses(true);
    renderDetailsPanel();
    emitKeyPulses(['btc', 'zec']);
  }

  function updateNodeAddresses(flash = false) {
    if (!state.derived) return;
    NODES.forEach((n) => {
      const ref = svgRefs.nodes[n.id];
      const addr = getAddressForNode(n.id);
      ref.addrText.textContent = truncateAddr(addr, 6, 4);

      if (flash && state.proportions?.byId[n.id]?.active) {
        ref.pillBg.classList.remove('flash');
        ref.addrText.classList.remove('flash');
        ref.flashRing.classList.remove('flashing');
        void ref.pillBg.getBoundingClientRect();
        ref.pillBg.classList.add('flash');
        ref.addrText.classList.add('flash');
        ref.flashRing.classList.add('flashing');
        clearTimeout(ref._flashT);
        ref._flashT = setTimeout(() => {
          ref.pillBg.classList.remove('flash');
          ref.addrText.classList.remove('flash');
        }, 420);
      }
    });
  }

  // =========================================================================
  // 4. Bezier Geometry & Signal Pulses
  // =========================================================================
  function bezierCurveParams(x0, y0, x1, y1, bend = 0.14) {
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const cx = mx - dy * bend;
    const cy = my + dx * bend;
    return { x0, y0, cx, cy, x1, y1 };
  }

  function evalQuadBezier(b, t) {
    const u = 1 - t;
    return {
      x: u * u * b.x0 + 2 * u * t * b.cx + t * t * b.x1,
      y: u * u * b.y0 + 2 * u * t * b.cy + t * t * b.y1,
    };
  }

  function emitKeyPulses(targetIds = null, opts = {}) {
    const now = performance.now();
    const {
      direction = 'out', // 'out' | 'in'
      colorOverride = null,
      radius = 3.8,
      duration = 380,
      onArrive = null,
    } = opts;

    let firedCallback = false;
    NODES.forEach((n) => {
      if (!state.proportions?.byId[n.id]?.active) return;
      if (targetIds && !targetIds.includes(n.id)) return;
      const dot = elSvg('circle', {
        r: String(radius),
        fill: colorOverride || n.color,
        filter: 'url(#glow-pulse)',
        opacity: '0.96',
      });
      dom.layerPulses.appendChild(dot);
      state.pulses.push({
        id: n.id,
        el: dot,
        direction,
        startTime: now,
        duration,
        onArrive: (!firedCallback && onArrive) ? (firedCallback = true, onArrive) : null,
      });
    });
  }

  function emitShockwave(color, maxRadius = 260, duration = 680) {
    const ring = elSvg('circle', {
      cx: state.center.x,
      cy: state.center.y,
      r: '26',
      fill: 'none',
      stroke: color,
      'stroke-width': '2.8',
      filter: 'url(#glow-pulse)',
      opacity: '0.9',
    });
    dom.layerPulses.appendChild(ring);
    state.waves.push({
      el: ring,
      startTime: performance.now(),
      duration,
      maxRadius,
    });
  }

  function flashBreachAllNodes() {
    dom.epicenterCompact.classList.remove('breach-flash', 'shield-flash');
    void dom.epicenterCompact.getBoundingClientRect();
    dom.epicenterCompact.classList.add('breach-flash');
    clearTimeout(flashBreachAllNodes._epiT);
    flashBreachAllNodes._epiT = setTimeout(() => {
      dom.epicenterCompact.classList.remove('breach-flash');
    }, 820);

    NODES.forEach((n) => {
      if (!state.proportions?.byId[n.id]?.active) return;
      const ref = svgRefs.nodes[n.id];
      ref.flashRing.classList.remove('flashing', 'breaching');
      ref.pillBg.classList.remove('breach');
      ref.addrText.classList.remove('breach');
      void ref.flashRing.getBoundingClientRect();
      ref.flashRing.classList.add('breaching');
      ref.pillBg.classList.add('breach');
      ref.addrText.classList.add('breach');
      clearTimeout(ref._breachT);
      ref._breachT = setTimeout(() => {
        ref.flashRing.classList.remove('breaching');
        ref.pillBg.classList.remove('breach');
        ref.addrText.classList.remove('breach');
      }, 880);
    });
  }

  function flashShieldEpicenter() {
    dom.epicenterCompact.classList.remove('breach-flash', 'shield-flash');
    void dom.epicenterCompact.getBoundingClientRect();
    dom.epicenterCompact.classList.add('shield-flash');
    clearTimeout(flashShieldEpicenter._t);
    flashShieldEpicenter._t = setTimeout(() => {
      dom.epicenterCompact.classList.remove('shield-flash');
    }, 760);
  }

  // =========================================================================
  // 5. 60fps Animation Loop (Node Births + Drift + Proportions + Pulses)
  // =========================================================================
  function tick(now) {
    const tSec = now * 0.001;

    svgRefs.rings.forEach(({ el, mult }) => {
      el.setAttribute('cx', state.center.x);
      el.setAttribute('cy', state.center.y);
      el.setAttribute('rx', (state.radii.rx * mult).toFixed(1));
      el.setAttribute('ry', (state.radii.ry * mult).toFixed(1));
    });

    const hasActiveSel = state.selectedIds.some((id) => state.proportions?.byId[id]?.active);

    NODES.forEach((n, idx) => {
      const pos = state.nodePos[n.id];
      const ref = svgRefs.nodes[n.id];
      const edge = svgRefs.edges[n.id];

      // Smooth presence & radius interpolation
      pos.presence += (pos.targetPresence - pos.presence) * 0.13;
      if (Math.abs(pos.targetPresence - pos.presence) < 0.004) {
        pos.presence = pos.targetPresence;
      }
      pos.r += (pos.targetR - pos.r) * 0.12;

      const vis = pos.presence;
      if (vis <= 0.01) {
        ref.g.style.display = 'none';
        edge.group.style.display = 'none';
        return;
      }

      ref.g.style.display = '';
      edge.group.style.display = '';
      ref.g.style.pointerEvents = pos.targetPresence > 0.5 ? 'auto' : 'none';

      const isDragged = state.draggingNode === n.id;
      const driftX = isDragged ? 0 : Math.cos(tSec * pos.speed + pos.phase) * 4.5;
      const driftY = isDragged ? 0 : Math.sin(tSec * pos.speed * 1.15 + pos.phase) * 4.5;

      const fullX = pos.baseX + pos.offsetX + driftX;
      const fullY = pos.baseY + pos.offsetY + driftY;

      // Glide smoothly outward from epicenter when born (0 -> 1)
      const easeVis = 1 - Math.pow(1 - vis, 2.4);
      pos.x = state.center.x + (fullX - state.center.x) * easeVis;
      pos.y = state.center.y + (fullY - state.center.y) * easeVis;

      const nodeScale = 0.35 + 0.65 * easeVis;
      ref.g.setAttribute(
        'transform',
        `translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}) scale(${nodeScale.toFixed(3)})`
      );

      const isSelected = state.selectedIds.includes(n.id);
      const baseOpacity = hasActiveSel && !isSelected ? 0.32 : 1.0;
      ref.g.style.opacity = (baseOpacity * vis).toFixed(3);

      const r = pos.r;
      ref.circleBg.setAttribute('r', r.toFixed(1));
      ref.flashRing.setAttribute('r', (r + 2).toFixed(1));

      const arcR = r + 4.5;
      const circ = 2 * Math.PI * arcR;
      const p = state.proportions?.byId[n.id];
      const share = p && p.active
        ? (state.mode === 'vol' ? p.volShare : (state.mode === 'cap' ? p.capShare : 1 / Math.max(1, state.proportions.activeCount)))
        : 0.125;
      const arcFrac = Math.max(0.06, Math.min(1, share));
      ref.shareArc.setAttribute('r', arcR.toFixed(1));
      ref.shareArc.setAttribute('stroke-dasharray', `${(circ * arcFrac).toFixed(1)} ${circ.toFixed(1)}`);

      const pipOff = r * 0.707;
      ref.rimDot.setAttribute('cx', pipOff.toFixed(1));
      ref.rimDot.setAttribute('cy', pipOff.toFixed(1));

      const iconScale = Math.max(0.82, Math.min(1.32, r / 30));
      ref.iconGroup.setAttribute('transform', `scale(${iconScale.toFixed(3)})`);

      const labelY = r + 18;
      ref.metaLine.setAttribute('y', labelY.toFixed(1));
      ref.pillBg.setAttribute('y', (labelY + 7).toFixed(1));
      ref.addrText.setAttribute('y', (labelY + 16.5).toFixed(1));

      const bend = (idx % 2 === 0 ? 1 : -1) * 0.12;
      const bMain = bezierCurveParams(state.center.x, state.center.y, pos.x, pos.y, bend);
      const bEcho = bezierCurveParams(state.center.x, state.center.y, pos.x, pos.y, -bend * 0.75);
      edge.main.setAttribute('d', `M ${bMain.x0} ${bMain.y0} Q ${bMain.cx.toFixed(1)} ${bMain.cy.toFixed(1)} ${bMain.x1.toFixed(1)} ${bMain.y1.toFixed(1)}`);
      edge.echo.setAttribute('d', `M ${bEcho.x0} ${bEcho.y0} Q ${bEcho.cx.toFixed(1)} ${bEcho.cy.toFixed(1)} ${bEcho.x1.toFixed(1)} ${bEcho.y1.toFixed(1)}`);

      edge.group.style.opacity = vis.toFixed(3);
      edge.main.classList.toggle('dimmed', hasActiveSel && !isSelected);
      edge.echo.classList.toggle('dimmed', hasActiveSel && !isSelected);
      edge.main.classList.toggle('highlighted', isSelected);
      ref.circleBg.setAttribute('stroke-width', isSelected ? '2.6' : '1.6');
      ref.circleBg.setAttribute('stroke-opacity', isSelected ? '1' : '0.58');
    });

    for (let i = state.pulses.length - 1; i >= 0; i--) {
      const pulse = state.pulses[i];
      const rawT = Math.max(0, (now - pulse.startTime) / pulse.duration);
      if (rawT >= 1) {
        pulse.el.remove();
        state.pulses.splice(i, 1);
        if (typeof pulse.onArrive === 'function') {
          pulse.onArrive();
        }
        continue;
      }
      const easeT = pulse.direction === 'in'
        ? Math.pow(rawT, 1.55)
        : 1 - Math.pow(1 - rawT, 2.2);
      const tCurve = pulse.direction === 'in' ? (1 - easeT) : easeT;
      const idx = NODES.findIndex((n) => n.id === pulse.id);
      const pos = state.nodePos[pulse.id];
      const bend = (idx % 2 === 0 ? 1 : -1) * 0.12;
      const bMain = bezierCurveParams(state.center.x, state.center.y, pos.x, pos.y, bend);
      const pt = evalQuadBezier(bMain, tCurve);
      pulse.el.setAttribute('cx', pt.x.toFixed(1));
      pulse.el.setAttribute('cy', pt.y.toFixed(1));
      pulse.el.setAttribute('opacity', (1 - rawT * 0.35).toFixed(2));
    }

    for (let i = state.waves.length - 1; i >= 0; i--) {
      const wv = state.waves[i];
      const rawT = Math.max(0, (now - wv.startTime) / wv.duration);
      if (rawT >= 1) {
        wv.el.remove();
        state.waves.splice(i, 1);
        continue;
      }
      const easeT = 1 - Math.pow(1 - rawT, 2.4);
      const curR = 26 + (wv.maxRadius - 26) * easeT;
      wv.el.setAttribute('cx', state.center.x);
      wv.el.setAttribute('cy', state.center.y);
      wv.el.setAttribute('r', curR.toFixed(1));
      wv.el.setAttribute('stroke-width', (2.8 * (1 - rawT * 0.72)).toFixed(2));
      wv.el.setAttribute('opacity', (0.88 * (1 - rawT)).toFixed(2));
    }

    requestAnimationFrame(tick);
  }

  // =========================================================================
  // 6. Key Updates & Register Hover / Pin Lifecycle
  // =========================================================================
  function updateKey(newK, { pulse = true } = {}) {
    let k = newK % Crypto.N;
    if (k <= 0n) k = 1n;
    state.k = k;
    state.derived = Crypto.deriveAll(k);
    renderBitGrid();
    updateNodeAddresses(pulse);
    renderDetailsPanel();
    if (pulse) emitKeyPulses();
  }

  function openBoard() {
    clearTimeout(state.closeTimer);
    if (!state.boardOpen) {
      state.boardOpen = true;
      dom.epicenter.classList.add('open');
    }
  }

  function closeBoard(force = false) {
    clearTimeout(state.closeTimer);
    if (!force && (state.boardPinned || state.painting || document.activeElement === dom.inputHex)) {
      return;
    }
    state.boardOpen = false;
    dom.epicenter.classList.remove('open');
  }

  function scheduleCloseBoard() {
    clearTimeout(state.closeTimer);
    state.closeTimer = setTimeout(() => closeBoard(false), 260);
  }

  function setBoardPinned(pinned) {
    state.boardPinned = pinned;
    dom.btnPin.classList.toggle('pinned', pinned);
    dom.btnPin.textContent = pinned ? 'Pinned' : 'Pin';
    if (pinned) openBoard();
  }

  function bindEpicenterEvents() {
    dom.epicenter.addEventListener('pointerenter', openBoard);
    dom.epicenter.addEventListener('pointerleave', scheduleCloseBoard);

    dom.epicenterCompact.addEventListener('click', (e) => {
      e.stopPropagation();
      setBoardPinned(true);
    });

    dom.btnPin.addEventListener('click', (e) => {
      e.stopPropagation();
      setBoardPinned(!state.boardPinned);
    });

    dom.registerBoard.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    dom.registerBoard.querySelectorAll('.reg-btn[data-action]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.dataset.action;
        const mask256 = (1n << 256n) - 1n;
        if (act === 'k1') updateKey(1n);
        else if (act === 'k3') updateKey(3n);
        else if (act === 'inc1') updateKey(state.k + 1n >= Crypto.N ? 1n : state.k + 1n);
        else if (act === 'dec1') updateKey(state.k <= 1n ? Crypto.N - 1n : state.k - 1n);
        else if (act === 'shl') {
          let next = (state.k << 1n) & mask256;
          if (next === 0n || next >= Crypto.N) next = (next % Crypto.N) || 1n;
          updateKey(next);
        } else if (act === 'shr') {
          let next = state.k >> 1n;
          if (next <= 0n) next = 1n;
          updateKey(next);
        } else if (act === 'not') {
          let next = (~state.k) & mask256;
          if (next >= Crypto.N) next = next % Crypto.N;
          if (next <= 0n) next = 1n;
          updateKey(next);
        } else if (act === 'rand') {
          updateKey(Crypto.randomScalar256());
        }
      });
    });

    dom.inputHex.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const raw = dom.inputHex.value.trim();
        try {
          let parsed;
          if (/^0x[0-9a-fA-F]+$/.test(raw)) parsed = BigInt(raw);
          else if (/^[0-9a-fA-F]{1,64}$/.test(raw) && /[a-fA-F]/.test(raw)) parsed = BigInt('0x' + raw);
          else if (/^\d+$/.test(raw)) parsed = BigInt(raw);
          else throw new Error('Invalid scalar');
          updateKey(parsed);
          dom.inputHex.blur();
        } catch (_) {
          showToast('Enter a valid hex (0x...) or decimal integer');
          dom.inputHex.value = state.derived.kHex;
        }
      } else if (e.key === 'Escape') {
        dom.inputHex.value = state.derived.kHex;
        dom.inputHex.blur();
      }
    });

    dom.readoutDec.addEventListener('click', () => {
      copyText(state.k.toString(10), 'Copied decimal K');
    });

    window.addEventListener('keydown', (e) => {
      if (document.activeElement === dom.inputHex) return;
      if (e.key === 'Escape') {
        if (state.boardOpen) {
          setBoardPinned(false);
          closeBoard(true);
        } else if (state.selectedIds.length > 0) {
          setSelection([]);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stopPlayback();
        setYear(state.year - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stopPlayback();
        setYear(state.year + 1);
      }
    });
  }

  // =========================================================================
  // 7. Selection & Arkham-Style DETAILS Drawer
  // =========================================================================
  function handleNodeClick(id, shiftKey) {
    if (shiftKey || state.activeTab === 'delta') {
      if (state.selectedIds.includes(id)) {
        if (state.activeTab === 'delta') return; // keep a valid pair in Nonce Delta mode
        setSelection(state.selectedIds.filter((x) => x !== id));
      } else if (state.selectedIds.length === 0) {
        setSelection([id]);
      } else if (state.selectedIds.length === 1) {
        setSelection([state.selectedIds[0], id]);
      } else {
        state.deltaRevealed = false;
        setSelection([state.selectedIds[1], id]);
      }
    } else {
      if (state.selectedIds.length === 1 && state.selectedIds[0] === id) {
        setSelection([]);
      } else {
        setSelection([id]);
      }
    }
  }

  function setSelection(ids) {
    state.selectedIds = ids;
    const isEthZec = ids.length === 2 && ids.includes('eth') && ids.includes('zec');
    dom.btnCompareEthZec.classList.toggle('active', isEthZec);
    dom.btnClearSelection.hidden = ids.length === 0 && state.activeTab === 'details';
    renderDetailsPanel();
  }

  function setActiveTab(tab) {
    state.activeTab = tab;
    dom.tabDetails.classList.toggle('active', tab === 'details');
    dom.tabDelta.classList.toggle('active', tab === 'delta');

    if (tab === 'delta') {
      // Ensure we have two chains spotlighted (defaulting to ETH <-> ZEC)
      if (state.selectedIds.length < 2) {
        const defaultPair = state.selectedIds.length === 1
          ? [state.selectedIds[0], state.selectedIds[0] === 'eth' ? 'zec' : 'eth']
          : ['eth', 'zec'];
        state.selectedIds = defaultPair;
      }
      // Make sure both selected nodes exist in the active timeline year
      const [idA, idB] = state.selectedIds;
      if (!state.proportions?.byId[idA]?.active || !state.proportions?.byId[idB]?.active) {
        stopPlayback();
        setYear(LIVE_YEAR, { silent: true });
      }
      const isEthZec = state.selectedIds.includes('eth') && state.selectedIds.includes('zec');
      dom.btnCompareEthZec.classList.toggle('active', isEthZec);
      dom.btnClearSelection.hidden = false;
    } else {
      dom.btnClearSelection.hidden = state.selectedIds.length === 0;
    }
    renderDetailsPanel();
  }

  function computeCurrentDeltaPair() {
    const [idA, idB] = state.selectedIds.length === 2 ? state.selectedIds : ['eth', 'zec'];
    const nA = NODES.find((n) => n.id === idA);
    const nB = NODES.find((n) => n.id === idB);

    const txA = Crypto.hashTxForChain(idA, `${nA.symbol}:tx:${state.deltaTxSeq}:${getAddressForNode(idA)}`);
    const txB = Crypto.hashTxForChain(idB, `${nB.symbol}:tx:${state.deltaTxSeq}:${getAddressForNode(idB)}`);

    const nonceA = state.deltaMode === 'shared'
      ? state.deltaNonce
      : Crypto.deriveUniqueNonce(state.k, txA.z, `${idA}:${state.deltaTxSeq}`);
    const nonceB = state.deltaMode === 'shared'
      ? state.deltaNonce
      : Crypto.deriveUniqueNonce(state.k, txB.z, `${idB}:${state.deltaTxSeq}`);

    const sigA = Crypto.ecdsaSign(state.k, txA.z, nonceA);
    const sigB = Crypto.ecdsaSign(state.k, txB.z, nonceB);
    const pubX = BigInt('0x' + state.derived.xHex);
    const recovery = Crypto.recoverCrossChainKey(sigA, txA.z, sigB, txB.z, pubX);

    return { nA, nB, txA, txB, sigA, sigB, recovery };
  }

  function triggerDeltaSum() {
    const pair = computeCurrentDeltaPair();
    const pairIds = [pair.nA.id, pair.nB.id];

    // Phase 1: Send glowing signature pulses INWARD from both outer nodes into [SECP256K1]
    emitKeyPulses(pairIds, {
      direction: 'in',
      colorOverride: state.deltaMode === 'shared' ? '#fbbf24' : '#38bdf8',
      radius: 4.5,
      duration: 460,
      onArrive: () => {
        state.deltaRevealed = true;
        if (pair.recovery.verified) {
          // Phase 2A: Phase-cancellation breach! Shockwave + crimson cascade to ALL active chains
          emitShockwave('#f43f5e', 290, 720);
          flashBreachAllNodes();
          emitKeyPulses(null, {
            direction: 'out',
            colorOverride: '#f43f5e',
            radius: 4.4,
            duration: 520,
          });
          showToast('Phase cancellation matched K — all active chains unlocked');
        } else {
          // Phase 2B: RFC 6979 defense holds — calm green/cyan shield wave
          emitShockwave('#22c55e', 175, 620);
          flashShieldEpicenter();
          showToast('Distinct nonces (rA ≠ rB) — key K remains sealed');
        }
        renderDetailsPanel();
      },
    });
  }

  function renderNonceDeltaPanel() {
    const pair = computeCurrentDeltaPair();
    const { nA, nB, txA, txB, sigA, sigB, recovery } = pair;
    const isShared = state.deltaMode === 'shared';

    dom.tabDetails.textContent = 'DETAILS';

    let resultHtml = '';
    if (state.deltaRevealed) {
      if (recovery.verified) {
        resultHtml = `
          <div class="nd-result breach">
            <div class="nd-result-head">
              <span>KEY EXTRACTED</span>
              <span>256 / 256 BITS MATCH</span>
            </div>
            <div class="nd-formula">k = (zA − zB) · (sA − sB)⁻¹ mod n<br/>K = r⁻¹ · (sA · k − zA) mod n</div>
            <div class="nd-recovered-k" data-copy="${recovery.recoveredKeyHex}" data-label="Recovered private key K" title="Click to copy recovered key K">
              <b>K</b> ${recovery.recoveredKeyHex}
            </div>
            <div class="nd-summary">
              Neither <strong>${nA.symbol}</strong> nor <strong>${nB.symbol}</strong> reused a nonce on its own chain—yet summing their delta at <strong>[SECP256K1]</strong> extracted <strong>K</strong> across all ${state.proportions.activeCount} chains.
            </div>
          </div>
        `;
      } else {
        resultHtml = `
          <div class="nd-result sealed">
            <div class="nd-result-head">
              <span>NO CANCELLATION</span>
              <span>KEY SEALED</span>
            </div>
            <div class="nd-formula">rA ≠ rB &nbsp;⇒&nbsp; kA ≠ kB (RFC 6979)</div>
            <div class="nd-summary">
              Because each chain derived its nonce from both <strong>K</strong> and its unique tx digest <strong>z</strong>, the two signatures cannot phase-cancel at the epicenter.
            </div>
          </div>
        `;
      }
    } else {
      resultHtml = `
        <div class="d-callout">
          Like two parallel DAW sends with different FX chains, both ledgers look <strong>safe in isolation</strong>. Click <strong>Sum Delta</strong> to combine both return signals at <strong>[SECP256K1]</strong>.
        </div>
      `;
    }

    dom.detailsBody.innerHTML = `
      <div class="d-section">
        <div class="nd-mode-bar" role="group" aria-label="Nonce mode">
          <button class="nd-mode-btn ${isShared ? 'active vuln' : ''}" data-nd-mode="shared">Shared k (kA = kB)</button>
          <button class="nd-mode-btn ${!isShared ? 'active safe' : ''}" data-nd-mode="rfc6979">RFC 6979 (kA ≠ kB)</button>
        </div>
      </div>

      <div class="d-section">
        <div class="nd-track">
          <div class="nd-track-head">
            <span class="nd-track-title" style="color:${nA.color}">${nA.symbol} <span class="nd-fx-tag">· ${txA.hashName} FX</span></span>
            <span class="nd-safe-pill">1 TX · SAFE ALONE</span>
          </div>
          <div class="nd-kv"><span class="k">zA</span><span class="v">${truncateAddr(txA.zHex, 12, 8)}</span></div>
          <div class="nd-kv"><span class="k">rA</span><span class="v ${isShared ? 'collide' : ''}">${truncateAddr(sigA.rHex, 12, 8)}</span></div>
          <div class="nd-kv"><span class="k">sA</span><span class="v">${truncateAddr(sigA.sHex, 12, 8)}</span></div>
        </div>

        <div class="nd-track">
          <div class="nd-track-head">
            <span class="nd-track-title" style="color:${nB.color}">${nB.symbol} <span class="nd-fx-tag">· ${txB.hashName} FX</span></span>
            <span class="nd-safe-pill">1 TX · SAFE ALONE</span>
          </div>
          <div class="nd-kv"><span class="k">zB</span><span class="v">${truncateAddr(txB.zHex, 12, 8)}</span></div>
          <div class="nd-kv"><span class="k">rB</span><span class="v ${isShared ? 'collide' : ''}">${truncateAddr(sigB.rHex, 12, 8)}</span></div>
          <div class="nd-kv"><span class="k">sB</span><span class="v">${truncateAddr(sigB.sHex, 12, 8)}</span></div>
        </div>
      </div>

      <div class="d-section">
        <div class="nd-actions">
          <button id="btn-sum-delta" class="nd-sum-btn ${isShared ? '' : 'safe-mode'}">
            ${isShared ? 'SUM DELTA AT EPICENTER' : 'TEST DELTA AT EPICENTER'}
          </button>
          <button id="btn-reroll-nonce" class="nd-reroll-btn" title="Generate fresh transaction digests and nonce">New Tx</button>
        </div>
      </div>

      <div class="d-section">
        ${resultHtml}
      </div>
    `;

    wireCopyBoxes();

    dom.detailsBody.querySelectorAll('[data-nd-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.ndMode;
        if (nextMode === state.deltaMode) return;
        state.deltaMode = nextMode;
        state.deltaRevealed = false;
        renderDetailsPanel();
      });
    });

    document.getElementById('btn-sum-delta')?.addEventListener('click', () => {
      triggerDeltaSum();
    });

    document.getElementById('btn-reroll-nonce')?.addEventListener('click', () => {
      state.deltaNonce = Crypto.randomScalar256();
      state.deltaTxSeq += 1;
      state.deltaRevealed = false;
      renderDetailsPanel();
      showToast(`Signed fresh ${nA.symbol} & ${nB.symbol} tx #${state.deltaTxSeq}`);
    });
  }

  function renderDetailsPanel() {
    if (!state.derived || !state.proportions) return;
    if (state.activeTab === 'delta') {
      renderNonceDeltaPanel();
      return;
    }

    const prop = state.proportions;
    const d = state.derived;
    const periodTag = prop.isLive ? '2026 · LIVE' : `${prop.year} EOY`;
    const deltaLabel = prop.isLive ? '24H CHANGE' : 'YOY CHANGE';

    // CASE A: Dual-Node Comparison (e.g., ETH <-> ZEC)
    if (state.selectedIds.length === 2) {
      const [idA, idB] = state.selectedIds;
      const nA = NODES.find((n) => n.id === idA);
      const nB = NODES.find((n) => n.id === idB);
      const pA = prop.byId[idA];
      const pB = prop.byId[idB];
      const addrA = getAddressForNode(idA);
      const addrB = getAddressForNode(idB);
      const bothLive = pA.active && pB.active;

      dom.tabDetails.textContent = `${nA.symbol} ↔ ${nB.symbol}`;
      dom.detailsBody.innerHTML = `
        <div class="d-section">
          <div class="d-callout">
            <strong>Same integer K. Two separate worlds.</strong><br/>
            ${bothLive
              ? `Anyone holding this single 256-bit key on <strong>${nA.name}</strong> silently holds full signing authority over the corresponding <strong>${nB.name}</strong> wallet—even though the two addresses look completely unrelated.`
              : `Even in <strong>${prop.year}</strong> (before ${!pA.active ? nA.name : nB.name} launched), integer <strong>K</strong> already pre-determines both future wallets on secp256k1.`}
          </div>
        </div>

        <div class="d-section">
          <div class="d-addr-caption">
            <span style="color:${nA.color};font-weight:600">${nA.symbol} · ${nA.name}${pA.active ? '' : ` (launches ${nA.launchYear})`}</span>
            <span class="d-copy-hint">click to copy</span>
          </div>
          <div class="d-addr-box" data-copy="${addrA}" data-label="${nA.symbol} address">${addrA}</div>

          <div class="d-addr-caption" style="margin-top:4px">
            <span style="color:${nB.color};font-weight:600">${nB.symbol} · ${nB.name}${pB.active ? '' : ` (launches ${nB.launchYear})`}</span>
            <span class="d-copy-hint">click to copy</span>
          </div>
          <div class="d-addr-box" data-copy="${addrB}" data-label="${nB.symbol} address">${addrB}</div>
        </div>

        <div class="d-section">
          <div class="d-row"><span class="d-label">SNAPSHOT</span><span class="d-val cyan">${periodTag}</span></div>
          ${bothLive ? `
            <div class="d-row"><span class="d-label">CAP RATIO (${nA.symbol}/${nB.symbol})</span><span class="d-val cyan">${Market.formatRatio(pA.marketCap, pB.marketCap)}</span></div>
            <div class="d-row"><span class="d-label">VOL RATIO (${nA.symbol}/${nB.symbol})</span><span class="d-val">${Market.formatRatio(pA.volume24h, pB.volume24h)}</span></div>
            <div class="d-row"><span class="d-label">PRICE RATIO</span><span class="d-val">${Market.formatRatio(pA.price, pB.price)}</span></div>
            <div class="d-row"><span class="d-label">COMBINED RING CAP</span><span class="d-val">${Market.formatCompactUsd(pA.marketCap + pB.marketCap)} (${(((pA.marketCap + pB.marketCap) / prop.totalCap) * 100).toFixed(1)}%)</span></div>
          ` : `
            <div class="d-row"><span class="d-label">STATUS</span><span class="d-val" style="color:#94a3b8">Scrub to ≥ ${Math.max(nA.launchYear, nB.launchYear)} for ratios</span></div>
          `}
        </div>

        <div class="d-section">
          <div class="d-label">SHARED CURVE POINT Q = K·G</div>
          <div class="d-coord-box"><b>X</b> ${d.xHex}<br/><b>Y</b> ${d.yHex}</div>
        </div>
      `;
      wireCopyBoxes();
      return;
    }

    // CASE B: Single Outer Node Selected
    if (state.selectedIds.length === 1) {
      const id = state.selectedIds[0];
      const n = NODES.find((x) => x.id === id);
      const p = prop.byId[id];
      const addr = getAddressForNode(id);
      const isUncomp = state.pubkeyFormat === 'uncompressed';
      const supportsUncompP2PKH = id === 'btc' || id === 'zec';
      const altFmt = isUncomp ? 'compressed' : 'uncompressed';
      const altAddr = supportsUncompP2PKH ? getAddressForNode(id, altFmt) : null;
      const fmtNote = supportsUncompP2PKH
        ? (isUncomp ? 'Uncompressed P2PKH (65 B · 04 || X || Y)' : 'Compressed P2PKH (33 B · 02/03 || X)')
        : (id === 'eth' || id === 'bnb' || id === 'hype' || id === 'trx')
          ? `${n.pubkeyType} (64 B X‖Y invariant)`
          : `${n.pubkeyType} (compressed/x-only spec)`;
      const chgClass = p.change24h >= 0 ? 'pos' : 'neg';
      const chgStr = p.change24h === 0 && !prop.isLive
        ? 'Launch year'
        : `${p.change24h >= 0 ? '+' : ''}${p.change24h.toFixed(Math.abs(p.change24h) >= 100 ? 0 : 2)}%`;

      const activePeers = NODES.filter((x) => x.id !== id && prop.byId[x.id].active).slice(0, 5);
      const metricKey = state.mode === 'vol' ? 'volume24h' : 'marketCap';
      const activeList = NODES.filter((x) => prop.byId[x.id].active);
      const maxVal = Math.max(10, ...activeList.map((x) => prop.byId[x.id][metricKey]));

      const peerRows = activePeers.map((peer) => {
        const pp = prop.byId[peer.id];
        const ratio = p.active ? Market.formatRatio(p[metricKey], pp[metricKey]) : '—';
        const barPct = Math.max(4, Math.round((Math.log10(Math.max(1, pp[metricKey])) / Math.log10(maxVal)) * 100));
        return `
          <div class="d-ratio-item" style="cursor:pointer" data-compare="${peer.id}" title="Click to compare ${n.symbol} vs ${peer.symbol}">
            <span style="color:${peer.color};font-weight:600">${peer.symbol}</span>
            <div class="d-ratio-bar-track"><div class="d-ratio-bar-fill" style="width:${barPct}%;background:${peer.color}"></div></div>
            <span style="text-align:right;color:#cbd5e1">${ratio}</span>
          </div>
        `;
      }).join('');

      dom.tabDetails.textContent = `NODE · ${n.symbol}`;
      dom.detailsBody.innerHTML = `
        <div class="d-section">
          <div class="d-chain-header">
            <span class="d-swatch" style="background:${n.color};box-shadow:0 0 10px ${n.color}"></span>
            <span class="d-chain-name">${n.name}</span>
            <span class="d-chain-sym">${n.symbol}</span>
          </div>
          <div class="d-row"><span class="d-label">SNAPSHOT</span><span class="d-val cyan">${periodTag}</span></div>
          ${p.active ? `
            <div class="d-row"><span class="d-label">PRICE</span><span class="d-val">${state.year === 2009 && n.id === 'btc' ? '$0.0009 (Pre-mkt)' : Market.formatPrice(p.price)}</span></div>
            <div class="d-row"><span class="d-label">${deltaLabel}</span><span class="d-val ${p.change24h === 0 && !prop.isLive ? '' : chgClass}">${chgStr}</span></div>
            <div class="d-row"><span class="d-label">MARKET CAP</span><span class="d-val">${Market.formatCompactUsd(p.marketCap)}</span></div>
            <div class="d-row"><span class="d-label">24H VOLUME</span><span class="d-val">${Market.formatCompactUsd(p.volume24h)}</span></div>
            <div class="d-row"><span class="d-label">RING SHARE (CAP)</span><span class="d-val cyan">${(p.capShare * 100).toFixed(p.capShare >= 0.999 ? 0 : (p.capShare < 0.01 ? 2 : 1))}%</span></div>
            <div class="d-row"><span class="d-label">RING SHARE (VOL)</span><span class="d-val">${(p.volShare * 100).toFixed(p.volShare >= 0.999 ? 0 : (p.volShare < 0.01 ? 2 : 1))}%</span></div>
          ` : `
            <div class="d-callout" style="margin-top:4px">
              <strong>${n.name}</strong> had not launched yet in <strong>${prop.year}</strong> (joins secp256k1 in <strong>${n.launchYear}</strong>).
            </div>
          `}
        </div>

        <div class="d-section">
          <div class="d-addr-caption">
            <span>DERIVED WALLET FOR CURRENT K${supportsUncompP2PKH ? (isUncomp ? ' · UNCOMP' : ' · COMP') : ''}</span>
            <span class="d-copy-hint">click to copy</span>
          </div>
          <div class="d-addr-box" data-copy="${addr}" data-label="${n.symbol} ${supportsUncompP2PKH ? state.pubkeyFormat + ' ' : ''}address">${addr}</div>
          ${altAddr ? `
            <div class="d-addr-caption" style="margin-top:6px">
              <span>${isUncomp ? 'COMPRESSED P2PKH (02/03)' : 'UNCOMPRESSED P2PKH (04)'}</span>
              <span class="d-copy-hint">click to copy</span>
            </div>
            <div class="d-addr-box" style="opacity:0.82" data-copy="${altAddr}" data-label="${n.symbol} ${altFmt} address">${altAddr}</div>
          ` : ''}
          <div class="d-row" style="margin-top:4px"><span class="d-label">ENCODING</span><span class="d-val" style="font-size:10px;color:#94a3b8">${fmtNote}</span></div>
        </div>

        ${activePeers.length > 0 ? `
          <div class="d-section">
            <div class="d-addr-caption">
              <span>${n.symbol} RATIO VS ACTIVE PEERS (${state.mode === 'vol' ? '24H VOL' : 'CAP'})</span>
              <span class="d-copy-hint">click to compare</span>
            </div>
            <div class="d-ratio-list">${peerRows}</div>
          </div>
        ` : ''}
      `;
      wireCopyBoxes();
      dom.detailsBody.querySelectorAll('[data-compare]').forEach((row) => {
        row.addEventListener('click', () => {
          setSelection([id, row.dataset.compare]);
        });
      });
      return;
    }

    // CASE C: Overview (Epicenter Focus)
    dom.tabDetails.textContent = prop.isLive ? 'DETAILS' : `${prop.year} EOY`;
    const activeNodes = NODES.filter((n) => prop.byId[n.id].active);
    const sortedActive = [...activeNodes].sort((a, b) => {
      const k = state.mode === 'vol' ? 'volume24h' : 'marketCap';
      return prop.byId[b.id][k] - prop.byId[a.id][k];
    });

    const topBars = sortedActive.slice(0, 6).map((n) => {
      const p = prop.byId[n.id];
      const share = state.mode === 'vol' ? p.volShare : p.capShare;
      const pct = (share * 100).toFixed(share >= 0.999 ? 0 : (share < 0.01 ? 2 : 1));
      const width = Math.max(3, Math.round(share * 100));
      return `
        <div class="d-ratio-item" style="cursor:pointer" data-select="${n.id}" title="Inspect ${n.name}">
          <span style="color:${n.color};font-weight:600">${n.symbol}</span>
          <div class="d-ratio-bar-track"><div class="d-ratio-bar-fill" style="width:${width}%;background:${n.color}"></div></div>
          <span style="text-align:right;color:#cbd5e1">${pct}%</span>
        </div>
      `;
    }).join('');

    dom.detailsBody.innerHTML = `
      <div class="d-section">
        <div class="d-row"><span class="d-label">PERIOD</span><span class="d-val cyan">${periodTag}</span></div>
        <div class="d-row"><span class="d-label">ACTIVE CHAINS</span><span class="d-val">${prop.activeCount} / ${NODES.length}</span></div>
        <div class="d-row"><span class="d-label">RING MARKET CAP</span><span class="d-val">${Market.formatCompactUsd(prop.totalCap)}</span></div>
        <div class="d-row"><span class="d-label">RING 24H VOLUME</span><span class="d-val">${Market.formatCompactUsd(prop.totalVol)}</span></div>
        <div class="d-row"><span class="d-label">ACTIVE REGISTER</span><span class="d-val pos">${popcount256(state.k)} / 256 bits</span></div>
      </div>

      <div class="d-section">
        <div class="d-addr-caption">
          <span>SIMULTANEOUS POINT Q = K·G</span>
          <span class="d-copy-hint">click to copy</span>
        </div>
        <div class="d-coord-box ${state.pubkeyFormat === 'compressed' ? 'is-active' : ''}" data-copy="${d.pubCompressedHex}" data-label="Compressed pubkey (33 B)" style="cursor:pointer" title="Click to copy compressed 33-byte public key (02/03 || X)">
          <b>COMP (33B)</b> ${d.pubCompressedHex}
        </div>
        <div class="d-coord-box ${state.pubkeyFormat === 'uncompressed' ? 'is-active' : ''}" data-copy="${d.pubUncompressedHex}" data-label="Uncompressed pubkey (65 B)" style="cursor:pointer;margin-top:5px" title="Click to copy uncompressed 65-byte public key (04 || X || Y)">
          <b>UNCOMP (65B)</b> ${d.pubUncompressedHex}
        </div>
      </div>

      <div class="d-section">
        <div class="d-addr-caption">
          <span>PROPORTIONAL SHARE (${state.mode === 'vol' ? '24H VOL' : 'MARKET CAP'})</span>
          <span class="d-copy-hint">click node</span>
        </div>
        <div class="d-ratio-list">${topBars}</div>
      </div>

      <div class="d-section">
        <div class="d-callout">
          ${prop.year === 2009
            ? 'In <strong>2009</strong>, secp256k1 secured a single network: <strong>Bitcoin</strong>. Press Play below to watch the multi-chain monoculture form around this exact 256-bit register.'
            : 'Hover <strong>[ SECP256K1 ]</strong> to flip bits in the 256-bit register, or scrub the <strong>2009 → 2026</strong> timeline to watch how the ecosystem converged onto one curve.'}
        </div>
      </div>
    `;
    wireCopyBoxes();
    dom.detailsBody.querySelectorAll('[data-select]').forEach((row) => {
      row.addEventListener('click', () => setSelection([row.dataset.select]));
    });
  }

  function wireCopyBoxes() {
    dom.detailsBody.querySelectorAll('[data-copy]').forEach((box) => {
      box.addEventListener('click', () => {
        copyText(box.dataset.copy, box.dataset.label || 'Copied');
      });
    });
  }

  // =========================================================================
  // 8. Hourly Market Data Sync (2026 Live Feed)
  // =========================================================================
  async function syncMarket(force = false) {
    const now = Date.now();
    if (force && now - state.lastRefreshClick < 5000) return;
    if (force) state.lastRefreshClick = now;

    dom.btnRefresh.classList.add('spinning');
    try {
      const payload = await Market.loadMarket(force);
      state.liveMarket = payload;
      if (state.year >= LIVE_YEAR) {
        setYear(LIVE_YEAR, { silent: true });
      } else {
        updateSyncBadge();
      }

      clearTimeout(state.lastSyncTimer);
      const age = Math.max(0, Date.now() - payload.fetchedAt);
      const nextIn = Math.max(60000, Market.TTL_MS - age);
      state.lastSyncTimer = setTimeout(() => syncMarket(false), nextIn);
    } finally {
      dom.btnRefresh.classList.remove('spinning');
    }
  }

  function updateSyncBadge() {
    if (state.year < LIVE_YEAR) {
      dom.syncDot.className = 'sync-dot eoy';
      dom.syncLabel.textContent = `EOY · ${state.year}`;
      dom.syncPill.classList.add('clickable');
      dom.syncPill.title = `Viewing ${state.year} EOY snapshot — click to jump back to 2026 Live feed`;
      return;
    }

    dom.syncPill.classList.remove('clickable');
    if (!state.liveMarket) return;
    const isLive = state.liveMarket.source === 'live';
    dom.syncDot.className = 'sync-dot ' + (isLive ? 'live' : 'baseline');
    const dt = new Date(state.liveMarket.fetchedAt);
    const hhmm = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (isLive) {
      dom.syncLabel.textContent = `LIVE · ${hhmm}`;
      dom.syncPill.title = `Live CoinGecko snapshot fetched at ${hhmm} (auto-refreshes every 1h)`;
    } else {
      dom.syncLabel.textContent = 'BASELINE';
      dom.syncPill.title = 'Offline / rate-limited fallback snapshot. Click refresh to retry live CoinGecko API.';
    }
  }

  // =========================================================================
  // 9. Wire HUD & Timeline Controls, then Boot
  // =========================================================================
  function bindHudControls() {
    document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode;
        if (mode === state.mode) return;
        state.mode = mode;
        document.querySelectorAll('.seg-btn[data-mode]').forEach((b) => {
          b.classList.toggle('active', b.dataset.mode === mode);
        });
        if (state.yearPayload) {
          state.proportions = Market.computeProportions(state.yearPayload, state.mode);
          updateNodeTargets();
          renderDetailsPanel();
        }
      });
    });

    document.querySelectorAll('.seg-btn[data-pubfmt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setPubkeyFormat(btn.dataset.pubfmt);
      });
    });

    if (dom.btnPubFmtBoard) {
      dom.btnPubFmtBoard.addEventListener('click', (e) => {
        e.stopPropagation();
        setPubkeyFormat(state.pubkeyFormat === 'compressed' ? 'uncompressed' : 'compressed');
      });
    }

    dom.btnCompareEthZec.addEventListener('click', () => {
      const already = state.selectedIds.length === 2 &&
        state.selectedIds.includes('eth') &&
        state.selectedIds.includes('zec');
      setSelection(already ? [] : ['eth', 'zec']);
    });

    dom.btnClearSelection.addEventListener('click', () => {
      state.deltaRevealed = false;
      state.activeTab = 'details';
      dom.tabDetails.classList.add('active');
      dom.tabDelta.classList.remove('active');
      setSelection([]);
    });

    dom.tabDetails.addEventListener('click', () => setActiveTab('details'));
    dom.tabDelta.addEventListener('click', () => setActiveTab('delta'));

    dom.syncPill.addEventListener('click', (e) => {
      if (e.target.closest('#btn-refresh')) return;
      if (state.year < LIVE_YEAR) {
        stopPlayback();
        setYear(LIVE_YEAR);
      }
    });

    dom.btnRefresh.addEventListener('click', (e) => {
      e.stopPropagation();
      stopPlayback();
      if (state.year < LIVE_YEAR) setYear(LIVE_YEAR);
      syncMarket(true);
      showToast('Refreshing hourly market proportions…');
    });

    dom.timelineSlider.addEventListener('input', () => {
      stopPlayback();
      setYear(Number(dom.timelineSlider.value));
    });

    dom.btnTimelinePlay.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.playing) stopPlayback();
      else startPlayback();
    });

    window.addEventListener('resize', () => {
      computeStageGeometry();
      updateNodeTargets();
    });
  }

  function boot() {
    computeStageGeometry();
    buildBitGrid();
    buildTimelineTicks();
    initConstellationSvg();
    bindEpicenterEvents();
    bindHudControls();

    // Hydrate 2026 baseline immediately for instant first paint, then sync live hourly API
    state.liveMarket = {
      source: 'baseline',
      fetchedAt: Date.now(),
      assets: Object.fromEntries(NODES.map((n) => [n.id, { ...n.fallback }])),
    };

    setYear(LIVE_YEAR, { silent: true });
    NODES.forEach((n) => {
      state.nodePos[n.id].r = state.nodePos[n.id].targetR;
      state.nodePos[n.id].presence = state.nodePos[n.id].targetPresence;
    });

    updateKey(3n, { pulse: false });
    requestAnimationFrame(tick);

    syncMarket(false);
  }

  boot();
})();
