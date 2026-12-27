import test from 'node:test';
import assert from 'node:assert/strict';
import { BRAND_MARK_PIXELS, BRAND_MARK_VIEWBOX } from '../../src/data/brand-mark.js';
import { copy, homeUrl, languages } from '../../src/data/content.js';
import { papers } from '../../src/data/projects.js';

test('idiomas suportados mantêm navegação e grupos de habilidades sincronizados', () => {
  assert.deepEqual(languages, ['en', 'pt']);
  assert.equal(homeUrl('en'), '/');
  assert.equal(homeUrl('pt'), '/pt/');
  assert.equal(copy.en.nav.length, 5);
  assert.equal(copy.pt.nav.length, 5);
  assert.equal(copy.en.skillGroups.length, copy.pt.skillGroups.length);
  assert.equal(copy.en.education.length, copy.pt.education.length);
});

test('rótulos de tema escuro, metadados sociais e monograma GV estão consistentes nos dois idiomas', () => {
  for (const lang of languages) {
    assert.equal(typeof copy[lang].themeDark, 'string');
    assert.equal(typeof copy[lang].themeLight, 'string');
    assert.ok(copy[lang].themeDark.length > 0 && copy[lang].themeLight.length > 0);
    assert.equal(typeof copy[lang].socialImageAlt, 'string');
    assert.ok(copy[lang].socialImageAlt.length > 0);
    assert.equal(typeof copy[lang].projectsDescription, 'string');
    assert.ok(copy[lang].projectsDescription.length > 0);
    assert.notEqual(copy[lang].projectsDescription, `${copy[lang].projectsTitle} — Gabriel Violante`);
    assert.equal('shortcuts' in copy[lang], false);
  }
  assert.equal(BRAND_MARK_VIEWBOX, '0 0 15 9');
  assert.ok(BRAND_MARK_PIXELS.some((p) => p.g === 'g'));
  assert.ok(BRAND_MARK_PIXELS.some((p) => p.g === 'v'));
  assert.equal(BRAND_MARK_PIXELS.filter((p) => p.g === 'dot').length, 1);
  assert.ok(BRAND_MARK_PIXELS.every((p) => p.x >= 0 && p.x < 15 && p.y >= 0 && p.y < 9));
});

test('artigos em português possuem título traduzido para inglês e preservam o título oficial em português', () => {
  for (const paper of papers) {
    assert.equal(typeof paper.en.title, 'string');
    assert.ok(paper.en.title.length > 0);
    assert.equal(paper.en.titleLanguage, 'en');
    assert.equal(paper.pt.title, paper.title);
    assert.equal(paper.pt.titleLanguage, paper.publicationLanguage);
    if (paper.publicationLanguage === 'pt-BR') {
      assert.notEqual(paper.en.title, paper.title, `Artigo ${paper.slug} em pt-BR deve ter título traduzido para inglês`);
    }
  }
  const sbrc = papers.find((paper) => paper.slug === 'tinyflow-edgenids');
  assert.equal(sbrc.en.title, 'Edge Network Attack Detection with Time-Series Embeddings');
});
