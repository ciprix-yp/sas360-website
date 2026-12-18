// Norul de puncte al scenei „Macheta” (src/scripts/macheta-nor.js, ADR-0019), rulat în node:vm cu obiecte false, după modelul
// tests/macheta-gate.test.mjs: fără browser și fără dependențe. Scriptul e modul ES: singura linie `import` din el e
// înlocuită cu geometria reală (src/lib/macheta-geometry.js), restul rulează neschimbat. Mărimea chunk-ului din dist și
// concordanța cu CSS-ul sunt în tests/nor-build.mjs (au nevoie de build).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as geo from '../src/lib/macheta-geometry.js';

const SOURCE = readFileSync(new URL('../src/scripts/macheta-nor.js', import.meta.url), 'utf8');
const CODE = SOURCE.replace(/^import \{([^}]*)\} from '[^']*';$/m, 'const {$1} = geo;');
const TOKENS = { '--color-accent': '#006D78', '--color-fg-muted': '#263746', '--color-fg': '#101820' };

const classList = (initial = []) => {
  const set = new Set(initial);
  return {
    add: (...n) => n.forEach((x) => set.add(x)),
    remove: (...n) => n.forEach((x) => set.delete(x)),
    contains: (n) => set.has(n),
  };
};

/** Un context 2D fals: orice metodă e un gol; `getImageData` dă un raster gol (nicio suprafață: zero puncte). */
const fakeContext = () =>
  new Proxy({}, {
    get: (target, prop) => {
      if (prop in target) return target[prop];
      if (prop === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (prop === 'createLinearGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set: (target, prop, value) => ((target[prop] = value), true),
  });

/** Pagina falsă: scena, tabla, observatorii controlabili, rAF cu coadă și ceas, tokenii de culoare. */
function setup({ motion = true, scene = true, path2d = true, tokens = TOKENS, playing = false, animations = [], desktop = false } = {}) {
  const log = { rafRequests: 0, cancelled: 0, appended: [], canvases: [] };
  const queue = new Map();
  let nextId = 1;
  const sceneClasses = classList(playing ? ['is-playing'] : []);
  const mqListeners = [];
  const state = { mo: null, io: null };
  const stage = { clientWidth: 1000, appendChild: (c) => log.appended.push(c) };
  const building = { getAnimations: () => animations };
  const sceneEl = {
    classList: sceneClasses,
    querySelector: (s) => ({ '.macheta-stage': stage, '[data-el="building"]': building })[s] ?? null,
    querySelectorAll: () => [],
  };
  const doc = {
    documentElement: { classList: classList(motion ? ['motion-ok'] : []) },
    timeline: { currentTime: 1000 },
    querySelector: (s) => (s === '[data-scene="macheta"]' && scene ? sceneEl : null),
    createElement: () => {
      const c = { width: 0, height: 0, hidden: false, className: '', setAttribute() {}, getContext: () => fakeContext() };
      log.canvases.push(c);
      return c;
    },
  };
  const win = {
    matchMedia: () => ({ matches: desktop, addEventListener: (type, fn) => type === 'change' && mqListeners.push(fn) }),
    getComputedStyle: () => ({ getPropertyValue: (p) => tokens[p] ?? '' }),
    devicePixelRatio: 1,
    MutationObserver: class { constructor(cb) { state.mo = cb; } observe() {} },
    IntersectionObserver: class { constructor(cb) { state.io = cb; } observe() {} },
    requestAnimationFrame: (fn) => { log.rafRequests++; queue.set(nextId, fn); return nextId++; },
    cancelAnimationFrame: (id) => { log.cancelled++; queue.delete(id); },
  };
  if (path2d) win.Path2D = class {};
  vm.runInNewContext(CODE, { window: win, document: doc, geo, performance: { now: () => 0 }, Math, Uint8Array, Uint8ClampedArray, Uint16Array, Float32Array, String, Number, Array, Object });
  const nor = () => log.appended[0];
  return {
    log,
    nor,
    pending: () => queue.size,
    /** Schimbă o clasă a scenei și anunță MutationObserver-ul, ca poarta. */
    setClass: (name, on) => { sceneClasses[on ? 'add' : 'remove'](name); state.mo?.(); },
    intersect: (isIntersecting, width = 1000) => state.io?.([{ isIntersecting, boundingClientRect: { width } }]),
    hasObservers: () => Boolean(state.mo),
    mqChange: () => mqListeners.forEach((fn) => fn()),
    /** Rulează cadrele din coadă la `ms` de la pornire (ceasul scenei: doc.timeline.currentTime = 1000). */
    tick: (ms) => { for (const [id, fn] of [...queue]) { queue.delete(id); fn(1000 + ms); } },
  };
}

const START = (p) => { p.intersect(true); p.setClass('is-playing', true); };
/** Cadre de 16 ms până la `until` ms; întoarce numărul de cadre rulate. */
const run = (p, until) => { let n = 0; for (let ms = 16; ms <= until && p.pending(); ms += 16) { p.tick(ms); n++; } return n; };

const END = Number(/\bEND = (\d+)/.exec(SOURCE)?.[1]);

test('END e un număr, sub plafonul gardei ADR-0014 (4000 ms), și e durata declarată în sursă', () => {
  assert.ok(Number.isFinite(END), 'END nu a fost găsit în sursă');
  assert.ok(END <= 4000, `END = ${END} depășește garda de 4000 ms`);
});

test('fără `motion-ok` (reduced-motion) nu face nimic: niciun observator, niciun canvas, niciun rAF', () => {
  const p = setup({ motion: false });
  assert.equal(p.hasObservers(), false);
  p.setClass('is-playing', true);
  assert.equal(p.log.appended.length, 0);
  assert.equal(p.log.rafRequests, 0);
});

test('fără scenă sau fără Path2D nu aruncă și nu face nimic', () => {
  for (const options of [{ scene: false }, { path2d: false }]) {
    const p = setup(options);
    assert.equal(p.hasObservers(), false, JSON.stringify(options));
    assert.equal(p.log.appended.length, 0);
    assert.equal(p.log.rafRequests, 0);
  }
});

test('pornește doar la `is-playing`: alte clase nu pornesc nimic, `is-playing` pune canvasul și cere rAF', () => {
  const p = setup();
  p.intersect(true);
  p.setClass('is-done', true);
  p.setClass('altceva', true);
  assert.equal(p.log.appended.length, 0);
  assert.equal(p.log.rafRequests, 0);
  p.setClass('is-playing', true);
  assert.equal(p.log.appended.length, 1);
  assert.equal(p.nor().className, 'nor');
  assert.ok(p.nor().width > 0 && p.nor().hidden === false);
  assert.equal(p.pending(), 1);
});

test('se oprește la `is-done`, la scoaterea clasei `is-playing` și la schimbarea pragului de 960 px; eliberează canvasul', () => {
  const stops = {
    'is-done': (p) => { p.setClass('is-playing', false); p.setClass('is-done', true); },
    'scoaterea clasei': (p) => p.setClass('is-playing', false),
    'schimbarea pragului': (p) => p.mqChange(),
  };
  for (const [name, stop] of Object.entries(stops)) {
    const p = setup();
    START(p);
    run(p, 200);
    assert.equal(p.pending(), 1, `${name}: rulează`);
    stop(p);
    assert.equal(p.pending(), 0, `${name}: niciun rAF rămas`);
    assert.equal(p.nor().width, 0, `${name}: bitmap eliberat`);
    assert.equal(p.nor().height, 0);
    assert.equal(p.nor().hidden, true);
    const requested = p.log.rafRequests;
    p.tick(300);
    assert.equal(p.log.rafRequests, requested, `${name}: după oprire nu mai cere rAF`);
  }
});

test('cu ceas fals: la END se oprește singur, golește canvasul și nu mai cere niciun rAF', () => {
  const p = setup();
  START(p);
  run(p, END - 20);
  assert.equal(p.pending(), 1, 'încă rulează înainte de END');
  assert.ok(p.nor().width > 0);
  p.tick(END);
  assert.equal(p.pending(), 0);
  assert.equal(p.nor().width, 0);
  assert.equal(p.nor().hidden, true);
  const requested = p.log.rafRequests;
  for (let ms = END; ms < END + 3000; ms += 16) p.tick(ms);
  assert.equal(p.log.rafRequests, requested, 'după END nu mai apare niciun rAF');
});

test('„Reia demonstrația”: după final, un nou `is-playing` repornește norul și realocă bitmap-ul', () => {
  const p = setup();
  START(p);
  p.tick(END);
  assert.equal(p.nor().width, 0);
  p.setClass('is-playing', false);
  p.setClass('is-done', false);
  p.setClass('is-playing', true);
  assert.ok(p.nor().width > 0 && !p.nor().hidden);
  assert.equal(p.pending(), 1);
  assert.equal(p.log.appended.length, 1, 'același canvas, nu unul nou');
});

test('nu cere rAF cât tabla nu se vede; cere la întoarcere și nu mai reînnoiește cadrul după ce tabla iese din vedere', () => {
  const p = setup();
  p.intersect(false);
  p.setClass('is-playing', true);
  assert.equal(p.log.rafRequests, 0, 'tabla ascunsă: niciun rAF');
  p.intersect(true);
  assert.equal(p.pending(), 1, 'la întoarcere reia');
  p.intersect(false);
  p.tick(100);
  assert.equal(p.pending(), 0, 'cadrul în zbor nu se reînnoiește cât tabla e ascunsă');
  const requested = p.log.rafRequests;
  p.tick(200);
  assert.equal(p.log.rafRequests, requested);
});

test('pornit înainte de primul raport al observatorului de vizibilitate: raportul „nevăzută” nu cere rAF; „văzută” cere unul singur', () => {
  const p = setup();
  p.setClass('is-playing', true);
  assert.equal(p.log.rafRequests, 0, 'vizibilitatea încă necunoscută: niciun rAF');
  p.intersect(false);
  assert.equal(p.log.rafRequests, 0, 'tabla nu se vede: niciun rAF');
  p.intersect(true);
  p.intersect(true);
  assert.equal(p.pending(), 1, 'un singur cadru în coadă, nu două');
  assert.equal(p.log.rafRequests, 1);
});

test('culori ilizibile în tokeni: norul nu rulează (nici canvas, nici rAF); CSS-ul face apariția singur', () => {
  for (const bad of ['', 'oklch(0.5 0.1 200)', 'red', '#12', '#ggg', '#12345', 'rgb(300, 0, 0)', 'rgb(1, 2)', 'rgb(10% 20% 30%)', 'color-mix(in srgb, red, blue)']) {
    const p = setup({ tokens: { ...TOKENS, '--color-fg-muted': bad } });
    START(p);
    assert.equal(p.log.appended.length, 0, `„${bad}”: niciun canvas`);
    assert.equal(p.log.rafRequests, 0, `„${bad}”: niciun rAF`);
    p.setClass('is-playing', false);
    p.setClass('is-playing', true);
    assert.equal(p.log.rafRequests, 0, `„${bad}”: nici la o a doua încercare`);
  }
});

test('culori citibile: #rgb, #rgba, #rrggbb, #rrggbbaa, rgb()/rgba() cu virgule sau spații, cu sau fără alfa', () => {
  for (const ok of ['#abc', '#abcd', '#AABBCC', '#aabbccdd', 'rgb(1, 2, 3)', 'rgba(1,2,3,0.5)', 'rgb(1 2 3 / 50%)', 'rgb(0.5 2.5 255)']) {
    const p = setup({ tokens: { ...TOKENS, '--color-accent': ok } });
    START(p);
    assert.equal(p.log.appended.length, 1, `„${ok}”: rulează`);
    assert.equal(p.pending(), 1);
  }
});

test('pornire târzie (scriptul ajunge după `is-playing`): intră doar dacă animația planului rulează de sub o secundă', () => {
  const young = setup({ playing: true, animations: [{ startTime: 800 }] });
  young.intersect(true);
  assert.equal(young.log.appended.length, 1, 'animație de 200 ms: pornește');
  const old = setup({ playing: true, animations: [{ startTime: -500 }] });
  assert.equal(old.log.appended.length, 0, 'animație de 1500 ms: lasă CSS-ul să termine');
  const none = setup({ playing: true, animations: [] });
  assert.equal(none.log.appended.length, 0, 'fără animație cunoscută: nu ghicește');
});

test('nu cere nimic înainte de `is-playing`: nici la încărcare, nici la schimbarea de vizibilitate', () => {
  const p = setup();
  p.intersect(true);
  p.intersect(false);
  p.intersect(true);
  assert.equal(p.log.rafRequests, 0);
  assert.equal(p.log.appended.length, 0);
});
