import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { createServer, outputRoot, resolvePublicPath } from '../../scripts/serve.mjs';
import { copy } from '../../src/data/content.js';
import { projects, papers } from '../../src/data/projects.js';
import { documentLinks } from '../../src/data/document-links.js';

async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const groups = await Promise.all(entries.map((entry) => entry.isDirectory() ? filesIn(path.join(directory, entry.name)) : [path.join(directory, entry.name)]));
  return groups.flat();
}

test('toda página e recurso interno referenciado existe na saída pública', async () => {
  const files = await filesIn(outputRoot);
  const pages = files.filter((file) => file.endsWith('.html'));
  assert.equal(pages.length, 6);
  for (const page of pages) {
    const html = await readFile(page, 'utf8');
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, page);
    assert.match(html, /<html lang="(?:en|pt-BR)">/);
    assert.match(html, /<main id="content">/);
    for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const url = match[1];
      if (!url.startsWith('/') && !url.startsWith('#')) continue;
      const [pathname, fragment] = url.split('#');
      let target = pathname ? path.join(outputRoot, pathname) : page;
      if (pathname.endsWith('/')) target = path.join(target, 'index.html');
      assert.ok((await stat(target)).isFile(), `${page}: ${url}`);
      if (fragment) {
        const destination = await readFile(target, 'utf8');
        assert.ok(destination.includes(`id="${fragment}"`), `Âncora não encontrada: ${url}`);
      }
    }
  }
});

test('documentos pessoais e arquivos de desenvolvimento não entram na publicação', async () => {
  const files = (await filesIn(outputRoot)).map((file) => path.relative(outputRoot, file));
  assert.ok(files.every((file) => !/personalContext|Historico|curriculo_geral|CONTEXTO|ideas\.md|package\.json|AGENTS|\.env/i.test(file)));
  assert.deepEqual(files.filter((file) => file.endsWith('.pdf')).sort(), []);
});

test('projetos destacam contribuições sem ampliar o escopo das pesquisas', async () => {
  const home = await readFile(path.join(outputRoot, 'pt/index.html'), 'utf8');
  assert.match(home, /<h1 id="hero-title">Gabriel<br\s*\/?><span class="hero-surname">Violante<\/span>/);
  assert.doesNotMatch(home, /VALE/);
  assert.doesNotMatch(home, /href="\/projetos\/deteccao-de-abelhas/);
  await assert.rejects(stat(path.join(outputRoot, 'projetos/deteccao-de-abelhas/index.html')), { code: 'ENOENT' });
  assert.match(home, /embeddings pré-computados/);
  assert.match(home, /explorar acessibilidade visual/);
  const projectsSection = home.split('<section id="projects"')[1].split('</section>')[0];
  assert.doesNotMatch(projectsSection, /VALE/);

});

test('servidor restringe navegação à pasta pública', () => {
  assert.equal(resolvePublicPath('/../../personalContext/HistoricoEscolar.pdf'), null);
  assert.equal(resolvePublicPath('/%2e%2e/%2e%2e/ideas.md'), null);
  assert.equal(resolvePublicPath('/%00'), null);
  assert.equal(resolvePublicPath('/..%5cideas.md'), null);
  assert.throws(() => resolvePublicPath('/%XX'), URIError);
  assert.equal(resolvePublicPath('/assets/styles.css?version=1'), path.join(outputRoot, 'assets/styles.css'));
});

test('idiomas têm a mesma ordem de seções, alternância recíproca e CTAs utilizáveis', async () => {
  const ids = ['home', 'projects', 'about', 'skills', 'contact'];
  for (const [lang, route, alternate] of [['en', 'index.html', '/pt/'], ['pt', 'pt/index.html', '/']]) {
    const html = await readFile(path.join(outputRoot, route), 'utf8');
    assert.deepEqual([...html.matchAll(/<section id="([^"]+)"/g)].map(match => match[1]), ids);
    const nav = html.match(/<nav id="site-nav"[^>]*>(.*?)<\/nav>/s)[1];
    assert.deepEqual([...nav.matchAll(/href="[^#"]+#([^"]+)"/g)].map(match => match[1]), ids);
    assert.deepEqual([...nav.matchAll(/<a\b[^>]*>(.*?)<\/a>/g)].map(match => match[1]),
      lang === 'en' ? ['Home', 'Projects', 'About', 'Skills', 'Contact'] : ['Início', 'Projetos', 'Sobre', 'Habilidades', 'Contato']);
    assert.match(html, new RegExp(`class="language-option" href="${alternate}"`));
    assert.match(html, /class="button button-dark" href="mailto:gabriel\.violant@gmail\.com"/);
    assert.ok(html.includes(documentLinks.resume[lang]));
    assert.doesNotMatch(html, /academic-link|1YkdNL98nDzrrYCe3zcRNeONgaR9dzQGE/);
    assert.equal((html.match(/class="project-card"/g) || []).length, projects.length);
    assert.equal((html.match(/class="project-card publication-card"/g) || []).length, papers.length);
    for (const p of projects) assert.ok(html.includes(p.href));
    for (const p of papers) assert.ok(html.includes(p.href));
  }
});

test('páginas traduzidas e metadados preservam o destino equivalente', async () => {
  for (const [route, alternate] of [['projects/index.html', '/projetos/'], ['projetos/index.html', '/projects/']]) {
    const catalog = await readFile(path.join(outputRoot, route), 'utf8');
    const title = route.startsWith('projects/') ? 'Projects' : 'Projetos';
    assert.ok(catalog.includes(`<title>${title} — Gabriel Violante</title>`));
    assert.ok(catalog.includes(`<h1>${title}</h1>`));
    assert.ok(catalog.includes(`class="language-option" href="${alternate}"`));
    assert.doesNotMatch(catalog, /Read case study|Conhecer o projeto/);
  }
  for (const route of ['index.html', 'pt/index.html']) {
    const html = await readFile(path.join(outputRoot, route), 'utf8');
    const canonical = html.match(/rel="canonical" href="([^"]+)"/);
    if (canonical) {
      const url = new URL(canonical[1]);
      assert.equal(url.pathname, route === 'index.html' ? '/' : '/pt/');
      assert.ok(html.includes(`hreflang="pt-BR" href="${url.origin}/pt/"`));
      assert.ok(html.includes(`hreflang="en" href="${url.origin}/"`));
    }
  }
});

test('projetos seguem a prioridade e todos os recursos externos abrem em nova guia, sem download', async () => {
  assert.deepEqual(projects.map(p => p.title), ['Eanter-OS', 'StrongerNotes', 'EnemRunner', 'Competitive-Programming', 'RPG-Interective-Sheet']);
  for (const file of (await filesIn(outputRoot)).filter(f => f.endsWith('.html'))) {
    const html = await readFile(file, 'utf8');
    assert.doesNotMatch(html, /<a\b[^>]*\bdownload(?:=|\s|>)/i);
    assert.doesNotMatch(html, /(?:href|src)="[^"]*(?:\.pdf|article\/download\/)/i);
    assert.doesNotMatch(html, /Curious by nature|Curioso por natureza|PERSON BEHIND THE CODE|PESSOA POR TRÁS DO CÓDIGO|curiosidade e propósito/i);
    for (const [tag] of html.matchAll(/<a\b[^>]*href="https:\/\/[^>]+>/g)) {
      assert.match(tag, /target="_blank"/);
      assert.match(tag, /rel="noopener noreferrer"/);
      assert.match(tag, /aria-describedby="external-note"/);
    }
  }
});

test('artigos têm logos, DOI e destino oficial; páginas de detalhamento deixam de ser geradas', async () => {
  assert.deepEqual(papers.map(p => p.href), [
    'https://ieeexplore.ieee.org/document/11739938',
    'https://sol.sbc.org.br/index.php/sbrc/article/view/42316',
    'https://sol.sbc.org.br/index.php/sbgames_estendido/article/view/23798',
  ]);
  for (const paper of papers) {
    assert.match(paper.doi, /^10\.\d{4,}\//);
    assert.ok((await stat(path.join(outputRoot, 'assets/images', paper.logo))).isFile());
  }
  for (const prefix of ['projects', 'projetos']) for (const slug of ['tinyflow-edgenids', 'enem-runner']) {
    await assert.rejects(stat(path.join(outputRoot, prefix, slug, 'index.html')), { code: 'ENOENT' });
  }
});


test('publicações abrem a coleção unificada em ambas as páginas e idiomas com títulos coerentes', async () => {
  for (const [lang, route] of [['en', 'index.html'], ['pt', 'pt/index.html'], ['en', 'projects/index.html'], ['pt', 'projetos/index.html']]) {
    const html = await readFile(path.join(outputRoot, route), 'utf8');
    const expectedPaperTitles = papers.map(paper => paper[lang].title);
    const titles = [...html.matchAll(/<h3[^>]*>(.*?)<\/h3>/gs)]
      .map(match => match[1].replace(/<[^>]*>/g, '').replace(/&amp;/g, '&'));
    const collection = titles.slice(titles.indexOf(expectedPaperTitles[0]), titles.indexOf(projects.at(-1).title) + 1);
    assert.deepEqual(collection, [...expectedPaperTitles, ...projects.map(item => item.title)]);

    const cards = [...html.matchAll(/<article class="project-card publication-card".*?<\/article>/gs)].map(match => match[0]);
    assert.equal(cards.length, papers.length);
    cards.forEach((card, index) => {
      const paper = papers[index];
      const expectedTitle = paper[lang].title;
      const expectedTitleLang = paper[lang].titleLanguage;
      assert.ok(card.includes(`<h3 lang="${expectedTitleLang}">`), `${route}: lang do título incorreto para ${paper.slug}`);
      assert.ok(card.includes(`aria-label="${expectedTitle} — ${copy[lang].publication}"`), `${route}: aria-label incorreto para ${paper.slug}`);
      if (lang === 'en' && paper.publicationLanguage === 'pt-BR') {
        assert.ok(!card.includes(paper.title), `${route}: título em português vazou na página em inglês (${paper.slug})`);
      }
    });

    assert.doesNotMatch(html, /<section id="papers"|href="[^" ]*#papers"/);
    assert.match(html, /<div id="papers" class="project-group">/);
    for (const paper of papers) assert.ok(html.includes(`https://doi.org/${paper.doi}`));
    assert.ok(html.includes('projects/eanter-os/agreement-recommendation.png'));
    assert.ok(html.includes('projects/stronger-notes/progress-overview.png'));
    assert.ok(html.includes('projects/rpg-interactive-sheet/player-sheet.png'));
    assert.doesNotMatch(html, /overview\.svg|rpg-sheet-supros/);
  }
});

test('preview social (Open Graph e Twitter Card) usa banners 1200x630 atualizados por idioma', async () => {
  const decodeEntities = (value) => value?.replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  const routes = [
    ['en', 'index.html', '/assets/images/portfolio_banner.png', copy.en.title, copy.en.description],
    ['pt', 'pt/index.html', '/assets/images/portfolio_banner_pt.png', copy.pt.title, copy.pt.description],
    ['en', 'projects/index.html', '/assets/images/portfolio_banner.png', `${copy.en.projectsTitle} — Gabriel Violante`, copy.en.projectsDescription],
    ['pt', 'projetos/index.html', '/assets/images/portfolio_banner_pt.png', `${copy.pt.projectsTitle} — Gabriel Violante`, copy.pt.projectsDescription],
    ['en', '404.html', '/assets/images/portfolio_banner.png', '404 — Gabriel Violante', copy.en.notFoundText],
    ['pt', 'pt/404/index.html', '/assets/images/portfolio_banner_pt.png', '404 — Gabriel Violante', copy.pt.notFoundText],
  ];
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const checkedImages = new Set();
  try {
    for (const [lang, route, expectedPath, expectedTitle, expectedDescription] of routes) {
      const html = await readFile(path.join(outputRoot, route), 'utf8');
      const themeColor = html.match(/<meta name="theme-color" content="([^"]+)"/)?.[1];
      const description = decodeEntities(html.match(/<meta name="description" content="([^"]+)"/)?.[1]);
      const ogSiteName = html.match(/<meta property="og:site_name" content="([^"]+)"/)?.[1];
      const ogTitle = decodeEntities(html.match(/<meta property="og:title" content="([^"]+)"/)?.[1]);
      const ogDescription = decodeEntities(html.match(/<meta property="og:description" content="([^"]+)"/)?.[1]);
      const ogImage = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
      const ogImageSecure = html.match(/<meta property="og:image:secure_url" content="([^"]+)"/)?.[1];
      const ogImageType = html.match(/<meta property="og:image:type" content="([^"]+)"/)?.[1];
      const ogWidth = Number(html.match(/<meta property="og:image:width" content="([^"]+)"/)?.[1]);
      const ogHeight = Number(html.match(/<meta property="og:image:height" content="([^"]+)"/)?.[1]);
      const ogAlt = decodeEntities(html.match(/<meta property="og:image:alt" content="([^"]+)"/)?.[1]);
      const twitterCard = html.match(/<meta name="twitter:card" content="([^"]+)"/)?.[1];
      const twitterTitle = decodeEntities(html.match(/<meta name="twitter:title" content="([^"]+)"/)?.[1]);
      const twitterDescription = decodeEntities(html.match(/<meta name="twitter:description" content="([^"]+)"/)?.[1]);
      const twitterImage = html.match(/<meta name="twitter:image" content="([^"]+)"/)?.[1];
      const twitterAlt = decodeEntities(html.match(/<meta name="twitter:image:alt" content="([^"]+)"/)?.[1]);
      const ogLocale = html.match(/<meta property="og:locale" content="([^"]+)"/)?.[1];
      const ogAltLocale = html.match(/<meta property="og:locale:alternate" content="([^"]+)"/)?.[1];

      assert.equal(themeColor, '#F4EFE6', `${route}: theme-color deve refletir a paleta Matcha Latte`);
      assert.equal(ogSiteName, 'Gabriel Violante', `${route}: og:site_name divergente`);
      assert.equal(ogTitle, expectedTitle, `${route}: og:title divergente`);
      assert.equal(twitterTitle, expectedTitle, `${route}: twitter:title divergente`);
      assert.equal(description, expectedDescription, `${route}: meta description divergente`);
      assert.equal(ogDescription, expectedDescription, `${route}: og:description divergente`);
      assert.equal(twitterDescription, expectedDescription, `${route}: twitter:description divergente`);
      assert.notEqual(ogDescription, ogTitle, `${route}: descrição social não deve repetir o título`);
      assert.equal(twitterCard, 'summary_large_image', `${route}: twitter:card deve ser summary_large_image`);
      assert.ok(ogImage, `${route}: og:image ausente`);
      assert.equal(ogImage, twitterImage, `${route}: og:image e twitter:image divergem`);
      assert.equal(ogImageType, 'image/png', `${route}: og:image:type deve ser image/png`);
      const parsed = new URL(ogImage);
      if (parsed.protocol === 'https:') {
        assert.equal(ogImageSecure, ogImage, `${route}: og:image:secure_url deve acompanhar og:image HTTPS`);
      } else {
        assert.equal(ogImageSecure, undefined, `${route}: og:image:secure_url não deve ser emitido em HTTP`);
      }
      assert.equal(parsed.pathname, expectedPath, `${route}: caminho do banner social inesperado`);
      assert.ok(parsed.searchParams.get('v'), `${route}: query de invalidação de cache ausente no preview social`);
      assert.equal(ogWidth, 1200, `${route}: og:image:width deve ser 1200`);
      assert.equal(ogHeight, 630, `${route}: og:image:height deve ser 630`);
      assert.equal(ogAlt, copy[lang].socialImageAlt, `${route}: og:image:alt divergente`);
      assert.equal(twitterAlt, copy[lang].socialImageAlt, `${route}: twitter:image:alt divergente`);
      assert.equal(ogLocale, copy[lang].ogLocale, `${route}: og:locale divergente`);
      assert.equal(ogAltLocale, copy[lang === 'en' ? 'pt' : 'en'].ogLocale, `${route}: og:locale:alternate divergente`);

      const requestPath = `${parsed.pathname}${parsed.search}`;
      const resolved = resolvePublicPath(requestPath);
      assert.equal(resolved, path.join(outputRoot, expectedPath.slice(1)));
      if (!checkedImages.has(requestPath)) {
        const response = await fetch(`${baseUrl}${requestPath}`);
        assert.equal(response.status, 200, `${requestPath}: banner social não retornado via HTTP`);
        assert.equal(response.headers.get('content-type'), 'image/png', `${requestPath}: Content-Type inesperado`);
        const bytes = Buffer.from(await response.arrayBuffer());
        assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${expectedPath}: assinatura PNG inválida`);
        assert.equal(bytes.readUInt32BE(16), ogWidth, `${expectedPath}: largura PNG diverge de og:image:width`);
        assert.equal(bytes.readUInt32BE(20), ogHeight, `${expectedPath}: altura PNG diverge de og:image:height`);
        assert.ok(bytes.length < 300 * 1024, `${expectedPath}: imagem social acima de 300 KB (${bytes.length} bytes)`);
        checkedImages.add(requestPath);
      }
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});


test('formação e contato usam os dados autorizados em ambos os idiomas', async () => {
  for (const [lang, route, average] of [['en', 'index.html', '90.71 / 100'], ['pt', 'pt/index.html', '90,71 / 100']]) {
    const html = await readFile(path.join(outputRoot, route), 'utf8');
    const education = html.match(/<aside class="education".*?<\/aside>/s)[0];
    assert.ok(education.includes(average.split(' / ')[0]));
    assert.ok(education.includes(lang === 'pt' ? '88,67' : '88.67'));
    assert.equal((education.match(/class="education-card"/g) || []).length, 2);
    assert.doesNotMatch(education, /42|347|ranking|classificação/i);
    assert.ok(education.includes('UFMG × EnterAI'));
    assert.ok(education.includes('COLTEC · UFMG'));
    assert.ok(education.includes('SBGames 2022'));
    assert.ok(education.includes(lang === 'pt' ? 'aos 17 anos' : 'at age 17'));
    assert.ok(education.includes('education/ufmg.png'));
    assert.ok(education.includes('education/coltec-ufmg.jpg'));
    assert.doesNotMatch(education, /LEVTY|VALE|2020.*2022|2020.*2023/);
    assert.match(html, /class="contact-box contact-phone" href="tel:\+5531995497868"/);
    assert.ok(html.includes('+55 (31) 99549-7868'));
  }
});

test('autoria mantém ordem oficial, destaca Gabriel e sinaliza primeiro autor somente no SBRC', async () => {
  for (const route of ['index.html', 'pt/index.html', 'projects/index.html', 'projetos/index.html']) {
    const html = await readFile(path.join(outputRoot, route), 'utf8');
    const cards = [...html.matchAll(/<article class="project-card publication-card".*?<\/article>/gs)].map(match => match[0]);
    cards.forEach((card, index) => {
      const authors = card.match(/<p class="paper-authors">(.*?)<\/p>/s)[1];
      assert.equal((authors.match(/class="paper-author-self text-highlight"/g) || []).length, 1);
      assert.ok(authors.includes('<strong class="paper-author-self text-highlight" data-underline>Gabriel Violante</strong>'));
      const authorText = authors.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&');
      assert.equal(authorText, papers[index].authors.slice(0, -1).join(', ') + ' & ' + papers[index].authors.at(-1));
      assert.equal(card.includes('class="paper-role first-author"'), index === 1);
    });
    assert.ok(html.includes('/assets/images/conferences/iscc-2026.png'));
    assert.doesNotMatch(html, /iscc-2026\.webp/);
  }
});


test('navegação usa monograma GV pixelado, alternador de tema escuro e camadas pixeladas sem barra lateral', async () => {
  for (const route of ['index.html', 'pt/index.html', 'projects/index.html', 'projetos/index.html', '404.html', 'pt/404/index.html']) {
    const html = await readFile(path.join(outputRoot, route), 'utf8');
    const brand = html.match(/<a class="brand"[^>]*href="([^"]+)"[^>]*>.*?<\/a>/s);
    const lang = route.startsWith('pt/') || route.startsWith('projetos/') ? 'pt' : 'en';
    assert.ok(brand, `Marca ausente em ${route}`);
    assert.equal(brand[1], lang === 'pt' ? '/pt/#home' : '/#home');
    assert.ok(brand[0].includes('class="brand-gv"'), `Monograma GV pixelado ausente na navbar em ${route}`);
    assert.ok(brand[0].includes('gv-g') && brand[0].includes('gv-v') && brand[0].includes('gv-dot') && brand[0].includes('gv-spark'), `Pixels do monograma GV incompletos em ${route}`);
    assert.doesNotMatch(brand[0], /gabriel-pixel-icon\.png/);
    assert.ok(html.includes('href="/favicon.svg"'), `Favicon SVG GV ausente em ${route}`);
    assert.ok(html.includes('href="/favicon.png"'), `Favicon PNG GV ausente em ${route}`);
    assert.ok(html.includes('class="theme-toggle"'), `Botão de tema escuro ausente em ${route}`);
    assert.ok(html.includes('portfolio-theme'), `Bootstrap inline de tema ausente em ${route}`);
    assert.ok(html.includes('class="pixel-ambient-canvas"'), `Canvas ambiente pixelado ausente em ${route}`);
    assert.ok(html.includes('class="pixel-spark-layer"'), `Camada de faíscas pixeladas ausente em ${route}`);
    assert.doesNotMatch(html, /class="quick-links"/);
    assert.doesNotMatch(html, /1YkdNL98nDzrrYCe3zcRNeONgaR9dzQGE|Full academic background|Histórico escolar/);
  }
  await assert.rejects(stat(path.join(outputRoot, 'assets/images/profile/gabriel-pixel-icon.png')), { code: 'ENOENT' });
});
