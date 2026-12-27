// Campo pixelado ambiente (calmo e vivo) + sombreamento pixelado leve em áreas vazias
// + explosão pixelada com carregamento ao segurar o clique (com teto de tamanho).
const CELL = 12;
const BRUSH_RADIUS = 70;
const MAX_TRAILS = 220;
const IDLE_FRAME_MS = 72;

export const MAX_CHARGE_SEC = 1.15;
export const MIN_BURST_CELLS = 9.5;
export const MAX_BURST_CELLS = 22;
const MAX_BURSTS = 5;

// Matriz de dithering ordenado Bayer 4×4 para sombreamento autêntico em pixel-art.
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const CONTENT_SELECTOR = [
  '.header-inner',
  '.hero-name-stage',
  '.project-card',
  '.education-card',
  '.skill-card',
  '.hero-art',
  '.contact-box',
  '.contact-methods',
  'a',
  'button',
  'summary',
  'details',
  'input',
  'select',
  'textarea',
  'img',
  'svg',
  'ul',
  'ol',
  'dl',
  '.hero .eyebrow',
  '.site-footer a',
  '.site-footer p',
  '.copy-feedback',
  '.section-rule',
].join(',');

const TEXT_BLOCK_SELECTOR = 'h1, h2, h3, h4, p';
let sharedTextRange = null;

function hashCell(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function computeBurstSpec(chargeSec) {
  const charge = Math.min(1, Math.max(0, chargeSec / MAX_CHARGE_SEC));
  const maxRadius = MIN_BURST_CELLS + (MAX_BURST_CELLS - MIN_BURST_CELLS) * Math.pow(charge, 0.85);
  const maxAge = 0.58 + charge * 0.44;
  const thickness = 1.65 + charge * 1.45;
  const intensity = 0.78 + charge * 0.22;
  const debrisCount = 12 + Math.round(charge * 18);
  return {
    charge,
    maxRadius: Math.min(MAX_BURST_CELLS, maxRadius),
    maxAge,
    thickness,
    intensity,
    debrisCount,
  };
}

function getPalette() {
  const isDark = document.documentElement.dataset.theme === 'dark';
  if (isDark) {
    return {
      ambient: [
        [140, 193, 138], // matcha luminoso
        [94, 120, 93],   // musgo suave
        [212, 155, 99],  // caramelo tostado
      ],
      ambientAlpha: [0.08, 0.13, 0.19],
      moteAlpha: [0.16, 0.26],
      shade: [
        [140, 193, 138], // realce matcha sutil no escuro
        [70, 108, 72],   // sombra musgo
        [212, 155, 99],  // centelha caramelo
        [6, 10, 6],      // profundidade de sombra
      ],
      shadeAlpha: [0.055, 0.105, 0.155, 0.21],
      burst: {
        primary: [140, 193, 138],
        crest: [208, 234, 205],
        accent: [212, 155, 99],
        deep: [76, 114, 78],
      },
    };
  }
  return {
    ambient: [
      [53, 92, 59],    // matcha cerimonial
      [138, 128, 108], // papel tostado
      [124, 83, 45],   // caramelo hojicha
    ],
    ambientAlpha: [0.06, 0.10, 0.15],
    moteAlpha: [0.13, 0.21],
    shade: [
      [46, 59, 43],    // sombra floresta
      [53, 92, 59],    // sombra matcha
      [124, 83, 45],   // sombra caramelo
      [46, 59, 43],    // núcleo de sombra
    ],
    shadeAlpha: [0.055, 0.10, 0.145, 0.195],
    burst: {
      primary: [53, 92, 59],
      crest: [46, 59, 43],
      accent: [124, 83, 45],
      deep: [94, 143, 100],
    },
  };
}

function isInsideTextGlyphs(element, clientX, clientY) {
  const pad = 12;
  try {
    const range = sharedTextRange || (sharedTextRange = document.createRange());
    range.selectNodeContents(element);
    for (const rect of range.getClientRects()) {
      if (
        rect.width > 0 &&
        rect.height > 0 &&
        clientX >= rect.left - pad &&
        clientX <= rect.right + pad &&
        clientY >= rect.top - pad &&
        clientY <= rect.bottom + pad
      ) {
        return true;
      }
    }
    return false;
  } catch {
    sharedTextRange = null;
    return true;
  }
}

export function isEmptyPageSpace(target, clientX, clientY) {
  if (!target || !(target instanceof Element)) return false;
  const docEl = document.documentElement;
  if (docEl && docEl.clientWidth > 0 && docEl.clientHeight > 0) {
    if (
      clientX < 0 ||
      clientY < 0 ||
      clientX >= docEl.clientWidth ||
      clientY >= docEl.clientHeight
    ) {
      return false;
    }
    // Ignora cliques diretamente na faixa da barra de rolagem sobre <html>.
    if (target === docEl && (clientX >= docEl.clientWidth - 16 || clientY >= docEl.clientHeight - 16)) {
      return false;
    }
  }
  if (target.closest(CONTENT_SELECTOR)) return false;
  const textBlock = target.closest(TEXT_BLOCK_SELECTOR);
  if (textBlock) return !isInsideTextGlyphs(textBlock, clientX, clientY);
  return true;
}

function createAmbientMotes(width, height) {
  const count = Math.max(10, Math.min(22, Math.round((width * height) / 76000)));
  const motes = [];
  for (let i = 0; i < count; i++) {
    const rx = hashCell(i * 13 + 7, 101);
    const ry = hashCell(i * 29 + 3, 211);
    const rv = hashCell(i * 41 + 11, 307);
    const rs = hashCell(i * 53 + 17, 409);
    // Distribui suavemente com leve preferência pelas margens laterais.
    let nx = rx;
    if (i % 3 !== 0) {
      nx = rx < 0.5 ? rx * 0.58 : 0.71 + (rx - 0.5) * 0.58;
    }
    motes.push({
      x: nx * Math.max(320, width),
      y: ry * Math.max(480, height),
      vy: 6.5 + rv * 9.5,
      swayAmp: 6 + rs * 10,
      swaySpeed: 0.45 + rv * 0.55,
      twinkleSpeed: 1.1 + rs * 1.4,
      phase: rx * Math.PI * 2 + i * 0.7,
      size: rs > 0.72 ? 6 : rs > 0.35 ? 5 : 4,
      tone: rv > 0.76 ? 2 : rv > 0.36 ? 0 : 1,
    });
  }
  return motes;
}

export function initPixelField({ finePointer = false, desktop = false } = {}) {
  const canvas = document.querySelector('.pixel-ambient-canvas');
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return () => {};

  const interactivePointer = Boolean(finePointer || desktop);
  let width = 0;
  let height = 0;
  let dpr = 1;
  let palette = getPalette();
  let rafId = 0;
  let lastDrawTime = 0;
  let lastFrameTime = 0;
  let running = true;
  let scrollDirty = false;
  let lastPointer = null;
  let lastClientPos = null;
  let pointerOnEmpty = false;
  let chargeState = null;
  let burstSeq = 0;
  let ambientMotes = [];
  const trails = new Map();
  const bursts = [];

  canvas.dataset.state = 'active';
  canvas.dataset.hoverEmpty = 'false';
  canvas.dataset.trailCount = '0';
  canvas.dataset.charging = 'false';
  canvas.dataset.charge = '0.00';
  canvas.dataset.chargeMaxed = 'false';
  canvas.dataset.burstCount = '0';
  canvas.dataset.lastBurstRadius = '0';
  canvas.dataset.lastBurstCharge = '0.00';

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ambientMotes = createAmbientMotes(width, height);
    canvas.dataset.ambientMotes = String(ambientMotes.length);
    lastDrawTime = 0;
  };
  resize();

  const stampEmptyBrush = (clientX, clientY) => {
    const scrollY = Math.round(window.scrollY || 0);
    const docPxY = clientY + scrollY;
    const centerCol = Math.floor(clientX / CELL);
    const centerRow = Math.floor(docPxY / CELL);
    const radiusCells = Math.ceil(BRUSH_RADIUS / CELL);

    for (let dy = -radiusCells; dy <= radiusCells; dy++) {
      for (let dx = -radiusCells; dx <= radiusCells; dx++) {
        const docX = centerCol + dx;
        const docY = centerRow + dy;
        const cellCenterX = (docX + 0.5) * CELL;
        const cellCenterY = (docY + 0.5) * CELL;
        const ox = Math.abs(cellCenterX - clientX);
        const oy = Math.abs(cellCenterY - docPxY);
        const euclid = Math.hypot(ox, oy);
        const cheby = Math.max(ox, oy);
        // Mistura leve com distância Chebyshev dá silhueta mais geométrica/pixelada.
        const dist = euclid * 0.78 + cheby * 0.22;
        if (dist > BRUSH_RADIUS) continue;

        const falloff = 1 - dist / BRUSH_RADIUS;
        const bx = ((docX & 3) + 4) & 3;
        const by = ((docY & 3) + 4) & 3;
        const threshold = (BAYER4[by][bx] + 0.5) / 16;
        const dithered = falloff * 0.96 - threshold * 0.8;
        if (dithered <= 0.08) continue;

        const targetEnergy = Math.min(0.95, dithered * 1.25);
        const key = `${docX},${docY}`;
        const existing = trails.get(key);
        if (existing) {
          if (targetEnergy > existing.energy) existing.energy = targetEnergy;
        } else {
          if (trails.size >= MAX_TRAILS) {
            const oldestKey = trails.keys().next().value;
            if (oldestKey !== undefined) trails.delete(oldestKey);
          }
          const h = hashCell(docX, docY);
          const tone = h > 0.9 ? 2 : h > 0.55 ? 1 : h < 0.14 ? 3 : 0;
          trails.set(key, { docX, docY, energy: targetEnergy, tone });
        }
      }
    }
    canvas.dataset.trailCount = String(trails.size);
  };

  const cancelCharge = () => {
    if (!chargeState) return;
    chargeState = null;
    canvas.dataset.charging = 'false';
    canvas.dataset.charge = '0.00';
    canvas.dataset.chargeMaxed = 'false';
  };

  const releaseCharge = () => {
    if (!chargeState) return;
    const active = chargeState;
    cancelCharge();
    const elapsedSec = Math.max(0, (performance.now() - active.startTime) / 1000);
    spawnBurst(active.docX, active.docY, elapsedSec);
    lastDrawTime = 0;
  };

  const spawnBurst = (docX, docY, chargeSec) => {
    const spec = computeBurstSpec(chargeSec);
    const seed = ++burstSeq;
    const debris = [];
    for (let i = 0; i < spec.debrisCount; i++) {
      const baseAngle = (Math.PI * 2 * i) / spec.debrisCount;
      const jitter = (hashCell(seed * 31 + i, docX + docY) - 0.5) * 0.42;
      const angle = baseAngle + jitter;
      const speedFactor = 0.65 + hashCell(i * 19 + seed, docY * 7 + 3) * 0.65;
      const maxDist = spec.maxRadius * CELL * (0.72 + speedFactor * 0.42);
      const toneRoll = hashCell(i * 7 + 5, seed * 17);
      const tone = toneRoll > 0.68 ? 'accent' : toneRoll > 0.34 ? 'primary' : 'crest';
      debris.push({
        cos: Math.cos(angle),
        sin: Math.sin(angle),
        maxDist,
        tone,
        size: toneRoll > 0.62 ? 8 : 6,
      });
    }

    bursts.push({
      docX,
      docY,
      age: 0,
      maxAge: spec.maxAge,
      maxRadius: spec.maxRadius,
      charge: spec.charge,
      thickness: spec.thickness,
      intensity: spec.intensity,
      debris,
    });
    if (bursts.length > MAX_BURSTS) bursts.shift();

    const radiusPx = Math.round(spec.maxRadius * CELL);
    canvas.dataset.burstCount = String(bursts.length);
    canvas.dataset.lastBurstRadius = String(radiusPx);
    canvas.dataset.lastBurstCharge = spec.charge.toFixed(2);

    const snappedScrollY = Math.round(window.scrollY || 0);
    window.dispatchEvent(new CustomEvent('portfolio-pixel-burst', {
      detail: {
        clientX: (docX + 0.5) * CELL,
        clientY: (docY + 0.5) * CELL - snappedScrollY,
        maxRadiusPx: radiusPx,
        charge: spec.charge,
        durationMs: Math.round(spec.maxAge * 1000),
      },
    }));
  };

  const onPointerMove = (event) => {
    if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    const x = event.clientX;
    const y = event.clientY;
    lastClientPos = { x, y };

    const empty = isEmptyPageSpace(event.target, x, y);
    pointerOnEmpty = empty;
    canvas.dataset.hoverEmpty = String(empty);

    if (chargeState) {
      lastPointer = null;
      if (chargeState.pointerId !== undefined && event.pointerId !== undefined && event.pointerId !== chargeState.pointerId) {
        return;
      }
      // Se o botão primário já foi solto (ex.: soltura fora da janela sem pointerup ou botões simultâneos), explode.
      if (event.isTrusted && typeof event.buttons === 'number' && (event.buttons & 1) === 0) {
        releaseCharge();
      }
      return;
    }

    if (!empty) {
      lastPointer = null;
      return;
    }

    if (lastPointer) {
      const dist = Math.hypot(x - lastPointer.x, y - lastPointer.y);
      const steps = Math.min(4, Math.max(1, Math.ceil(dist / (CELL * 1.75))));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        stampEmptyBrush(
          lastPointer.x + (x - lastPointer.x) * t,
          lastPointer.y + (y - lastPointer.y) * t
        );
      }
    } else {
      stampEmptyBrush(x, y);
    }
    lastPointer = { x, y };
  };

  const onPointerDown = (event) => {
    if (event.button !== 0) return;
    if (event.isPrimary === false) return;
    if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    if (chargeState) {
      if (chargeState.pointerId !== undefined && event.pointerId !== undefined && event.pointerId !== chargeState.pointerId) {
        return;
      }
      // Se o mesmo ponteiro iniciou novo clique após uma soltura perdida sem eventos intermediários,
      // libera a carga pendente antes de iniciar a próxima interação.
      releaseCharge();
    }
    if (!isEmptyPageSpace(event.target, event.clientX, event.clientY)) return;
    const scrollY = Math.round(window.scrollY || 0);
    chargeState = {
      docX: Math.floor(event.clientX / CELL),
      docY: Math.floor((event.clientY + scrollY) / CELL),
      pointerId: event.pointerId,
      pointerType: event.pointerType || 'mouse',
      startTime: performance.now(),
      level: 0,
    };
    lastPointer = null;
    canvas.dataset.charging = 'true';
    canvas.dataset.charge = '0.00';
    canvas.dataset.chargeMaxed = 'false';
    lastDrawTime = 0;
  };

  const onPointerUp = (event) => {
    if (!chargeState) return;
    if (chargeState.pointerId !== undefined && event.pointerId !== undefined && event.pointerId !== chargeState.pointerId) {
      return;
    }
    // Só explode quando o botão primário é solto (ou já não está pressionado em soltura combinada);
    // soltar um botão secundário enquanto o primário segue pressionado mantém a bolha viva.
    if (event.button === 0 || (typeof event.buttons === 'number' && (event.buttons & 1) === 0)) {
      releaseCharge();
    }
  };

  const onMouseUp = (event) => {
    if (!chargeState || chargeState.pointerType !== 'mouse') return;
    if (event.sourceCapabilities?.firesTouchEvents) return;
    if (event.button === 0 || (typeof event.buttons === 'number' && (event.buttons & 1) === 0)) {
      releaseCharge();
    }
  };

  const onPointerCancel = (event) => {
    if (!chargeState) return;
    if (chargeState.pointerId !== undefined && event.pointerId !== undefined && event.pointerId !== chargeState.pointerId) {
      return;
    }
    cancelCharge();
  };

  const onDragStart = (event) => {
    // Impede o arraste nativo de seleção pré-existente de sequestrar o ponteiro (disparando pointercancel)
    // enquanto a bolha de explosão está carregando a partir de um espaço vazio.
    if (chargeState) event.preventDefault();
  };

  const onPointerLeave = () => {
    pointerOnEmpty = false;
    lastPointer = null;
    lastClientPos = null;
    canvas.dataset.hoverEmpty = 'false';
  };

  const onBlur = () => {
    onPointerLeave();
    cancelCharge();
  };

  const onKeyDown = (event) => {
    if (event.key === 'Escape') cancelCharge();
  };

  const onScroll = () => {
    scrollDirty = true;
    lastPointer = null;
  };

  const onThemeChange = () => {
    palette = getPalette();
    lastDrawTime = 0;
  };

  const drawAmbientField = (nowSec, dt, snappedScrollY) => {
    const cols = Math.ceil(width / CELL) + 1;
    const rows = Math.ceil(height / CELL) + 2;
    const baseRow = Math.floor(snappedScrollY / CELL);
    const centerCol = cols * 0.5;
    // Passo temporal quantizado dá cadência autêntica de pixel-art.
    const steppedT = Math.floor(nowSec * 12) / 12;

    for (let r = 0; r < rows; r++) {
      const docY = baseRow + r;
      const py = docY * CELL - snappedScrollY;
      if (py < -CELL || py > height) continue;
      for (let c = 0; c < cols; c++) {
        const docX = c;
        const h = hashCell(docX, docY);
        // Margens laterais respiram um pouco mais; miolo de leitura segue calmo e limpo.
        const edgeRatio = Math.abs(c - centerCol) / Math.max(1, centerCol);
        const sparsity = edgeRatio > 0.56 ? 0.895 : 0.936;
        if (h < sparsity) continue;

        const phaseA = Math.sin(docX * 0.14 + docY * 0.10 - steppedT * 0.95) * 0.5 + 0.5;
        const phaseB = Math.cos(docX * 0.08 - docY * 0.12 + steppedT * 0.62 + h * 14) * 0.5 + 0.5;
        const energy = phaseA * phaseB;
        if (energy < 0.33) continue;

        const level = energy > 0.75 ? 2 : energy > 0.52 ? 1 : 0;
        const size = level === 2 ? 9 : level === 1 ? 7 : 5;
        const toneIdx = h > 0.988 ? 2 : h > 0.955 ? 0 : 1;
        const rgb = palette.ambient[toneIdx];
        const alpha = palette.ambientAlpha[level];
        const pad = Math.floor((CELL - size) / 2);

        ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
        ctx.fillRect(c * CELL + pad, py + pad, size, size);
      }
    }

    // Camada discreta de partículas flutuantes em grade pixelada para dar vida sem poluir.
    const wrapH = height + CELL * 2;
    for (let i = 0; i < ambientMotes.length; i++) {
      const m = ambientMotes[i];
      m.y -= m.vy * dt;
      if (m.y < -CELL) m.y += wrapH;
      const twinkle = Math.sin(steppedT * m.twinkleSpeed + m.phase) * 0.5 + 0.5;
      if (twinkle < 0.22) continue;
      const swayX = Math.sin(steppedT * m.swaySpeed + m.phase) * m.swayAmp;
      const snappedX = Math.round((m.x + swayX) / 4) * 4;
      const snappedY = Math.round(m.y / 4) * 4;
      if (snappedX < -CELL || snappedX > width + CELL || snappedY < -CELL || snappedY > height + CELL) continue;
      const rgb = palette.ambient[m.tone];
      const alpha = twinkle > 0.68 ? palette.moteAlpha[1] : palette.moteAlpha[0];
      ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
      ctx.fillRect(snappedX, snappedY, m.size, m.size);
    }
  };

  const drawChargeAura = (now, snappedScrollY) => {
    if (!chargeState) return;
    const elapsedSec = Math.max(0, (now - chargeState.startTime) / 1000);
    const level = Math.min(1, elapsedSec / MAX_CHARGE_SEC);
    chargeState.level = level;
    const isMaxed = level >= 0.99;
    canvas.dataset.charge = level.toFixed(2);
    canvas.dataset.chargeMaxed = String(isMaxed);

    const pulseStep = Math.floor(now / 90) & 1;
    const shaped = Math.pow(level, 0.85);
    const ringRadius = 1.6 + shaped * 5.2 + (isMaxed && pulseStep ? 0.35 : 0);
    const scanR = Math.ceil(ringRadius + 1.5);
    const { primary, accent, crest } = palette.burst;

    for (let dy = -scanR; dy <= scanR; dy++) {
      for (let dx = -scanR; dx <= scanR; dx++) {
        const docX = chargeState.docX + dx;
        const docY = chargeState.docY + dy;
        const px = docX * CELL;
        const py = docY * CELL - snappedScrollY;
        if (px < -CELL || px > width + CELL || py < -CELL || py > height + CELL) continue;

        const euclid = Math.hypot(dx, dy);
        const cheby = Math.max(Math.abs(dx), Math.abs(dy));
        const dist = euclid * 0.85 + cheby * 0.15;
        if (dist > ringRadius + 1.1) continue;

        const onRing = Math.abs(dist - ringRadius) <= 0.85;
        const bx = ((docX & 3) + 4) & 3;
        const by = ((docY & 3) + 4) & 3;
        const threshold = (BAYER4[by][bx] + 0.5) / 16;

        if (onRing) {
          const rgb = isMaxed
            ? (pulseStep ? accent : crest)
            : level > 0.55 && ((dx + dy) & 1) === 0
              ? accent
              : primary;
          const alpha = isMaxed ? (pulseStep ? 0.64 : 0.52) : 0.24 + level * 0.32;
          ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
          ctx.fillRect(px + 1, py + 1, 10, 10);
        } else if (dist < ringRadius) {
          const inner = (1 - dist / Math.max(1, ringRadius)) * (0.55 + level * 0.65);
          if (inner <= threshold * 0.92) continue;
          const rgb = dist < 1.35 ? (isMaxed ? accent : crest) : primary;
          const alpha = (0.12 + level * 0.26) * (1 - dist / (ringRadius + 1));
          const size = dist < 1.5 ? 9 : 7;
          const pad = Math.floor((CELL - size) / 2);
          ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
          ctx.fillRect(px + pad, py + pad, size, size);
        }
      }
    }

    const centerX = (chargeState.docX + 0.5) * CELL;
    const centerY = (chargeState.docY + 0.5) * CELL - snappedScrollY;

    if (isMaxed) {
      // Marcadores cardinais pixelados indicam visualmente que o teto da explosão foi atingido.
      const tickDist = (ringRadius + 1.65) * CELL;
      const tickAlpha = pulseStep ? 0.78 : 0.48;
      const rgb = pulseStep ? accent : crest;
      ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${tickAlpha})`;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [vx, vy] of dirs) {
        const tx = Math.round((centerX + vx * tickDist) / 4) * 4;
        const ty = Math.round((centerY + vy * tickDist) / 4) * 4;
        if (vx !== 0) ctx.fillRect(tx - 6, ty - 3, 12, 6);
        else ctx.fillRect(tx - 3, ty - 6, 6, 12);
      }
    } else if (level > 0.12) {
      // Partículas convergindo em passos discretos mostram o acúmulo de energia durante o hold.
      const gatherCount = 6;
      const phaseBase = (now / 420) % 1;
      for (let i = 0; i < gatherCount; i++) {
        const t = (phaseBase + i / gatherCount) % 1;
        const angle = (Math.PI * 2 * i) / gatherCount + Math.floor(now / 180) * 0.12;
        const rPx = (ringRadius + 2.4 * (1 - t)) * CELL;
        const gx = Math.round((centerX + Math.cos(angle) * rPx) / 4) * 4;
        const gy = Math.round((centerY + Math.sin(angle) * rPx) / 4) * 4;
        const rgb = i % 2 === 0 ? accent : primary;
        const alpha = (0.2 + level * 0.32) * (1 - Math.abs(t - 0.5) * 1.6);
        if (alpha > 0.05) {
          ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
          ctx.fillRect(gx - 3, gy - 3, 6, 6);
        }
      }
    }
  };

  const drawTrailsAndBursts = (dt, snappedScrollY) => {
    const decayRate = pointerOnEmpty ? 1.55 : 2.1;
    for (const [key, cell] of trails) {
      cell.energy -= dt * decayRate;
      if (cell.energy <= 0.02) {
        trails.delete(key);
        continue;
      }
      const px = cell.docX * CELL;
      const py = cell.docY * CELL - snappedScrollY;
      if (px < -CELL || px > width + CELL || py < -CELL || py > height + CELL) continue;

      // 4 degraus discretos de sombreamento pixelado.
      const step = cell.energy > 0.72 ? 3 : cell.energy > 0.46 ? 2 : cell.energy > 0.22 ? 1 : 0;
      const size = step === 3 ? 11 : step === 2 ? 10 : step === 1 ? 8 : 6;
      const pad = Math.floor((CELL - size) / 2);
      const rgb = palette.shade[cell.tone];
      const alpha = palette.shadeAlpha[step];

      ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
      ctx.fillRect(px + pad, py + pad, size, size);
    }

    const { primary, crest, accent, deep } = palette.burst;
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.age += dt;
      if (b.age >= b.maxAge) {
        bursts.splice(i, 1);
        continue;
      }

      const progress = b.age / b.maxAge;
      const eased = 1 - Math.pow(1 - progress, 3);
      const currentRadius = 1.2 + eased * b.maxRadius;
      const fade = Math.pow(1 - progress, 1.38);
      const scanR = Math.ceil(currentRadius + b.thickness + 1);
      const echoRadius = currentRadius * 0.58;
      const showEcho = b.charge > 0.2 && currentRadius > 4.2;

      for (let dy = -scanR; dy <= scanR; dy++) {
        const docY = b.docY + dy;
        const py = docY * CELL - snappedScrollY;
        if (py < -CELL || py > height + CELL) continue;

        for (let dx = -scanR; dx <= scanR; dx++) {
          const docX = b.docX + dx;
          const px = docX * CELL;
          if (px < -CELL || px > width + CELL) continue;

          const euclid = Math.hypot(dx, dy);
          const cheby = Math.max(Math.abs(dx), Math.abs(dy));
          const dist = euclid * 0.86 + cheby * 0.14;
          if (dist > currentRadius + b.thickness) continue;

          const bx = ((docX & 3) + 4) & 3;
          const by = ((docY & 3) + 4) & 3;
          const threshold = (BAYER4[by][bx] + 0.5) / 16;

          const ringDelta = Math.abs(dist - currentRadius);
          if (ringDelta <= b.thickness) {
            const band = 1 - ringDelta / b.thickness;
            if (band * 1.15 <= threshold * 0.55) continue;
            const leading = dist > currentRadius + b.thickness * 0.22;
            const rgb = leading && progress < 0.55
              ? accent
              : band > 0.65 && progress < 0.4
                ? crest
                : primary;
            const alpha = Math.min(0.68, (0.24 + band * 0.42) * fade * b.intensity);
            const size = band > 0.62 ? 11 : band > 0.32 ? 9 : 7;
            const pad = Math.floor((CELL - size) / 2);
            ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
            ctx.fillRect(px + pad, py + pad, size, size);
            continue;
          }

          if (showEcho && Math.abs(dist - echoRadius) <= 0.95) {
            if (fade * 0.95 <= threshold * 0.65) continue;
            const alpha = Math.min(0.42, 0.34 * fade * b.intensity);
            ctx.fillStyle = `rgba(${accent[0]},${accent[1]},${accent[2]},${alpha})`;
            ctx.fillRect(px + 2, py + 2, 8, 8);
            continue;
          }

          if (dist < currentRadius - b.thickness * 0.55 && dist > currentRadius * 0.44) {
            const wake = (dist - currentRadius * 0.44) / Math.max(1, currentRadius * 0.56);
            if (wake * fade * 0.85 <= threshold) continue;
            const alpha = Math.min(0.24, 0.22 * wake * fade * b.intensity);
            ctx.fillStyle = `rgba(${deep[0]},${deep[1]},${deep[2]},${alpha})`;
            ctx.fillRect(px + 3, py + 3, 6, 6);
          }
        }
      }

      // Estilhaços pixelados voando em passos discretos a partir do centro da explosão.
      const centerX = (b.docX + 0.5) * CELL;
      const centerY = (b.docY + 0.5) * CELL - snappedScrollY;
      const debrisEased = 1 - Math.pow(1 - progress, 2.35);
      const debrisAlpha = Math.max(0, (1 - progress * 1.05) * 0.72 * b.intensity);
      if (debrisAlpha > 0.04) {
        for (let k = 0; k < b.debris.length; k++) {
          const p = b.debris[k];
          const travel = debrisEased * p.maxDist;
          const sx = Math.round((centerX + p.cos * travel) / 4) * 4;
          const sy = Math.round((centerY + p.sin * travel) / 4) * 4;
          if (sx < -CELL || sx > width + CELL || sy < -CELL || sy > height + CELL) continue;
          const size = progress > 0.68 ? Math.max(4, p.size - 4) : progress > 0.38 ? Math.max(4, p.size - 2) : p.size;
          const rgb = palette.burst[p.tone];
          ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${debrisAlpha})`;
          ctx.fillRect(sx - Math.floor(size / 2), sy - Math.floor(size / 2), size, size);
        }
      }
    }

    canvas.dataset.trailCount = String(trails.size);
    canvas.dataset.burstCount = String(bursts.length);
  };

  const render = (now) => {
    if (!running || document.hidden) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(render);

    const interactiveActive = trails.size > 0 || bursts.length > 0 || chargeState !== null;
    if (!interactiveActive && !scrollDirty && now - lastDrawTime < IDLE_FRAME_MS) return;

    if (scrollDirty) {
      scrollDirty = false;
      if (interactivePointer && lastClientPos) {
        const el = document.elementFromPoint(lastClientPos.x, lastClientPos.y);
        pointerOnEmpty = isEmptyPageSpace(el, lastClientPos.x, lastClientPos.y);
        canvas.dataset.hoverEmpty = String(pointerOnEmpty);
      }
    }

    const dt = lastFrameTime ? Math.max(0, Math.min(0.1, (now - lastFrameTime) / 1000)) : 0.016;
    lastFrameTime = now;
    lastDrawTime = now;

    const snappedScrollY = Math.round(window.scrollY || 0);
    ctx.clearRect(0, 0, width, height);
    drawAmbientField(now / 1000, dt, snappedScrollY);
    if (trails.size > 0 || bursts.length > 0) drawTrailsAndBursts(dt, snappedScrollY);
    if (chargeState) drawChargeAura(now, snappedScrollY);
  };

  const startLoop = () => {
    if (!running || document.hidden || rafId) return;
    rafId = requestAnimationFrame(render);
  };

  const onVisibility = () => {
    lastFrameTime = 0;
    if (document.hidden) {
      cancelCharge();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else if (running) {
      lastDrawTime = 0;
      startLoop();
    }
  };

  let resizeTimer = 0;
  const onResize = () => {
    cancelCharge();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 90);
  };

  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('portfolio-theme-change', onThemeChange);
  document.addEventListener('visibilitychange', onVisibility);
  if (interactivePointer) {
    window.addEventListener('pointermove', onPointerMove, { passive: true, capture: true });
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true, capture: true });
    window.addEventListener('mouseup', onMouseUp, { passive: true, capture: true });
    window.addEventListener('pointercancel', onPointerCancel, { passive: true, capture: true });
    window.addEventListener('dragstart', onDragStart, { capture: true });
    document.addEventListener('contextmenu', cancelCharge, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onBlur);
  }

  startLoop();

  return () => {
    running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    clearTimeout(resizeTimer);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('portfolio-theme-change', onThemeChange);
    document.removeEventListener('visibilitychange', onVisibility);
    if (interactivePointer) {
      window.removeEventListener('pointermove', onPointerMove, { capture: true });
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp, { capture: true });
      window.removeEventListener('mouseup', onMouseUp, { capture: true });
      window.removeEventListener('pointercancel', onPointerCancel, { capture: true });
      window.removeEventListener('dragstart', onDragStart, { capture: true });
      document.removeEventListener('contextmenu', cancelCharge);
      document.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlur);
    }
    cancelCharge();
    trails.clear();
    bursts.length = 0;
    ctx.clearRect(0, 0, width, height);
    canvas.dataset.state = 'reduced';
    canvas.dataset.hoverEmpty = 'false';
    canvas.dataset.trailCount = '0';
    canvas.dataset.burstCount = '0';
  };
}
