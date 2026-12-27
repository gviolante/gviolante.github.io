import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBurstSpec,
  initPixelField,
  MAX_CHARGE_SEC,
  MIN_BURST_CELLS,
  MAX_BURST_CELLS,
} from '../../src/scripts/pixel-field.js';
import { buildWordmarkBitmap, CLICK_EFFECTS } from '../../src/scripts/hero-name.js';

function withFakePixelField(fn) {
  const prev = {
    window: globalThis.window,
    document: globalThis.document,
    Element: globalThis.Element,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    perfNow: globalThis.performance.now,
  };

  class FakeElement {
    constructor(tag = 'div', { content = false } = {}) {
      this.tag = tag;
      this.content = content;
    }
    closest(selector) {
      if (this.content && selector.includes('.project-card')) return this;
      return null;
    }
  }

  let nowMs = 1000;
  let selectionText = '';
  const windowListeners = new Map();
  const docListeners = new Map();
  const bursts = [];
  const rafQueue = new Map();
  let nextRafId = 1;

  const add = (map, type, handler, opts) => {
    const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
    if (!map.has(type)) map.set(type, []);
    map.get(type).push({ handler, capture });
  };
  const remove = (map, type, handler, opts) => {
    const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
    const list = map.get(type);
    if (!list) return;
    map.set(type, list.filter((entry) => !(entry.handler === handler && entry.capture === capture)));
  };
  const emit = (map, type, event) => {
    for (const entry of [...(map.get(type) || [])]) entry.handler(event);
  };

  const ctx = {
    setTransform() {},
    clearRect() {},
    fillRect() {},
    imageSmoothingEnabled: true,
    fillStyle: '',
  };
  const canvas = {
    width: 0,
    height: 0,
    dataset: {},
    getContext() { return ctx; },
  };
  const docEl = Object.assign(new FakeElement('html'), {
    dataset: { theme: 'light' },
    clientWidth: 1440,
    clientHeight: 900,
  });
  const emptyTarget = new FakeElement('main');
  const contentTarget = new FakeElement('article', { content: true });

  globalThis.Element = FakeElement;
  globalThis.requestAnimationFrame = (cb) => {
    const id = nextRafId++;
    rafQueue.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => rafQueue.delete(id);
  globalThis.performance.now = () => nowMs;
  globalThis.window = {
    innerWidth: 1440,
    innerHeight: 900,
    devicePixelRatio: 1,
    scrollY: 0,
    addEventListener: (type, handler, opts) => add(windowListeners, type, handler, opts),
    removeEventListener: (type, handler, opts) => remove(windowListeners, type, handler, opts),
    dispatchEvent: (event) => {
      if (event.type === 'portfolio-pixel-burst') bursts.push(event.detail);
      return true;
    },
    getSelection: () => ({ toString: () => selectionText }),
  };
  globalThis.document = {
    hidden: false,
    documentElement: docEl,
    querySelector: (selector) => (selector === '.pixel-ambient-canvas' ? canvas : null),
    elementFromPoint: () => emptyTarget,
    addEventListener: (type, handler, opts) => add(docListeners, type, handler, opts),
    removeEventListener: (type, handler, opts) => remove(docListeners, type, handler, opts),
  };

  const stop = initPixelField({ finePointer: true });
  const env = {
    canvas,
    bursts,
    emptyTarget,
    contentTarget,
    docListeners,
    windowListeners,
    advance(ms) {
      nowMs += ms;
      const pending = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, cb] of pending) cb(nowMs);
    },
    setSelection(text) {
      selectionText = text;
    },
    pointerDown(event) {
      emit(docListeners, 'pointerdown', {
        button: 0,
        buttons: 1,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        target: emptyTarget,
        isTrusted: true,
        ...event,
      });
    },
    pointerMove(event) {
      emit(windowListeners, 'pointermove', {
        button: -1,
        buttons: 1,
        pointerId: 1,
        pointerType: 'mouse',
        target: emptyTarget,
        isTrusted: true,
        ...event,
      });
    },
    pointerUp(event) {
      emit(windowListeners, 'pointerup', {
        button: 0,
        buttons: 0,
        pointerId: 1,
        pointerType: 'mouse',
        isTrusted: true,
        ...event,
      });
    },
    mouseUp(event) {
      emit(windowListeners, 'mouseup', {
        button: 0,
        buttons: 0,
        isTrusted: true,
        ...event,
      });
    },
    pointerCancel(event) {
      emit(windowListeners, 'pointercancel', {
        pointerId: 1,
        pointerType: 'mouse',
        ...event,
      });
    },
    keyDown(key) {
      emit(docListeners, 'keydown', { key });
    },
    dragStart() {
      let prevented = false;
      emit(windowListeners, 'dragstart', {
        preventDefault() { prevented = true; },
      });
      return prevented;
    },
    stop,
  };

  try {
    return fn(env);
  } finally {
    stop();
    globalThis.window = prev.window;
    globalThis.document = prev.document;
    globalThis.Element = prev.Element;
    globalThis.requestAnimationFrame = prev.requestAnimationFrame;
    globalThis.cancelAnimationFrame = prev.cancelAnimationFrame;
    globalThis.performance.now = prev.perfNow;
  }
}

test('explosão de clique cresce ao segurar o mouse e respeita limite máximo de tamanho', () => {
  const quick = computeBurstSpec(0);
  const medium = computeBurstSpec(MAX_CHARGE_SEC * 0.5);
  const full = computeBurstSpec(MAX_CHARGE_SEC);
  const overHeld = computeBurstSpec(MAX_CHARGE_SEC * 5);
  const negative = computeBurstSpec(-2);

  assert.equal(quick.charge, 0);
  assert.equal(quick.maxRadius, MIN_BURST_CELLS);
  assert.equal(negative.charge, 0);
  assert.equal(negative.maxRadius, MIN_BURST_CELLS);

  assert.ok(medium.maxRadius > quick.maxRadius, 'segurar aumenta o raio da explosão');
  assert.ok(medium.debrisCount > quick.debrisCount, 'segurar aumenta os estilhaços pixelados');
  assert.ok(medium.maxAge > quick.maxAge, 'segurar prolonga a onda');

  assert.equal(full.charge, 1);
  assert.equal(full.maxRadius, MAX_BURST_CELLS);
  assert.equal(overHeld.charge, 1);
  assert.equal(overHeld.maxRadius, MAX_BURST_CELLS);
  assert.equal(overHeld.debrisCount, full.debrisCount);
  assert.equal(overHeld.thickness, full.thickness);
});

test('bitmap pixel-art de Gabriel Violante constrói todos os grupos dentro da grade e oferece efeitos distintos', () => {
  const bitmap = buildWordmarkBitmap();
  assert.ok(bitmap.cols >= 60 && bitmap.cols <= 85, `largura inesperada: ${bitmap.cols}`);
  assert.equal(bitmap.rows, 29);
  assert.equal(bitmap.letterCount, 16);
  assert.ok(bitmap.cells.length > 400);

  const groups = new Set(bitmap.cells.map((c) => c.group));
  assert.deepEqual([...groups].sort(), ['first', 'period', 'surname']);

  for (const cell of bitmap.cells) {
    assert.ok(cell.col >= 0 && cell.col < bitmap.cols);
    assert.ok(cell.row >= 0 && cell.row < bitmap.rows);
  }

  assert.equal(CLICK_EFFECTS.length, 6);
  assert.equal(new Set(CLICK_EFFECTS).size, CLICK_EFFECTS.length);
});

test('retirar o mouse da bolha ou selecionar texto mantém a bolha viva e explode somente ao soltar', () => {
  withFakePixelField((env) => {
    env.pointerDown({ clientX: 60, clientY: 240 });
    assert.equal(env.canvas.dataset.charging, 'true');

    env.advance(300);
    const chargeAtStart = Number(env.canvas.dataset.charge);
    assert.ok(chargeAtStart > 0.2, 'carregamento avança enquanto segura');

    // Move o mouse para muito longe da bolha e sobre conteúdo com texto selecionado.
    env.setSelection('Texto selecionado durante o arraste');
    env.pointerMove({ clientX: 640, clientY: 520, target: env.contentTarget, buttons: 1 });
    env.advance(350);

    assert.equal(env.canvas.dataset.charging, 'true', 'bolha permanece viva ao sair do ponto inicial e selecionar texto');
    assert.ok(Number(env.canvas.dataset.charge) > chargeAtStart, 'bolha continua carregando enquanto o botão segue pressionado');
    assert.equal(env.bursts.length, 0, 'não explode antes de soltar o botão');

    // Solta o mouse com texto ainda selecionado: deve explodir na posição original da bolha.
    env.pointerUp({ clientX: 640, clientY: 520 });
    assert.equal(env.canvas.dataset.charging, 'false');
    assert.equal(env.bursts.length, 1);
    assert.ok(Math.abs(env.bursts[0].clientX - 60) <= 12, 'explosão acontece no X original da bolha');
    assert.ok(Math.abs(env.bursts[0].clientY - 240) <= 12, 'explosão acontece no Y original da bolha');
    assert.ok(env.bursts[0].charge > 0.5, 'explosão usa a carga acumulada até a soltura');
  });
});

test('isolamento de pointerId, fallback de soltura perdida, Escape e limpeza de listeners funcionam corretamente', () => {
  withFakePixelField((env) => {
    // dragstart nativo não é bloqueado fora do carregamento, mas é impedido durante a bolha ativa.
    assert.equal(env.dragStart(), false, 'dragstart funciona normalmente quando não há bolha ativa');

    env.pointerDown({ clientX: 96, clientY: 300, pointerId: 1 });
    env.advance(200);
    assert.equal(env.dragStart(), true, 'dragstart é bloqueado durante carregamento para evitar pointercancel');

    // Eventos de outro pointerId não cancelam, não sobrescrevem nem disparam a explosão ativa.
    env.pointerDown({ clientX: 500, clientY: 400, pointerId: 2, pointerType: 'pen' });
    env.pointerDown({ clientX: 520, clientY: 420, pointerId: 1, isPrimary: false });
    env.pointerCancel({ pointerId: 99, pointerType: 'touch' });
    env.pointerUp({ pointerId: 99, button: 0 });
    assert.equal(env.canvas.dataset.charging, 'true');
    assert.equal(env.bursts.length, 0);

    // Soltar botão secundário com o botão primário ainda pressionado mantém a bolha viva.
    env.pointerUp({ pointerId: 1, button: 1, buttons: 1 });
    env.mouseUp({ button: 1, buttons: 1 });
    env.mouseUp({ button: 0, buttons: 0, sourceCapabilities: { firesTouchEvents: true } });
    assert.equal(env.canvas.dataset.charging, 'true');
    assert.equal(env.bursts.length, 0);

    // pointermove sintético (isTrusted=false) sem buttons não deve disparar soltura prematura.
    env.pointerMove({ clientX: 300, clientY: 300, buttons: 0, isTrusted: false });
    assert.equal(env.canvas.dataset.charging, 'true');
    assert.equal(env.bursts.length, 0);

    // pointermove confiável com botão primário já solto dispara a explosão na posição original sem travar o estado.
    env.pointerMove({ clientX: 320, clientY: 300, buttons: 0, isTrusted: true });
    assert.equal(env.canvas.dataset.charging, 'false');
    assert.equal(env.bursts.length, 1);
    assert.ok(Math.abs(env.bursts[0].clientX - 96) <= 12, 'bolha original não foi sequestrada por outro ponteiro');

    // Soltura combinada (button !== 0 mas buttons === 0) explode em vez de cancelar silenciosamente.
    env.pointerDown({ clientX: 110, clientY: 320, pointerId: 1 });
    env.advance(160);
    env.pointerUp({ pointerId: 1, button: 1, buttons: 0 });
    assert.equal(env.canvas.dataset.charging, 'false');
    assert.equal(env.bursts.length, 2);

    // Fallback de mouseup no window dispara explosão se pointerup for perdido (somente para mouse).
    env.pointerDown({ clientX: 130, clientY: 340, pointerId: 1, pointerType: 'mouse' });
    env.advance(160);
    env.mouseUp({ button: 0, buttons: 0 });
    assert.equal(env.canvas.dataset.charging, 'false');
    assert.equal(env.bursts.length, 3);

    // mouseup não interfere com carregamento iniciado por caneta (pen).
    env.pointerDown({ clientX: 140, clientY: 350, pointerId: 3, pointerType: 'pen' });
    env.advance(160);
    env.mouseUp({ button: 0, buttons: 0 });
    assert.equal(env.canvas.dataset.charging, 'true');
    assert.equal(env.bursts.length, 3);
    env.pointerUp({ pointerId: 3, button: 0, buttons: 0, pointerType: 'pen' });
    assert.equal(env.canvas.dataset.charging, 'false');
    assert.equal(env.bursts.length, 4);

    // Se o mesmo pointerId inicia novo pointerdown em conteúdo após soltura perdida, libera a carga anterior sem travar.
    env.pointerDown({ clientX: 150, clientY: 360, pointerId: 1 });
    env.advance(140);
    env.pointerDown({ clientX: 640, clientY: 40, pointerId: 1, target: env.contentTarget });
    assert.equal(env.canvas.dataset.charging, 'false');
    assert.equal(env.bursts.length, 5);

    // Escape cancela o carregamento sem explodir.
    env.pointerDown({ clientX: 120, clientY: 360, pointerId: 2 });
    env.advance(180);
    assert.equal(env.canvas.dataset.charging, 'true');
    env.keyDown('Escape');
    env.pointerUp({ pointerId: 2, button: 0 });
    assert.equal(env.canvas.dataset.charging, 'false');
    assert.equal(env.bursts.length, 5);

    // Listeners críticos são registrados em fase de captura no window e removidos pelo cleanup.
    for (const type of ['pointermove', 'pointerup', 'mouseup', 'pointercancel', 'dragstart']) {
      assert.ok(env.windowListeners.get(type)?.some((entry) => entry.capture), `${type} deve usar fase de captura no window`);
    }
    env.stop();
    for (const [, list] of env.windowListeners) assert.equal(list.length, 0);
    for (const [, list] of env.docListeners) assert.equal(list.length, 0);
  });
});
