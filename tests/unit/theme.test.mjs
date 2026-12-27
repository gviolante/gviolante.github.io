import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../../src/theme.js', import.meta.url), 'utf8');

function openPage({ stored = null, storageBlocked = false, writeBlocked = false, hour = 11 } = {}) {
  let currentHour = hour;
  const root = { dataset: {} };
  const meta = { content: '#F4EFE6', setAttribute(name, value) { if (name === 'content') this.content = value; } };
  const classSet = new Set();
  const button = {
    hidden: true,
    offsetWidth: 42,
    dataset: { labelDark: 'Switch to dark theme', labelLight: 'Switch to light theme' },
    attrs: {},
    classList: {
      add(c) { classSet.add(c); },
      remove(c) { classSet.delete(c); },
      contains(c) { return classSet.has(c); },
    },
    setAttribute(name, value) { this.attrs[name] = value; },
    addEventListener(type, handler) { this[`on_${type}`] = handler; },
  };
  const windowEvents = {};
  const docEvents = {};
  const dispatched = [];
  let ready = false;
  let hidden = false;
  const storage = {
    getItem() { if (storageBlocked) throw new Error('Indisponível'); return stored; },
    setItem(_, value) { if (storageBlocked || writeBlocked) throw new Error('Indisponível'); stored = value; },
  };
  const timers = [];

  class FakeDate {
    getHours() { return currentHour; }
  }

  vm.runInNewContext(source, {
    Date: FakeDate,
    localStorage: storage,
    CustomEvent: class CustomEvent {
      constructor(type, init) { this.type = type; this.detail = init?.detail; }
    },
    setTimeout(fn) { timers.push(fn); return timers.length; },
    clearTimeout() {},
    window: {
      addEventListener(name, handler) { windowEvents[name] = handler; },
      dispatchEvent(event) { dispatched.push(event); },
    },
    document: {
      get hidden() { return hidden; },
      documentElement: root,
      querySelector(selector) {
        if (selector === 'meta[name="theme-color"]') return meta;
        if (selector === '.theme-toggle') return ready ? button : null;
        return null;
      },
      addEventListener(name, handler) { docEvents[name] = handler; },
    },
  });

  return {
    root, meta, button, dispatched,
    getStored: () => stored,
    setHour(nextHour) { currentHour = nextHour; },
    ready() { ready = true; docEvents.DOMContentLoaded(); },
    toggle() { button.on_click(); },
    external(newValue) { windowEvents.storage({ key: 'portfolio-theme', newValue }); },
    restoreBfcache(nextStored, nextHour = currentHour) {
      stored = nextStored;
      currentHour = nextHour;
      windowEvents.pageshow({ persisted: true });
    },
    returnToTab(nextHour = currentHour) {
      currentHour = nextHour;
      hidden = false;
      docEvents.visibilitychange();
    },
    flushTimers() { while (timers.length) timers.shift()(); },
  };
}

test('primeira abertura sem preferência salva abre no claro durante o período diurno (06h–17h59)', () => {
  for (const hour of [6, 12, 17]) {
    const page = openPage({ stored: null, hour });
    assert.equal(page.root.dataset.theme, 'light', `hora ${hour}`);
    assert.equal(page.root.dataset.themeSource, 'auto', `hora ${hour}`);
    assert.equal(page.meta.content, '#F4EFE6');
    assert.equal(page.button.hidden, true);
    page.ready();
    assert.equal(page.button.hidden, false);
    assert.equal(page.button.attrs['aria-pressed'], 'false');
    assert.equal(page.button.attrs['aria-label'], 'Switch to dark theme');
  }
});

test('primeira abertura sem preferência salva abre no escuro durante o período noturno (18h–05h59)', () => {
  for (const hour of [18, 22, 0, 5]) {
    const page = openPage({ stored: null, hour });
    assert.equal(page.root.dataset.theme, 'dark', `hora ${hour}`);
    assert.equal(page.root.dataset.themeSource, 'auto', `hora ${hour}`);
    assert.equal(page.meta.content, '#141914');
    page.ready();
    assert.equal(page.button.hidden, false);
    assert.equal(page.button.attrs['aria-pressed'], 'true');
    assert.equal(page.button.attrs['aria-label'], 'Switch to light theme');
  }
});

test('preferência explícita salva sobrescreve detecção automática de dia e noite sem piscar', () => {
  const darkByDay = openPage({ stored: 'dark', hour: 11 });
  assert.equal(darkByDay.root.dataset.theme, 'dark');
  assert.equal(darkByDay.root.dataset.themeSource, 'user');
  assert.equal(darkByDay.meta.content, '#141914');
  darkByDay.ready();
  assert.equal(darkByDay.button.attrs['aria-pressed'], 'true');
  assert.equal(darkByDay.button.attrs['aria-label'], 'Switch to light theme');

  const lightByNight = openPage({ stored: 'light', hour: 23 });
  assert.equal(lightByNight.root.dataset.theme, 'light');
  assert.equal(lightByNight.root.dataset.themeSource, 'user');
  assert.equal(lightByNight.meta.content, '#F4EFE6');
  lightByNight.ready();
  assert.equal(lightByNight.button.attrs['aria-pressed'], 'false');
  assert.equal(lightByNight.button.attrs['aria-label'], 'Switch to dark theme');
});

test('alternância salva preferência manual, dispara evento e atualiza rótulos', () => {
  const page = openPage({ hour: 11 });
  page.ready();
  page.toggle();
  assert.equal(page.root.dataset.theme, 'dark');
  assert.equal(page.root.dataset.themeSource, 'user');
  assert.equal(page.getStored(), 'dark');
  assert.equal(page.meta.content, '#141914');
  assert.equal(page.button.attrs['aria-pressed'], 'true');
  assert.equal(page.button.classList.contains('is-switching'), true);
  assert.equal(page.dispatched.at(-1)?.type, 'portfolio-theme-change');
  assert.equal(page.dispatched.at(-1)?.detail.theme, 'dark');
  page.flushTimers();
  assert.equal(page.button.classList.contains('is-switching'), false);

  page.toggle();
  assert.equal(page.root.dataset.theme, 'light');
  assert.equal(page.getStored(), 'light');
  assert.equal(page.meta.content, '#F4EFE6');
  assert.equal(page.button.attrs['aria-pressed'], 'false');
});

test('sincroniza mudanças de outra aba e recorre ao horário local para valores ausentes ou inválidos', () => {
  const page = openPage({ stored: 'unexpected', hour: 21 });
  assert.equal(page.root.dataset.theme, 'dark');
  assert.equal(page.root.dataset.themeSource, 'auto');
  page.ready();
  page.external('light');
  assert.equal(page.root.dataset.theme, 'light');
  assert.equal(page.root.dataset.themeSource, 'user');
  assert.equal(page.dispatched.at(-1)?.detail.theme, 'light');
  page.external(null);
  assert.equal(page.root.dataset.theme, 'dark');
  assert.equal(page.root.dataset.themeSource, 'auto');
});

test('continua funcionando quando localStorage está bloqueado e preserva alternância na sessão', () => {
  const page = openPage({ storageBlocked: true, hour: 22 });
  assert.equal(page.root.dataset.theme, 'dark');
  page.ready();
  page.toggle();
  assert.equal(page.root.dataset.theme, 'light');
  assert.equal(page.root.dataset.themeSource, 'user');
  page.returnToTab(23);
  assert.equal(page.root.dataset.theme, 'light');

  const readOnlyPage = openPage({ writeBlocked: true, hour: 22 });
  readOnlyPage.ready();
  readOnlyPage.toggle();
  assert.equal(readOnlyPage.root.dataset.theme, 'light');
  readOnlyPage.restoreBfcache(null, 22);
  assert.equal(readOnlyPage.root.dataset.theme, 'light');
});

test('atualiza automaticamente ao retornar para a aba se o turno mudou sem preferência manual', () => {
  const page = openPage({ stored: null, hour: 17 });
  page.ready();
  assert.equal(page.root.dataset.theme, 'light');
  page.returnToTab(19);
  assert.equal(page.root.dataset.theme, 'dark');
  assert.equal(page.root.dataset.themeSource, 'auto');
  assert.equal(page.dispatched.at(-1)?.detail.theme, 'dark');

  // Após alternância manual, mudança de horário não sobrescreve escolha do usuário.
  page.toggle();
  assert.equal(page.root.dataset.theme, 'light');
  page.returnToTab(22);
  assert.equal(page.root.dataset.theme, 'light');
});

test('ressincroniza tema alterado em outra página ou turno ao restaurar do bfcache', () => {
  const page = openPage({ stored: null, hour: 11 });
  page.ready();
  assert.equal(page.root.dataset.theme, 'light');
  page.restoreBfcache('dark', 11);
  assert.equal(page.root.dataset.theme, 'dark');
  assert.equal(page.meta.content, '#141914');
  assert.equal(page.button.attrs['aria-pressed'], 'true');
  assert.equal(page.dispatched.at(-1)?.type, 'portfolio-theme-change');
  assert.equal(page.dispatched.at(-1)?.detail.theme, 'dark');
});
