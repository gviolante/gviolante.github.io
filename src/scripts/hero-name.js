// Animações interativas em pixel-art para o título "Gabriel Violante."
// Inspirado na interatividade cinética de wordmarks em pixel-art, adaptado à
// paleta editorial Matcha Latte (claro) e Matcha Night (escuro).

const GLYPHS = {
  G: [
    '..#####..',
    '.#######.',
    '##.....##',
    '##.......',
    '##.......',
    '##.......',
    '##...####',
    '##...####',
    '##.....##',
    '##.....##',
    '##.....##',
    '.#######.',
    '..#####..',
  ],
  V: [
    '##......##',
    '##......##',
    '##......##',
    '##......##',
    '##......##',
    '.##....##.',
    '.##....##.',
    '.##....##.',
    '..##..##..',
    '..##..##..',
    '...####...',
    '...####...',
    '....##....',
  ],
  a: [
    '........',
    '........',
    '........',
    '.######.',
    '########',
    '......##',
    '.#######',
    '########',
    '##....##',
    '##....##',
    '##...###',
    '########',
    '.####.##',
  ],
  b: [
    '##......',
    '##......',
    '##......',
    '######..',
    '#######.',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '#######.',
    '######..',
  ],
  e: [
    '........',
    '........',
    '........',
    '.######.',
    '########',
    '##....##',
    '##....##',
    '########',
    '########',
    '##......',
    '##....##',
    '########',
    '.######.',
  ],
  i: [
    '##',
    '##',
    '..',
    '##',
    '##',
    '##',
    '##',
    '##',
    '##',
    '##',
    '##',
    '##',
    '##',
  ],
  l: [
    '##.',
    '##.',
    '##.',
    '##.',
    '##.',
    '##.',
    '##.',
    '##.',
    '##.',
    '##.',
    '##.',
    '###',
    '.##',
  ],
  n: [
    '........',
    '........',
    '........',
    '##.####.',
    '########',
    '###...##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
  ],
  o: [
    '........',
    '........',
    '........',
    '.######.',
    '########',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '########',
    '.######.',
  ],
  r: [
    '.......',
    '.......',
    '.......',
    '##.###.',
    '#######',
    '###..##',
    '##.....',
    '##.....',
    '##.....',
    '##.....',
    '##.....',
    '##.....',
    '##.....',
  ],
  t: [
    '.......',
    '..##...',
    '..##...',
    '#######',
    '#######',
    '..##...',
    '..##...',
    '..##...',
    '..##...',
    '..##...',
    '..##..#',
    '..#####',
    '...####',
  ],
  '.': [
    '...',
    '...',
    '...',
    '...',
    '...',
    '...',
    '...',
    '...',
    '...',
    '...',
    '###',
    '###',
    '###',
  ],
};

export const CLICK_EFFECTS = [
  'laserEtch',
  'scatterBurst',
  'decrypt',
  'rainDrop',
  'waveSlice',
  'middleOut',
];

const EFFECT_DURATIONS = {
  loadSweep: 760,
  themeSweep: 620,
  laserEtch: 1080,
  scatterBurst: 1180,
  decrypt: 1020,
  rainDrop: 1060,
  waveSlice: 960,
  middleOut: 980,
};

function hash2d(x, y) {
  let n = Math.imul(x + 17, 374761393) + Math.imul(y + 31, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function buildWordmarkBitmap() {
  const lines = [
    { text: 'Gabriel', group: 'first', rowOffset: 0 },
    { text: 'Violante.', group: 'surname', rowOffset: 16 },
  ];
  const cells = [];
  let maxCols = 0;
  let maxRows = 0;
  let letterIndex = 0;

  for (const line of lines) {
    let colCursor = 0;
    for (let i = 0; i < line.text.length; i++) {
      const ch = line.text[i];
      const glyph = GLYPHS[ch];
      if (!glyph) continue;
      const gWidth = glyph[0].length;
      const gHeight = glyph.length;
      const group = ch === '.' ? 'period' : line.group;
      const nextCh = line.text[i + 1];
      const gap = nextCh === '.' ? 1 : ch === 'V' && nextCh === 'i' ? 1 : 2;

      for (let r = 0; r < gHeight; r++) {
        const rowStr = glyph[r];
        for (let c = 0; c < gWidth; c++) {
          if (rowStr[c] !== '#') continue;
          const col = colCursor + c;
          const row = line.rowOffset + r;
          const isTopBand = r <= 2 || (r > 0 && glyph[r - 1][c] !== '#');
          cells.push({
            col,
            row,
            localRow: r,
            group,
            letterIndex,
            isTopBand,
            seed: hash2d(col, row),
            // Posição dinâmica para física sutil no hover/ondas.
            hx: 0,
            hy: 0,
          });
        }
      }

      colCursor += gWidth + (i < line.text.length - 1 ? gap : 0);
      maxRows = Math.max(maxRows, line.rowOffset + gHeight);
      letterIndex++;
    }
    maxCols = Math.max(maxCols, colCursor);
  }

  return { cols: maxCols, rows: maxRows, cells, letterCount: letterIndex };
}

function getPalette() {
  const isDark = document.documentElement.dataset.theme === 'dark';
  if (isDark) {
    return {
      first: '#EEF2E8',
      firstTop: '#FFFFFF',
      surname: '#8CC18A',
      surnameTop: '#BCE3B9',
      period: '#D49B63',
      periodGlow: '#F0BE8A',
      shadow: 'rgba(6, 10, 6, 0.72)',
      hoverMain: '#D0EACD',
      hoverAccent: '#E7B078',
      glint: '#D0EACD',
      laser: '#E7B078',
      laserCore: '#FFF5E6',
      ghost: 'rgba(140, 193, 138, 0.16)',
      sparkA: '#8CC18A',
      sparkB: '#D49B63',
      sparkC: '#EEF2E8',
    };
  }
  return {
    first: '#1F261E',
    firstTop: '#364434',
    surname: '#355C3B',
    surnameTop: '#4E7D55',
    period: '#7C532D',
    periodGlow: '#A5713E',
    shadow: 'rgba(46, 59, 43, 0.18)',
    hoverMain: '#5E8F64',
    hoverAccent: '#9A6736',
    glint: '#6C9E71',
    laser: '#9A6736',
    laserCore: '#FBF8F2',
    ghost: 'rgba(53, 92, 59, 0.13)',
    sparkA: '#355C3B',
    sparkB: '#7C532D',
    sparkC: '#2E3B2B',
  };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function initHeroName({ finePointer = false } = {}) {
  const stage = document.querySelector('.hero-name-stage');
  const title = stage?.querySelector('#hero-title');
  const canvas = stage?.querySelector('.hero-name-canvas');
  if (!stage || !title || !canvas) return () => {};
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return () => {};

  const bitmap = buildWordmarkBitmap();
  let palette = getPalette();
  let running = true;
  let visible = true;
  let activated = false;
  let rafId = 0;
  let lastDraw = 0;
  let lastFrame = 0;

  // Métricas responsivas do canvas (com margem de respiro segura para partículas/saltos).
  let dpr = 1;
  let cssWidth = 0;
  let cssHeight = 0;
  let cellSize = 6;
  let originX = 0;
  let originY = 0;
  let minSafeGx = 0;
  let maxSafeGx = bitmap.cols - 1;
  let minSafeGy = 0;
  let maxSafeGy = bitmap.rows - 1;

  // Estado de interação
  let hover = { active: false, gx: -999, gy: -999, prevGx: -999, prevGy: -999 };
  let effectIndex = 0;
  let clickCount = 0;
  let activeEffect = {
    name: 'loadSweep',
    start: performance.now(),
    duration: EFFECT_DURATIONS.loadSweep,
    originGx: 0,
    originGy: bitmap.rows * 0.5,
  };
  const externalWaves = [];
  const sparks = [];

  const measure = () => {
    const stageRect = stage.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    if (stageRect.width < 1 || stageRect.height < 1 || canvasRect.width < 1 || canvasRect.height < 1) {
      return false;
    }
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cssWidth = canvasRect.width;
    cssHeight = canvasRect.height;
    canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    canvas.height = Math.max(1, Math.round(cssHeight * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const availW = stageRect.width;
    const availH = stageRect.height;
    cellSize = Math.min(availW / bitmap.cols, availH / bitmap.rows);
    const drawnH = bitmap.rows * cellSize;
    originX = stageRect.left - canvasRect.left;
    originY = (stageRect.top - canvasRect.top) + Math.max(0, (availH - drawnH) * 0.5);

    const padCells = Math.max(0.5, 3 / Math.max(1, cellSize));
    minSafeGx = -originX / cellSize + padCells;
    maxSafeGx = (cssWidth - originX) / cellSize - 1 - padCells;
    minSafeGy = -originY / cellSize + padCells;
    maxSafeGy = (cssHeight - originY) / cellSize - 1 - padCells;
    lastDraw = 0;
    return true;
  };

  const spawnLocalSparks = (gx, gy, count) => {
    const colors = [palette.sparkA, palette.sparkB, palette.sparkC];
    for (let i = 0; i < count; i++) {
      if (sparks.length >= 42) sparks.shift();
      const angle = (Math.PI * 2 * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.8;
      const speed = 7 + Math.random() * 11;
      sparks.push({
        gx: clamp(gx, minSafeGx, maxSafeGx),
        gy: clamp(gy, minSafeGy, maxSafeGy),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.5,
        age: 0,
        maxAge: 0.3 + Math.random() * 0.18,
        color: colors[i % colors.length],
      });
    }
  };

  const triggerEffect = (name, originGx = bitmap.cols * 0.5, originGy = bitmap.rows * 0.5) => {
    activeEffect = {
      name,
      start: performance.now(),
      duration: EFFECT_DURATIONS[name] ?? 980,
      originGx,
      originGy,
    };
    stage.dataset.effect = name;
    lastDraw = 0;
    startLoop();
  };

  const clientToGrid = (clientX, clientY) => {
    const canvasRect = canvas.getBoundingClientRect();
    return {
      gx: (clientX - canvasRect.left - originX) / Math.max(1, cellSize),
      gy: (clientY - canvasRect.top - originY) / Math.max(1, cellSize),
    };
  };

  const onPointerMove = (event) => {
    if (!finePointer) return;
    if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    const { gx, gy } = clientToGrid(event.clientX, event.clientY);
    const speed = hover.active ? Math.hypot(gx - hover.gx, gy - hover.gy) : 0;
    hover.prevGx = hover.gx;
    hover.prevGy = hover.gy;
    hover.gx = gx;
    hover.gy = gy;
    hover.active = true;
    stage.dataset.hoverActive = 'true';
    if (speed > 2.4 && sparks.length < 24) {
      spawnLocalSparks(gx, gy, 2);
    }
    lastDraw = 0;
    startLoop();
  };

  const onPointerLeave = () => {
    hover.active = false;
    stage.dataset.hoverActive = 'false';
    lastDraw = 0;
  };

  const onClick = (event) => {
    const { gx, gy } = event.clientX || event.clientY
      ? clientToGrid(event.clientX, event.clientY)
      : { gx: bitmap.cols * 0.5, gy: bitmap.rows * 0.5 };
    const effectName = CLICK_EFFECTS[effectIndex % CLICK_EFFECTS.length];
    effectIndex++;
    clickCount++;
    stage.dataset.clickCount = String(clickCount);
    spawnLocalSparks(clamp(gx, 0, bitmap.cols), clamp(gy, 0, bitmap.rows), 10);
    triggerEffect(effectName, clamp(gx, 0, bitmap.cols), clamp(gy, 0, bitmap.rows));
  };

  const onThemeChange = () => {
    palette = getPalette();
    triggerEffect('themeSweep', 0, bitmap.rows * 0.5);
  };

  const onExternalBurst = (event) => {
    const detail = event.detail;
    if (!detail) return;
    const { gx, gy } = clientToGrid(detail.clientX, detail.clientY);
    const maxRadiusGrid = (detail.maxRadiusPx / Math.max(1, cellSize)) * 1.15;
    // Ignora se a explosão estiver completamente fora de alcance do título.
    const nearestX = clamp(gx, 0, bitmap.cols);
    const nearestY = clamp(gy, 0, bitmap.rows);
    if (Math.hypot(gx - nearestX, gy - nearestY) > maxRadiusGrid + 4) return;
    externalWaves.push({
      gx,
      gy,
      maxRadius: maxRadiusGrid,
      start: performance.now(),
      duration: detail.durationMs || 720,
      strength: 0.7 + (detail.charge || 0) * 0.65,
    });
    if (externalWaves.length > 3) externalWaves.shift();
    lastDraw = 0;
    startLoop();
  };

  const baseColorFor = (cell) => {
    if (cell.group === 'period') return palette.period;
    if (cell.group === 'surname') return cell.isTopBand ? palette.surnameTop : palette.surname;
    return cell.isTopBand ? palette.firstTop : palette.first;
  };

  const drawPixelBlock = (gx, gy, color, scale = 1, alpha = 1, mode = 'full') => {
    const px = originX + gx * cellSize;
    const py = originY + gy * cellSize;
    const x0 = Math.round(px);
    const y0 = Math.round(py);
    const x1 = Math.round(px + cellSize);
    const y1 = Math.round(py + cellSize);
    const w = Math.max(1, x1 - x0);
    const h = Math.max(1, y1 - y0);

    if (alpha < 0.99) ctx.globalAlpha = alpha;
    ctx.fillStyle = color;

    if (mode === 'full' && scale >= 0.98) {
      ctx.fillRect(x0, y0, w, h);
    } else if (mode === 'topHalf') {
      ctx.fillRect(x0, y0, w, Math.max(1, Math.ceil(h * 0.5)));
    } else if (mode === 'bottomHalf') {
      const half = Math.max(1, Math.floor(h * 0.5));
      ctx.fillRect(x0, y0 + h - half, w, half);
    } else if (mode === 'checker') {
      const hw = Math.max(1, Math.floor(w * 0.5));
      const hh = Math.max(1, Math.floor(h * 0.5));
      ctx.fillRect(x0, y0, hw, hh);
      ctx.fillRect(x0 + w - hw, y0 + h - hh, hw, hh);
    } else {
      const sw = Math.max(1, Math.round(w * scale));
      const sh = Math.max(1, Math.round(h * scale));
      ctx.fillRect(x0 + Math.floor((w - sw) / 2), y0 + Math.floor((h - sh) / 2), sw, sh);
    }
    if (alpha < 0.99) ctx.globalAlpha = 1;
  };

  const drawFrame = (now, dt) => {
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    // Atualiza e limpa ondas externas vindas do pixel-field.
    for (let i = externalWaves.length - 1; i >= 0; i--) {
      if (now - externalWaves[i].start >= externalWaves[i].duration) {
        externalWaves.splice(i, 1);
      }
    }

    // Progresso da animação ativa (se houver).
    let eff = activeEffect;
    let effP = 0;
    if (eff) {
      const rawP = (now - eff.start) / eff.duration;
      if (rawP >= 1) {
        activeEffect = null;
        eff = null;
        stage.dataset.effect = 'idle';
      } else {
        effP = clamp(rawP, 0, 1);
      }
    }

    // Brilho diagonal ambiente periódico (a cada ~5.8s, sutil como no monograma GV.).
    const cycleSec = (now / 1000) % 5.8;
    const ambientGlintPos = cycleSec < 1.05 ? (cycleSec / 1.05) * (bitmap.cols + bitmap.rows + 14) - 7 : -999;
    const periodBreathe = Math.floor((now / 1000) * 2) % 8 === 7;

    let laserBeamX = null;
    let laserBeamY = null;
    let bestLaserDist = Infinity;

    // 1ª passada: sombra pixelada discreta deslocada (+0.55, +0.55) em repouso.
    const showShadow = !eff || eff.name === 'loadSweep' || eff.name === 'themeSweep';
    if (showShadow) {
      ctx.fillStyle = palette.shadow;
      const shOff = Math.max(1, Math.round(cellSize * 0.45));
      for (let i = 0; i < bitmap.cells.length; i++) {
        const cell = bitmap.cells[i];
        const px = Math.round(originX + (cell.col + cell.hx) * cellSize) + shOff;
        const py = Math.round(originY + (cell.row + cell.hy) * cellSize) + shOff;
        const pw = Math.max(1, Math.round(originX + (cell.col + 1 + cell.hx) * cellSize) - Math.round(originX + (cell.col + cell.hx) * cellSize));
        const ph = Math.max(1, Math.round(originY + (cell.row + 1 + cell.hy) * cellSize) - Math.round(originY + (cell.row + cell.hy) * cellSize));
        ctx.fillRect(px, py, pw, ph);
      }
    }

    // 2ª passada: pixels principais do wordmark com hover + efeitos cinéticos.
    const hoverReach = 5.8;
    const damp = Math.min(1, dt * 16);

    for (let i = 0; i < bitmap.cells.length; i++) {
      const cell = bitmap.cells[i];
      let targetHx = 0;
      let targetHy = 0;
      let hoverGlow = 0;

      if (hover.active) {
        const dx = cell.col + 0.5 - hover.gx;
        const dy = cell.row + 0.5 - hover.gy;
        const dist = Math.hypot(dx, dy);
        if (dist < hoverReach) {
          const factor = 1 - dist / hoverReach;
          const eased = factor * factor;
          hoverGlow = eased;
          const inv = dist > 0.01 ? 1 / dist : 0;
          targetHx = dx * inv * eased * 0.55;
          targetHy = -eased * 1.15 + dy * inv * eased * 0.35;
        }
      }

      // Ondas de choque vindas das explosões de clique no espaço vazio!
      let waveGlow = 0;
      for (let w = 0; w < externalWaves.length; w++) {
        const wave = externalWaves[w];
        const wp = clamp((now - wave.start) / wave.duration, 0, 1);
        const radius = (1 - Math.pow(1 - wp, 3)) * wave.maxRadius;
        const dx = cell.col + 0.5 - wave.gx;
        const dy = cell.row + 0.5 - wave.gy;
        const dist = Math.hypot(dx, dy);
        const band = 1 - Math.abs(dist - radius) / 3.8;
        if (band > 0) {
          const push = band * (1 - wp) * wave.strength;
          waveGlow = Math.max(waveGlow, push);
          const inv = dist > 0.01 ? 1 / dist : 0;
          targetHx += dx * inv * push * 1.1;
          targetHy += dy * inv * push * 1.1 - push * 0.4;
        }
      }

      cell.hx += (targetHx - cell.hx) * damp;
      cell.hy += (targetHy - cell.hy) * damp;
      if (Math.abs(cell.hx) < 0.015) cell.hx = 0;
      if (Math.abs(cell.hy) < 0.015) cell.hy = 0;

      // Snap leve de meio-pixel para manter estética pixel-art nítida.
      let gx = cell.col + Math.round(cell.hx * 2) / 2;
      let gy = cell.row + Math.round(cell.hy * 2) / 2;
      let color = baseColorFor(cell);
      let scale = 1;
      let alpha = 1;
      let mode = 'full';

      if (cell.group === 'period' && periodBreathe && !eff && hoverGlow < 0.1) {
        color = palette.periodGlow;
      }

      // Brilho diagonal sutil em repouso.
      if (!eff && ambientGlintPos > -100) {
        const diag = cell.col + cell.row * 0.7;
        const distGlint = Math.abs(diag - ambientGlintPos);
        if (distGlint < 2.6) {
          color = distGlint < 1.1 ? palette.glint : palette.hoverMain;
        }
      }

      // Efeitos cinéticos dedicados.
      if (eff) {
        const p = effP;
        if (eff.name === 'loadSweep' || eff.name === 'themeSweep') {
          const sweep = p * (bitmap.cols + bitmap.rows + 14) - 6;
          const diag = cell.col + cell.row * 0.65;
          const diff = sweep - diag;
          if (diff >= -3.0 && diff <= 2.2) {
            color = diff > 0 ? palette.hoverAccent : palette.glint;
          }
        } else if (eff.name === 'laserEtch') {
          const order = (cell.row < 14 ? cell.col : bitmap.cols + 6 + cell.col) + (cell.row % 16) * 0.35;
          const totalOrder = bitmap.cols * 2 + 16;
          const frontier = p * (totalOrder + 10) - 2;
          const delta = frontier - order;
          if (delta < -2) {
            color = palette.ghost;
            scale = 0.55;
            mode = 'checker';
          } else if (delta < 2.6) {
            color = delta < 0.6 ? palette.laserCore : palette.laser;
            scale = 1.05;
            const tipDist = Math.abs(delta);
            if (tipDist < bestLaserDist) {
              bestLaserDist = tipDist;
              laserBeamX = cell.col;
              laserBeamY = cell.row;
            }
          } else if (delta < 7) {
            color = palette.hoverMain;
          }
        } else if (eff.name === 'scatterBurst') {
          const dx = cell.col - eff.originGx;
          const dy = cell.row - eff.originGy;
          const dist = Math.hypot(dx, dy) + 0.1;
          const angle = Math.atan2(dy, dx) + (cell.seed - 0.5) * 0.9;
          const dirX = Math.cos(angle);
          const dirY = Math.sin(angle);
          // Escala o deslocamento radial ao espaço seguro disponível no canvas (zero recorte nas bordas).
          const maxDistX = dirX > 0.05 ? (maxSafeGx - cell.col) / dirX
            : dirX < -0.05 ? (minSafeGx - cell.col) / dirX
            : Infinity;
          const maxDistY = dirY > 0.05 ? (maxSafeGy - cell.row) / dirY
            : dirY < -0.05 ? (minSafeGy - cell.row) / dirY
            : Infinity;
          const room = Math.max(0.5, Math.min(maxDistX, maxDistY));
          const desired = (3.0 + cell.seed * 4.5) * (0.65 + 0.35 * Math.min(1, 14 / dist));
          const travel = Math.min(desired, room * 0.9);
          // Abre rápido até 38% e retorna magneticamente com travamento limpo.
          let env;
          if (p < 0.38) {
            const t = p / 0.38;
            env = 1 - Math.pow(1 - t, 3);
          } else {
            const t = (p - 0.38) / 0.62;
            env = Math.pow(1 - t, 2.35);
          }
          const ox = dirX * travel * env;
          const oy = dirY * travel * env;
          gx = clamp(cell.col + Math.round(ox * 2) / 2, minSafeGx, maxSafeGx);
          gy = clamp(cell.row + Math.round(oy * 2) / 2, minSafeGy, maxSafeGy);
          if (env > 0.35) {
            scale = 0.72 + cell.seed * 0.28;
            color = cell.seed > 0.62 ? palette.hoverAccent : palette.hoverMain;
          } else if (p > 0.78 && p < 0.94) {
            color = palette.glint;
          }
        } else if (eff.name === 'decrypt') {
          const lockAt = 0.18 + (cell.col / bitmap.cols) * 0.68 + (cell.seed - 0.5) * 0.08;
          if (p < lockAt) {
            const tick = Math.floor(now / 52 + cell.seed * 23);
            const pattern = tick % 4;
            mode = pattern === 0 ? 'topHalf' : pattern === 1 ? 'bottomHalf' : pattern === 2 ? 'checker' : 'full';
            scale = pattern === 3 ? 0.68 : 1;
            color = (tick & 1) ? palette.hoverMain : palette.hoverAccent;
            alpha = 0.86;
          } else if (p < lockAt + 0.11) {
            color = palette.glint;
            gy = Math.max(minSafeGy, gy - 0.5);
          }
        } else if (eff.name === 'rainDrop') {
          const colDelay = (hash2d(cell.col, 3) * 0.28) + ((bitmap.rows - cell.row) / bitmap.rows) * 0.24;
          const localP = clamp((p - colDelay) / 0.48, 0, 1);
          if (localP <= 0) {
            alpha = 0;
          } else if (localP < 1) {
            const fall = 1 - Math.pow(1 - localP, 2.6);
            const headroom = Math.max(1.5, cell.row - minSafeGy);
            const dropHeight = Math.min(headroom, 6.5 + hash2d(cell.col, 19) * 5.5);
            const bounce = localP > 0.82 ? -Math.sin(((localP - 0.82) / 0.18) * Math.PI) * 1.15 : 0;
            gy = clamp(cell.row - Math.round(((1 - fall) * dropHeight - bounce) * 2) / 2, minSafeGy, maxSafeGy);
            const fadeIn = clamp(localP / 0.24, 0, 1);
            alpha = fadeIn;
            scale = fadeIn < 0.95 ? 0.5 + 0.5 * fadeIn : 1;
            if (localP > 0.72) color = palette.hoverMain;
            else if (cell.seed > 0.72) color = palette.hoverAccent;
          } else if (p - (colDelay + 0.48) < 0.1) {
            color = palette.glint;
          }
        } else if (eff.name === 'waveSlice') {
          const env = Math.sin(p * Math.PI);
          const distFromOrigin = Math.abs(cell.col - eff.originGx);
          const wave = Math.sin(distFromOrigin * 0.26 - p * 16);
          const rowDir = (cell.row & 1) === 0 ? 1 : -1;
          const sliceShift = Math.round(rowDir * env * Math.max(0, Math.sin(p * 11 + cell.row * 0.5)) * 2.2);
          const yWave = Math.round(wave * env * 2.0 * 2) / 2;
          gx = clamp(gx + sliceShift, minSafeGx, maxSafeGx);
          gy = clamp(gy + yWave, minSafeGy, maxSafeGy);
          if (Math.abs(wave) > 0.72 && env > 0.2) {
            color = wave > 0 ? palette.hoverMain : palette.hoverAccent;
          }
        } else if (eff.name === 'middleOut') {
          const cx = bitmap.cols * 0.5;
          const dx = cell.col - cx;
          const distNorm = Math.abs(dx) / Math.max(1, cx);
          const dirX = dx >= 0 ? 1 : -1;
          if (p < 0.2) {
            // Varredura rápida limpa o miolo para silhueta fantasma antes da abertura simétrica.
            const clearFront = (p / 0.2) * 1.15;
            if (distNorm <= clearFront) {
              color = palette.ghost;
              scale = 0.55;
              mode = 'checker';
            } else if (distNorm <= clearFront + 0.14) {
              color = palette.hoverMain;
            }
          } else {
            const ep = (p - 0.2) / 0.8;
            const waveFront = ep * 1.24;
            const delta = waveFront - distNorm;
            if (delta < -0.05) {
              color = palette.ghost;
              scale = 0.55;
              mode = 'checker';
            } else if (delta < 0.2) {
              const kick = Math.sin(clamp((delta + 0.05) / 0.25, 0, 1) * Math.PI);
              const stepY = ((cell.row & 1) === 0 ? -1 : 1) * 0.5 * kick;
              gx = clamp(cell.col + Math.round(dirX * kick * 1.4 * 2) / 2, minSafeGx, maxSafeGx);
              gy = clamp(cell.row + Math.round(stepY * 2) / 2, minSafeGy, maxSafeGy);
              color = delta < 0.07 ? palette.hoverAccent : palette.glint;
            } else if (delta < 0.34) {
              color = palette.hoverMain;
            }
          }
        }
      }

      // Garante que hover e ondas externas nunca vazem além das bordas seguras do canvas.
      gx = clamp(gx, minSafeGx, maxSafeGx);
      gy = clamp(gy, minSafeGy, maxSafeGy);

      // Realce ao passar o mouse ou ser atingido por onda de explosão.
      const highlight = Math.max(hoverGlow, waveGlow);
      if (highlight > 0.14 && alpha > 0.05) {
        color = highlight > 0.62 ? palette.hoverAccent : palette.hoverMain;
      }

      if (alpha > 0.02) {
        drawPixelBlock(gx, gy, color, scale, alpha, mode);
      }
    }

    // Cursor de feixe laser durante o efeito laserEtch.
    if (eff && eff.name === 'laserEtch' && laserBeamX !== null && laserBeamY !== null) {
      const lx = Math.round(originX + laserBeamX * cellSize);
      const ly = Math.round(originY + laserBeamY * cellSize);
      const sz = Math.max(2, Math.round(cellSize));
      const vTop = Math.max(3, ly - sz * 2);
      const vBot = Math.min(cssHeight - 3, ly + sz * 3);
      const hLeft = Math.max(3, lx - sz * 2);
      const hRight = Math.min(cssWidth - 3, lx + sz * 3);
      ctx.fillStyle = palette.laser;
      ctx.globalAlpha = 0.55;
      if (vBot > vTop) ctx.fillRect(lx, vTop, sz, vBot - vTop);
      if (hRight > hLeft) ctx.fillRect(hLeft, ly, hRight - hLeft, sz);
      ctx.globalAlpha = 1;
      ctx.fillStyle = palette.laserCore;
      ctx.fillRect(lx, ly, sz, sz);
    }

    // Faíscas pixeladas locais ao clicar ou varrer o nome rapidamente (desaparecem antes das bordas).
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        sparks.splice(i, 1);
        continue;
      }
      s.gx += s.vx * dt;
      s.gy += s.vy * dt;
      s.vy += 22 * dt;
      if (s.gx < minSafeGx || s.gx > maxSafeGx || s.gy < minSafeGy || s.gy > maxSafeGy) {
        sparks.splice(i, 1);
        continue;
      }
      const p = s.age / s.maxAge;
      const edgeDist = Math.min(s.gx - minSafeGx, maxSafeGx - s.gx, s.gy - minSafeGy, maxSafeGy - s.gy);
      const edgeFade = clamp(edgeDist / 1.2, 0, 1);
      const alpha = (p > 0.66 ? 0.35 : p > 0.33 ? 0.72 : 1) * edgeFade;
      const scale = p > 0.66 ? 0.45 : 0.72;
      if (alpha > 0.04) {
        drawPixelBlock(Math.round(s.gx * 2) / 2, Math.round(s.gy * 2) / 2, s.color, scale, alpha, 'full');
      }
    }
  };

  const hasActiveMotion = () => {
    if (activeEffect !== null || hover.active || externalWaves.length > 0 || sparks.length > 0) return true;
    for (let i = 0; i < bitmap.cells.length; i++) {
      if (bitmap.cells[i].hx !== 0 || bitmap.cells[i].hy !== 0) return true;
    }
    return false;
  };

  const render = (now) => {
    if (!running || document.hidden || !visible) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(render);
    const active = hasActiveMotion();
    if (!active && now - lastDraw < 68) return;

    const dt = lastFrame ? clamp((now - lastFrame) / 1000, 0, 0.06) : 0.016;
    lastFrame = now;
    lastDraw = now;
    drawFrame(now, dt);
  };

  const startLoop = () => {
    if (!running || document.hidden || !visible || rafId) return;
    rafId = requestAnimationFrame(render);
  };

  const activateIfReady = () => {
    if (!measure()) return false;
    drawFrame(performance.now(), 0.016);
    if (!activated) {
      activated = true;
      stage.classList.add('is-pixel-ready');
      stage.dataset.pixelState = 'active';
      stage.dataset.effect = activeEffect ? activeEffect.name : 'idle';
      stage.dataset.clickCount = String(clickCount);
      stage.dataset.hoverActive = String(hover.active);
    }
    return true;
  };

  const onVisibility = () => {
    lastFrame = 0;
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else if (running && visible) {
      lastDraw = 0;
      startLoop();
    }
  };

  let intersectionObserver = null;
  if ('IntersectionObserver' in window) {
    intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && running && !document.hidden) {
        lastFrame = 0;
        lastDraw = 0;
        startLoop();
      } else if (!visible && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }, { rootMargin: '80px' });
    intersectionObserver.observe(stage);
  }

  let resizeObserver = null;
  if ('ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(() => {
      activateIfReady();
    });
    resizeObserver.observe(stage);
  }

  const onResize = () => {
    activateIfReady();
  };

  // Mede e desenha o primeiro frame de forma síncrona antes de ocultar a cor do texto base (zero flash!).
  activateIfReady();

  stage.addEventListener('click', onClick);
  if (finePointer) {
    stage.addEventListener('pointermove', onPointerMove, { passive: true });
    stage.addEventListener('pointerleave', onPointerLeave, { passive: true });
  }
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('portfolio-theme-change', onThemeChange);
  window.addEventListener('portfolio-pixel-burst', onExternalBurst);
  document.addEventListener('visibilitychange', onVisibility);
  document.fonts?.ready?.then(() => {
    if (running) activateIfReady();
  });

  startLoop();

  return () => {
    running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    intersectionObserver?.disconnect();
    resizeObserver?.disconnect();
    stage.removeEventListener('click', onClick);
    if (finePointer) {
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerleave', onPointerLeave);
    }
    window.removeEventListener('resize', onResize);
    window.removeEventListener('portfolio-theme-change', onThemeChange);
    window.removeEventListener('portfolio-pixel-burst', onExternalBurst);
    document.removeEventListener('visibilitychange', onVisibility);
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    stage.classList.remove('is-pixel-ready');
    stage.dataset.pixelState = 'reduced';
    stage.dataset.effect = 'idle';
    stage.dataset.hoverActive = 'false';
  };
}
