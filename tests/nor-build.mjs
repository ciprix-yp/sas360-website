// Norul de puncte pe dist-ul real (ADR-0019, ADR-0020): chunk-ul scriptului (mărime, conținut, paginile care îl încarcă),
// concordanța duratei cu CSS-ul și lungimile de animație din CSS-ul construit. NU are sufixul .test.mjs: e importat din
// capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie. Logica scriptului: tests/macheta-nor.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { openBuild, textFiles } from './legal-build.mjs';
import { SHEET_PATHS } from '../src/lib/macheta-geometry.js';

const SCRIPT_SRC = readFileSync(new URL('../src/scripts/macheta-nor.js', import.meta.url), 'utf8');
const CSS_SRC = readFileSync(new URL('../src/styles/macheta.css', import.meta.url), 'utf8');
const END_MS = Number(/\bEND = (\d+)/.exec(SCRIPT_SRC)?.[1]);

// Buget de mărime al chunk-ului (ADR-0019, ADR-0020), măsurat pe chunk-ul integrat (build cu `astro build`, `gzipSync` nivel 9):
// minificat M = 11.717 B, gzip G = 5.576 B. Plafonul minificat: MAX_MIN = floor(M × 1,2 / 1024) × 1024 = floor(13,73) × 1024
// = 13.312 B. Plafonul gzip: MAX_GZIP = ceil(MAX_MIN × G / M / 64) × 64 = ceil(6.335,3 / 64) × 64 = 6.336 B. (Prototipul cu
// terser avea M = 10.627 și G = 4.871, adică 12.288 / 5.696; chunk-ul integrat poartă în plus geometria turnului, `towerFaces()`.)
const MEASURED_MIN = 11717;
const MEASURED_GZIP = 5576;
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

test('nor: END din script = durata lui macheta-hold din CSS, în sursă și în dist', { timeout: 300_000 }, () => {
  // garda: END ≤ 4800, sub plafonul de 5 s din ADR-0014 (WCAG 2.2.2, fără buton de pauză); cronologia aprobată: 4500
  assert.ok(Number.isFinite(END_MS) && END_MS <= 4800, `END = ${END_MS} (garda: ≤ 4800)`);
  assert.equal(END_MS, 4500);
  // Durata din regula `.bplane` care folosește macheta-hold: sursa scrie `animation: macheta-hold 4500ms linear both`, iar
  // lightningcss `animation:4.5s linear both macheta-hold` (ordinea valorilor diferă), deci durata se caută ca token de timp.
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

test('nor: starea fără JS și reduced-motion: foile, fețele și etichetele ascunse doar sub .motion-ok și doar cât scena nu e is-done', { timeout: 300_000 }, () => {
  const rules = cssFiles(openBuild()).flatMap(innermostRules);
  const hidden = rules.filter((r) => r.selector.includes('data-scene=macheta') && /(?:^|;)opacity:0(?:;|$)/.test(r.decls));
  assert.ok(hidden.length >= 1, 'regula de start a machetei lipsește');
  // fiecare selector din listă (nu lista întreagă): un singur selector fără gardă ascunde macheta și fără JS / la final
  const parts = hidden.flatMap((r) => r.selector.split(',').map((s) => s.trim()));
  assert.ok(parts.length >= 3, 'foile, fețele și etichetele au câte un selector de start');
  for (const part of parts) {
    assert.ok(part.includes('.motion-ok '), `fără .motion-ok: ${part}`);
    assert.ok(part.includes(':not(.is-done)'), `fără :not(.is-done): ${part}`);
  }
  for (const cls of ['.sheet', '.bld', '.tag']) assert.ok(parts.some((s) => s.endsWith(cls)), `niciun selector de start pentru ${cls}`);
  assert.ok(!parts.some((s) => s.endsWith('.f')), 'fețele `.f` nu mai există');
  const nor = rules.find((r) => /\.nor\b/.test(r.selector));
  assert.ok(nor && /pointer-events:none/.test(nor.decls), 'canvasul nu primește evenimente');
});

// Plasa de siguranță (ADR-0019): fără clasa `nor-on` (norul nu rulează: script picat, culoare ilizibilă, fără Path2D, pornire
// târzie, schimbare de prag) apariția foilor, fețelor și etichetelor are întârzieri scurte, ca macheta să nu stea goală;
// sub `.macheta-stage.nor-on` rămân întârzierile coregrafiei. Se citesc din CSS-ul construit, cu un evaluator mic de calc().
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
  // țintele de bază (foi, clădire, etichete) și cele din modul `nor-on` (etichetele au câte o întârziere: volum și teren)
  const BASE = ['.sheet', '.bld', '.tag'];
  const NOR = ['.sheet', '.bld', '.tag-volum', '.tag-teren'];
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
    const { duration, delay } = shorthandTimes(base[t.startsWith('.tag') ? '.tag' : t], tBaseMs, k);
    const d = mode === 'nor' ? calcMs(norOn[t], k) : delay;
    return { target: t, delay: d, end: d + duration };
  });
  return { plain: ends('plain'), nor: ends('nor'), norFirstSheet: calcMs(norOn['.sheet'], 0) };
}

test('nor: fără `.nor-on` apariția se termină în ≤ 800 ms (plasa: macheta nu stă goală)', { timeout: 300_000 }, () => {
  // Formula: foile k = 5 → 5 × 50 + 500 = 750 ms; clădirea 300 + 450 = 750 ms; etichetele 500 + --t-base (240) = 740 ms; plafon 800 ms
  for (const { target, end } of norTimings().plain) assert.ok(end <= 800, `${target}: apare complet la ${end} ms fără nor (> 800)`);
});

test('nor: sub `.nor-on` întârzierile coregrafiei rămân (foi 3300 → 3600 ms, clădirea 3450, etichete 3950 și 4030)', { timeout: 300_000 }, () => {
  // Valorile sunt cele din storyboard-B.json / ADR-0020: foile de la 3300 + k · (90 − 6k) (k = 5: 3300 + 5 × 60 = 3600); norul le
  // așteaptă (punctele se sting 3350–3950 ms). Sfârșitul cel mai târziu: etichetele teren 4030 + 240 = 4270 ≤ END.
  const { nor, norFirstSheet } = norTimings();
  const delay = (t) => Math.round(nor.find((x) => x.target === t).delay); // 4,03 s → 4030,0000000000005 în virgulă mobilă
  assert.equal(norFirstSheet, 3300);
  assert.equal(delay('.sheet'), 3300 + 5 * (90 - 5 * 6));
  assert.equal(delay('.bld'), 3450);
  assert.equal(delay('.tag-volum'), 3950);
  assert.equal(delay('.tag-teren'), 4030);
  assert.equal(nor.find((x) => x.target === '.bld').end, 3450 + 450, 'clădirea: 450 ms de opacitate');
});

test('nor: sub `.nor-on` se schimbă DOAR `animation-delay` (un `animation-name` nou ar reporni animația, mai ales sub view transition)', { timeout: 300_000 }, () => {
  const rules = cssFiles(openBuild()).flatMap(innermostRules).filter((r) => r.selector.includes('data-scene=macheta') && r.selector.includes('.nor-on'));
  assert.ok(rules.length >= 4, 'regulile `.nor-on` (foi, clădire, 2 etichete) lipsesc');
  for (const r of rules) {
    const props = r.decls.split(';').map((d) => d.split(':')[0].trim()).filter(Boolean);
    assert.deepEqual([...new Set(props)], ['animation-delay'], `${r.selector}: sub .nor-on doar animation-delay, găsite: ${props.join(', ')}`);
  }
});

test('nor: în ambele moduri max(întârziere + durată) ≤ END, deci poarta (animationend pe .bplane la END) nu așteaptă după apariție', { timeout: 300_000 }, () => {
  const { plain, nor } = norTimings();
  for (const [mode, list] of [['fără nor', plain], ['cu nor', nor]]) {
    const latest = Math.max(...list.map((x) => x.end));
    assert.ok(latest <= END_MS, `${mode}: ultima apariție se termină la ${latest} ms > END (${END_MS})`);
  }
});

// `infinite` global NU se verifică pe dist: Tailwind generează acolo teme și clase din fixturile testelor (`--animate-spin`,
// `.animate-[spin_1s_linear_infinite]`) care nu sunt folosite de nicio pagină. Garda globală e pe sursă
// (tests/motion-system.test.mjs: src/** și public/js/**, WCAG 2.2.2, ADR-0014); aici doar macheta, a cărei animație e a noastră.
test('nor: regulile machetei din CSS-ul construit nu au `infinite` și rulează o singură dată', { timeout: 300_000 }, () => {
  const rules = cssFiles(openBuild()).flatMap(innermostRules).filter((r) => r.selector.includes('data-scene=macheta'));
  assert.ok(rules.length > 10);
  for (const r of rules) assert.doesNotMatch(r.decls, /infinite/i, r.selector);
});
