// Gera os banners de preview social (Open Graph / Twitter Card, 1200x630)
// alinhados à identidade Matcha Latte + pixel-art do portfólio.
// Uso: node scripts/render-social-banner.mjs
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { BRAND_MARK_PIXELS, BRAND_MARK_VIEWBOX } from '../src/data/brand-mark.js';
import { buildWordmarkBitmap } from '../src/scripts/hero-name.js';

const rootDir = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

const WIDTH = 1200;
const HEIGHT = 630;

const BRAND_MARK_COLORS = {
  g: '#1F261E',
  v: '#355C3B',
  dot: '#7C532D',
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  for (const candidate of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) {
    if (await access(candidate).then(() => true, () => false)) return candidate;
  }
  throw new Error('Defina CHROMIUM_PATH com o caminho do Chromium instalado.');
}

async function fontDataUri(relativePath) {
  const bytes = await readFile(path.join(rootDir, relativePath));
  return `data:font/woff2;base64,${bytes.toString('base64')}`;
}

async function pngDataUri(relativePath) {
  const bytes = await readFile(path.join(rootDir, relativePath));
  return `data:image/png;base64,${bytes.toString('base64')}`;
}

function renderWordmarkSvg(cellSize = 8) {
  const { cols, rows, cells } = buildWordmarkBitmap();
  const rects = cells.map(({ col, row, group, isTopBand }) => {
    let fill = '#1F261E';
    if (group === 'first') fill = isTopBand ? '#364434' : '#1F261E';
    else if (group === 'surname') fill = isTopBand ? '#4E7D55' : '#355C3B';
    else if (group === 'period') fill = '#7C532D';
    return `<rect x="${col}" y="${row}" width="1" height="1" fill="${fill}"/>`;
  }).join('');
  return `<svg role="img" aria-label="Gabriel Violante." width="${cols * cellSize}" height="${rows * cellSize}" viewBox="0 0 ${cols} ${rows}" shape-rendering="crispEdges">${rects}</svg>`;
}

function renderBrandGvSvg() {
  const rects = BRAND_MARK_PIXELS.map(({ x, y, g }) =>
    `<rect x="${x}" y="${y}" width="1" height="1" fill="${BRAND_MARK_COLORS[g]}"/>`
  ).join('');
  return `<svg width="30" height="18" viewBox="${BRAND_MARK_VIEWBOX}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

function buildHtml({ fonts, portraitUri, wordmarkSvg, brandGvSvg, spec }) {
  return `<!doctype html>
<html lang="${escapeHtml(spec.locale)}">
<meta charset="utf-8">
<title>${escapeHtml(spec.title)}</title>
<style>
  @font-face { font-family: 'Silkscreen'; font-weight: 400; src: url('${fonts.silkscreenLatin}') format('woff2'); unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
  @font-face { font-family: 'Silkscreen'; font-weight: 400; src: url('${fonts.silkscreenLatinExt}') format('woff2'); unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF; }
  @font-face { font-family: 'Plus Jakarta Sans'; font-weight: 500; src: url('${fonts.jakarta500Latin}') format('woff2'); unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
  @font-face { font-family: 'Plus Jakarta Sans'; font-weight: 500; src: url('${fonts.jakarta500LatinExt}') format('woff2'); unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF; }
  @font-face { font-family: 'JetBrains Mono'; font-weight: 500; src: url('${fonts.mono500Latin}') format('woff2'); unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
  @font-face { font-family: 'JetBrains Mono'; font-weight: 500; src: url('${fonts.mono500LatinExt}') format('woff2'); unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF; }
  @font-face { font-family: 'JetBrains Mono'; font-weight: 500; src: url('${fonts.mono500Extra}') format('woff2'); unicode-range: U+2190-2199, U+21E7, U+2500-25A1; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    color: #1F261E;
    font-family: 'Plus Jakarta Sans', sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .banner {
    position: relative;
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    overflow: hidden;
    background-color: #F4EFE6;
    background-image: radial-gradient(rgba(46, 59, 43, 0.14) 1px, transparent 1px);
    background-size: 24px 24px;
  }
  .frame {
    position: absolute;
    inset: 22px;
    border: 1px solid #CFC6B4;
    pointer-events: none;
  }
  .frame::before,
  .frame::after {
    content: '';
    position: absolute;
    width: 11px;
    height: 11px;
    background: #355C3B;
  }
  .frame::before { top: -6px; left: -6px; }
  .frame::after { bottom: -6px; right: -6px; }
  .copy {
    position: absolute;
    left: 68px;
    top: 64px;
    max-width: 650px;
  }
  .tag {
    display: inline-flex;
    align-items: center;
    gap: 11px;
    background: #FBF8F2;
    border: 2px solid #2E3B2B;
    box-shadow: 4px 4px 0 #C7BEA9;
    padding: 10px 16px;
    font: 400 15px/1 'Silkscreen', monospace;
    letter-spacing: 0.04em;
    color: #1F261E;
    text-transform: uppercase;
  }
  .dot {
    width: 9px;
    height: 9px;
    background: #355C3B;
    box-shadow: 2px 2px 0 #DCE7D6;
    flex-shrink: 0;
  }
  .wordmark {
    margin-top: 32px;
  }
  .wordmark svg {
    display: block;
  }
  .roles {
    margin: 26px 0 0;
    font: 500 ${spec.roleFontSize}px/1.55 'Plus Jakarta Sans', sans-serif;
    color: #355C3B;
  }
  .roles .sep {
    color: #7C532D;
    margin: 0 9px;
  }
  .roles .org {
    color: #4F5A4C;
  }
  .portrait-card {
    position: absolute;
    right: 76px;
    top: 98px;
    width: 348px;
    height: 394px;
    border: 2px solid #2E3B2B;
    background-color: #DCE7D6;
    background-image: radial-gradient(rgba(53, 92, 59, 0.26) 1.5px, transparent 1.5px);
    background-size: 14px 14px;
    box-shadow: 8px 8px 0 #C7BEA9;
  }
  .portrait-card::after {
    content: '';
    position: absolute;
    inset: 10px;
    border: 2px dashed rgba(53, 92, 59, 0.45);
    pointer-events: none;
  }
  .portrait {
    position: absolute;
    right: 93px;
    top: 86px;
    width: 314px;
    height: auto;
    image-rendering: pixelated;
    filter: drop-shadow(6px 6px 0 rgba(46, 59, 43, 0.20));
  }
  .cross {
    position: absolute;
    font: 400 28px/1 'Silkscreen', monospace;
    user-select: none;
  }
  .cross.one {
    right: 56px;
    top: 60px;
    color: #355C3B;
  }
  .cross.two {
    right: 436px;
    top: 446px;
    font-size: 24px;
    color: #7C532D;
  }
  .footer {
    position: absolute;
    left: 68px;
    right: 68px;
    bottom: 42px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-top: 1px solid #CFC6B4;
    padding-top: 18px;
    color: #4F5A4C;
    font: 500 16px/1 'JetBrains Mono', monospace;
  }
  .footer-left {
    display: inline-flex;
    align-items: center;
    gap: 14px;
  }
  .gv-chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: #DCE7D6;
    border: 2px solid #2E3B2B;
    box-shadow: 2px 2px 0 #C7BEA9;
    padding: 4px 6px;
  }
  .footer-url {
    color: #355C3B;
  }
</style>
<body>
  <main class="banner">
    <div class="frame"></div>
    <div class="copy">
      <div class="tag"><span class="dot"></span>${escapeHtml(spec.badge)}</div>
      <div class="wordmark">${wordmarkSvg}</div>
      <p class="roles">
        ${escapeHtml(spec.role1)}<span class="sep">·</span><span class="org">${escapeHtml(spec.org1)}</span><br>
        ${escapeHtml(spec.role2)}<span class="sep">·</span><span class="org">${escapeHtml(spec.org2)}</span>
      </p>
    </div>
    <div class="portrait-card"></div>
    <span class="cross one">+</span>
    <span class="cross two">+</span>
    <img class="portrait" src="${portraitUri}" alt="" />
    <div class="footer">
      <span class="footer-left">
        <span class="gv-chip">${brandGvSvg}</span>
        <span>${escapeHtml(spec.location)}</span>
      </span>
      <span class="footer-url">${escapeHtml(spec.urlLabel)} ↗</span>
    </div>
  </main>
</body>
</html>`;
}

const specs = [
  {
    output: 'public/assets/images/portfolio_banner.png',
    locale: 'en',
    title: 'Gabriel Violante — Social Preview (EN)',
    badge: 'SOFTWARE & MACHINE LEARNING',
    role1: 'Computer Science student',
    org1: 'UFMG',
    role2: 'Machine Learning researcher',
    org2: 'VeRLab',
    roleFontSize: 24,
    location: 'Belo Horizonte, Brazil',
    urlLabel: 'gviolante.github.io',
  },
  {
    output: 'public/assets/images/portfolio_banner_pt.png',
    locale: 'pt-BR',
    title: 'Gabriel Violante — Prévia Social (PT-BR)',
    badge: 'SOFTWARE E MACHINE LEARNING',
    role1: 'Estudante de Ciência da Computação',
    org1: 'UFMG',
    role2: 'Pesquisador de Machine Learning',
    org2: 'VeRLab',
    roleFontSize: 23,
    location: 'Belo Horizonte, Brasil',
    urlLabel: 'gviolante.github.io/pt',
  },
];

const fonts = {
  silkscreenLatin: await fontDataUri('node_modules/@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff2'),
  silkscreenLatinExt: await fontDataUri('node_modules/@fontsource/silkscreen/files/silkscreen-latin-ext-400-normal.woff2'),
  jakarta500Latin: await fontDataUri('node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-500-normal.woff2'),
  jakarta500LatinExt: await fontDataUri('node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-ext-500-normal.woff2'),
  mono500Latin: await fontDataUri('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2'),
  mono500LatinExt: await fontDataUri('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-ext-500-normal.woff2'),
  mono500Extra: await fontDataUri('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-extra-500-normal.woff2'),
};
const portraitUri = await pngDataUri('public/assets/images/profile/gabriel-pixel.png');
const wordmarkSvg = renderWordmarkSvg(8);
const brandGvSvg = renderBrandGvSvg();

const executablePath = await findChromium();
const browser = await chromium.launch({ executablePath, headless: true });

try {
  for (const spec of specs) {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    await page.setContent(buildHtml({ fonts, portraitUri, wordmarkSvg, brandGvSvg, spec }));
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode()));
    });

    const issues = await page.evaluate(() => {
      const problems = [];
      const loadedFamilies = new Set(
        [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, ''))
      );
      for (const expected of ['Silkscreen', 'Plus Jakarta Sans', 'JetBrains Mono']) {
        if (!loadedFamilies.has(expected)) problems.push(`missing loaded font: ${expected}`);
      }
      const frameRect = document.querySelector('.frame').getBoundingClientRect();
      const copyRect = document.querySelector('.copy').getBoundingClientRect();
      const cardRect = document.querySelector('.portrait-card').getBoundingClientRect();
      const portraitRect = document.querySelector('.portrait').getBoundingClientRect();
      const footerRect = document.querySelector('.footer').getBoundingClientRect();
      const rightEdge = Math.min(cardRect.left, portraitRect.left);
      if (copyRect.right > rightEdge - 28) {
        problems.push(`copy overlaps/crowds portrait: copy.right=${copyRect.right}, portrait.left=${rightEdge}`);
      }
      if (copyRect.bottom > footerRect.top - 16) {
        problems.push(`copy crowds footer: copy.bottom=${copyRect.bottom}, footer.top=${footerRect.top}`);
      }
      if (Math.max(cardRect.bottom + 8, portraitRect.bottom) > footerRect.top - 16) {
        problems.push(`portrait crowds footer: card.bottom=${cardRect.bottom}, portrait.bottom=${portraitRect.bottom}, footer.top=${footerRect.top}`);
      }
      if (cardRect.right + 8 > frameRect.right - 16) {
        problems.push(`portrait card crowds frame: card.right=${cardRect.right}, frame.right=${frameRect.right}`);
      }
      for (const el of document.querySelectorAll('.copy, .roles, .footer, .wordmark, .tag, .portrait-card')) {
        const rect = el.getBoundingClientRect();
        if (rect.right > innerWidth || rect.bottom > innerHeight || el.scrollWidth > el.clientWidth + 1) {
          problems.push(`overflow in ${el.className}`);
        }
      }
      return problems;
    });
    if (issues.length) throw new Error(`${spec.output}: ${issues.join('; ')}`);

    const outPath = path.join(rootDir, spec.output);
    await page.screenshot({ path: outPath });
    console.log(`${spec.output}: ${WIDTH} × ${HEIGHT} OK`);
    await page.close();
  }
} finally {
  await browser.close();
}
