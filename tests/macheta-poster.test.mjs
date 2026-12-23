// Posterul static al scenei „Macheta” (clădirea „Bucla”) și mărimea fișierelor ei (docs/design/implementare-B.md §4.3–4.4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { POSTER_COLORS, TOKEN_HEX, posterBuilding, posterSvg } from '../scripts/macheta-poster.mjs';
import { buildingSvg } from '../src/lib/macheta-building.js';
import { BUILDING_PAINT } from '../src/lib/macheta-paint.js';
import { SHEET_PATHS } from '../src/lib/macheta-terrain.js';

const file = (path) => new URL(`../${path}`, import.meta.url);
const POSTER = 'public/img/macheta.v3.svg';
const GATE = 'public/js/macheta.v1.js';
const CSS = readFileSync(file('src/styles/global.css'), 'utf8');

/** Tokenii --color-* din global.css: nume → hex, cu comentariul de pe aceeași linie. */
const TOKENS = new Map([...CSS.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6});([^\n]*)/g)].map((m) => [m[1], { hex: m[2].toUpperCase(), note: m[3] }]));

test('poarta de mișcare are sub 2 KB (2048 de octeți)', () => {
  assert.ok(statSync(file(GATE)).size < 2048, `${statSync(file(GATE)).size} octeți`);
});

// Plafonul posterului: floor(M × 1,2 / 1024) × 1024, cu M = mărimea de referință a prototipului verificat (c2.svg, 14.236 B):
// floor(14236 × 1,2 / 1024) × 1024 = floor(16,68) × 1024 = 16 × 1024 = 16.384 B. Posterul din repo are conturul de decupare
// propriu și atribute de prezentare cu valorile tokenilor (fără <style>): 14.576 B (formula cu mărimea reală:
// floor(14576 × 1,2 / 1024) × 1024 = 17 × 1024 = 17.408 B). Se ține cel mai strict dintre cele două: 16.384 B.
const PROTOTYPE_BYTES = 14236;
const MAX_POSTER = Math.floor((PROTOTYPE_BYTES * 1.2) / 1024) * 1024;
test('posterul încape în plafonul de 16.384 B (formula din comentariu)', () => {
  assert.equal(MAX_POSTER, 16384);
  assert.ok(statSync(file(POSTER)).size <= MAX_POSTER, `${statSync(file(POSTER)).size} octeți`);
});

test('fișierul din repo e exact ce generează scriptul din aceleași căi (node scripts/macheta-poster.mjs)', () => {
  assert.equal(readFileSync(file(POSTER), 'utf8'), posterSvg());
});

test('posterul are câte o foaie pentru fiecare cale și cele șase nivele, plus clădirea, fără script sau resurse externe', () => {
  const svg = readFileSync(file(POSTER), 'utf8');
  assert.equal(SHEET_PATHS.length, 6);
  for (let k = 0; k < SHEET_PATHS.length; k++) assert.ok(svg.includes(`id="s${k}"`), `foaia ${k}`);
  assert.equal((svg.match(/<use /g) ?? []).length, 12, 'muchia și fața fiecărei foi');
  assert.equal((svg.match(/<polygon /g) ?? []).length, 0, 'clădirea e în căi compacte, nu în poligoane');
  assert.ok(!/<script|href="https?:|xlink:href|<image/i.test(svg));
});

test('structura clădirii: aceeași `buildingSvg()` ca în scenă, umbrele, sticla, canturile, acoperișurile, montanții și liniile', () => {
  const svg = readFileSync(file(POSTER), 'utf8');
  const building = buildingSvg();
  assert.ok(svg.endsWith(`${posterBuilding()}</svg>\n`), 'clădirea din poster = buildingSvg(), cu clasele înlocuite de atribute');
  const paths = [...building.matchAll(/<path\b[^>]*>/g)].map((m) => m[0]);
  const withClass = (re) => paths.filter((p) => re.test(/ class="([^"]+)"/.exec(p)?.[1] ?? ''));
  assert.ok(withClass(/^sh$/).length >= 1, 'umbra');
  for (const [name, re] of [['sticla', /^gl\d$/], ['canturile', /^fr\d/], ['acoperișurile', /^t\d/], ['montanții', /^ln$/], ['liniile acoperișului', /^ac$/]]) {
    assert.ok(withClass(re).length > 0, `${name} lipsesc`);
  }
  assert.ok(building.startsWith('<g class="ol" stroke-width=".9"'), 'conturul comun');
  assert.ok(paths[0].includes('class="sh"'), 'umbra de pe platou se desenează prima');
  assert.ok(!/<script|style=|<image/i.test(building));
  assert.ok(!/#[0-9A-Fa-f]{3,8}\b/.test(building), 'clădirea nu poartă culori literale: doar clase');
});

const RESERVE = ['gl0', 'gl2', 'gl4', 'fr0', 't0', 't1', 't2', 't5', 'j0', 'j1', 'j2', 'j5'];

test('fiecare clasă din clădire are o regulă în macheta.css (legată de token), iar în poster elementul poartă atributul fill/stroke cu valoarea aceluiași token', () => {
  const css = readFileSync(file('src/styles/macheta.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const poster = readFileSync(file(POSTER), 'utf8');
  const used = new Set([...buildingSvg().matchAll(/\bclass="([a-z0-9 ]+)"/g)].flatMap((m) => m[1].split(' ')));
  for (const cls of used) assert.ok(cls in BUILDING_PAINT, `clasa ${cls} nu e în BUILDING_PAINT`);
  // lista de rezervă: trepte ale scării de lumină nefolosite de clădirea actuală; separat, `fr0` nu e în desenul de la
  // 0°, dar apare la alte unghiuri. Orice altă clasă din BUILDING_PAINT trebuie să fie în poster; una care apare sau
  // dispare cere actualizarea listei.
  assert.deepEqual(Object.keys(BUILDING_PAINT).filter((cls) => !used.has(cls)).sort(), [...RESERVE].sort());
  // și rezervele au regulă și token
  for (const [cls, [prop, token]] of Object.entries(BUILDING_PAINT)) {
    assert.ok(TOKENS.has(token), `tokenul ${token} nu există în global.css`);
    assert.ok(css.includes(`.bld .${cls} { ${prop}: var(--color-${token}); }`), `macheta.css: .bld .${cls} → ${prop}: var(--color-${token})`);
  }
  // CSP-ul `style-src 'self'` (public/_headers) poate bloca un <style> dintr-un SVG încărcat ca imagine: posterul nu are
  // <style> și nici clase, ci atribute de prezentare pe fiecare element al clădirii.
  assert.equal((poster.match(/<style\b/gi) ?? []).length, 0, 'posterul nu are elemente <style>');
  assert.ok(!/\sclass=/i.test(poster), 'posterul nu are clase');
  // fiecare element al clădirii: clasele lui devin `prop="#hex"` ale tokenilor din global.css (nu din TOKEN_HEX); un atribut
  // scris deja pe element (stroke="none" la umbră) rămâne singurul
  const expected = buildingSvg().replace(/<(g|path)\b([^>]*?) class="([a-z0-9 ]+)"([^>]*)>/g, (_, tag, before, classes, after) => {
    const attrs = classes.split(' ').map((cls) => {
      const [prop, token] = BUILDING_PAINT[cls];
      return (before + after).includes(` ${prop}=`) ? '' : ` ${prop}="${TOKENS.get(token).hex}"`;
    });
    return `<${tag}${before}${attrs.join('')}${after}>`;
  });
  assert.ok(poster.toUpperCase().endsWith(`${expected}</svg>\n`.toUpperCase()), 'atributele clădirii = tokenii din global.css');
});

test('valorile din poster sunt cele ale tokenilor cu același nume din global.css (SVG-ul ca <img> nu poate citi variabilele CSS)', () => {
  for (const [name, hex] of Object.entries(TOKEN_HEX)) {
    assert.ok(TOKENS.has(name), `tokenul ${name} nu există în global.css`);
    assert.equal(hex.toUpperCase(), TOKENS.get(name).hex, `${name}: poster ${hex} ≠ global.css ${TOKENS.get(name).hex}`);
  }
  const used = new Set([...readFileSync(file(POSTER), 'utf8').matchAll(/#[0-9A-Fa-f]{6}\b/g)].map((m) => m[0].toUpperCase()));
  const tokens = new Set([...TOKENS.values()].map((t) => t.hex));
  assert.ok(used.size >= 10);
  for (const color of used) assert.ok(tokens.has(color), `${color} nu e un token`);
  for (const color of [...POSTER_COLORS.sheets, POSTER_COLORS.edge, POSTER_COLORS.outline]) {
    assert.ok(tokens.has(color), `${color} din POSTER_COLORS nu e un token`);
  }
  const of = (cls) => BUILDING_PAINT[cls][1];
  assert.deepEqual(['gl0', 'gl1', 'gl2', 'gl3', 'gl4'].map(of), ['fg', 'glass-1', 'glass-2', 'glass-3', 'glass-4'], 'sticla: fg + 4 trepte derivate');
  assert.deepEqual(['fr0', 'fr1', 'fr2', 'fr3'].map(of), ['tint-5', 'tint-3', 'tint-1', 'surface'], 'canturile');
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => of(`t${i}`)), ['tint-5', 'tint-4', 'tint-3', 'tint-2', 'tint-1', 'surface'], 'acoperișurile');
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => of(`j${i}`)), [0, 1, 2, 3, 4, 5].map((i) => of(`t${i}`)), 'conturul lipit = culoarea feței');
});

// Tokenii derivați (sticla clădirii): fiecare e egal cu formula din comentariul lui, aplicată pe tokenii de bază din același
// fișier. Formula: mix(a, b, t) = rotunjirea lui a + (b − a) · t, pe fiecare canal sRGB.
test('tokenii derivați glass-1…4 sunt egali cu formula din comentariu, pe tokenii de bază din global.css', () => {
  const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b, t) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  const base = (name) => {
    assert.ok(TOKENS.has(name), `tokenul de bază ${name} lipsește`);
    return TOKENS.get(name).hex;
  };
  const value = (name) => TOKENS.get(name).hex;
  const derived = ['glass-4', 'glass-3', 'glass-2', 'glass-1'];
  for (const name of derived) {
    const m = /mix\(([a-z0-9-]+), ([a-z0-9-]+), (\.\d+)\)/.exec(TOKENS.get(name)?.note ?? '');
    assert.ok(m, `${name}: comentariul nu conține formula mix(a, b, t)`);
    const [, a, b, t] = m;
    // un token derivat se bazează doar pe cei de bază sau pe un derivat definit înaintea lui (glass-4 întâi)
    for (const dep of [a, b]) assert.ok(!derived.includes(dep) || derived.indexOf(dep) < derived.indexOf(name), `${name}: depinde de ${dep}, definit mai jos`);
    assert.equal(value(name), mix(base(a), base(b), Number(t)), `${name} ≠ mix(${a}, ${b}, ${t})`);
  }
  assert.deepEqual(derived.map((n) => TOKENS.get(n).note.trim()), [
    '/* mix(fg-muted, accent, .30) */', '/* mix(fg, glass-4, .75) */', '/* mix(fg, glass-4, .50) */', '/* mix(fg, glass-4, .25) */',
  ]);
});

test('matricele foilor: rotația de hero (0.766, -0.3595, 0.6428, 0.4283), axa (500, 450), coborâre 15 pe foaie și muchie 7', () => {
  const svg = readFileSync(file(POSTER), 'utf8');
  const all = [...svg.matchAll(/transform="matrix\(([\d.\s-]+)\)"/g)].map((m) => m[1].split(' ').map(Number));
  assert.equal(all.length, 12);
  all.forEach((m, i) => {
    const level = Math.floor(i / 2);
    const expected = [0.766, -0.3595, 0.6428, 0.4283, 500, 450 + (5 - level) * 15 + (i % 2 ? 0 : 7)];
    expected.forEach((v, j) => assert.ok(Math.abs(m[j] - v) < 0.001, `foaia ${level}, a${j}: ${m[j]} față de ${v}`));
  });
});
