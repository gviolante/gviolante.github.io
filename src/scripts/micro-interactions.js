// Micro-interações pixeladas táteis: faíscas de clique e pop discreto em chips/botões.
const SPARK_TARGET = [
  '.button',
  '#site-nav a',
  '.brand',
  '.theme-toggle',
  '.language-switch',
  '.language-option',
  '.menu-toggle',
  '.copy-email',
  '.contact-box',
  '.social-links a',
  '.skill-card li',
  '.tags li',
  '.text-link',
  '.paper-doi',
  '.publication-card h3 a',
  '.site-footer a',
].join(',');

const CHIP_TARGET = '.skill-card li, .tags li';

const SPARK_OFFSETS = [
  [-18, -14, 'accent'],
  [18, -12, 'accent2'],
  [-14, 15, 'ink'],
  [16, 14, 'accent'],
  [0, -22, 'accent2'],
];

export function initMicroInteractions() {
  const layer = document.querySelector('.pixel-spark-layer');
  if (!layer) return () => {};

  const timers = new Set();
  const chipTimers = new Map();

  const spawnSparks = (x, y) => {
    // Limita simultâneos para manter o DOM leve mesmo com cliques rápidos.
    if (layer.childElementCount > 30) layer.replaceChildren();
    const fragment = document.createDocumentFragment();
    const nodes = [];
    for (let i = 0; i < SPARK_OFFSETS.length; i++) {
      const [dx, dy, tone] = SPARK_OFFSETS[i];
      const jitterX = ((i % 2 === 0 ? 1 : -1) * 3);
      const jitterY = ((i % 3) - 1) * 2;
      const spark = document.createElement('span');
      spark.className = `pixel-spark pixel-spark-${tone}`;
      spark.style.left = `${Math.round(x)}px`;
      spark.style.top = `${Math.round(y)}px`;
      spark.style.setProperty('--dx', `${dx + jitterX}px`);
      spark.style.setProperty('--dy', `${dy + jitterY}px`);
      fragment.appendChild(spark);
      nodes.push(spark);
    }
    layer.appendChild(fragment);
    const id = setTimeout(() => {
      timers.delete(id);
      for (const node of nodes) node.remove();
    }, 390);
    timers.add(id);
  };

  const onClick = (event) => {
    const target = event.target instanceof Element ? event.target.closest(SPARK_TARGET) : null;
    if (!target) return;

    let x = event.clientX;
    let y = event.clientY;
    // Ativação por teclado gera clientX/Y === 0: centraliza no elemento.
    if (!x && !y) {
      const rect = target.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }
    spawnSparks(x, y);

    const chip = event.target instanceof Element ? event.target.closest(CHIP_TARGET) : null;
    if (chip) {
      const prevTimer = chipTimers.get(chip);
      if (prevTimer) {
        clearTimeout(prevTimer);
        timers.delete(prevTimer);
      }
      chip.classList.remove('is-pixel-pop');
      void chip.offsetWidth;
      chip.classList.add('is-pixel-pop');
      const id = setTimeout(() => {
        timers.delete(id);
        chipTimers.delete(chip);
        chip.classList.remove('is-pixel-pop');
      }, 260);
      timers.add(id);
      chipTimers.set(chip, id);
    }
  };

  document.addEventListener('click', onClick);

  return () => {
    document.removeEventListener('click', onClick);
    for (const id of timers) clearTimeout(id);
    timers.clear();
    chipTimers.clear();
    layer.replaceChildren();
  };
}
