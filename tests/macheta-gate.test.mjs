// Poarta de mișcare a scenei „Macheta” (public/js/macheta.v1.js, docs/design/implementare-B.md §4.2–4.3), rulată în
// node:vm cu obiecte false: fără browser și fără dependențe. Mărimea fișierelor (poarta < 2 KB, posterul ≤ 8 KB) e în
// tests/macheta-poster.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SOURCE = readFileSync(new URL('../public/js/macheta.v1.js', import.meta.url), 'utf8');

function classList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...names) => names.forEach((n) => set.add(n)),
    remove: (...names) => names.forEach((n) => set.delete(n)),
    contains: (n) => set.has(n),
    has: (n) => set.has(n),
  };
}

function emitter() {
  const handlers = new Map();
  return {
    addEventListener: (type, fn) => handlers.set(type, [...(handlers.get(type) ?? []), fn]),
    emit: (type, event = {}) => (handlers.get(type) ?? []).forEach((fn) => fn(event)),
    count: (type) => (handlers.get(type) ?? []).length,
  };
}

/** Un document și o fereastră false, cu scena (clădire, tablă, buton) și un IntersectionObserver controlabil. */
function setup({ reduce = false, paused = false, withObserver = true, withReplay = true, withScene = true } = {}) {
  const frames = [];
  const root = { classList: classList(paused ? ['motion-paused'] : []) };
  const building = {};
  const model = {};
  const replay = Object.assign(emitter(), {});
  const scene = Object.assign(emitter(), {
    classList: classList(),
    querySelector: (selector) => ({
      '[data-el="building"]': building,
      '[data-model]': model,
      '[data-replay]': withReplay ? replay : null,
    })[selector] ?? null,
  });
  const doc = Object.assign(emitter(), {
    documentElement: root,
    querySelector: (selector) => (selector === '[data-scene="macheta"]' && withScene ? scene : null),
  });
  const observers = [];
  const win = Object.assign(emitter(), {
    matchMedia: (query) => ({ matches: reduce && query === '(prefers-reduced-motion: reduce)' }),
    requestAnimationFrame: (fn) => frames.push(fn),
    IntersectionObserver: withObserver
      ? class {
          constructor(callback, options) {
            this.callback = callback;
            this.options = options;
            this.disconnected = false;
            observers.push(this);
          }
          observe(target) { this.target = target; }
          disconnect() { this.disconnected = true; }
        }
      : undefined,
  });
  vm.runInNewContext(SOURCE, { window: win, document: doc });
  return {
    root, scene, building, model, replay, doc, win, observers,
    ready: () => doc.emit('DOMContentLoaded'),
    /** Rulează cadrele puse în coadă (un `requestAnimationFrame` poate pune altul). */
    flush: () => { while (frames.length > 0) frames.shift()(); },
    pendingFrames: () => frames.length,
    // ca un observer real: după `disconnect()` nu mai livrează intersecții
    see: () => { if (!observers[0].disconnected) observers[0].callback([{ isIntersecting: true }]); },
  };
}

test('fără reduce: motion-ok pe <html> înainte de DOMContentLoaded', () => {
  const { root } = setup();
  assert.equal(root.classList.contains('motion-ok'), true);
});

test('prefers-reduced-motion: reduce NU pune motion-ok și nu leagă nimic', () => {
  const { root, doc, observers } = setup({ reduce: true });
  assert.equal(root.classList.contains('motion-ok'), false);
  assert.equal(doc.count('DOMContentLoaded'), 0);
  assert.equal(observers.length, 0);
});

test('pornește o dată, la 40% vizibilitate, după două requestAnimationFrame', () => {
  const t = setup();
  t.ready();
  assert.equal(t.observers.length, 1);
  assert.equal(t.observers[0].options.threshold, 0.4);
  assert.equal(t.observers[0].target, t.model);
  assert.equal(t.scene.classList.has('is-playing'), false);
  t.observers[0].callback([{ isIntersecting: false }]);
  assert.equal(t.pendingFrames(), 0, 'nevăzută: nu pornește');
  t.see();
  assert.equal(t.observers[0].disconnected, true, 'se oprește observatorul: o singură rulare');
  assert.equal(t.scene.classList.has('is-playing'), false, 'încă nu: starea de start trebuie desenată întâi');
  const frames = t.pendingFrames();
  assert.equal(frames, 1);
  t.flush();
  assert.equal(t.scene.classList.has('is-playing'), true);
});

test('animationend de pe o față NU duce la is-done; cel de pe planul clădirii da', () => {
  const t = setup();
  t.ready();
  t.see();
  t.flush();
  t.scene.emit('animationend', { target: {} });
  assert.equal(t.scene.classList.has('is-done'), false);
  assert.equal(t.scene.classList.has('is-playing'), true);
  t.scene.emit('animationend', { target: t.building });
  assert.equal(t.scene.classList.has('is-done'), true);
  assert.equal(t.scene.classList.has('is-playing'), false, 'will-change dispare odată cu is-playing');
});

test('„Reia demonstrația” scoate is-done și repornește (după două cadre)', () => {
  const t = setup();
  t.ready();
  t.see();
  t.flush();
  t.scene.emit('animationend', { target: t.building });
  t.replay.emit('click');
  assert.equal(t.scene.classList.has('is-done'), false);
  assert.equal(t.scene.classList.has('is-playing'), false);
  t.flush();
  assert.equal(t.scene.classList.has('is-playing'), true);
});

test('reluarea de două ori la rând pornește o singură rulare (cadrele vechi se ignoră)', () => {
  const t = setup();
  t.ready();
  t.see();
  t.flush();
  t.replay.emit('click');
  t.scene.classList.add('is-playing');
  t.replay.emit('click');
  assert.equal(t.scene.classList.has('is-playing'), false, 'repornirea scoate clasa, ca animațiile să înceapă de la zero');
  t.flush();
  assert.equal(t.scene.classList.has('is-playing'), true);
});

test('pauza (evenimentul sas360:motion-pause cu motion-paused) duce în is-done, chiar în timpul demonstrației', () => {
  const t = setup();
  t.ready();
  t.see();
  t.flush();
  assert.equal(t.scene.classList.has('is-playing'), true);
  t.root.classList.add('motion-paused');
  t.doc.emit('sas360:motion-pause', { detail: { paused: true } });
  assert.equal(t.scene.classList.has('is-done'), true);
  assert.equal(t.scene.classList.has('is-playing'), false);
});

test('pauza apăsată înainte ca macheta să fie vizibilă: cadrele deja puse în coadă nu mai pornesc nimic', () => {
  const t = setup();
  t.ready();
  t.see();
  t.root.classList.add('motion-paused');
  t.doc.emit('sas360:motion-pause', { detail: { paused: true } });
  t.flush();
  assert.equal(t.scene.classList.has('is-playing'), false);
  assert.equal(t.scene.classList.has('is-done'), true);
});

test('eliberarea pauzei nu repornește demonstrația', () => {
  const t = setup();
  t.ready();
  t.see();
  t.flush();
  t.root.classList.add('motion-paused');
  t.doc.emit('sas360:motion-pause', { detail: { paused: true } });
  t.root.classList.remove('motion-paused');
  t.doc.emit('sas360:motion-pause', { detail: { paused: false } });
  assert.equal(t.scene.classList.has('is-done'), true);
  assert.equal(t.scene.classList.has('is-playing'), false);
});

test('pagina încărcată cu pauza deja activă: starea finală, fără observator', () => {
  const t = setup({ paused: true });
  t.ready();
  assert.equal(t.scene.classList.has('is-done'), true);
  assert.equal(t.observers.length, 0);
});

test('reluarea în pauză duce direct în starea finală', () => {
  const t = setup();
  t.ready();
  t.see();
  t.flush();
  t.root.classList.add('motion-paused');
  t.replay.emit('click');
  assert.equal(t.scene.classList.has('is-done'), true);
  assert.equal(t.scene.classList.has('is-playing'), false);
});

test('pageshow cu persisted (back/forward cache) duce în starea finală; fără persisted, nu', () => {
  const t = setup();
  t.ready();
  t.see();
  t.flush();
  t.win.emit('pageshow', { persisted: false });
  assert.equal(t.scene.classList.has('is-done'), false);
  t.win.emit('pageshow', { persisted: true });
  assert.equal(t.scene.classList.has('is-done'), true);
  assert.equal(t.scene.classList.has('is-playing'), false);
});

test('pageshow persisted înainte ca scena să fie vizibilă: observerul se oprește și demonstrația nu repornește (§4.2)', () => {
  const t = setup();
  t.ready();
  t.win.emit('pageshow', { persisted: true });
  assert.equal(t.observers[0].disconnected, true);
  assert.equal(t.scene.classList.has('is-done'), true);
  t.see();
  t.flush();
  assert.equal(t.scene.classList.has('is-playing'), false);
  assert.equal(t.scene.classList.has('is-done'), true);
});

test('fără IntersectionObserver: pornește direct', () => {
  const t = setup({ withObserver: false });
  t.ready();
  t.flush();
  assert.equal(t.scene.classList.has('is-playing'), true);
});

test('pagini fără scenă sau fără buton de reluare: nicio eroare', () => {
  const none = setup({ withScene: false });
  assert.doesNotThrow(() => none.ready());
  const noButton = setup({ withReplay: false });
  noButton.ready();
  noButton.see();
  noButton.flush();
  assert.equal(noButton.scene.classList.has('is-playing'), true);
});
