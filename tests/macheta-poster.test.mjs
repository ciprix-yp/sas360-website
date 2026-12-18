// Posterul static al scenei „Macheta” (clădirea „Spirala”, ADR-0020) și mărimea fișierelor ei (docs/design/implementare-B.md §4.3–4.4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { POSTER_COLORS, TOKEN_HEX, posterBuilding, posterSvg } from '../scripts/macheta-poster.mjs';
import { BUILDING_PAINT, buildingSvg } from '../src/lib/macheta-building.js';
import { SHEET_PATHS } from '../src/lib/macheta-geometry.js';

const file = (path) => new URL(`../${path}`, import.meta.url);
const POSTER = 'public/img/macheta.v2.svg';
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

test('structura clădirii: aceeași `buildingSvg()` ca în scenă, ordinea de desen, umbra, 17 etaje de capace, montanți și lamele', () => {
  const svg = readFileSync(file(POSTER), 'utf8');
  const building = buildingSvg();
  assert.ok(svg.endsWith(`${posterBuilding()}</svg>\n`), 'clădirea din poster = buildingSvg(), cu clasele înlocuite de atribute');
  const paths = [...building.matchAll(/<path\b[^>]*>/g)].map((m) => m[0]);
  const withClass = (c) => paths.filter((p) => p.includes(` class="${c}"`));
  assert.equal(withClass('sh').length, 2, 'umbra pe platou și umbra pe podium');
  assert.ok(withClass('ml').length === 2, 'montanții podiumului și ai etajelor');
  assert.equal(withClass('lv').length, 1, 'lamelele coroanei');
  assert.equal(withClass('pp').length, 2, 'parapetele podiumului și coroanei');
  // capacele: 17 etaje × (sticlă retrasă + placă) + podium + coroană = 36 de contururi `M…z`
  const tops = paths.filter((p) => /\bclass="fr2"/.test(p) && /stroke="none"/.test(p));
  assert.equal(tops.length, 1, 'capacele plăcilor fără contur într-o singură cale');
  // 17 etaje × 2 capace (sticlă retrasă și placă) − ultimul capac, care își păstrează conturul într-o cale separată
  assert.equal((tops[0].match(/z/g) ?? []).length, 17 * 2 - 1);
  const order = ['class="sh"', 'class="gl', 'class="fr', 'class="ml"', 'class="lv"'].map((s) => building.indexOf(s));
  assert.ok(order.every((v) => v >= 0), 'toate straturile există');
  assert.ok(building.indexOf('class="sh"') < building.indexOf('class="gl'), 'umbra se desenează înaintea sticlei');
  assert.ok(!/<script|style=|<image/i.test(building));
  assert.ok(!/#[0-9A-Fa-f]{3,8}\b/.test(building), 'clădirea nu poartă culori literale: doar clase');
});

test('fiecare clasă din clădire are o regulă în macheta.css (legată de token), iar în poster elementul poartă atributul fill/stroke cu valoarea aceluiași token', () => {
  const css = readFileSync(file('src/styles/macheta.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const poster = readFileSync(file(POSTER), 'utf8');
  const used = new Set([...buildingSvg().matchAll(/\bclass="([a-z0-9]+)"/g)].map((m) => m[1]));
  for (const cls of used) assert.ok(cls in BUILDING_PAINT, `clasa ${cls} nu e în BUILDING_PAINT`);
  for (const [cls, [prop, token]] of Object.entries(BUILDING_PAINT)) {
    assert.ok(TOKENS.has(token), `tokenul ${token} nu există în global.css`);
    assert.ok(used.has(cls), `clasa ${cls} din BUILDING_PAINT nu e folosită`);
    assert.ok(css.includes(`.bld .${cls} { ${prop}: var(--color-${token}); }`), `macheta.css: .bld .${cls} → ${prop}: var(--color-${token})`);
  }
  // CSP-ul `style-src 'self'` (public/_headers) poate bloca un <style> dintr-un SVG încărcat ca imagine: posterul nu are
  // <style> și nici clase, ci atribute de prezentare pe fiecare element al clădirii.
  assert.equal((poster.match(/<style\b/gi) ?? []).length, 0, 'posterul nu are elemente <style>');
  assert.ok(!/\sclass=/i.test(poster), 'posterul nu are clase');
  // fiecare element al clădirii: clasa lui devine `prop="#hex"` al tokenului din global.css (nu din TOKEN_HEX)
  const expected = buildingSvg().replace(/\bclass="([a-z0-9]+)"/g, (_, cls) => {
    const [prop, token] = BUILDING_PAINT[cls];
    return `${prop}="${TOKENS.get(token).hex}"`;
  });
  assert.ok(poster.toUpperCase().endsWith(`${expected}</svg>\n`.toUpperCase()), 'atributele clădirii = tokenii din global.css');
  const elements = [...buildingSvg().matchAll(/<(?:path|g)\b[^>]*\bclass="([a-z0-9]+)"[^>]*>/g)];
  assert.ok(elements.length > 20);
  for (const [tag, cls] of elements) {
    const [prop, token] = BUILDING_PAINT[cls];
    const painted = tag.replace(`class="${cls}"`, `${prop}="${TOKENS.get(token).hex}"`);
    assert.ok(poster.toUpperCase().includes(painted.toUpperCase()), `poster: ${cls} → ${prop}="${TOKENS.get(token).hex}"`);
  }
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
  for (const color of [...POSTER_COLORS.sheets, POSTER_COLORS.edge, POSTER_COLORS.outline, ...POSTER_COLORS.glass, ...POSTER_COLORS.frame]) {
    assert.ok(tokens.has(color), `${color} din POSTER_COLORS nu e un token`);
  }
  assert.equal(POSTER_COLORS.glass.length, 5, 'sticla: fg + 4 trepte derivate');
  assert.equal(POSTER_COLORS.frame.length, 4, 'rama: tint-5, tint-3 (mijlocul), tint-1, surface');
  assert.equal(POSTER_COLORS.frame[1], TOKENS.get('tint-3').hex, 'rama din mijloc = tint-3 (fără token nou)');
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

test('matricea planului din §4.4: matrix(0.766, -0.3595, 0.6428, 0.4283) înmulțită cu scara foii', () => {
  const svg = readFileSync(file(POSTER), 'utf8');
  const first = /transform="matrix\(([\d.\s-]+)\)"/.exec(svg)[1].split(' ').map(Number);
  const unit = (1000 * 0.95) / 460;
  const expected = [0.766, -0.3595, 0.6428, 0.4283].map((v) => v * unit);
  expected.forEach((v, i) => assert.ok(Math.abs(first[i] - v) < 0.01, `a${i}: ${first[i]} față de ${v}`));
});
