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

/**
 * Un context 2D fals: orice metodă e un gol. `getImageData` dă `image(w, h)` (implicit un raster gol: nicio suprafață, zero
 * puncte). Cu `draws`, fiecare `fill()` e înregistrat ca { style, alpha, rects } (rect-urile de la ultimul `beginPath`).
 */
const fakeContext = ({ image = (w, h) => new Uint8ClampedArray(w * h * 4), draws = null, throwOnDraw = false } = {}) => {
  let rects = 0;
  return new Proxy({}, {
    get: (target, prop) => {
      if (prop in target) return target[prop];
      if (throwOnDraw && prop === 'clearRect') return () => { throw new Error('desen eșuat'); };
      if (prop === 'getImageData') return (x, y, w, h) => ({ data: image(w, h) });
      if (prop === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (draws && prop === 'beginPath') return () => { rects = 0; };
      if (draws && prop === 'rect') return () => { rects++; };
      if (draws && prop === 'fill') return () => draws.push({ style: target.fillStyle, alpha: target.globalAlpha, rects });
      return () => {};
    },
    set: (target, prop, value) => ((target[prop] = value), true),
  });
};

/** Raster de ID-uri (codarea din script: R = 13·id, G = (37·id) & 255, A = 255): o suprafață (id 2) și un perete de clădire (id 14) peste ea. */
const idRaster = (w, h) => {
  const data = new Uint8ClampedArray(w * h * 4);
  const block = (id, x0, y0, x1, y1) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set([13 * id, (37 * id) & 255, 0, 255], 4 * (y * w + x));
  };
  block(2, 50, 60, 250, 200);
  block(14, 100, 80, 150, 120);
  return data;
};

/** Pagina falsă: scena, tabla, observatorii controlabili, rAF cu coadă și ceas, tokenii de culoare. */
function setup({ motion = true, scene = true, path2d = true, tokens = TOKENS, playing = false, animations = [], desktop = false, raster = false, mqListen = true, throwOnDraw = false } = {}) {
  const log = { rafRequests: 0, cancelled: 0, appended: [], canvases: [], draws: [] };
  const queue = new Map();
  let nextId = 1;
  const sceneClasses = classList(playing ? ['is-playing'] : []);
  const mqListeners = [];
  const state = { mo: null, io: null };
  const stageClasses = classList();
  const stage = { clientWidth: 1000, classList: stageClasses, appendChild: (c) => log.appended.push(c) };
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
      const c = { width: 0, height: 0, hidden: false, className: '', setAttribute() {}, getContext: (type, options) => (options ? fakeContext({ image: raster ? idRaster : undefined }) : fakeContext({ draws: log.draws, throwOnDraw })) };
      log.canvases.push(c);
      return c;
    },
  };
  const win = {
    matchMedia: () => ({ matches: desktop, ...(mqListen ? { addEventListener: (type, fn) => type === 'change' && mqListeners.push(fn) } : {}) }),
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
    /** Clasa `nor-on` de pe tablă (cea care cere întârzierile coregrafiei în CSS). */
    norOn: () => stageClasses.contains('nor-on'),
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

test('pornire târzie (scriptul ajunge după `is-playing`): pornește doar dacă animația n-a avansat deloc; altfel plasa își termină treaba (fără `nor-on`, fără pâlpâire)', () => {
  const starts = {
    'pending: true': { pending: true, currentTime: 0 },
    'currentTime: 0': { currentTime: 0 },
    'pending, fără ceas (startTime și currentTime null)': { startTime: null, currentTime: null },
  };
  for (const [name, animation] of Object.entries(starts)) {
    const p = setup({ playing: true, animations: [animation] });
    assert.equal(p.log.appended.length, 1, `${name}: pornește`);
    assert.equal(p.norOn(), true, `${name}: \`nor-on\` din primul cadru`);
  }
  for (const currentTime of [16, 200, 400, 900, 1500]) {
    const p = setup({ playing: true, animations: [{ currentTime }] });
    p.intersect(true);
    assert.equal(p.log.appended.length, 0, `currentTime ${currentTime}: nu pornește`);
    assert.equal(p.norOn(), false, `currentTime ${currentTime}: fără \`nor-on\` (altfel întârzierile ar sări la 1800+ și macheta ar pâlpâi)`);
    assert.equal(p.log.rafRequests, 0);
  }
  const none = setup({ playing: true, animations: [] });
  assert.equal(none.log.appended.length, 0, 'fără animație cunoscută: nu ghicește');
  assert.equal(none.norOn(), false);
});

test('o excepție la generare sau desen oprește norul definitiv: `nor-on` dispare, canvasul se eliberează, niciun rAF nou', () => {
  const p = setup({ raster: true, throwOnDraw: true });
  START(p);
  assert.equal(p.norOn(), true);
  for (let i = 0; i < 12 && p.pending(); i++) p.tick(1500); // generarea e netedă; primul desen aruncă
  assert.equal(p.pending(), 0, 'niciun rAF rămas');
  assert.equal(p.norOn(), false, '`nor-on` scoasă: CSS-ul trece în modul fără nor');
  assert.equal(p.nor().width, 0, 'canvas eliberat');
  const requested = p.log.rafRequests;
  p.setClass('is-playing', false);
  p.setClass('is-playing', true);
  assert.equal(p.log.rafRequests, requested, 'nu repornește după eroare');
  assert.equal(p.norOn(), false);
});

test('`nor-on` pe tablă: apare la pornire și dispare pe toate căile de oprire; fără nor nu apare niciodată (plasa: CSS-ul apare imediat)', () => {
  const stops = {
    END: (p) => p.tick(END),
    'is-done': (p) => { p.setClass('is-playing', false); p.setClass('is-done', true); },
    'scoaterea clasei': (p) => p.setClass('is-playing', false),
    'schimbarea pragului': (p) => p.mqChange(),
  };
  for (const [name, stop] of Object.entries(stops)) {
    const p = setup();
    assert.equal(p.norOn(), false, `${name}: înainte de pornire`);
    START(p);
    assert.equal(p.norOn(), true, `${name}: rulează, deci \`nor-on\``);
    stop(p);
    assert.equal(p.norOn(), false, `${name}: oprit, fără \`nor-on\``);
  }
  const bad = setup({ tokens: { ...TOKENS, '--color-accent': 'oklch(0.5 0.1 200)' } });
  START(bad);
  assert.equal(bad.norOn(), false, 'culoare ilizibilă');
  const noPath = setup({ path2d: false });
  START(noPath);
  assert.equal(noPath.norOn(), false, 'fără Path2D');
  const noMq = setup({ mqListen: false });
  START(noMq);
  assert.equal(noMq.norOn(), false, 'matchMedia fără addEventListener (Safari vechi): nu aruncă, nu face nimic');
  assert.equal(noMq.hasObservers(), false);
});

test('desen cu puncte reale: clasă → token, rect-uri pe cadru, suprafețele se sting după ~1850 ms, muchiile rămân', () => {
  const p = setup({ raster: true });
  START(p);
  for (let i = 0; i < 12; i++) p.tick(1500); // generarea pe bucăți (câte una pe cadru), apoi desen
  const frame = (ms) => { const from = p.log.draws.length; p.tick(ms); return p.log.draws.slice(from); };
  const TOK = Object.fromEntries(Object.entries(TOKENS).map(([name, value]) => [name, `${value.toLowerCase()}ff`]));
  const at1500 = frame(1500);
  const styles = new Set(at1500.map((d) => d.style));
  assert.ok(at1500.length > 0 && at1500.length <= 24, `cel mult 24 de umpleri pe cadru, sunt ${at1500.length}`);
  for (const s of styles) assert.ok(Object.values(TOK).includes(s), `culoare din afara tokenilor: ${s}`);
  assert.ok(styles.has(TOK['--color-fg-muted']), 'suprafețele: fg-muted');
  assert.ok(styles.has(TOK['--color-fg']), 'muchiile clădirii: fg');
  assert.ok(styles.has(TOK['--color-accent']), 'ecoul și curbele de nivel: accent');
  const rects = (list) => list.reduce((s, d) => s + d.rects, 0);
  assert.ok(rects(at1500) > 100, `puncte desenate la 1500 ms: ${rects(at1500)}`);
  const at2400 = frame(2400);
  assert.ok(!at2400.some((d) => d.style === TOK['--color-fg-muted']), 'suprafețele (fg-muted) s-au stins după 1850 ms');
  assert.ok(at2400.some((d) => d.style === TOK['--color-fg']), 'muchiile clădirii încă se văd');
  assert.ok(rects(at2400) > 0 && rects(at2400) < rects(at1500), 'mai puține puncte după ce suprafețele s-au stins');
});

test('„Reia demonstrația” cu puncte reale: a doua rulare desenează din nou, cu culorile din tokeni, fără excepții', () => {
  const p = setup({ raster: true });
  START(p);
  for (let i = 0; i < 12; i++) p.tick(1500); // generarea pe bucăți
  p.tick(END);
  assert.equal(p.pending(), 0, 'prima rulare s-a oprit');
  p.setClass('is-playing', false);
  p.setClass('is-playing', true);
  assert.equal(p.norOn(), true, 'a doua rulare: nor-on');
  const from = p.log.draws.length;
  assert.doesNotThrow(() => p.tick(1500), 'desenul la reluare nu aruncă');
  const second = p.log.draws.slice(from);
  const tokens = new Set(Object.values(TOKENS).map((value) => `${value.toLowerCase()}ff`));
  assert.ok(second.length > 0, 'a doua rulare desenează puncte');
  for (const d of second) assert.ok(tokens.has(d.style), `culoare din afara tokenilor la reluare: ${d.style}`);
});

test('nu cere nimic înainte de `is-playing`: nici la încărcare, nici la schimbarea de vizibilitate', () => {
  const p = setup();
  p.intersect(true);
  p.intersect(false);
  p.intersect(true);
  assert.equal(p.log.rafRequests, 0);
  assert.equal(p.log.appended.length, 0);
});
