// Norul de puncte al scenei „Macheta” (src/scripts/macheta-nor.js, ADR-0019 și ADR-0020), rulat în node:vm cu obiecte false,
// după modelul tests/macheta-gate.test.mjs: fără browser și fără dependențe. Scriptul e modul ES: singura instrucțiune
// `import` din el e înlocuită cu geometria reală (src/lib/macheta-geometry.js), restul rulează neschimbat. Mărimea
// chunk-ului din dist și concordanța cu CSS-ul sunt în tests/nor-build.mjs (au nevoie de build). Norul are DOUĂ canvasuri
// (`nor-bake` și `nor-live`); ciclul de viață (oprirea, reluarea, vizibilitatea, pornirea târzie, eroarea) se verifică pe ambele.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as geo from '../src/lib/macheta-geometry.js';

const SOURCE = readFileSync(new URL('../src/scripts/macheta-nor.js', import.meta.url), 'utf8');
const CODE = SOURCE.replace(/^import \{([^}]*)\} from '[^']*';$/m, 'const {$1} = geo;');
assert.notEqual(CODE, SOURCE, 'importul din geometrie nu a fost găsit în sursă');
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
 * puncte). Cu `draws`, fiecare `fillRect()` e înregistrat ca { style, alpha } (punctele, raza și scanerul se pictează cu fillRect).
 */
const fakeContext = ({ image = (w, h) => new Uint8ClampedArray(w * h * 4), draws = null, throwOnDraw = false, calls = null } = {}) => new Proxy({}, {
  get: (target, prop) => {
    if (prop in target) return target[prop];
    if (throwOnDraw && prop === 'clearRect') return () => { throw new Error('desen eșuat'); };
    if (prop === 'getImageData') return (x, y, w, h) => ({ data: image(w, h) });
    if (prop === 'fillRect') {
      return () => {
        calls?.push('fillRect');
        draws?.push({ style: target.fillStyle, alpha: target.globalAlpha });
      };
    }
    return () => { calls?.push(String(prop)); };
  },
  // `calls` ține minte și fiecare atribuire de `fillStyle` (o „umplere” = o schimbare de găleată de culoare)
  set: (target, prop, value) => {
    if (prop === 'fillStyle') calls?.push(draws ? 'fillStyle=live' : 'fillStyle=bake');
    target[prop] = value;
    return true;
  },
});

/**
 * Raster de ID-uri (codarea din script: R = id & 255, G = id >> 8, A = 255): fața foii 0 (id 60001) pe un dreptunghi mare și, peste
 * ea, cutia ecranului unui perete real al turnului (etajul 5, `towerFaces()`, la ridicarea de mobil), cu ID-ul lui. Așa generarea
 * găsește puncte de teren și de turn fără un canvas real.
 */
const wallBox = (lift = geo.LIFT_CQW.mobile * 10) => {
  const rad = (v) => (v * Math.PI) / 180;
  const ct = Math.cos(rad(geo.THETA_DEG)), st = Math.sin(rad(geo.THETA_DEG)), cp = Math.cos(rad(geo.PHI_DEG)), sp = Math.sin(rad(geo.PHI_DEG));
  const cx = (geo.SHEET_BOX.left + geo.SHEET_BOX.size / 2) * 1000;
  const cy = geo.SHEET_BOX.top * 1000 * geo.MODEL_RATIO + geo.SHEET_BOX.size * 500;
  const face = geo.towerFaces().find((f) => f.kind === 0 && f.fl === 5);
  const pts = face.pts.map(([x, y, z]) => [cx + ct * x - st * y, cy - geo.BUILDING_LEVEL * lift + cp * (st * x + ct * y) - z * sp]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { id: face.id, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};
const idRaster = (w, h) => {
  const data = new Uint8ClampedArray(w * h * 4);
  const block = (id, x0, y0, x1, y1) => {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(h, Math.ceil(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(w, Math.ceil(x1)); x++) data.set([id & 255, id >> 8, 0, 255], 4 * (y * w + x));
    }
  };
  block(60001, 20, 20, 480, 400);
  const wall = wallBox();
  block(wall.id, wall.x0 * 0.5, wall.y0 * 0.5, wall.x1 * 0.5, wall.y1 * 0.5);
  return data;
};

/** Pagina falsă: scena, tabla, observatorii controlabili, rAF cu coadă și ceas, tokenii de culoare. */
function setup({ motion = true, scene = true, path2d = true, tokens = TOKENS, playing = false, animations = [], desktop = false, raster = false, mqListen = true, throwOnDraw = false } = {}) {
  const log = { rafRequests: 0, cancelled: 0, appended: [], canvases: [], draws: [], calls: [] };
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
    // `.sheet .face`: căile reale ale foilor (scriptul le citește din atributul `d`, nu din bundle)
    querySelectorAll: (s) => (s === '.sheet .face' ? geo.SHEET_PATHS.map((d) => ({ getAttribute: () => d })) : []),
  };
  const doc = {
    documentElement: { classList: classList(motion ? ['motion-ok'] : []) },
    timeline: { currentTime: 1000 },
    querySelector: (s) => (s === '[data-scene="macheta"]' && scene ? sceneEl : null),
    createElement: () => {
      const c = { width: 0, height: 0, hidden: false, className: '', style: {}, setAttribute() {}, getContext: (type, options) => (options ? fakeContext({ image: raster ? idRaster : undefined, calls: log.calls }) : fakeContext({ draws: log.draws, throwOnDraw, calls: log.calls })) };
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
    /** Ambele canvasuri ale norului: `nor-bake` (punctele așezate) și `nor-live` (punctele în mișcare și raza). */
    canvases: () => log.appended,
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

test('END e un număr, sub plafonul gardei (4800 ms) care e sub cel de 5 s din ADR-0014 (WCAG 2.2.2), și e durata declarată în sursă', () => {
  assert.ok(Number.isFinite(END), 'END nu a fost găsit în sursă');
  assert.equal(END, 4500, 'cronologia aprobată (ADR-0020)');
  assert.ok(END <= 4800, `END = ${END} depășește garda de 4800 ms`);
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

test('pornește doar la `is-playing`: alte clase nu pornesc nimic, `is-playing` pune cele două canvasuri și cere rAF', () => {
  const p = setup();
  p.intersect(true);
  p.setClass('is-done', true);
  p.setClass('altceva', true);
  assert.equal(p.log.appended.length, 0);
  assert.equal(p.log.rafRequests, 0);
  p.setClass('is-playing', true);
  assert.equal(p.canvases().length, 2, 'două canvasuri: punctele așezate și cele în mișcare');
  assert.deepEqual(p.canvases().map((c) => c.className), ['nor nor-bake', 'nor nor-live']);
  for (const c of p.canvases()) assert.ok(c.width > 0 && c.hidden === false);
  assert.equal(p.pending(), 1);
});

test('se oprește la `is-done`, la scoaterea clasei `is-playing` și la schimbarea pragului de 960 px; eliberează ambele canvasuri', () => {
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
    for (const c of p.canvases()) {
      assert.equal(c.width, 0, `${name}: bitmap eliberat`);
      assert.equal(c.height, 0);
      assert.equal(c.hidden, true);
    }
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
  assert.ok(p.canvases().every((c) => c.width > 0));
  p.tick(END);
  assert.equal(p.pending(), 0);
  for (const c of p.canvases()) {
    assert.equal(c.width, 0);
    assert.equal(c.hidden, true);
  }
  const requested = p.log.rafRequests;
  for (let ms = END; ms < END + 3000; ms += 16) p.tick(ms);
  assert.equal(p.log.rafRequests, requested, 'după END nu mai apare niciun rAF');
});

test('„Reia demonstrația”: după final, un nou `is-playing` repornește norul și realocă bitmap-urile', () => {
  const p = setup();
  START(p);
  p.tick(END);
  assert.equal(p.nor().width, 0);
  p.setClass('is-playing', false);
  p.setClass('is-done', false);
  p.setClass('is-playing', true);
  for (const c of p.canvases()) assert.ok(c.width > 0 && !c.hidden);
  assert.equal(p.pending(), 1);
  assert.equal(p.log.appended.length, 2, 'aceleași două canvasuri, nu altele noi');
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
    assert.equal(p.log.appended.length, 2, `„${ok}”: rulează`);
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
    assert.equal(p.log.appended.length, 2, `${name}: pornește`);
    assert.equal(p.norOn(), true, `${name}: \`nor-on\` din primul cadru`);
  }
  for (const currentTime of [16, 200, 400, 900, 1500]) {
    const p = setup({ playing: true, animations: [{ currentTime }] });
    p.intersect(true);
    assert.equal(p.log.appended.length, 0, `currentTime ${currentTime}: nu pornește`);
    assert.equal(p.norOn(), false, `currentTime ${currentTime}: fără \`nor-on\` (altfel întârzierile ar sări la 3300+ și macheta ar pâlpâi)`);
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
  for (let i = 0; i < 14 && p.pending(); i++) p.tick(1500); // generarea e netedă; primul desen aruncă
  assert.equal(p.pending(), 0, 'niciun rAF rămas');
  assert.equal(p.norOn(), false, '`nor-on` scoasă: CSS-ul trece în modul fără nor');
  for (const c of p.canvases()) assert.equal(c.width, 0, 'canvasuri eliberate');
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

test('desen cu puncte reale: culorile sunt tokeni, punctele așezate trec în stratul de jos, norul se stinge între 3350 și 3950 ms', () => {
  const p = setup({ raster: true });
  START(p);
  const [bake, live] = p.canvases();
  for (let i = 0; i < 14; i++) p.tick(1500); // generarea pe bucăți (câte una pe cadru), apoi desen
  const TOK = new Set(Object.values(TOKENS).map((value) => `${value.toLowerCase()}ff`));
  let lastCalls = [];
  const frame = (ms) => { const from = p.log.draws.length; const c0 = p.log.calls.length; p.tick(ms); lastCalls = p.log.calls.slice(c0); return p.log.draws.slice(from); };
  // Plafonul de umpleri (atribuiri de `fillStyle`) pe cadru, derivat din motor: fiecare canvas atribuie o dată culoarea fiecărei
  // găleți (BUCKETS = 3: fg-muted, accent, fg) și încă cel mult tot atâtea ori pentru trecerile proprii (aura punctelor, raza,
  // corpul scanerului; la stratul de jos, trecerile între găleți ale punctelor coapte). Deci: BUCKETS × 2 × CANVASES = 3 × 2 × 2 = 12.
  // Cel mai încărcat cadru măsurat (16 ms, seed fix) are exact 12; un cadru cu mai multe ar însemna o trecere nouă pe cadru.
  const BUCKETS = Number(/for \(c = 0; c < (\d+); c\+\+\)/.exec(SOURCE)?.[1]);
  const CANVASES = p.canvases().length;
  const MAX_FILLS = BUCKETS * 2 * CANVASES;
  assert.deepEqual([BUCKETS, CANVASES, MAX_FILLS], [3, 2, 12], 'găleți × 2 × canvasuri');
  const fillsPerFrame = () => lastCalls.filter((c) => c.startsWith('fillStyle=')).length;
  const at1500 = frame(1500);
  assert.ok(fillsPerFrame() >= 1 && fillsPerFrame() <= MAX_FILLS, `cadrul de la 1500 ms: ${fillsPerFrame()} umpleri (cel mult ${MAX_FILLS})`);
  // pe toată rularea, cadru cu cadru (16 ms): niciun cadru nu depășește plafonul (cadrele sărite ar coace odată sute de puncte)
  const q = setup({ raster: true });
  START(q);
  for (let i = 0; i < 14; i++) q.tick(1500);
  let worst = 0;
  for (let ms = 1516; ms < END; ms += 16) {
    const from = q.log.calls.length;
    q.tick(ms);
    worst = Math.max(worst, q.log.calls.slice(from).filter((c) => c.startsWith('fillStyle=')).length);
  }
  assert.ok(worst >= 1 && worst <= MAX_FILLS, `cel mai încărcat cadru: ${worst} umpleri (cel mult ${MAX_FILLS})`);
  assert.ok(at1500.length > 100, `dreptunghiuri desenate la 1500 ms: ${at1500.length}`);
  for (const d of at1500) assert.ok(TOK.has(d.style), `culoare din afara tokenilor: ${d.style}`);
  assert.equal(live.style.opacity, '1', 'norul e opac până la 3350 ms');
  assert.equal(bake.style.opacity, '1');
  // desenele din stratul de sus pe un cadru nu cresc nesfârșit: după ce punctele se așază, ele ies din lista celor în mișcare
  const at3200 = frame(3200);
  assert.ok(at3200.length < at1500.length * 3, `cadrul de la 3200 ms: ${at3200.length} dreptunghiuri (la 1500 ms: ${at1500.length})`);
  frame(3650);
  const half = Number(live.style.opacity);
  assert.ok(half > 0 && half < 1, `norul se stinge la 3650 ms: opacitate ${live.style.opacity}`);
  assert.equal(bake.style.opacity, live.style.opacity, 'ambele canvasuri se sting împreună');
  frame(4000);
  assert.equal(Number(live.style.opacity), 0, 'norul e stins la 3950 ms');
  const at4400 = frame(4400);
  assert.equal(at4400.length, 0, 'după fade nu se mai desenează puncte');
});

test('după fade (3950 ms) nu se mai desenează nimic, dar `stop()` vine abia la END: `nor-on` rămâne (altfel `.tag-teren` ar apărea brusc)', () => {
  const FADE_END = Number(/T_FADE0 = (\d+)/.exec(SOURCE)?.[1]) + Number(/T_FADE = (\d+)/.exec(SOURCE)?.[1]);
  assert.ok(FADE_END < END, `fade ${FADE_END} < END ${END}`);
  const p = setup({ raster: true });
  START(p);
  for (let i = 0; i < 14; i++) p.tick(1500);
  p.tick(FADE_END - 16); // ultimul cadru desenat, încă în fade
  const before = p.log.calls.length;
  assert.ok(before > 0);
  for (const ms of [FADE_END, FADE_END + 100, 4200, END - 16]) {
    const from = p.log.calls.length;
    p.tick(ms);
    assert.equal(p.log.calls.length, from, `la ${ms} ms: niciun apel de desen`);
    assert.equal(p.norOn(), true, `la ${ms} ms: \`nor-on\` rămâne`);
    assert.equal(p.pending(), 1, `la ${ms} ms: rAF rămâne, ca să oprească la END`);
  }
  for (const c of p.canvases()) assert.equal(Number(c.style.opacity), 0, 'canvasurile sunt transparente');
  p.tick(END);
  assert.equal(p.norOn(), false, '`stop()` la END');
  assert.equal(p.pending(), 0);
});

test('desen cu puncte reale: terenul și turnul își au clasele de culoare (fg-muted, accent, fg) din tokeni', () => {
  const p = setup({ raster: true });
  START(p);
  for (let i = 0; i < 14; i++) p.tick(1500);
  const from = p.log.draws.length;
  p.tick(2000);
  p.tick(2400);
  const styles = new Set(p.log.draws.slice(from).map((d) => d.style));
  for (const [name, value] of Object.entries(TOKENS)) assert.ok(styles.has(`${value.toLowerCase()}ff`), `${name} nu apare în desen`);
});

test('„Reia demonstrația” cu puncte reale: a doua rulare desenează din nou, cu culorile din tokeni, fără excepții', () => {
  const p = setup({ raster: true });
  START(p);
  for (let i = 0; i < 14; i++) p.tick(1500); // generarea pe bucăți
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
