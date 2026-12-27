import assert from 'node:assert/strict';
import { cp, mkdir, rm, access } from 'node:fs/promises';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { createServer, outputRoot } from './serve.mjs';

// Usa o Chromium já instalado; não baixa nem publica navegadores.
let executablePath = process.env.CHROMIUM_PATH;
if (!executablePath) for (const candidate of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) {
  if (await access(candidate).then(() => true, () => false)) { executablePath = candidate; break; }
}
if (!executablePath) throw new Error('Defina CHROMIUM_PATH com o caminho do Chromium instalado.');
const screenshots = process.env.QA_OUTPUT_DIR || '/tmp/portfolio-astro-qa';
await mkdir(screenshots, { recursive: true });
const harness = path.join(outputRoot, '__browser-check.html');
await cp(fileURLToPath(new URL('../tests/browser/index.html', import.meta.url)), harness);
const server = createServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
let checks = 0;
const errors = [];
const check = (value, label) => { assert.ok(value, label); checks++; };
const track = page => page.on('pageerror', error => errors.push(error.message));
const scrollTo = async (page, selector) => {
  await page.locator(selector).first().evaluate(el => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - innerHeight * 0.5, behavior: 'instant' }));
};
const readable = (page, selector) => page.locator(selector).evaluateAll(elements => elements.every(el => getComputedStyle(el).opacity === '1' && getComputedStyle(el).visibility !== 'hidden'));

try {
  browser = await chromium.launch({ executablePath, headless: true });
  const matrixPage = await browser.newPage();
  track(matrixPage);
  await matrixPage.goto(`${base}/__browser-check.html`);
  await matrixPage.waitForFunction(() => !!document.body.dataset.state, null, { timeout: 60000 });
  const result = JSON.parse(await matrixPage.locator('#results').textContent());
  assert.equal(result.status, 'passed', result.error);
  checks += result.total;
  console.log(`Matriz de páginas, idiomas e larguras: ${result.total} verificações.`);
  await matrixPage.close();

  for (const width of [390, 1440]) for (const lang of ['en', 'pt']) {
    const colorScheme = lang === 'pt' ? 'dark' : 'light';
    const context = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme, reducedMotion: 'no-preference', hasTouch: width < 700 });
    const page = await context.newPage(); track(page);
    await page.route('**/*.js', async route => {
      await new Promise(resolve => setTimeout(resolve, 600));
      await route.continue();
    });
    await page.addInitScript(() => {
      // Fixa horário diurno (10h) no cenário principal para garantir determinismo em qualquer hora do dia.
      Date.prototype.getHours = () => 10;
      window.heroOpacitySamples = [];
      const sample = () => {
        const elements = [...document.querySelectorAll('.hero-copy > *')];
        if (elements.length) window.heroOpacitySamples.push(Math.min(...elements.map(el => Number(getComputedStyle(el).opacity))));
        window.heroSampleFrame = requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.goto(`${base}${lang === 'pt' ? '/pt/' : '/'}`);
    await page.waitForFunction(() => document.documentElement.dataset.motion === 'active');
    await page.waitForFunction(() => [...document.querySelectorAll('.hero-copy > *')].every(el => el.style.opacity === ''));
    await page.evaluate(() => document.fonts.ready);
    check(await readable(page, '.hero-copy > *'), 'Capa legível após a entrada');
    check(await page.evaluate(() => document.documentElement.dataset.theme === 'light' && document.documentElement.dataset.themeSource === 'auto' && getComputedStyle(document.body).backgroundColor === 'rgb(244, 239, 230)'), 'Período diurno sem preferência salva abre automaticamente no tema claro Matcha Latte');
    check(await page.locator('.quick-links').count() === 0, 'Barra lateral esquerda removida');
    check(await page.locator('.theme-toggle').isVisible(), 'Botão de alternância para tema escuro visível na navbar');
    check(await page.evaluate(() => {
      const loaded = [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/["']/g, ''));
      return loaded.includes('Pixelify Sans') && loaded.includes('Silkscreen') && loaded.includes('Plus Jakarta Sans');
    }), 'Fontes pixeladas e tipografia editorial carregadas localmente');
    if (width === 1440) {
      check(await page.locator('.header-inner').evaluate(el => {
        const rect = el.getBoundingClientRect();
        return Math.abs((rect.left + rect.right) / 2 - innerWidth / 2) <= 2;
      }), 'Navbar superior centralizada no desktop');
    }
    check(await page.locator('.brand svg.brand-gv').evaluate(svg => {
      const g = svg.querySelector('.gv-g');
      const dot = svg.querySelector('.gv-dot');
      return Boolean(g && dot && getComputedStyle(g).animationName.includes('gv-ambient-glint') && getComputedStyle(dot).animationName.includes('gv-dot-ambient'));
    }), 'Monograma GV pixelado carregado com animação periódica constante');
    check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.state === 'active' && el.width > 0 && el.height > 0 && Number(el.dataset.ambientMotes) >= 10), 'Campo pixelado ambiente ativo no canvas com partículas flutuantes');
    check(await page.locator('.hero-name-stage').evaluate(stage => {
      const canvas = stage.querySelector('.hero-name-canvas');
      if (!canvas || !stage.classList.contains('is-pixel-ready') || stage.dataset.pixelState !== 'active') return false;
      const ctx = canvas.getContext('2d');
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let nonTransparent = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 20) nonTransparent++;
      return nonTransparent > 500;
    }), 'Nome Gabriel Violante renderizado em pixel-art no canvas');
    const heroSamples = await page.evaluate(() => {
      cancelAnimationFrame(window.heroSampleFrame);
      return window.heroOpacitySamples;
    });
    check(heroSamples.length > 5 && heroSamples.every(value => value === 1), 'Capa não pisca entre HTML inicial e carregamento tardio do JavaScript');
    await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-home.png`) });

    if (width > 960) {
      // Testa animação específica de hover do monograma GV.
      const brandBox = await page.locator('.brand').boundingBox();
      await page.mouse.move(brandBox.x + brandBox.width / 2, brandBox.y + brandBox.height / 2);
      await page.waitForTimeout(80);
      check(await page.locator('.brand svg.brand-gv').evaluate(svg => {
        const g = svg.querySelector('.gv-g');
        const spark = svg.querySelector('.gv-spark-a');
        return getComputedStyle(g).animationName.includes('gv-hover-wave') && getComputedStyle(spark).animationName.includes('gv-spark-twinkle');
      }), 'Monograma GV executa animação específica ao passar o mouse');

      // Testa efeito de sombreamento pixelado reduzido ao deslizar em áreas vazias vs conteúdo.
      await page.mouse.move(28, 340);
      await page.mouse.move(48, 410, { steps: 6 });
      await page.mouse.move(68, 460, { steps: 6 });
      await page.waitForTimeout(80);
      check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.hoverEmpty === 'true' && Number(el.dataset.trailCount) > 0 && Number(el.dataset.trailCount) <= 220), 'Deslizar em espaço vazio ativa sombreamento pixelado contido nas proximidades');
      if (lang === 'en') await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-empty-hover.png`) });

      // Espaço vazio ao lado da navbar flutuante também responde ao sombreamento.
      await page.mouse.move(90, 45);
      await page.mouse.move(130, 45, { steps: 4 });
      await page.waitForTimeout(80);
      check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.hoverEmpty === 'true' && Number(el.dataset.trailCount) > 0), 'Espaço vazio ao lado da navbar flutuante ativa sombreamento pixelado');

      const headerBox = await page.locator('.header-inner').boundingBox();
      await page.mouse.move(headerBox.x + headerBox.width / 2, headerBox.y + headerBox.height / 2);
      await page.waitForTimeout(60);
      check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.hoverEmpty === 'false'), 'Sombreamento de espaço vazio não dispara sobre a navbar');

      const heroTitleBox = await page.locator('#hero-title').boundingBox();
      await page.mouse.move(heroTitleBox.x + 24, heroTitleBox.y + 24);
      await page.waitForTimeout(60);
      check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.hoverEmpty === 'false'), 'Sombreamento de espaço vazio não dispara sobre o texto do título');
      check(await page.locator('.hero-name-stage').evaluate(el => el.dataset.hoverActive === 'true'), 'Passar o mouse sobre Gabriel Violante ativa reação interativa em pixel-art');

      // Canvas do nome não invade a borda da etiqueta superior nem o parágrafo de descrição.
      check(await page.evaluate(() => {
        const eyebrow = document.querySelector('.hero .eyebrow').getBoundingClientRect();
        const canvas = document.querySelector('.hero-name-canvas').getBoundingClientRect();
        const desc = document.querySelector('.hero-description').getBoundingClientRect();
        return canvas.top >= eyebrow.bottom && canvas.bottom <= desc.top;
      }), 'Canvas pixel-art do nome respeita respiro sem invadir etiqueta ou descrição');

      // Cliques no nome Gabriel Violante alternam todas as animações cinéticas em pixel-art sem recortar bordas.
      await page.mouse.click(heroTitleBox.x + heroTitleBox.width * 0.45, heroTitleBox.y + heroTitleBox.height * 0.5);
      await page.waitForTimeout(120);
      const firstNameEffect = await page.locator('.hero-name-stage').evaluate(el => ({ effect: el.dataset.effect, clicks: Number(el.dataset.clickCount) }));
      check(firstNameEffect.clicks === 1 && firstNameEffect.effect === 'laserEtch', 'Primeiro clique em Gabriel Violante dispara animação laserEtch');
      if (lang === 'en') await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-name-anim.png`) });
      const expectedSequence = ['scatterBurst', 'decrypt', 'rainDrop', 'waveSlice', 'middleOut', 'laserEtch'];
      for (let step = 0; step < expectedSequence.length; step++) {
        await page.mouse.click(heroTitleBox.x + heroTitleBox.width * 0.55, heroTitleBox.y + heroTitleBox.height * 0.55);
        await page.waitForTimeout(260);
        const state = await page.locator('.hero-name-stage').evaluate(el => {
          const c = el.querySelector('.hero-name-canvas');
          const cx = c.getContext('2d');
          const { width: w, height: h } = c;
          const d = cx.getImageData(0, 0, w, h).data;
          let borderHits = 0;
          for (let x = 0; x < w; x++) {
            if (d[(0 * w + x) * 4 + 3] > 20) borderHits++;
            if (d[((h - 1) * w + x) * 4 + 3] > 20) borderHits++;
          }
          for (let y = 0; y < h; y++) {
            if (d[(y * w) * 4 + 3] > 20) borderHits++;
            if (d[(y * w + (w - 1)) * 4 + 3] > 20) borderHits++;
          }
          return { effect: el.dataset.effect, clicks: Number(el.dataset.clickCount), borderHits };
        });
        check(state.clicks === step + 2 && state.effect === expectedSequence[step], `Clique ${step + 2} em Gabriel Violante dispara ${expectedSequence[step]}`);
        check(state.borderHits === 0, `Animação ${expectedSequence[step]} não recorta pixels nas bordas do canvas`);
      }

      // Cancelar carregamento com Escape ou clique na barra de rolagem aborta sem explosão;
      // retirar o mouse da bolha ou selecionar texto mantém a bolha viva e explode somente ao soltar o mouse.
      await page.evaluate(() => {
        window.__burstEvents = [];
        window.addEventListener('portfolio-pixel-burst', (e) => window.__burstEvents.push(e.detail));
      });

      await page.mouse.move(64, 420);
      await page.mouse.down();
      await page.waitForTimeout(160);
      check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.charging === 'true'), 'Segurar mouse em espaço vazio inicia estado de carregamento');
      await page.keyboard.press('Escape');
      await page.mouse.up();
      await page.waitForTimeout(40);
      check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.charging === 'false' && Number(el.dataset.lastBurstRadius) === 0 && window.__burstEvents.length === 0), 'Escape cancela o carregamento sem disparar explosão');

      check(await page.evaluate(() => {
        const ev = new PointerEvent('pointerdown', {
          bubbles: true, button: 0, pointerType: 'mouse',
          clientX: document.documentElement.clientWidth - 1, clientY: 300,
        });
        document.documentElement.dispatchEvent(ev);
        return document.querySelector('.pixel-ambient-canvas').dataset.charging === 'false';
      }), 'Clique na faixa da barra de rolagem não inicia carregamento');

      // Retirar o mouse da bolha (longe do ponto inicial e sobre conteúdo) mantém a bolha viva até soltar o botão.
      await page.mouse.move(60, 420);
      await page.mouse.down();
      await page.waitForTimeout(140);
      const beforeMoveCharge = await page.locator('.pixel-ambient-canvas').evaluate(el => Number(el.dataset.charge));
      await page.mouse.move(220, 560, { steps: 8 });
      await page.waitForTimeout(140);
      const afterMoveFar = await page.locator('.pixel-ambient-canvas').evaluate(el => ({
        charging: el.dataset.charging,
        charge: Number(el.dataset.charge),
        bursts: window.__burstEvents.length,
      }));
      check(afterMoveFar.charging === 'true' && afterMoveFar.charge > beforeMoveCharge && afterMoveFar.bursts === 0, 'Retirar o mouse da bolha mantém o carregamento vivo sem explodir antes de soltar');
      await page.mouse.move(headerBox.x + headerBox.width / 2, headerBox.y + headerBox.height / 2, { steps: 6 });
      await page.waitForTimeout(120);
      const overHeaderWhileHeld = await page.locator('.pixel-ambient-canvas').evaluate(el => ({
        charging: el.dataset.charging,
        charge: Number(el.dataset.charge),
        bursts: window.__burstEvents.length,
      }));
      check(overHeaderWhileHeld.charging === 'true' && overHeaderWhileHeld.charge > afterMoveFar.charge && overHeaderWhileHeld.bursts === 0, 'Passar o mouse sobre conteúdo enquanto segura mantém a bolha viva');
      await page.mouse.up();
      await page.waitForTimeout(60);
      const releasedAfterMove = await page.locator('.pixel-ambient-canvas').evaluate(el => ({
        charging: el.dataset.charging,
        bursts: window.__burstEvents.length,
        last: window.__burstEvents.at(-1),
      }));
      check(
        releasedAfterMove.charging === 'false' &&
        releasedAfterMove.bursts === 1 &&
        Math.abs(releasedAfterMove.last.clientX - 60) <= 12 &&
        Math.abs(releasedAfterMove.last.clientY - 420) <= 12 &&
        releasedAfterMove.last.maxRadiusPx > 120,
        'Soltar o mouse longe da bolha dispara a explosão na posição original da bolha'
      );

      // Mesmo com uma seleção de texto ampla pré-existente (como após o arraste anterior), iniciar nova bolha e arrastar não dispara dragstart/pointercancel.
      const descBox = await page.locator('.hero-description').boundingBox();
      const textDragStartX = descBox.x - 28;
      const textDragStartY = descBox.y + 10;
      await page.mouse.move(textDragStartX, textDragStartY);
      await page.mouse.down();
      await page.waitForTimeout(120);
      await page.mouse.move(descBox.x + 180, descBox.y + 14, { steps: 8 });
      await page.waitForTimeout(120);
      check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.charging === 'true' && window.__burstEvents.length === 1), 'Arrastar com seleção pré-existente não cancela a bolha de explosão');
      await page.mouse.up();
      await page.waitForTimeout(60);
      check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.charging === 'false' && window.__burstEvents.length === 2), 'Soltar após arrastar com seleção pré-existente dispara a explosão');

      // Arrastar do espaço vazio sobre texto selecionando conteúdo novo mantém a bolha viva e explode ao soltar o mouse.
      await page.evaluate(() => window.getSelection()?.removeAllRanges());
      await page.mouse.move(textDragStartX, textDragStartY);
      await page.mouse.down();
      await page.waitForTimeout(140);
      const beforeTextDragCharge = await page.locator('.pixel-ambient-canvas').evaluate(el => Number(el.dataset.charge));
      await page.mouse.move(descBox.x + 180, descBox.y + 14, { steps: 10 });
      await page.waitForTimeout(160);
      const duringTextSelect = await page.locator('.pixel-ambient-canvas').evaluate(el => ({
        charging: el.dataset.charging,
        charge: Number(el.dataset.charge),
        bursts: window.__burstEvents.length,
        selected: window.getSelection?.()?.toString().trim() || '',
      }));
      check(
        duringTextSelect.selected.length > 0 &&
        duringTextSelect.charging === 'true' &&
        duringTextSelect.charge > beforeTextDragCharge &&
        duringTextSelect.bursts === 2,
        'Arrastar selecionando texto mantém a bolha de explosão viva enquanto o mouse segue pressionado'
      );
      await page.mouse.up();
      await page.waitForTimeout(60);
      const afterTextSelectRelease = await page.locator('.pixel-ambient-canvas').evaluate(el => ({
        charging: el.dataset.charging,
        bursts: window.__burstEvents.length,
        last: window.__burstEvents.at(-1),
      }));
      await page.evaluate(() => window.getSelection()?.removeAllRanges());
      check(
        afterTextSelectRelease.charging === 'false' &&
        afterTextSelectRelease.bursts === 3 &&
        Math.abs(afterTextSelectRelease.last.clientX - textDragStartX) <= 12 &&
        Math.abs(afterTextSelectRelease.last.clientY - textDragStartY) <= 12 &&
        afterTextSelectRelease.last.maxRadiusPx > 120,
        'Soltar o mouse após selecionar texto dispara a explosão na bolha original'
      );

      // Sair da viewport mantendo o botão pressionado mantém a bolha viva e explode ao soltar.
      await page.mouse.move(60, 420);
      await page.mouse.down();
      await page.waitForTimeout(120);
      await page.mouse.move(-20, 420, { steps: 6 });
      await page.waitForTimeout(120);
      check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.charging === 'true' && window.__burstEvents.length === 3), 'Sair da viewport mantendo o mouse pressionado mantém a bolha viva');
      await page.mouse.up();
      await page.waitForTimeout(60);
      const afterOutsideRelease = await page.locator('.pixel-ambient-canvas').evaluate(el => ({
        charging: el.dataset.charging,
        bursts: window.__burstEvents.length,
        last: window.__burstEvents.at(-1),
      }));
      check(
        afterOutsideRelease.charging === 'false' &&
        afterOutsideRelease.bursts === 4 &&
        Math.abs(afterOutsideRelease.last.clientX - 60) <= 12 &&
        Math.abs(afterOutsideRelease.last.clientY - 420) <= 12,
        'Soltar o mouse fora da viewport dispara a explosão na bolha original'
      );

      // Botões simultâneos (chorded): apertar/soltar botão do meio mantendo o primário pressionado mantém a bolha viva;
      // soltar o primário antes do botão do meio explode imediatamente.
      await page.mouse.move(60, 420);
      await page.mouse.down({ button: 'left' });
      await page.waitForTimeout(100);
      await page.mouse.move(180, 440, { steps: 4 });
      await page.mouse.down({ button: 'middle' });
      await page.waitForTimeout(80);
      await page.mouse.up({ button: 'middle' });
      await page.waitForTimeout(80);
      check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.charging === 'true' && window.__burstEvents.length === 4), 'Soltar botão secundário mantendo o botão primário pressionado mantém a bolha viva');
      await page.mouse.down({ button: 'middle' });
      await page.waitForTimeout(60);
      await page.mouse.up({ button: 'left' });
      await page.waitForTimeout(60);
      check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.charging === 'false' && window.__burstEvents.length === 5), 'Soltar o botão primário enquanto outro botão segue pressionado dispara a explosão');
      await page.mouse.up({ button: 'middle' });
      await page.waitForTimeout(40);

      // Clique rápido vs segurar o clique em espaço vazio: explosão cresce e respeita limite máximo.
      await page.mouse.move(64, 420);
      await page.mouse.click(64, 420);
      await page.waitForTimeout(60);
      const quickBurst = await page.locator('.pixel-ambient-canvas').evaluate(el => ({
        count: Number(el.dataset.burstCount),
        radius: Number(el.dataset.lastBurstRadius),
      }));
      check(quickBurst.count > 0 && quickBurst.radius >= 110, 'Clique rápido em espaço vazio gera explosão pixelada forte');

      await page.mouse.move(86, 460);
      await page.mouse.down();
      await page.waitForTimeout(550);
      const midCharge = await page.locator('.pixel-ambient-canvas').evaluate(el => ({
        charging: el.dataset.charging,
        charge: Number(el.dataset.charge),
      }));
      check(midCharge.charging === 'true' && midCharge.charge > 0.25 && midCharge.charge < 1, 'Segurar clique carrega a explosão progressivamente');
      await page.mouse.up();
      await page.waitForTimeout(70);
      const heldBurst = await page.locator('.pixel-ambient-canvas').evaluate(el => ({
        charging: el.dataset.charging,
        radius: Number(el.dataset.lastBurstRadius),
      }));
      check(heldBurst.charging === 'false' && heldBurst.radius > quickBurst.radius, 'Soltar após segurar dispara explosão maior que clique rápido');

      await page.mouse.move(96, 520);
      await page.mouse.down();
      await page.waitForTimeout(1350);
      const maxedState = await page.locator('.pixel-ambient-canvas').evaluate(el => ({
        charge: Number(el.dataset.charge),
        maxed: el.dataset.chargeMaxed,
      }));
      check(maxedState.charge === 1 && maxedState.maxed === 'true', 'Carregamento ao segurar atinge e sinaliza o teto máximo');
      await page.mouse.up();
      await page.waitForTimeout(90);
      const cappedBurst = await page.locator('.pixel-ambient-canvas').evaluate(el => Number(el.dataset.lastBurstRadius));
      check(cappedBurst === 264 && cappedBurst > heldBurst.radius, 'Explosão máxima respeita teto definido sem exagero');
      if (lang === 'en') await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-burst.png`) });
    }

    // Testa alternância para tema escuro, impressão legível no escuro, persistência após reload e retorno ao claro.
    await page.locator('.theme-toggle').click();
    check(await page.evaluate(() => document.documentElement.dataset.theme === 'dark' && getComputedStyle(document.body).backgroundColor === 'rgb(20, 25, 20)' && localStorage.getItem('portfolio-theme') === 'dark'), 'Alternador ativa tema escuro Matcha Night e salva preferência');
    await page.emulateMedia({ media: 'print' });
    check(await page.evaluate(() => getComputedStyle(document.body).backgroundColor === 'rgb(255, 255, 255)' && getComputedStyle(document.querySelector('.hero-description')).color === 'rgb(79, 90, 76)' && getComputedStyle(document.querySelector('.project-card')).backgroundColor === 'rgb(255, 255, 255)'), 'Impressão no tema escuro restaura paleta clara legível');
    await page.emulateMedia({ media: 'screen' });
    check(await page.locator('.pixel-spark-layer .pixel-spark').count() > 0, 'Clique em controle dispara faíscas pixeladas de micro-interação');
    await page.waitForTimeout(430);
    check(await page.locator('.pixel-spark-layer .pixel-spark').count() === 0, 'Faíscas pixeladas limpam o DOM após a animação');
    await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-home-dark.png`) });
    if (width === 1440 && lang === 'en') {
      await page.mouse.move(32, 360);
      await page.mouse.move(74, 440, { steps: 6 });
      await page.waitForTimeout(80);
      await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-dark-empty-hover.png`) });
    }
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.motion === 'active');
    check(await page.evaluate(() => document.documentElement.dataset.theme === 'dark' && getComputedStyle(document.body).backgroundColor === 'rgb(20, 25, 20)'), 'Tema escuro salvo persiste ao recarregar a página');
    await page.locator('.theme-toggle').click();
    check(await page.evaluate(() => document.documentElement.dataset.theme === 'light' && getComputedStyle(document.body).backgroundColor === 'rgb(244, 239, 230)' && localStorage.getItem('portfolio-theme') === 'light'), 'Alternador retorna ao tema claro');
    const languageSummary = page.locator('.language-switch');
    check((await languageSummary.textContent()).includes(lang === 'pt' ? 'PT-BR' : 'EN'), 'Controle mostra o idioma atual');
    await languageSummary.focus();
    await page.keyboard.press('Enter');
    check(await page.locator('.language-control').evaluate(el => el.open), 'Teclado abre seleção de idioma');
    check(await page.locator('.language-option[aria-current="page"]').getAttribute('data-language') === lang, 'Dropdown marca o idioma atual');
    await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-language.png`), animations: 'disabled' });
    check(await page.locator('.language-options').evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth;
    }), 'Seleção de idioma cabe na tela');
    await page.keyboard.press('Escape');
    check(await languageSummary.evaluate(el => document.activeElement === el && !el.parentElement.open), 'Escape fecha idiomas e restaura foco');
    check(await page.locator('.language-switch .icon-globe').isVisible() && await page.locator('.language-switch .language-flag').isVisible(), 'Idioma exibe globo e bandeira');
    if (width < 961) {
      const menu = page.locator('.menu-toggle');
      await menu.click();
      await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-menu.png`), animations: 'disabled' });
      check(await page.locator('#site-nav').isVisible(), 'Menu móvel abre');
      check(await page.locator('#site-nav a').first().evaluate(el => document.activeElement === el), 'Abertura permite percorrer a navegação com Tab');
      await languageSummary.click();
      check(await menu.getAttribute('aria-expanded') === 'false', 'Opções de idioma fecham navegação móvel');
      await page.keyboard.press('Escape');
      await menu.click();
      await page.keyboard.press('Escape');
      check(await menu.evaluate(el => document.activeElement === el && el.getAttribute('aria-expanded') === 'false'), 'Escape fecha navegação e restaura foco');
    }
    await page.locator('.brand').focus();
    const art = page.locator('.hero-art');
    const portraitBefore = await page.locator('.hero-art img').boundingBox();
    if (width > 960) {
      const box = await art.boundingBox();
      await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.4);
      await page.waitForTimeout(300);
      check(await page.locator('.hero-art img').evaluate(el => getComputedStyle(el).transform === 'none'), 'Retrato permanece estático sob o ponteiro');
      assert.deepEqual(await page.locator('.hero-art img').boundingBox(), portraitBefore);
      await page.mouse.move(0, 0);
    }

    // Percorrer a borda da tela com a roda detecta flashes que um salto de scroll omite.
    await page.locator('.project-card').first().evaluate(el => {
      scrollTo({ top: el.getBoundingClientRect().top + scrollY - innerHeight - 60, behavior: 'instant' });
      window.revealSamples = [];
      const sample = () => {
        const rect = el.getBoundingClientRect();
        if (rect.top < innerHeight && rect.bottom > 0) window.revealSamples.push(Number(getComputedStyle(el).opacity));
        window.revealFrame = requestAnimationFrame(sample);
      };
      sample();
    });
    for (let step = 0; step < 8; step++) {
      await page.mouse.wheel(0, 40);
      await page.waitForTimeout(50);
    }
    await page.waitForFunction(() => document.querySelector('.project-card').style.opacity === '');
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(100);
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(100);
    const samples = await page.evaluate(() => {
      cancelAnimationFrame(window.revealFrame);
      return window.revealSamples;
    });
    check(samples.some(value => value > 0 && value < 1), 'Entrada dos projetos disparada pela roda do mouse');
    check(samples.every((value, index) => !index || value >= samples[index - 1] - 0.01), `Entrada não volta a ocultar conteúdo visível: ${samples.join(', ')}`);
    check(await readable(page, '.publication-grid .project-card:first-child'), 'Projeto permanece legível depois da entrada');
    check(await page.locator('.reading-progress').evaluate(el => getComputedStyle(el).visibility === 'visible' && getComputedStyle(el).transform !== 'none'), 'Progresso acompanha a rolagem');
    await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-projects.png`) });

    // Interromper uma animação ativa mudando a preferência do dispositivo.
    await scrollTo(page, '.repository-grid .project-card');
    await page.waitForFunction(() => Number(document.querySelector('.repository-grid .project-card').style.opacity) > 0 && Number(document.querySelector('.repository-grid .project-card').style.opacity) < 1);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(() => document.documentElement.dataset.motion === 'reduced');
    check(await readable(page, '[data-reveal]'), 'Movimento reduzido restaura todos os conteúdos');
    check(await page.locator('.text-highlight').evaluateAll(elements => elements.every(el => getComputedStyle(el).backgroundSize === '100% 2px')), 'Movimento reduzido mantém todos os sublinhados estáticos');
    check(await page.locator('.reading-progress').evaluate(el => getComputedStyle(el).visibility === 'hidden'), 'Movimento reduzido remove progresso animado');
    check(await page.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.state === 'reduced' && getComputedStyle(el).display === 'none'), 'Movimento reduzido desliga e oculta o campo pixelado');
    check(await page.locator('.hero-name-stage').evaluate(stage => !stage.classList.contains('is-pixel-ready') && stage.dataset.pixelState === 'reduced' && getComputedStyle(stage.querySelector('.hero-name-canvas')).display === 'none'), 'Movimento reduzido desliga o canvas do nome e restaura texto estático');
    check(await page.evaluate(() => {
      const staticSelectors = ['.gv-px', '.gv-dot', '.green-dot', '.hero-period', '.art-cross', '.cross-two'];
      const noCssAnim = staticSelectors.every(sel => getComputedStyle(document.querySelector(sel)).animationName === 'none')
        && getComputedStyle(document.querySelector('.portrait-orbit'), '::before').animationName === 'none'
        && getComputedStyle(document.querySelector('.section-rule'), '::after').animationName === 'none';
      document.querySelector('.brand').focus();
      const noFocusShift = getComputedStyle(document.querySelector('.brand-badge')).transform === 'none';
      return noCssAnim && noFocusShift;
    }), 'Movimento reduzido desativa todas as animações CSS e deslocamentos de foco');
    await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-repositories.png`) });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForFunction(() => document.documentElement.dataset.motion === 'active');

    await scrollTo(page, '.about-intro');
    await page.waitForFunction(() => {
      const progress = parseFloat(getComputedStyle(document.querySelector('.about-intro')).getPropertyValue('--underline-size'));
      return progress > 0 && progress < 100;
    });
    check(true, 'Sublinhados se desenham ao chegar à apresentação');
    await page.waitForFunction(() => document.querySelector('.about-intro').style.getPropertyValue('--underline-size') === '100%');
    check(await readable(page, '.about-intro'), 'Apresentação permanece legível com sublinhados completos');
    await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-about.png`) });
    await scrollTo(page, '.education-average [data-underline]');
    await page.waitForFunction(() => document.querySelector('.education-average [data-underline]').style.getPropertyValue('--underline-size') === '100%');
    check(await readable(page, '.education-average'), 'Médias acadêmicas legíveis após desenhar o destaque');

    await scrollTo(page, '.skill-card');
    await page.waitForFunction(() => Number(document.querySelector('.skill-card').style.opacity) > 0);
    await page.waitForFunction(() => [...document.querySelectorAll('.skill-card')].every(el => el.getBoundingClientRect().top >= innerHeight * 0.9 || el.style.opacity === ''));
    const firstSkill = page.locator('.skill-card li').first();
    await firstSkill.click();
    check(await firstSkill.evaluate(el => el.classList.contains('is-pixel-pop')), 'Clique em chip de habilidade dispara micro-interação pixelada');
    await page.waitForTimeout(140);
    await firstSkill.evaluate(el => el.click());
    await page.waitForTimeout(150);
    check(await firstSkill.evaluate(el => el.classList.contains('is-pixel-pop')), 'Duplo clique rápido em chip reinicia o timer sem cortar a animação');
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-skills.png`) });
    // Foco durante a entrada do contato deve terminar a animação imediatamente.
    await scrollTo(page, '.contact-actions');
    await page.locator('.contact-email').focus();
    check(await readable(page, '.contact-actions'), 'Foco por teclado sempre visível');
    await page.screenshot({ path: path.join(screenshots, `${width}-${lang}-contact.png`) });
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Sem overflow durante o percurso');

    // Exercita o mesmo ciclo recebido em uma restauração do bfcache (incluindo resync de tema).
    await page.evaluate(() => {
      localStorage.setItem('portfolio-theme', 'dark');
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await page.waitForFunction(() => document.documentElement.dataset.motion === 'active');
    check(await page.evaluate(() => document.documentElement.dataset.theme === 'dark'), 'Restauração do bfcache ressincroniza tema alterado em outra navegação');
    await page.locator('.theme-toggle').click();
    check(await readable(page, '[data-reveal]'), 'Conteúdo legível após restauração do histórico');
    await page.setViewportSize({ width: width === 390 ? 1440 : 390, height: 1000 });
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Layout permanece válido após redimensionamento');
    await page.waitForFunction(() => [...document.querySelectorAll('[data-reveal]')].every(el => {
      const rect = el.getBoundingClientRect();
      return rect.top >= innerHeight || rect.bottom <= 0 || getComputedStyle(el).opacity === '1';
    }));
    check(true, 'Redimensionamento não deixa conteúdo visível oculto');
    await scrollTo(page, '#contact');
    const documentStart = await page.evaluate(() => performance.timeOrigin);
    await page.locator('.brand').click();
    await page.waitForFunction(() => Math.abs(scrollY - Math.max(0, document.querySelector('#home').offsetTop - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop))) < 2);
    check(await page.evaluate(start => performance.timeOrigin === start && location.hash === '#home' && getComputedStyle(document.documentElement).scrollBehavior === 'smooth', documentStart), 'Marca retorna ao topo suavemente sem recarregar');
    await context.close();
    console.log(`Movimento, teclado, interrupção e capturas: ${width}px / ${lang}.`);
  }

  for (const lang of ['en', 'pt']) {
    const route = lang === 'pt' ? '/pt/' : '/';
    const reduced = await browser.newContext({ viewport: { width: 390, height: 900 }, reducedMotion: 'reduce', hasTouch: true });
    const page = await reduced.newPage(); track(page);
    await page.goto(`${base}${route}#papers`);
    await page.waitForFunction(() => document.documentElement.dataset.motion === 'reduced');
    check(await readable(page, '[data-reveal]'), 'Carregamento direto com movimento reduzido');
    check(await page.locator('.publication-card').first().evaluate(el => el.getBoundingClientRect().top < innerHeight), 'Âncora direta abre a seção correta');
    await page.locator('.language-switch').click();
    await page.locator('.language-option[href]').click();
    await page.waitForURL(url => url.pathname === (lang === 'en' ? '/pt/' : '/') && url.hash === '#papers');
    check(await page.locator('html').getAttribute('lang') === (lang === 'en' ? 'pt-BR' : 'en'), 'Troca pelo dropdown preserva a seção e aplica o idioma');
    await page.locator('.brand').click();
    await page.waitForFunction(() => Math.abs(scrollY - Math.max(0, document.querySelector('#home').offsetTop - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop))) < 2);
    check(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior === 'auto'), 'Marca respeita movimento reduzido');
    await reduced.close();

    const noJS = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 900 } });
    const plain = await noJS.newPage();
    await plain.goto(`${base}${route}`);
    check(await plain.locator('.project-card').count() === 8, 'Projetos presentes sem JS');
    check(await plain.locator('.quick-links').count() === 0, 'Barra lateral ausente sem JS');
    check(await plain.locator('.theme-toggle').isHidden(), 'Botão de tema escuro permanece oculto sem JS');
    check(await plain.locator('.brand svg.brand-gv').isVisible(), 'Monograma GV pixelado visível sem JS');
    check(await readable(plain, '[data-reveal], .hero-copy > *'), 'Conteúdo visível sem JS');
    check(await plain.locator('.text-highlight').evaluateAll(elements => elements.every(el => getComputedStyle(el).backgroundSize === '100% 2px')), 'Todos os sublinhados visíveis sem JavaScript');
    check(await plain.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Sem overflow sem JavaScript');
    await plain.locator('#site-nav a[href$="#projects"]').click();
    check(new URL(plain.url()).hash === '#projects', 'Navegação por seção funciona sem JS');
    await plain.locator('.language-switch').click();
    await plain.locator('.language-option[href]').click();
    check(await plain.locator('html').getAttribute('lang') === (lang === 'en' ? 'pt-BR' : 'en'), 'Seleção de idioma funciona sem JS');
    await noJS.close();
  }

  // Período noturno sem preferência salva abre automaticamente no tema escuro Matcha Night.
  const nightCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'light', reducedMotion: 'no-preference' });
  const nightPage = await nightCtx.newPage(); track(nightPage);
  await nightPage.addInitScript(() => {
    Date.prototype.getHours = () => 22;
  });
  await nightPage.goto(`${base}/`);
  await nightPage.waitForFunction(() => document.documentElement.dataset.motion === 'active');
  check(await nightPage.evaluate(() => document.documentElement.dataset.theme === 'dark' && document.documentElement.dataset.themeSource === 'auto' && getComputedStyle(document.body).backgroundColor === 'rgb(20, 25, 20)'), 'Período noturno sem preferência salva abre automaticamente no tema escuro Matcha Night');
  await nightPage.locator('.theme-toggle').click();
  check(await nightPage.evaluate(() => document.documentElement.dataset.theme === 'light' && document.documentElement.dataset.themeSource === 'user' && localStorage.getItem('portfolio-theme') === 'light'), 'Alternância manual durante a noite sobrescreve para tema claro');
  await nightPage.reload();
  await nightPage.waitForFunction(() => document.documentElement.dataset.motion === 'active');
  check(await nightPage.evaluate(() => document.documentElement.dataset.theme === 'light' && document.documentElement.dataset.themeSource === 'user'), 'Preferência manual clara persiste no recarregamento mesmo à noite');
  await nightCtx.close();

  // Janela desktop estreita (ex.: metade da tela em WM tiling) ainda possui ponteiro fino e deve ativar sombreamento.
  const tiled = await browser.newContext({ viewport: { width: 900, height: 900 }, hasTouch: false });
  const tiledPage = await tiled.newPage(); track(tiledPage);
  await tiledPage.goto(`${base}/`);
  await tiledPage.waitForFunction(() => document.documentElement.dataset.motion === 'active');
  await tiledPage.mouse.move(16, 400);
  await tiledPage.mouse.move(16, 460, { steps: 6 });
  await tiledPage.waitForTimeout(80);
  check(await tiledPage.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.hoverEmpty === 'true' && Number(el.dataset.trailCount) > 0), 'Janela desktop estreita (900px) mantém sombreamento pixelado de espaço vazio');
  // Rolagem deve atualizar estado de espaço vazio sob o ponteiro estacionário e redesenhar imediatamente.
  await tiledPage.mouse.move(280, 420);
  await tiledPage.waitForTimeout(60);
  await tiledPage.evaluate(() => {
    const card = document.querySelector('.project-card');
    window.scrollTo({ top: card.getBoundingClientRect().top + scrollY - 380, behavior: 'instant' });
  });
  await tiledPage.waitForTimeout(80);
  check(await tiledPage.locator('.pixel-ambient-canvas').evaluate(el => el.dataset.hoverEmpty === 'false'), 'Rolagem reavalia espaço vazio sob ponteiro estacionário');
  await tiled.close();

  assert.deepEqual(errors, [], 'Nenhum erro JavaScript durante os cenários');
  console.log(`PASS: ${checks} verificações. Capturas: ${screenshots}`);
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  await rm(harness, { force: true });
}
