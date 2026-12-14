// Posterul static al scenei „Macheta” și mărimea fișierelor ei (docs/design/implementare-B.md §4.3–4.4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { POSTER_COLORS, posterSvg } from '../scripts/macheta-poster.mjs';
import { SHEET_PATHS } from '../src/lib/macheta-geometry.js';

const file = (path) => new URL(`../${path}`, import.meta.url);
const POSTER = 'public/img/macheta.v1.svg';
const GATE = 'public/js/macheta.v1.js';

test('poarta de mișcare are sub 2 KB (2048 de octeți)', () => {
  assert.ok(statSync(file(GATE)).size < 2048, `${statSync(file(GATE)).size} octeți`);
});

test('posterul are cel mult 8 KB (8192 de octeți)', () => {
  assert.ok(statSync(file(POSTER)).size <= 8192, `${statSync(file(POSTER)).size} octeți`);
});

test('fișierul din repo e exact ce generează scriptul din aceleași căi (node scripts/macheta-poster.mjs)', () => {
  assert.equal(readFileSync(file(POSTER), 'utf8'), posterSvg());
});

test('posterul are câte o foaie pentru fiecare cale și cele șase nivele, fără script sau resurse externe', () => {
  const svg = readFileSync(file(POSTER), 'utf8');
  assert.equal(SHEET_PATHS.length, 6);
  for (let k = 0; k < SHEET_PATHS.length; k++) assert.ok(svg.includes(`id="s${k}"`), `foaia ${k}`);
  assert.equal((svg.match(/<use /g) ?? []).length, 12, 'muchia și fața fiecărei foi');
  assert.equal((svg.match(/<polygon /g) ?? []).length, 6, 'trei fețe vizibile pe fiecare dintre cele două corpuri');
  assert.ok(!/<script|href="https?:|xlink:href|<image/i.test(svg));
});

test('culorile posterului sunt tokenii din @theme (SVG-ul ca <img> nu poate citi variabilele CSS)', () => {
  const css = readFileSync(file('src/styles/global.css'), 'utf8');
  const tokens = new Set([...css.matchAll(/--color-[a-z0-9-]+:\s*(#[0-9A-Fa-f]{6})/g)].map((m) => m[1].toUpperCase()));
  const used = new Set([...readFileSync(file(POSTER), 'utf8').matchAll(/#[0-9A-Fa-f]{6}\b/g)].map((m) => m[0].toUpperCase()));
  assert.ok(used.size >= 6);
  for (const color of used) assert.ok(tokens.has(color), `${color} nu e un token`);
  for (const color of [...POSTER_COLORS.sheets, POSTER_COLORS.edge, POSTER_COLORS.outline, POSTER_COLORS.roof, POSTER_COLORS.south, POSTER_COLORS.west]) {
    assert.ok(tokens.has(color), `${color} din POSTER_COLORS nu e un token`);
  }
});

test('matricea planului din §4.4: matrix(0.766, -0.3595, 0.6428, 0.4283) înmulțită cu scara foii', () => {
  const svg = readFileSync(file(POSTER), 'utf8');
  const first = /transform="matrix\(([\d.\s-]+)\)"/.exec(svg)[1].split(' ').map(Number);
  const unit = (1000 * 0.95) / 460;
  const expected = [0.766, -0.3595, 0.6428, 0.4283].map((v) => v * unit);
  expected.forEach((v, i) => assert.ok(Math.abs(first[i] - v) < 0.01, `a${i}: ${first[i]} față de ${v}`));
});
