// Norul de puncte pe dist-ul real (ADR-0021, care schimbă ADR-0019 și ADR-0020): chunk-ul scriptului (mărime, conținut, paginile care îl încarcă),
// concordanța duratei cu CSS-ul și lungimile de animație din CSS-ul construit. NU are sufixul .test.mjs: e importat din
// capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie. Logica scriptului: tests/macheta-nor.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { openBuild, textFiles } from './legal-build.mjs';
import { EDGE_OFFSET, PHI_DEG, SHEET_BOX, SHEET_PATHS, SHEET_VIEWBOX, TOWER } from '../src/lib/macheta-geometry.js';

import { END as END_MS, SHEET_FILL } from '../src/lib/macheta-timeline.js';

const SCRIPT_SRC = readFileSync(new URL('../src/scripts/macheta-nor.js', import.meta.url), 'utf8');

const CSS_SRC = readFileSync(new URL('../src/styles/macheta.css', import.meta.url), 'utf8');

// Buget de mărime al chunk-ului (ADR-0019, ADR-0021), măsurat pe chunk-ul integrat (build cu `astro build`, `gzipSync` nivel 9):
// minificat M = 21.490 B, gzip G = 9.516 B (pe `main`, cu norul în două canvasuri și fără turnul live: M = 11.717, G = 5.576).
// Plafonul minificat: MAX_MIN = floor(M × 1,2 / 1024) × 1024 = floor(25,18) × 1024 = 25.600 B. Plafonul gzip:
// MAX_GZIP = ceil(MAX_MIN × G / M / 64) × 64 = ceil(11.336,0 / 64) × 64 = ceil(177,1) × 64 = 11.392 B. La o schimbare de cod
// se remăsoară M și G și se recalculează cu aceeași formulă (valorile de mai jos sunt cele măsurate, plafoanele se derivă).
const MEASURED_MIN = 21490;
const MEASURED_GZIP = 9516;
const MAX_MIN = Math.floor((MEASURED_MIN * 1.2) / 1024) * 1024;
const MAX_GZIP = Math.ceil((MAX_MIN * MEASURED_GZIP) / MEASURED_MIN / 64) * 64;

const cssFiles = (dir) => {
  const cssDir = join(dir, '_astro');
  return readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8'));
};
const norChunk = (dir) => {
  const names = readdirSync(join(dir, '_astro')).filter((f) => f.startsWith('MachetaScene.') && f.endsWith('.js'));
  assert.equal(names.length, 1, `un singur chunk al norului în dist, găsite: ${names.join(', ')}`);
  return { name: names[0], code: readFileSync(join(dir, '_astro', names[0]), 'utf8') };
};
/** Regulile cele mai interioare `selector{declarații}` dintr-un CSS minificat. */
const innermostRules = (css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), decls: m[2] }));

test('nor: END din src/lib/macheta-timeline.js = durata lui macheta-hold din CSS, în sursă și în dist; întârzierile foilor = SHEET_FILL', { timeout: 300_000 }, () => {
  // garda: END ≤ 4800 (nașterea din ciclul 1; bucla în sine încalcă WCAG 2.2.2, excepție asumată în ADR-0021)
  assert.ok(Number.isFinite(END_MS) && END_MS <= 4800, `END = ${END_MS} (garda: ≤ 4800)`);
  assert.equal(END_MS, 4800);
  // `calc(START ms + var(--k) * (STEP ms - var(--k) * CURVE ms))` din regula foilor cu `nor-on`
  const sheetRule = /\.nor-on \.sheet \{ animation-delay: calc\((\d+)ms \+ var\(--k\) \* \((\d+)ms - var\(--k\) \* (\d+)ms\)\); \}/.exec(CSS_SRC);
  assert.ok(sheetRule, 'regula foilor cu nor-on lipsește din sursa CSS');
  assert.deepEqual(sheetRule.slice(1, 4).map(Number), [SHEET_FILL.start, SHEET_FILL.step, SHEET_FILL.curve], 'SHEET_FILL ≠ întârzierile din CSS');
  // Durata din regula `.bplane` care folosește macheta-hold: sursa scrie `animation: macheta-hold 4800ms linear both`, iar
  // lightningcss `animation:4.8s linear both macheta-hold` (ordinea valorilor diferă), deci durata se caută ca token de timp.
  const holdMs = (css, label) => {
    const rule = innermostRules(css).find((r) => r.selector.includes('.bplane') && /animation:[^;]*\bmacheta-hold\b/.test(r.decls));
    assert.ok(rule, `${label}: regula .bplane cu macheta-hold lipsește`);
    const time = /(?:^|[\s:])(\d+(?:\.\d+)?)(ms|s)(?=[\s;]|$)/.exec(rule.decls.slice(rule.decls.indexOf('animation:')));
    assert.ok(time, `${label}: durata lui macheta-hold lipsește`);
    return Math.round(Number(time[1]) * (time[2] === 's' ? 1000 : 1));
  };
  assert.equal(holdMs(CSS_SRC.replace(/\/\*[\s\S]*?\*\//g, ''), 'sursă'), END_MS, 'sursă: durata lui macheta-hold ≠ END');
  assert.equal(holdMs(cssFiles(openBuild()).join('\n'), 'dist'), END_MS, 'dist: durata lui macheta-hold ≠ END');
});

test('nor: chunk-ul din dist e extern, încadrat în buget și nu conține căile foilor', { timeout: 300_000 }, () => {
  const { name, code } = norChunk(openBuild());
  const minBytes = Buffer.byteLength(code);
  const gzipBytes = gzipSync(code, { level: 9 }).length;
  assert.ok(minBytes <= MAX_MIN, `${name}: ${minBytes} B minificat > ${MAX_MIN}`);
  assert.ok(gzipBytes <= MAX_GZIP, `${name}: ${gzipBytes} B gzip > ${MAX_GZIP}`);
  // căile foilor se citesc din DOM: nicio cale din SHEET_PATHS nu intră în bundle
  for (const [k, d] of SHEET_PATHS.entries()) assert.ok(!code.includes(d.slice(0, 24)), `calea foii ${k} e în bundle`);
  // fără cârligele de diagnostic ale prototipului (ADR-0021) și fără contor de puncte pe scenă
  for (const gone of ['drona-diag', '__drona', 'data-nor-n', 'data-replay']) assert.ok(!code.includes(gone), `${gone} în chunk`);
  assert.ok(!code.includes('SHEET_PATHS'), 'SHEET_PATHS în bundle');
});

test('nor: chunk-ul e încărcat doar de Acasă (RO, și EN dacă există), ca <script type="module" src>, nu inline', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const { name } = norChunk(dir);
  const pages = textFiles(dir).filter((p) => p.endsWith('.html'));
  const rel = (p) => p.slice(dir.length + 1);
  const using = pages.filter((p) => readFileSync(p, 'utf8').includes(name)).map(rel).sort();
  const homes = pages.map(rel).filter((p) => p === 'index.html' || p === 'en/index.html').sort();
  assert.deepEqual(using, homes, 'chunk-ul apare exact pe paginile Acasă');
  assert.ok(using.includes('index.html'));
  for (const p of using) {
    const tags = [...readFileSync(join(dir, p), 'utf8').matchAll(/<script\b[^>]*>/gi)].map((m) => m[0]).filter((t) => t.includes(`src="/_astro/${name}"`));
    assert.equal(tags.length, 1, `${p}: exact un <script> cu chunk-ul`);
    assert.ok(tags[0].includes('type="module"'), `${p}: script extern de tip module`);
  }
});

test('nor: codul norului nu ajunge pe nicio altă pagină, nici prin alt chunk care îl importă', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const astroDir = join(dir, '_astro');
  const jsFiles = readdirSync(astroDir).filter((f) => f.endsWith('.js'));
  const sources = new Map(jsFiles.map((f) => [f, readFileSync(join(astroDir, f), 'utf8')]));
  // fișierele care poartă scena sau care importă un fișier care o poartă (închidere tranzitivă); amprenta vine din sursă
  const marker = /querySelector\('([^']*data-scene="macheta"[^']*)'\)/.exec(SCRIPT_SRC)?.[1];
  assert.ok(marker, 'selectorul scenei nu a fost găsit în sursa scriptului');
  const carriers = new Set(jsFiles.filter((f) => sources.get(f).includes(marker)));
  assert.ok(carriers.size >= 1, 'niciun chunk din dist nu poartă codul norului');
  for (let grew = true; grew; ) {
    grew = false;
    for (const [f, code] of sources) {
      if (!carriers.has(f) && [...carriers].some((c) => code.includes(c))) { carriers.add(f); grew = true; }
    }
  }
  const pages = textFiles(dir).filter((p) => p.endsWith('.html'));
  const homes = new Set(['index.html', 'en/index.html']);
  for (const p of pages) {
    const rel = p.slice(dir.length + 1);
    if (homes.has(rel)) continue;
    const html = readFileSync(p, 'utf8');
    for (const f of carriers) assert.ok(!html.includes(f), `${rel}: încarcă ${f} (codul norului)`);
  }
});

test('nor: în CSS-ul construit nicio regulă cu `animation:` prescurtat nu poartă și `animation-timeline`; macheta nu folosește timeline', { timeout: 300_000 }, () => {
  const rules = cssFiles(openBuild()).flatMap(innermostRules);
  const bad = rules.filter((r) => /(?:^|[;{\s])animation\s*:/.test(r.decls) && /animation-timeline\s*:/.test(r.decls)).map((r) => r.selector);
  assert.deepEqual(bad, [], 'prescurtarea `animation:` împreună cu animation-timeline (minificatorul o strică)');
  const macheta = rules.filter((r) => r.selector.includes('data-scene=macheta') && /animation/.test(r.decls));
  assert.ok(macheta.length >= 4, 'regulile de animație ale machetei lipsesc');
  for (const r of macheta) assert.ok(!/animation-timeline/.test(r.decls), `${r.selector}: macheta e în timp, nu legată de scroll`);
});

test('nor: starea fără JS și reduced-motion: foile și clădirea ascunse doar sub .motion-ok și doar cât scena nu e is-done', { timeout: 300_000 }, () => {
  const rules = cssFiles(openBuild()).flatMap(innermostRules);
  const hidden = rules.filter((r) => r.selector.includes('data-scene=macheta') && /(?:^|;)opacity:0(?:;|$)/.test(r.decls));
  assert.ok(hidden.length >= 1, 'regula de start a machetei lipsește');
  // fiecare selector din listă (nu lista întreagă): un singur selector fără gardă ascunde macheta și fără JS / la final
  const parts = hidden.flatMap((r) => r.selector.split(',').map((s) => s.trim()));
  assert.ok(parts.length >= 2, 'foile și clădirea au câte un selector de start');
  for (const part of parts) {
    assert.ok(part.includes('.motion-ok '), `fără .motion-ok: ${part}`);
    assert.ok(part.includes(':not(.is-done)'), `fără :not(.is-done): ${part}`);
  }
  for (const cls of ['.sheet', '.bld']) assert.ok(parts.some((s) => s.endsWith(cls)), `niciun selector de start pentru ${cls}`);
  assert.ok(!parts.some((s) => s.endsWith('.tag') || s.endsWith('.f')), 'etichetele `.tag` (ADR-0021) și fețele `.f` nu mai există');
  const nor = rules.find((r) => /\.nor\b/.test(r.selector));
  assert.ok(nor && /pointer-events:none/.test(nor.decls), 'canvasul nu primește evenimente');
});

// Plasa de siguranță (ADR-0019, ADR-0021): fără clasa `nor-on` (norul nu rulează: script picat, culoare ilizibilă, fără Path2D,
// pornire târzie) apariția foilor și clădirii are întârzieri scurte, ca macheta să nu stea goală (≤ 800 ms); sub
// `.macheta-stage.nor-on` (doar ciclul 1) rămân întârzierile coregrafiei. Se citesc din CSS-ul construit, cu un evaluator mic de calc().
const toMs = (text) => text.replace(/(\d*\.?\d+)(ms|s)\b/g, (_, n, unit) => String(Number(n) * (unit === 's' ? 1000 : 1)));
/** Evaluează `calc(…)`/expresii cu + − * și paranteze, după ce `var(--k)` e înlocuit cu `k` și timpii sunt în ms. Fără eval. */
function calcMs(expression, k) {
  const src = toMs(expression.replace(/var\(--k\)/g, String(k)).replace(/calc\(/g, '(')).replace(/\s+/g, '');
  let i = 0;
  const number = () => {
    if (src[i] === '(') { i++; const v = sum(); i++; return v; }
    const m = /^\d*\.?\d+/.exec(src.slice(i));
    assert.ok(m, `expresie neînțeleasă: ${expression}`);
    i += m[0].length;
    return Number(m[0]);
  };
  const product = () => { let v = number(); while (src[i] === '*') { i++; v *= number(); } return v; };
  const sum = () => { let v = product(); while (src[i] === '+' || src[i] === '-') { const plus = src[i++] === '+'; const r = product(); v += plus ? r : -r; } return v; };
  const value = sum();
  assert.equal(i, src.length, `expresie neînțeleasă: ${expression}`);
  return value;
}
/** Valorile de timp ale shorthand-ului `animation:` (durată, apoi întârziere), în ms; la nivel de paranteze, separate prin spații. */
function shorthandTimes(value, tBaseMs, k) {
  const tokens = [];
  let depth = 0;
  let current = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ' ' && depth === 0) { tokens.push(current); current = ''; } else current += ch;
  }
  tokens.push(current);
  const times = tokens.filter((t) => /^(?:\d*\.?\d+m?s|calc\(.*\)|var\(--t-base\))$/.test(t));
  const ms = (t) => (t === 'var(--t-base)' ? tBaseMs : calcMs(t, k));
  return { duration: ms(times[0]), delay: times[1] === undefined ? 0 : ms(times[1]) };
}
function norTimings() {
  const css = cssFiles(openBuild()).join('\n');
  const tBase = /--t-base:\s*(\d*\.?\d+m?s)/.exec(css);
  assert.ok(tBase, '--t-base lipsește din CSS-ul construit');
  const tBaseMs = calcMs(tBase[1], 0);
  const rules = innermostRules(css).filter((r) => r.selector.includes('data-scene=macheta') && r.selector.includes('.is-playing'));
  // țintele de bază (foi, clădire) și cele din modul `nor-on`
  const BASE = ['.sheet', '.bld'];
  const NOR = ['.sheet', '.bld'];
  const target = (selector, list) => list.find((t) => selector.endsWith(` ${t}`));
  const base = {};
  const norOn = {};
  for (const r of rules) {
    if (r.selector.includes('.nor-on')) {
      const t = target(r.selector, NOR);
      if (t) norOn[t] = /animation-delay:([^;}]+)/.exec(r.decls)?.[1];
    } else {
      const t = target(r.selector, BASE);
      if (t) base[t] = /(?:^|;)animation:([^;}]+)/.exec(r.decls)?.[1];
    }
  }
  for (const t of BASE) assert.ok(base[t], `${t}: regula de bază cu animation lipsește`);
  for (const t of NOR) assert.ok(norOn[t], `${t}: regula .nor-on cu animation-delay lipsește`);
  const hold = rules.find((r) => r.selector.endsWith('.bplane'));
  assert.ok(hold, 'regula .bplane lipsește');
  // pentru foi, ultima (k = 5) are cea mai mare întârziere în ambele moduri
  const ends = (mode) => NOR.map((t) => {
    const k = 5;
    const { duration, delay } = shorthandTimes(base[t], tBaseMs, k);
    const d = mode === 'nor' ? calcMs(norOn[t], k) : delay;
    return { target: t, delay: d, end: d + duration };
  });
  return { plain: ends('plain'), nor: ends('nor'), norFirstSheet: calcMs(norOn['.sheet'], 0) };
}

test('nor: fără `.nor-on` apariția se termină în ≤ 800 ms (plasa: macheta nu stă goală)', { timeout: 300_000 }, () => {
  // Formula: foile k = 5 → 5 × 50 + 500 = 750 ms; clădirea 300 + 450 = 750 ms; plafon 800 ms
  for (const { target, end } of norTimings().plain) assert.ok(end <= 800, `${target}: apare complet la ${end} ms fără nor (> 800)`);
});

// Constantele din CSS derivate din geometrie (macheta.css, orbita dronei): se recalculează din src/lib/macheta-geometry.js și se
// compară cu regulile din CSS-ul construit, ca o schimbare de geometrie să nu lase CSS-ul în urmă.
test('CSS (dist): muchia foii și pivotul orbitei = valorile derivate din macheta-geometry.js (EDGE_OFFSET, PHI, SHEET_BOX, TOWER.center)', { timeout: 300_000 }, () => {
  const rules = cssFiles(openBuild()).flatMap(innermostRules);
  const edge = rules.find((r) => r.selector === '[data-scene=macheta] .sheet-edge' && /transform:/.test(r.decls));
  const sheet = rules.find((r) => r.selector === '[data-scene=macheta] .sheet' && /transform:/.test(r.decls));
  assert.ok(edge && sheet, 'regulile .sheet / .sheet-edge lipsesc din dist');
  // muchia coboară pe ecran cu |EDGE_OFFSET| · cos(PHI) unități de foaie; o foaie = SHEET_BOX.size · 100 cqw peste SHEET_VIEWBOX.size unități
  const edgeCqw = (Math.hypot(EDGE_OFFSET.x, EDGE_OFFSET.y) * Math.cos((PHI_DEG * Math.PI) / 180) * SHEET_BOX.size * 100) / SHEET_VIEWBOX.size;
  const got = /\+\s*(\.?\d*\.?\d+)cqw\)\)/.exec(edge.decls);
  assert.ok(got, `deplasarea muchiei lipsește: ${edge.decls}`);
  assert.equal(Number(got[1]).toFixed(4), edgeCqw.toFixed(4), 'deplasarea muchiei ≠ derivata din EDGE_OFFSET/PHI/SHEET_BOX');
  // pivot: TOWER.center în unități de poster (1000 = 100cqw) = center / 10 cqw; înainte și înapoi
  const [cx, cy] = TOWER.center.map((v) => v / 10);
  for (const [name, rule] of [['sheet', sheet], ['sheet-edge', edge]]) {
    const t = [...rule.decls.matchAll(/translate\((-?\.?\d*\.?\d+)cqw,\s*(-?\.?\d*\.?\d+)cqw\)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    assert.deepEqual(t, [[cx, cy], [-cx, -cy]], `${name}: pivotul orbitei ≠ TOWER.center / 10`);
  }
});

// Specificitate pe CSS-ul construit: regula de zoom a hero-ului (112%) trebuie să câștige în fața lățimii de bază (100%) a tablei.
test('CSS (dist): mărimea tablei din hero (cel mult 112% din ecran și cel mult înălțimea rândului) câștigă în fața rezervei 112% și a `width: 100%` de bază', { timeout: 300_000 }, () => {
  const css = cssFiles(openBuild()).join('\n');
  const spec = (s) => (s.match(/\[[^\]]*\]|\.[\w-]+|:[\w-]+(?=\()/g) ?? []).length;
  const widthRules = innermostRules(css)
    .map((r, order) => ({ ...r, order }))
    .filter((r) => r.selector.split(',').some((s) => s.trim().endsWith('.macheta-stage')) && /(^|;)width:/.test(r.decls));
  assert.ok(widthRules.length >= 2, 'regula de bază și cea de hero');
  const winner = widthRules.reduce((a, b) => (spec(b.selector) > spec(a.selector) || (spec(b.selector) === spec(a.selector) && b.order > a.order) ? b : a));
  assert.match(winner.decls, /(^|;)width:min\(\d+cqw,111\.11cqh\)/, `câștigă ${winner.selector}{${winner.decls}}`);
  assert.ok(widthRules.some((r) => /(^|;)width:min\(112cqw,111\.11cqh\)/.test(r.decls) && spec(r.selector) === spec(winner.selector)), 'pe portret: cel mult 112%');
  // Specificitatea câștigătoarei e strict mai mare decât a celorlalte: ordinea fișierelor (din hash) nu decide niciodată.
  // Limitele testului: ignoră `@layer` și `@media`, iar `:not()` e numărat simplificat (ca pseudo-clasă, nu după argument).
  const ruleSpec = (r) => Math.max(...r.selector.split(',').filter((s) => s.trim().endsWith('.macheta-stage')).map(spec));
  // Egale cu ea pot fi doar celelalte reguli `cqh` (varianta de pe orizontală, separată prin @media).
  for (const other of widthRules.filter((r) => r !== winner && !/111\.11cqh/.test(r.decls))) {
    assert.ok(ruleSpec(winner) > ruleSpec(other), `specificitate egală sau mai mare la ${other.selector}{${other.decls}} față de ${winner.selector}`);
  }
  assert.ok(widthRules.some((r) => /(^|;)margin-left:calc\(50cqw - min\(56cqw,55\.555cqh\)\)/.test(r.decls)), 'centrare pe portret');
  // rezerva fără `cqh` (Safari 15): lățimea din `--w`, mai specifică decât baza
  const fallback = widthRules.find((r) => /(^|;)width:var\(--w\)/.test(r.decls));
  assert.ok(fallback && /margin-left:calc\(50% - var\(--w\) ?\/ ?2\)/.test(fallback.decls) && spec(fallback.selector) > 2, 'rezerva --w');
});

// ADR-0029: spațiile și H1 din hero au un singur loc, global.css; hero.css și servicii.css doar le citesc.
test('CSS: --hero-gap, --hero-pad și --hero-h1 sunt definite doar în global.css', () => {
  const dir = new URL('../src/styles/', import.meta.url);
  const defining = readdirSync(dir).filter((f) => f.endsWith('.css') && /--hero-(gap|pad|h1)\s*:/.test(readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(defining, ['global.css']);
  const rules = cssFiles(openBuild()).flatMap(innermostRules);
  for (const token of ['gap', 'pad', 'h1']) {
    assert.ok(rules.some((r) => r.selector.startsWith(':root') && r.decls.includes(`--hero-${token}:`)), `--hero-${token} lipsește din dist`);
  }
  assert.ok(rules.some((r) => r.selector === '.svc-hero-copy>h1' && /font-size:var\(--hero-h1\)/.test(r.decls)), '.svc-hero citește tokenul');
});

// ADR-0029: pragurile de orizontală foarte joasă sunt scrise în trei fișiere; un prag schimbat într-unul singur pică aici.
test('CSS: pragurile de orizontală foarte joasă sunt identice în global.css, hero.css și servicii.css', () => {
  const low = [
    '(max-width: 49.999rem) and (max-height: 22.5rem) and (orientation: landscape)',
    '(max-width: 59.999rem) and (max-height: 20.625rem) and (orientation: landscape)',
  ];
  // de câte ori apare fiecare prag în fiecare fișier (servicii.css are două liste)
  for (const [file, count] of [['global.css', 1], ['hero.css', 1], ['servicii.css', 2]]) {
    const css = readFileSync(new URL(`../src/styles/${file}`, import.meta.url), 'utf8');
    for (const q of low) assert.equal(css.split(q).length - 1, count, `${file}: „${q}” de ${count} ori`);
  }
});

// ADR-0029: hero-ul pe ecrane sub 60rem încape în primul ecran. Pică dacă regula dispare.
test('CSS (dist): primul ecran al hero-ului (svh − antet) îl ține `.hero-grid::before`, peste macheta și text, cu al doilea paragraf sub CTA', { timeout: 300_000 }, () => {
  const rules = cssFiles(openBuild()).flatMap(innermostRules);
  const has = (selector, re) => rules.some((r) => r.selector.split(',').some((s) => s.trim() === selector) && re.test(r.decls));
  assert.ok(has('.hero', /--hero-first:calc\(100svh - var\(--nav-h\) - 1rem\)/), 'înălțimea din svh');
  assert.ok(has('.hero', /--hero-first:calc\(100vh - var\(--nav-h\) - 1rem\)/), 'rezerva vh');
  assert.ok(has('.hero-grid:before', /height:var\(--hero-first\)/), 'pseudo-elementul care dă înălțimea');
  assert.ok(has('.hero-grid', /grid-template-rows:minmax\(150px,1fr\)/), 'rândul machetei: minim 150 px, apoi restul');
  assert.ok(has('.hero-media', /container-type:size/), 'macheta nu împinge rândul');
  assert.ok(has('.hero-copy>.hero-cta', /grid-row:5/) && has('.hero-copy>.hero-body', /grid-row:6/), 'CTA înaintea paragrafului al doilea');
});

test('nor: sub `.nor-on` foile devin pline după SHEET_FILL (src/lib/macheta-timeline.js), iar SVG-ul clădirii nu apare în naștere (turnul e pe canvas)', { timeout: 300_000 }, () => {
  const { nor, norFirstSheet } = norTimings();
  const sheet = nor.find((x) => x.target === '.sheet');
  const { start, step, curve } = SHEET_FILL;
  assert.equal(norFirstSheet, start);
  assert.equal(Math.round(sheet.delay), start + 5 * (step - 5 * curve), 'ultima foaie (k = 5)');
  // foile pline înainte de prima treaptă a turnului: ultima foaie se termină înainte ca turnul să înceapă să capete suprafețe
  assert.ok(sheet.end < END_MS, `foile se termină la ${sheet.end} ms < END`);
  // `.bld` are o întârziere mai mare decât END: în ciclul 1 animația nu pornește niciodată (la `is-done` dispare și `.bld` e plin)
  assert.ok(nor.find((x) => x.target === '.bld').delay > END_MS, 'SVG-ul clădirii nu apare în timpul nașterii');
});

test('nor: sub `.nor-on` se schimbă DOAR `animation-delay` (un `animation-name` nou ar reporni animația, mai ales sub view transition)', { timeout: 300_000 }, () => {
  const rules = cssFiles(openBuild()).flatMap(innermostRules).filter((r) => r.selector.includes('data-scene=macheta') && r.selector.includes('.nor-on'));
  assert.ok(rules.length >= 2, 'regulile `.nor-on` (foi, clădire) lipsesc');
  for (const r of rules) {
    const props = r.decls.split(';').map((d) => d.split(':')[0].trim()).filter(Boolean);
    assert.deepEqual([...new Set(props)], ['animation-delay'], `${r.selector}: sub .nor-on doar animation-delay, găsite: ${props.join(', ')}`);
  }
});

test('nor: apariția foilor (și a clădirii, fără nor) se termină cel târziu la END, deci poarta (animationend pe .bplane la END) nu așteaptă după apariție', { timeout: 300_000 }, () => {
  const { plain, nor } = norTimings();
  for (const [mode, list] of [['fără nor', plain], ['cu nor', nor.filter((x) => x.target !== '.bld')]]) {
    const latest = Math.max(...list.map((x) => x.end));
    assert.ok(latest <= END_MS, `${mode}: ultima apariție se termină la ${latest} ms > END (${END_MS})`);
  }
});

// `infinite` global NU se verifică pe dist: Tailwind generează acolo teme și clase din fixturile testelor (`--animate-spin`,
// `.animate-[spin_1s_linear_infinite]`) care nu sunt folosite de nicio pagină. Garda globală e pe sursă
// (tests/motion-system.test.mjs: src/** și public/js/**, WCAG 2.2.2, ADR-0014); aici doar macheta, a cărei animație e a noastră.
test('nor (doar CSS-ul construit; bucla JS e în tests/macheta-nor.test.mjs, ADR-0021): regulile machetei nu au `infinite`, iar animațiile CSS rulează o singură dată', { timeout: 300_000 }, () => {
  const rules = cssFiles(openBuild()).flatMap(innermostRules).filter((r) => r.selector.includes('data-scene=macheta'));
  assert.ok(rules.length > 10);
  for (const r of rules) assert.doesNotMatch(r.decls, /infinite/i, r.selector);
});
