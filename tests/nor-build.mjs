// Norul de puncte pe dist-ul real (ADR-0019): chunk-ul scriptului (mărime, conținut, paginile care îl încarcă), concordanța
// duratei cu CSS-ul și lungimile de animație din CSS-ul construit. NU are sufixul .test.mjs: e importat din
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

// Buget de mărime al chunk-ului (ADR-0019). Formula: prototipul minificat cu terser avea 5978 B; plafonul minificat e
// 7 × 1024 = 7168 B (≈ 5978 × 1,2: +20% pentru geometria importată și parsarea de culori). Plafonul gzip e jumătate din
// cel minificat: 7168 / 2 = 3584 B (JS minificat se comprimă ≈ 2×).
const MAX_MIN = 7 * 1024;
const MAX_GZIP = MAX_MIN / 2;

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
  assert.ok(Number.isFinite(END_MS) && END_MS <= 4000, `END = ${END_MS} (garda ADR-0014: ≤ 4000)`);
  // Durata din regula `.bplane` care folosește macheta-hold: sursa scrie `animation: macheta-hold 2800ms linear both`, iar
  // lightningcss `animation:2.8s linear both macheta-hold` (ordinea valorilor diferă), deci durata se caută ca token de timp.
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
  for (const cls of ['.sheet', '.f', '.tag']) assert.ok(parts.some((s) => s.endsWith(cls)), `niciun selector de start pentru ${cls}`);
  const nor = rules.find((r) => /\.nor\b/.test(r.selector));
  assert.ok(nor && /pointer-events:none/.test(nor.decls), 'canvasul nu primește evenimente');
});
