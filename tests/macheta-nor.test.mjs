// Bucla „dronă” a scenei „Macheta” (src/scripts/macheta-nor.js, ADR-0021), rulată în node:vm cu obiecte false, după modelul
// tests/macheta-gate.test.mjs: fără browser și fără dependențe. Scriptul e modul ES: instrucțiunile `import` din el sunt
// înlocuite cu modulele reale (geometria, cronologia din src/lib/macheta-timeline.js, clădirea din macheta-tower.js), restul
// rulează neschimbat. Cronologia nu se repetă aici: se citește din modulul ei. Mărimea chunk-ului din dist și concordanța
// cu CSS-ul sunt în tests/nor-build.mjs (au nevoie de build); funcțiile pure ale camerei, în tests/macheta-timeline.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as geo from '../src/lib/macheta-geometry.js';
import * as tl from '../src/lib/macheta-timeline.js';
import * as tw from '../src/scripts/macheta-tower.js';
import * as pt from '../src/lib/macheta-paint.js';
import { SHEET_PATHS } from '../src/lib/macheta-terrain.js';

const { BUILDING_PAINT } = pt;

const SOURCE = readFileSync(new URL('../src/scripts/macheta-nor.js', import.meta.url), 'utf8');
const MODULES = { '../lib/macheta-geometry.js': geo, '../lib/macheta-paint.js': pt, '../lib/macheta-timeline.js': tl, './macheta-tower.js': tw };
const CODE = SOURCE.replace(/^import \{([^}]*)\} from '([^']*)';$/gm, (all, names, path) => {
  assert.ok(MODULES[path], `import necunoscut în script: ${path}`);
  return `const {${names}} = mods['${path}'];`;
});
assert.notEqual(CODE, SOURCE, 'importurile nu au fost găsite în sursă');
// sonda: la sfârșitul generării, testul primește tablourile punctelor (închise în IIFE)
const PROBED = CODE.replace('    NT = nt;\n', '    NT = nt;\n    mods.probe?.({ N: n6, NT: nt, WX, WY, WZ, T0, TF, GT, GR, CL });\n');
assert.notEqual(PROBED, CODE, 'sfârșitul generării nu a fost găsit în sursă');
const POINT_TOKENS = { '--color-accent': '#006D78', '--color-fg-muted': '#263746', '--color-fg': '#101820' };
// culorile clădirii (BUILDING_PAINT) vin tot din tokeni
const TOKENS = { ...Object.fromEntries(Object.values(BUILDING_PAINT).map(([, token]) => [`--color-${token}`, '#abcdef'])), ...POINT_TOKENS, '--nav-h': '56px' };

const { CAMERA, END, CYC0, CYC, DZ0, DISS, PTS_END, HOLD } = tl;
const norm = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;

const classList = (initial = []) => {
  const set = new Set(initial);
  return {
    add: (...n) => n.forEach((x) => set.add(x)),
    remove: (...n) => n.forEach((x) => set.delete(x)),
    contains: (n) => set.has(n),
  };
};

/** Un context 2D fals: orice metodă e un gol; `fillRect` se înregistrează ca { style, alpha } (punctele, raza și scanerul). */
let segment = 0; // crește la fiecare `globalAlpha = 1`: așa își încheie motorul desenul punctelor unui corp
const fakeContext = ({ image = (w, h) => new Uint8ClampedArray(w * h * 4), draws = null, strokes = null, stops = null, throwOnDraw = false, onClear = null } = {}) => {
  let path = []; // vârfurile căii curente (moveTo / lineTo), pentru `strokes`
  // `throwOnDraw`: true = aruncă din primul cadru; un număr N = aruncă după N cadre desenate (eroare în bucla vie)
  let clears = 0;
  return new Proxy({}, {
  get: (target, prop) => {
    if (prop in target) return target[prop];
    // un obiect { on }: aruncă doar cât `on` e adevărat (eroare pornită de test într-un punct ales)
    if (typeof throwOnDraw === 'object' && prop === 'clearRect') return () => { if (throwOnDraw.on) throw new Error('desen eșuat'); };
    if (throwOnDraw !== false && prop === 'clearRect') return () => { if (++clears > (throwOnDraw === true ? 0 : throwOnDraw)) throw new Error('desen eșuat'); };
    if (onClear && throwOnDraw === false && prop === 'clearRect') return onClear;
    if (prop === 'createRadialGradient') return () => ({ addColorStop(at, color) { stops?.push([at, color]); } });
    if (prop === 'createLinearGradient') return (...ends) => { assert.ok(ends.every(Number.isFinite), 'gradient cu capete finite'); return { addColorStop() {} }; };
    if (prop === 'beginPath') return () => { path = []; };
    if (prop === 'moveTo' || prop === 'lineTo') return (x, y) => { path.push([x, y]); };
    if (prop === 'stroke') return () => { strokes?.push([target.strokeStyle, target.lineWidth, path.slice()]); };
    if (prop === 'getImageData') return (x, y, w, h) => ({ data: image(w, h) });
    if (prop === 'fillRect') return (x, y, w, h) => { draws?.push({ style: target.fillStyle, alpha: target.globalAlpha, x, y, w, h, segment }); };
    return () => {};
  },
  set: (target, prop, value) => { if (prop === 'globalAlpha' && value === 1) segment++; target[prop] = value; return true; },
  });
};

/** Raster de ID-uri (R = id & 255, G = id >> 8, A = 255): fața foii 0 (id 60001) pe un dreptunghi mare, ca generarea să
 * găsească puncte de teren. Punctele clădirii nu depind de raster. */
const idRaster = (w, h) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 20; y < Math.min(h, 400); y++) {
    for (let x = 20; x < Math.min(w, 480); x++) data.set([60001 & 255, 60001 >> 8, 0, 255], 4 * (y * w + x));
  }
  return data;
};

/** Pagina falsă: scena, tabla, observatorii controlabili, rAF cu coadă și ceas, tokenii de culoare, scroll și vizibilitatea tabului. */
function setup({ motion = true, scene = true, path2d = true, sheets = true, tokens = TOKENS, playing = false, animations = [], desktop = false, raster = false, mqListen = true, throwOnDraw = false, heroRect = { top: 100, height: 900 }, stageRect = { top: 300, height: 450 }, probe = undefined } = {}) {
  const hero = heroRect ? { getBoundingClientRect: () => ({ ...heroRect, width: 1000 }) } : null;
  const log = { rafRequests: 0, cancelled: 0, appended: [], draws: [], strokes: [],stops: [], clears: 0 };
  const queue = new Map();
  let nextId = 1;
  let clock = 0;
  const sceneClasses = classList(playing ? ['is-playing'] : []);
  const mqListeners = [];
  const state = { mo: null, io: null };
  const handlers = { window: new Map(), document: new Map() };
  const stageClasses = classList();
  const sheetsEl = { style: { props: {}, setProperty(k, v) { this.props[k] = v; }, removeProperty(k) { delete this.props[k]; } } };
  const stage = {
    clientWidth: 1000,
    classList: stageClasses,
    appendChild: (c) => log.appended.push(c),
    getBoundingClientRect: () => ({ ...stageRect, width: 1000 }),
    querySelector: (s) => (s === '.sheets' && sheets ? sheetsEl : null),
  };
  const building = { getAnimations: () => animations };
  const sceneEl = {
    classList: sceneClasses,
    closest: (s) => (s === 'section' && hero ? hero : null),
    querySelector: (s) => ({ '.macheta-stage': stage, '[data-el="building"]': building })[s] ?? null,
    querySelectorAll: (s) => (s === '.sheet .face' ? SHEET_PATHS.map((d) => ({ getAttribute: () => d })) : []),
  };
  const on = (store) => (type, fn) => store.set(type, [...(store.get(type) ?? []), fn]);
  const doc = {
    hidden: false,
    documentElement: { classList: classList(motion ? ['motion-ok'] : []) },
    timeline: { get currentTime() { return 1000 + clock; } },
    addEventListener: on(handlers.document),
    querySelector: (s) => (s === '[data-scene="macheta"]' && scene ? sceneEl : null),
    createElement: () => {
      const c = { width: 0, height: 0, hidden: false, className: '', style: {}, setAttribute() {}, getContext: (type, options) => (options ? fakeContext({ image: raster ? idRaster : undefined }) : fakeContext({ draws: log.draws, strokes: log.strokes, stops: log.stops, throwOnDraw,onClear: () => { log.clears++; } })) };
      return c;
    },
  };
  const win = {
    scrollY: 0,
    matchMedia: () => ({ matches: desktop, ...(mqListen ? { addEventListener: (type, fn) => type === 'change' && mqListeners.push(fn) } : {}) }),
    getComputedStyle: () => ({ getPropertyValue: (p) => tokens[p] ?? '' }),
    devicePixelRatio: 1,
    addEventListener: on(handlers.window),
    MutationObserver: class { constructor(cb) { state.mo = cb; } observe() {} },
    IntersectionObserver: class { constructor(cb) { state.io = cb; } observe() {} },
    ResizeObserver: class { constructor(cb) { state.ro = cb; } observe(el) { state.roTarget = el; } },
    requestAnimationFrame: (fn) => { log.rafRequests++; queue.set(nextId, fn); return nextId++; },
    cancelAnimationFrame: (id) => { log.cancelled++; queue.delete(id); },
  };
  if (path2d) win.Path2D = class {};
  vm.runInNewContext(PROBED, { window: win, document: doc, mods: { ...MODULES, probe }, performance: { now: () => 0 } });
  const p = {
    log,
    win,
    doc,
    canvas: () => log.appended[0],
    pending: () => queue.size,
    norOn: () => stageClasses.contains('nor-on'),
    liveOn: () => stageClasses.contains('live-on'),
    orbProp: () => sheetsEl.style.props['--orb'],
    /** Unghiul `--orb` în grade (față de THETA_DEG), în (−180, 180]. */
    orbDeg: () => norm(parseFloat(sheetsEl.style.props['--orb'])),
    setClass: (name, on2) => { sceneClasses[on2 ? 'add' : 'remove'](name); state.mo?.(); },
    intersect: (isIntersecting, width = 1000) => state.io?.([{ isIntersecting, boundingClientRect: { width } }]),
    hasObservers: () => Boolean(state.mo),
    mqChange: () => mqListeners.forEach((fn) => fn()),
    /** ResizeObserver pe scenă: scena și-a schimbat mărimea fără `resize` pe fereastră. */
    stageResized: () => { assert.equal(state.roTarget, stage, 'observă scena'); state.ro([]); },
    setStageWidth: (width) => { stage.clientWidth = width; },
    fire: (target, type) => (handlers[target].get(type) ?? []).forEach((fn) => fn({})),
    hide: (hidden) => { doc.hidden = hidden; p.fire('document', 'visibilitychange'); },
    /** Un cadru la `ms` de la pornire (ceasul scenei: document.timeline.currentTime = 1000). */
    tick: (ms) => { clock = ms; for (const [id, fn] of [...queue]) { queue.delete(id); fn(1000 + ms); } },
    /** Cadre de 16 ms până la `until` ms (lt = ms); `each(ms)` după fiecare cadru; întoarce numărul de cadre. */
    run: (until, each) => { let n = 0; for (let ms = clock + 16; ms <= until && queue.size; ms += 16) { p.tick(ms); each?.(ms); n++; } return n; },
    now: () => clock,
  };
  return p;
}

const START = (p) => { p.intersect(true); p.setClass('is-playing', true); };
const TOK = new Set(Object.values(POINT_TOKENS).map((v) => `${v.toLowerCase()}ff`));

test('fără `motion-ok` (reduced-motion), scenă, foi, Path2D sau addEventListener pe matchMedia nu face nimic: niciun observator, niciun canvas, niciun rAF', () => {
  for (const options of [{ motion: false }, { scene: false }, { path2d: false }, { sheets: false }, { mqListen: false }]) {
    const p = setup(options);
    assert.equal(p.hasObservers(), false, JSON.stringify(options));
    START(p);
    assert.equal(p.log.appended.length, 0, JSON.stringify(options));
    assert.equal(p.log.rafRequests, 0, JSON.stringify(options));
    assert.equal(p.norOn(), false);
    assert.equal(p.orbProp(), undefined, 'fără --orb (reduced-motion: fără orbită)');
  }
});

test('pornește doar la `is-playing`: un canvas ascuns până la primul cadru desenat; `nor-on` doar în ciclul 1; `live-on` la primul cadru', () => {
  const p = setup();
  p.intersect(true);
  p.setClass('is-done', true);
  p.setClass('altceva', true);
  assert.equal(p.log.appended.length, 0);
  assert.equal(p.log.rafRequests, 0);
  p.setClass('is-playing', true);
  assert.equal(p.log.appended.length, 1, 'un singur canvas');
  assert.equal(p.canvas().className, 'nor');
  assert.equal(p.canvas().hidden, true, 'ascuns până la primul cadru');
  assert.equal(p.norOn(), true);
  assert.equal(p.liveOn(), false, 'SVG-ul rămâne vizibil până la primul cadru de pe canvas');
  assert.equal(p.pending(), 1);
  p.tick(16);
  assert.equal(p.canvas().hidden, false);
  assert.equal(p.liveOn(), true, 'canvasul preia clădirea');
  assert.ok(p.canvas().width > 0);
});

test('bucla: trece de END și de două cicluri complete, fără să se oprească; `nor-on` pleacă la END, `live-on` rămâne; unghiul nu face salt (≤ 0,1°)', () => {
  const p = setup();
  START(p);
  let prev = null;
  let worst = 0;
  let norOffAt = null;
  const frames = p.run(CYC0 + CYC + 600, () => {
    const a = p.orbDeg();
    if (prev !== null) worst = Math.max(worst, Math.abs(norm(a - prev)));
    prev = a;
    if (norOffAt === null && !p.norOn()) norOffAt = p.now();
    assert.equal(p.liveOn(), true);
  });
  assert.equal(p.pending(), 1, 'încă rulează după două cicluri');
  assert.ok(frames > (CYC0 + CYC) / 16 - 2, `${frames} cadre`);
  assert.equal(norOffAt, END, '`nor-on` iese la END');
  assert.ok(worst <= 0.1, `salt maxim de unghi între cadre: ${worst}°`);
  assert.ok(worst >= 0.05, 'camera chiar se mișcă (4°/s × 16 ms = 0,064°)');
  assert.equal(p.canvas().hidden, false);
});

test('ciclul 1 pe ceasul CSS, apoi ceasul buclei: unghiul de hero (0°) la heroAt, derivă de 4°/s', () => {
  const p = setup();
  START(p);
  p.run(CAMERA.heroAt);
  assert.ok(Math.abs(p.orbDeg()) <= 0.07, `la heroAt (± un cadru de 16 ms = 0,064°): ${p.orbDeg()}°`);
  p.run(CAMERA.heroAt + 1000);
  assert.ok(Math.abs(p.orbDeg() - tl.driftDeg(p.now())) <= 0.02, `după 1 s: ${p.orbDeg()}° (așteptat ${tl.driftDeg(p.now())}°, ≈ 4°)`);
});

test('punctele: nașterea, dizolvarea și renașterea desenează; starea finală (3 s) nu desenează niciun punct; culorile sunt tokeni; umpleri pe cadru limitate de formula din cod', () => {
  const p = setup({ raster: true });
  START(p);
  const NA = Number(/var NA = (\d+)/.exec(SOURCE)?.[1]);
  const CLC = /var CLC = \[([^\]]*)\]/.exec(SOURCE)?.[1].split(',').map(Number);
  assert.ok(NA > 1 && CLC?.length, 'NA și CLC găsite în sursă');
  // Punctele sunt sortate pe cheie (culoare × opacitate) și desenate într-o singură trecere: cel mult o rulare pe cheie, deci
  // (culori × (NA − 1)) schimbări de stil pe cadru; raza adaugă cel mult 2 fillRect (țintă, corp scaner), cu stiluri proprii.
  // „Culori” = numărul real de umpleri din `fills` (init() din sursă: ['fg-muted', 'accent', 'fg'] = 3), nu CLC (index → culoare).
  // Punctele se desenează imediat după corpul lor (ocluzie corectă), deci limita asta e pe corp. Pe cadru, plafonul total
  // stă puțin peste maximul măsurat (431 la dizolvare; 408 la naștere, 406 la renaștere).
  const NFILLS = (/var cols = \[([^\]]*)\]\.map\(tok\)/.exec(SOURCE)?.[1].split(',').length) ?? 0;
  assert.equal(NFILLS, 3, 'trei umpleri în `fills`');
  assert.ok(CLC.every((i) => i >= 0 && i < NFILLS), 'CLC indexează doar umpleri existente');
  const BODY_RUNS = NFILLS * (NA - 1);
  const MAX_RUNS = 480;
  const win = (from, to) => {
    const out = { frames: [], worst: 0, body: 0 };
    p.run(to, (ms) => {
      if (ms < from) return;
      const draws = p.log.draws.splice(0);
      out.frames.push([ms, draws.length]);
      let runs = 0, last = '', own = 0, seg = -1;
      for (const d of draws) {
        const k = `${d.style}|${d.alpha}`;
        if (d.segment !== seg) { seg = d.segment; own = 0; }
        if (k !== last) { runs++; own++; last = k; }
        out.body = Math.max(out.body, own);
      }
      out.worst = Math.max(out.worst, runs);
      for (const d of draws) assert.ok(TOK.has(d.style), `culoare din afara tokenilor: ${d.style}`);
    });
    return out;
  };
  p.run(300, () => p.log.draws.splice(0)); // generarea pe bucăți (o bucată pe cadru)
  const birth = win(300, PTS_END);
  assert.ok(birth.frames.some(([, n]) => n > 100), 'nașterea desenează sute de puncte');
  assert.ok(birth.worst <= MAX_RUNS, `nașterea: ${birth.worst} rulări de stil pe cadru (cel mult ${MAX_RUNS})`);
  assert.ok(birth.body <= BODY_RUNS, `nașterea: ${birth.body} rulări pe un corp (cel mult ${BODY_RUNS})`);
  const hold = win(PTS_END + 32, DZ0 - 32);
  assert.ok(hold.frames.length > HOLD / 16 - 6);
  assert.deepEqual(hold.frames.filter(([, n]) => n > 0), [], 'starea finală: niciun punct desenat');
  const diss = win(DZ0, DZ0 + DISS);
  assert.ok(diss.frames.some(([, n]) => n > 0), 'dizolvarea desenează puncte');
  assert.ok(diss.worst <= MAX_RUNS, `dizolvarea: ${diss.worst} rulări (cel mult ${MAX_RUNS})`);
  assert.ok(diss.body <= BODY_RUNS, `dizolvarea: ${diss.body} rulări pe un corp (cel mult ${BODY_RUNS})`);
  const reborn = win(CYC0 + 16, CYC0 + 2000);
  assert.ok(reborn.frames.some(([, n]) => n > 0), 'renașterea (ciclul 2) desenează puncte');
  assert.ok(reborn.worst <= MAX_RUNS, `renașterea: ${reborn.worst} rulări (cel mult ${MAX_RUNS})`);
  assert.ok(reborn.body <= BODY_RUNS, `renașterea: ${reborn.body} rulări pe un corp (cel mult ${BODY_RUNS})`);
  assert.equal(p.pending(), 1);
});

test('trepiedul scanerului se stinge lin cât cresc pereții, iar raza nu mai există după T_BEAM1', () => {
  const p = setup();
  START(p);
  const from = tl.T_BEAM1 - tl.BEAM_D;
  const alphas = [];
  p.run(tl.T_BEAM1 + 300, (ms) => {
    // capul trepiedului: singurul dreptunghi de 6 × 5 unități de bază (1,05 px)
    const head = p.log.draws.splice(0).find((r) => Math.abs(r.w - 6.3) < 1e-9 && Math.abs(r.h - 5.25) < 1e-9);
    alphas.push([ms, head?.alpha ?? 0]);
  });
  const at = (lo, hi) => alphas.filter(([ms]) => ms > lo && ms <= hi).map(([, a]) => a);
  assert.ok(at(from - 100, from).every((a) => a === 1), 'plin înainte');
  const middle = at(from + 60, tl.T_BEAM1 - 60);
  assert.ok(middle.length > 5 && middle.every((a, i) => a > 0 && a < 1 && (i === 0 || a < middle[i - 1])), 'scade lin');
  assert.ok(at(tl.T_BEAM1, tl.T_BEAM1 + 300).every((a) => a === 0), 'stins');
});

test('scenă mică în buclă: lățimea scenei (sub SMALL_SCENE) ajunge la desenul clădirii — contur de minimum 1 px, fără hașură', () => {
  const lastFrame = (width) => {
    const p = setup();
    p.setStageWidth(width);
    // lățimea o dă și observatorul de intersecție (are prioritate față de `clientWidth`)
    p.intersect(true, width);
    p.setClass('is-playing', true);
    p.run(END + 200);
    p.log.strokes.length = 0;
    p.tick(p.now() + 16);
    // scriptul dă culorile ca hex cu 8 cifre
    const of = (token) => p.log.strokes.filter(([c]) => c === `${POINT_TOKENS[token].toLowerCase()}ff`).map(([, w]) => w);
    return { outline: of('--color-fg'), hatch: of('--color-accent') };
  };
  // culorile clădirii sunt tokeni: conturul e `fg`, hașura acoperișului `accent`
  const small = lastFrame(tw.SMALL_SCENE - 1);
  assert.ok(small.outline.length > 20 && small.outline.every((w) => w >= 1), 'contur de minimum 1 px');
  assert.equal(small.hatch.length, 0, 'fără hașură');
  const full = lastFrame(tw.SMALL_SCENE);
  assert.ok(full.outline.some((w) => w < 1), 'de la prag în sus conturul urmează scara');
  assert.ok(full.hatch.length > 0, 'de la prag în sus hașura există');
});

// Doar liniile trasate: conurile laterale ale turei pot trece de margine, dar gradientul le face acolo transparente.
test('raza scanerului se termină la marginea canvasului, estompată: nicio linie nu iese din el', () => {
  const p = setup();
  START(p);
  let worst = 0;
  p.run(tl.T_SCAN0 + tl.T_SCAN, () => {
    const { width, height } = p.canvas();
    for (const [x, y] of p.log.strokes.splice(0).flatMap(([, , path]) => path)) worst = Math.max(worst, -x, -y, x - width, y - height);
  });
  assert.ok(worst <= 1, `o linie iese cu ${worst.toFixed(1)} px din canvas`);
  assert.ok(p.log.stops.some(([at, color]) => at === 1 && color.endsWith('00')), 'capătul e transparent');
});

test('scena în afara ecranului: 0 rAF; la întoarcere continuă; `live-on` rămâne (clădirea nu revine la SVG)', () => {
  const p = setup();
  p.intersect(false);
  p.setClass('is-playing', true);
  assert.equal(p.log.rafRequests, 0, 'tabla ascunsă: niciun rAF');
  p.intersect(true);
  assert.equal(p.pending(), 1);
  p.run(END + 400);
  p.intersect(false);
  assert.equal(p.pending(), 0, 'cadrul în zbor se anulează');
  const requested = p.log.rafRequests;
  for (let ms = 5400; ms < 7400; ms += 16) p.tick(ms);
  assert.equal(p.log.rafRequests, requested, '2 s în afara ecranului: 0 rAF');
  assert.equal(p.liveOn(), true);
  p.intersect(true);
  p.intersect(true);
  assert.equal(p.pending(), 1, 'un singur cadru în coadă');
});

test('tab ascuns (visibilitychange): 0 rAF, ceasul buclei stă; la întoarcere camera continuă fără salt', () => {
  const p = setup();
  START(p);
  p.run(END + 800);
  const before = p.orbDeg();
  p.hide(true);
  assert.equal(p.pending(), 0);
  const requested = p.log.rafRequests;
  for (let ms = 5600; ms < 7600; ms += 16) p.tick(ms);
  assert.equal(p.log.rafRequests, requested, '2 s cu tabul ascuns: 0 rAF');
  p.hide(false);
  assert.equal(p.pending(), 1);
  p.tick(70_000); // timpul de pe perete a trecut, ceasul buclei nu
  const after = p.orbDeg();
  assert.ok(Math.abs(norm(after - before)) <= (CAMERA.drift * 50) / 1000 + 0.02, `salt la întoarcere: ${norm(after - before)}°`);
  // tabul ascuns de la început: nicio cerere
  const q = setup();
  q.doc.hidden = true;
  START(q);
  assert.equal(q.log.rafRequests, 0);
});

// Ciclul 1 urmărește ceasul CSS (timpul de perete); după o absență lungă în primele secunde ceasul buclei se oprește la END,
// nu sare peste cicluri, iar camera nu sare cu 4°/s × timpul lipsă.
for (const [nume, leave, back] of [
  ['scena iese din ecran', (p) => p.intersect(false), (p) => p.intersect(true)],
  ['tab ascuns', (p) => p.hide(true), (p) => p.hide(false)],
]) {
  test(`ciclul 1, absență lungă (${nume}, 60 s la ~2 s): ceasul buclei se oprește la END, fără cicluri sărite și fără salt de cameră`, () => {
    const p = setup();
    START(p);
    p.run(2000);
    leave(p);
    assert.equal(p.pending(), 0);
    p.tick(60_000); // timpul de pe perete trece, nimic nu se desenează
    back(p);
    assert.equal(p.pending(), 1);
    p.tick(60_016);
    const first = p.orbDeg();
    assert.ok(Math.abs(norm(first - tl.cameraDeg(END, 0))) <= 0.1, `primul cadru: ${first}° (așteptat ${norm(tl.cameraDeg(END, 0))}°)`);
    assert.deepEqual(tl.phase(END), [0, END], 'END încă în ciclul 1');
    // apoi ceasul buclei avansează cadru cu cadru (≤ 50 ms), nu cu timpul de perete
    let t = 60_016;
    for (let i = 1; i <= 10; i++) {
      t += 16;
      p.tick(t);
      const want = tl.cameraDeg(END + i * 16, 0);
      assert.ok(Math.abs(norm(p.orbDeg() - want)) <= 0.1, `cadrul ${i}: ${p.orbDeg()}° (așteptat ${norm(want)}°)`);
    }
  });
}

test('R = min(ieșirea hero-ului, ieșirea scenei), minim 240 px sub 60rem și 400 de la 60rem; ieșirea = sus + înălțime − --nav-h (hero 100 + 900 − 56 = 944; scenă 300 + 450 − 56 = 694)', () => {
  const half = (opts, y) => {
    const p = setup(opts);
    START(p);
    p.run(CAMERA.heroAt);
    p.win.scrollY = y;
    p.run(CAMERA.heroAt + 3000);
    return norm(p.orbDeg() - tl.driftDeg(p.now()));
  };
  // scena iese înaintea hero-ului (694 < 944): R = 694, ca rotirea să se termine cât scena încă se vede (mobil)
  assert.ok(Math.abs(half({}, 694 / 2) - CAMERA.orbit / 2) <= 0.05, 'jumătatea lui R = jumătate din orbită');
  assert.ok(Math.abs(half({}, 694) - CAMERA.orbit) <= 0.05, 'la R (ieșirea scenei) orbita e completă');
  // hero-ul iese înaintea scenei (444 < 694): R = 444
  assert.ok(Math.abs(half({ heroRect: { top: 0, height: 500 } }, 222) - CAMERA.orbit / 2) <= 0.05, 'hero mai scurt: R din hero');
  assert.ok(Math.abs(half({ heroRect: { top: 0, height: 1400 } }, 347) - CAMERA.orbit / 2) <= 0.05, 'hero mai lung: R tot din scenă');
  // sub 60rem minimul e 240: scena de sus iese la 144 → R = 240; de la 60rem e 400
  assert.ok(Math.abs(half({ stageRect: { top: 0, height: 200 } }, 120) - CAMERA.orbit / 2) <= 0.05, 'sub 60rem: minim 240 px');
  assert.ok(Math.abs(half({ stageRect: { top: 0, height: 200 }, desktop: true }, 200) - CAMERA.orbit / 2) <= 0.05, 'de la 60rem: minim 400 px');
  // fără secțiune: hero = scena → R = 694
  assert.ok(Math.abs(half({ heroRect: null }, 347) - CAMERA.orbit / 2) <= 0.05, 'fără secțiune: din scenă');
});

test('scena își schimbă mărimea (ResizeObserver): R se remăsoară fără `resize` pe fereastră', () => {
  const rect = { top: 300, height: 450 }; // R = 694
  const p = setup({ stageRect: rect });
  START(p);
  p.run(CAMERA.heroAt);
  Object.assign(rect, { top: 0, height: 200 }); // ieșire 144 → R = minimul de 240
  p.stageResized();
  p.win.scrollY = 120;
  p.run(CAMERA.heroAt + 3000);
  assert.ok(Math.abs(norm(p.orbDeg() - tl.driftDeg(p.now())) - CAMERA.orbit / 2) <= 0.05, 'jumătate din noul R = jumătate din orbită');
});

test('o lățime nouă a scenei golește canvasul: se redesenează imediat, fără rAF; aceeași lățime sau scenă invizibilă: nu', () => {
  const p = setup();
  START(p);
  p.run(CAMERA.heroAt);
  // fiecare cadru desenat începe cu o golire a canvasului, deci golirile numără cadrele
  const drawnBy = (fn) => { const before = p.log.clears; fn(); return p.log.clears - before; };
  assert.equal(drawnBy(() => p.stageResized()), 0, 'aceeași lățime');
  const requests = p.log.rafRequests;
  p.setStageWidth(800);
  assert.equal(drawnBy(() => p.stageResized()), 1, 'redesenat în același apel');
  assert.equal(p.canvas().width, 800);
  assert.equal(p.log.rafRequests, requests, 'fără rAF în plus');
  p.intersect(false, 800);
  p.setStageWidth(600);
  assert.equal(drawnBy(() => p.stageResized()), 0, 'scenă invizibilă');
  assert.equal(p.canvas().width, 600);
});

test('o lățime nouă cu tabul ascuns: canvasul se redimensionează, dar nu se desenează', () => {
  const p = setup();
  START(p);
  p.run(CAMERA.heroAt);
  p.hide(true);
  const before = p.log.clears;
  p.setStageWidth(800);
  p.stageResized();
  assert.equal(p.canvas().width, 800);
  assert.equal(p.log.clears, before, 'niciun desen în tab ascuns');
});

test('o lățime nouă după die(): canvasul eliberat rămâne eliberat, niciun rAF nou', () => {
  const fail = { on: false };
  const p = setup({ raster: true, throwOnDraw: fail });
  START(p);
  p.run(16 * 30);
  fail.on = true;
  p.run(16 * 60);
  assert.equal(p.canvas().width, 0, 'bucla a murit');
  const requests = p.log.rafRequests;
  p.setStageWidth(800);
  p.stageResized();
  assert.equal(p.canvas().width, 0);
  assert.equal(p.log.rafRequests, requests);
});

test('o eroare la desenul din remeasure() oprește bucla: `live-on` dispare și canvasul se eliberează', () => {
  const fail = { on: false };
  const p = setup({ raster: true, throwOnDraw: fail });
  START(p);
  p.run(16 * 30);
  assert.equal(p.liveOn(), true);
  fail.on = true;
  p.setStageWidth(800);
  assert.doesNotThrow(() => p.stageResized());
  assert.equal(p.liveOn(), false);
  assert.equal(p.canvas().width, 0);
  assert.equal(p.pending(), 0);
});

test('scroll: orbita se adaugă (până la CAMERA.orbit), e reversibilă și nu e atinsă de ceasul buclei', () => {
  const p = setup();
  START(p);
  p.run(CAMERA.heroAt); // unghiul de derivă = 0
  const base = p.orbDeg();
  assert.ok(Math.abs(base) < 0.07);
  p.win.scrollY = 1e6; // dincolo de R: clamp
  p.fire('window', 'scroll');
  p.run(CAMERA.heroAt + 3000);
  const drift = tl.driftDeg(p.now());
  assert.ok(Math.abs(norm(p.orbDeg() - drift) - CAMERA.orbit) <= 0.05, `orbita la scroll maxim: ${norm(p.orbDeg() - drift)}°`);
  p.win.scrollY = 0;
  p.run(CAMERA.heroAt + 6000);
  assert.ok(Math.abs(norm(p.orbDeg() - tl.driftDeg(p.now()))) <= 0.05, 'înapoi la 0 când scroll-ul revine');
});

test('o excepție la generare sau desen oprește bucla definitiv: `nor-on` și `live-on` dispar, canvasul se eliberează, `--orb` se scoate, niciun rAF nou', () => {
  const p = setup({ raster: true, throwOnDraw: true });
  START(p);
  assert.equal(p.norOn(), true);
  p.run(400);
  assert.equal(p.pending(), 0, 'niciun rAF rămas');
  assert.equal(p.norOn(), false);
  assert.equal(p.liveOn(), false, 'SVG-ul revine: macheta e completă și statică');
  assert.equal(p.orbProp(), undefined);
  assert.equal(p.canvas().width, 0);
  assert.equal(p.canvas().hidden, true);
  const requested = p.log.rafRequests;
  p.setClass('is-playing', false);
  p.setClass('is-playing', true);
  p.intersect(true);
  p.hide(false);
  assert.equal(p.log.rafRequests, requested, 'nu repornește după eroare');
});

test('culori ilizibile în tokeni: bucla nu rulează (nici canvas, nici rAF, nici `nor-on`); culori citibile: rulează', () => {
  for (const bad of ['', 'oklch(0.5 0.1 200)', 'red', '#12', '#ggg', '#12345', 'rgb(300, 0, 0)', 'rgb(1, 2)', 'rgb(10% 20% 30%)', 'color-mix(in srgb, red, blue)']) {
    for (const token of ['--color-fg-muted', '--color-glass-2']) {
      const p = setup({ tokens: { ...TOKENS, [token]: bad } });
      START(p);
      assert.equal(p.log.appended.length, 0, `${token} „${bad}”: niciun canvas`);
      assert.equal(p.log.rafRequests, 0, `${token} „${bad}”: niciun rAF`);
      assert.equal(p.norOn(), false);
      p.setClass('is-playing', false);
      p.setClass('is-playing', true);
      assert.equal(p.log.rafRequests, 0, `„${bad}”: nici la o a doua încercare`);
    }
  }
  for (const ok of ['#abc', '#abcd', '#AABBCC', '#aabbccdd', 'rgb(1, 2, 3)', 'rgba(1,2,3,0.5)', 'rgb(1 2 3 / 50%)', 'rgb(0.5 2.5 255)']) {
    const p = setup({ tokens: { ...TOKENS, '--color-accent': ok } });
    START(p);
    assert.equal(p.log.appended.length, 1, `„${ok}”: rulează`);
    assert.equal(p.pending(), 1);
  }
});

test('pornire târzie (scriptul ajunge după `is-playing`): din cadrul 0 al animației, nașterea completă (`nor-on`); altfel bucla preia din starea finală, la unghiul de hero, fără `nor-on`', () => {
  const fresh = {
    'pending: true': { pending: true, currentTime: 0 },
    'currentTime: 0': { currentTime: 0 },
    'pending, fără ceas': { startTime: null, currentTime: null },
  };
  for (const [name, animation] of Object.entries(fresh)) {
    const p = setup({ playing: true, animations: [animation] });
    p.intersect(true);
    assert.equal(p.log.appended.length, 1, `${name}: pornește`);
    assert.equal(p.norOn(), true, `${name}: \`nor-on\` din primul cadru`);
  }
  for (const currentTime of [16, 200, 900, 1500, 4000, 4800]) {
    const p = setup({ playing: true, animations: [{ currentTime }] });
    p.intersect(true);
    assert.equal(p.log.appended.length, 1, `currentTime ${currentTime}: bucla preia`);
    assert.equal(p.norOn(), false, `currentTime ${currentTime}: fără \`nor-on\` (foile sunt deja pline din CSS)`);
    p.tick(16);
    assert.ok(Math.abs(p.orbDeg()) <= 0.1, `currentTime ${currentTime}: pornește la unghiul de hero (${p.orbDeg()}°)`);
  }
  const none = setup({ playing: true, animations: [] });
  none.intersect(true);
  assert.equal(none.norOn(), false, 'fără animație cunoscută: nu ghicește nașterea completă');
});

test('`is-done` nu oprește bucla (oprirea vine doar de la IntersectionObserver și visibilitychange); schimbarea pragului de 960 px redimensionează, nu oprește', () => {
  const p = setup();
  START(p);
  p.run(END);
  p.setClass('is-playing', false);
  p.setClass('is-done', true);
  assert.equal(p.pending(), 1, 'bucla merge mai departe după `is-done`');
  p.mqChange();
  assert.equal(p.pending(), 1);
  assert.ok(p.canvas().width > 0 && !p.canvas().hidden);
  p.run(END + 1000);
  assert.equal(p.pending(), 1);
});

// QA ciclul 2 (mutația „die() nu mai scoate live-on” scăpa): eroarea apare DUPĂ ce canvasul a preluat clădirea (`live-on` pus),
// nu la primul cadru, deci SVG-ul trebuie să revină, altfel macheta rămâne fără clădire.
test('o eroare în bucla vie (după `live-on`) oprește bucla: `live-on` dispare, SVG-ul revine, canvasul se eliberează, niciun rAF nou', () => {
  const p = setup({ raster: true, throwOnDraw: 40 });
  START(p);
  p.run(16 * 30);
  assert.equal(p.liveOn(), true, 'canvasul a preluat clădirea înainte de eroare');
  assert.equal(p.pending(), 1, 'încă rulează');
  p.run(16 * 60);
  assert.equal(p.pending(), 0, 'niciun rAF rămas după eroare');
  assert.equal(p.liveOn(), false, 'SVG-ul revine: macheta e completă și statică');
  assert.equal(p.norOn(), false);
  assert.equal(p.orbProp(), undefined);
  assert.equal(p.canvas().width, 0);
  assert.equal(p.canvas().hidden, true);
  const requested = p.log.rafRequests;
  p.intersect(false);
  p.intersect(true);
  p.hide(true);
  p.hide(false);
  assert.equal(p.log.rafRequests, requested, 'bucla moartă nu pornește la IO sau la vizibilitate');
});

// QA ciclul 2 (mutația „scoți plafonul de 50 ms” scăpa): după END, un cadru venit după o pauză lungă (rAF întârziat, nu scena
// ascunsă) avansează ceasul buclei cu cel mult 50 ms, deci camera cu cel mult 4°/s × 50 ms = 0,2°.
test('după END, un cadru întârziat avansează ceasul buclei cu cel mult 50 ms: camera nu sare', () => {
  const p = setup();
  START(p);
  p.run(END + 400);
  const before = p.orbDeg();
  p.tick(p.now() + 5000);
  const step = Math.abs(norm(p.orbDeg() - before));
  assert.ok(step <= CAMERA.drift * 0.05 + 0.02, `pas de cameră după un cadru de 5 s: ${step}° (plafon 50 ms = ${CAMERA.drift * 0.05}°)`);
  assert.ok(step > 0.1, `ceasul chiar avansează (≈ ${CAMERA.drift * 0.05}°): ${step}°`);
});

test('nu cere nimic înainte de `is-playing`: nici la încărcare, nici la schimbarea de vizibilitate', () => {
  const p = setup();
  p.intersect(true);
  p.intersect(false);
  p.intersect(true);
  p.hide(true);
  p.hide(false);
  assert.equal(p.log.rafRequests, 0);
  assert.equal(p.log.appended.length, 0);
});

test('fiecare punct al clădirii aterizează înaintea suprafeței din locul lui, pe toate fețele, și din spate', () => {
  const solids = geo.building();
  const faces = solids.flatMap((s) => pt.facesOf(s.young ?? s));
  const { v } = geo.camera(0);
  for (const desktop of [false, true]) {
    let pts = null;
    const p = setup({ desktop, probe: (x) => { pts = x; } });
    START(p);
    p.run(1000);
    assert.ok(pts, 'generarea s-a încheiat');
    let next = pts.NT;
    let back = 0;
    let ranges = 0;
    solids.forEach((s, k) => {
      for (const [n, from, to] of pts.GR[k]) {
        ranges++;
        assert.equal(from, next, `${s.tag}: puncte în afara fețelor`);
        next = to;
        if (n[0] * v[0] + n[1] * v[1] + n[2] * v[2] < 0) back += to - from;
        for (let i = from; i < to; i++) {
          // T-ul locului se recalculează din poziția punctului, nu se ia din motor
          const tg = geo.growAt(s, [pts.WX[i], pts.WY[i], pts.WZ[i]]);
          assert.ok(pts.T0[i] + tl.FALL <= tl.growTime(tg), `${s.tag}, punctul ${i}: aterizează după suprafață`);
          assert.ok(Math.abs(pts.GT[i] - tg) < 1e-5, `${s.tag}, punctul ${i}: alt moment la dizolvare`);
          // punctul stă aprins până când suprafața din locul lui e plină
          assert.ok(Math.abs(pts.TF[i] - tl.growTime(tg + geo.BAND)) < 0.5, `${s.tag}, punctul ${i}: se stinge la ${pts.TF[i]}`);
        }
      }
    });
    assert.equal(ranges, faces.length, 'toate fețele');
    assert.equal(next, pts.N, 'toate punctele clădirii au fost verificate');
    assert.ok(back > 1000, `puncte pe fețele din spate: ${back}`);
  }
});

test('naștere: un punct aterizat rămâne aprins la opacitatea lui întreagă până când suprafața din locul lui e plină', () => {
  let pts = null;
  const p = setup({ probe: (x) => { pts = x; } });
  START(p);
  const solids = geo.building();
  const CLA = /CLA = \[([^\]]*)\]/.exec(SOURCE)?.[1].split(',').map(Number);
  const landed = Math.max(tl.ECHO + tl.SETTLE, tl.FALL + tl.FRESH);
  let checked = 0;
  for (const until of [1500, 2400, 3200]) {
    p.run(until);
    p.log.draws.length = 0;
    p.tick(p.now() + 16);
    const tt = p.now();
    const kp = p.canvas().width / 1000;
    const cam = geo.camera(tl.cameraDeg(tt, 0));
    const at = new Map();
    for (const d of p.log.draws) {
      const key = `${Math.floor(d.x + d.w / 2)} ${Math.floor(d.y + d.h / 2)}`;
      at.set(key, [...(at.get(key) ?? []), d]);
    }
    solids.forEach((s, k) => {
      for (const [n, from, to] of pts.GR[k]) {
        if (n[0] * cam.v[0] + n[1] * cam.v[1] + n[2] * cam.v[2] <= 1e-6) continue;
        for (let i = from; i < to; i++) {
          if (tt < pts.T0[i] + landed || tt >= pts.TF[i]) continue;
          const [x, y] = geo.project(cam, [pts.WX[i], pts.WY[i], pts.WZ[i]]).map((v) => v * kp);
          const alpha = Math.round(CLA[pts.CL[i]] * 16) / 16;
          const found = [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => (at.get(`${Math.floor(x) + dx} ${Math.floor(y) + dy}`) ?? [])
            .some((d) => Math.abs(d.x + d.w / 2 - x) < 0.01 && Math.abs(d.y + d.h / 2 - y) < 0.01 && Math.abs(d.alpha - alpha) < 1e-9)));
          assert.ok(found, `${s.tag}, punctul ${i}, ${tt} ms: nu are opacitatea ${alpha}`);
          checked++;
        }
      }
    });
  }
  assert.ok(checked > 300, `${checked} puncte`);
});

test('dizolvare: fiecare punct apare cât suprafața din locul lui se stinge și doar pe partea văzută, și dinăuntru', () => {
  let pts = null;
  const p = setup({ probe: (x) => { pts = x; } });
  START(p);
  const solids = geo.building();
  const acc = `${POINT_TOKENS['--color-accent'].toLowerCase()}ff`;
  const seen = { inside: 0, hidden: 0, early: 0, lit: 0 };
  for (const u0 of [500, 800, 1100]) {
    p.run(DZ0 + u0);
    p.log.draws.length = 0;
    p.tick(p.now() + 16);
    const u = p.now() - DZ0;
    const kp = p.canvas().width / 1000;
    const cam = geo.camera(tl.cameraDeg(p.now(), 0));
    const at = new Map();
    for (const d of p.log.draws) {
      const key = `${Math.floor(d.x + d.w / 2)} ${Math.floor(d.y + d.h / 2)}`;
      at.set(key, [...(at.get(key) ?? []), d]);
    }
    /** Pătratele desenate cu centrul în (x, y); toleranța acoperă rotunjirea Float32 din motor. */
    const around = (x, y) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => at.get(`${Math.floor(x) + i} ${Math.floor(y) + j}`) ?? []))
      .filter((d) => Math.abs(d.x + d.w / 2 - x) < 0.01 && Math.abs(d.y + d.h / 2 - y) < 0.01);
    solids.forEach((s, k) => {
      for (const [n, from, to] of pts.GR[k]) {
        const facing = n[0] * cam.v[0] + n[1] * cam.v[1] + n[2] * cam.v[2];
        // pereții din spate se văd dinăuntru cât clădirea e deschisă
        const visible = facing > 1e-6 || (s.mat === 'glass' && facing < -1e-6);
        for (let i = from; i < to; i++) {
          const gone = tl.backTime(pts.GT[i]);
          const starts = tl.backTime(pts.GT[i] + geo.BAND);
          if (u >= gone) continue; // de aici punctul urcă
          const q = geo.project(cam, [pts.WX[i], pts.WY[i], pts.WZ[i]]);
          const rects = around(q[0] * kp, q[1] * kp);
          if (!visible || u <= starts) {
            assert.equal(rects.length, 0, `${s.tag}, punctul ${i}, u ${u}: desenat ${visible ? 'prea devreme' : 'pe partea nevăzută'}`);
            seen[visible ? 'early' : 'hidden']++;
            continue;
          }
          const k2 = (u - starts) / (gone - starts);
          const level = Math.round(0.8 * k2 * k2 * 16);
          if (0.8 * k2 * k2 <= 0.03 || !level) continue;
          assert.ok(rects.some((d) => d.style === acc && Math.abs(d.alpha - level / 16) < 1e-9), `${s.tag}, punctul ${i}, u ${u}: fulger ${level}/16 lipsă`);
          seen.lit++;
          if (facing < 0) seen.inside++;
        }
      }
    });
  }
  assert.ok(seen.lit > 300 && seen.inside > 50 && seen.hidden > 100 && seen.early > 300, JSON.stringify(seen));
});
