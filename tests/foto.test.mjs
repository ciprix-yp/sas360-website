// Fotografiile generice (src/lib/foto.ts): fișierele din public/img/foto/ există cu dimensiunile declarate, harta de
// plasare e completă și o secțiune inexistentă oprește build-ul. Fără Astro; verificarea pe dist/ e în foto-build.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOTO_NAMES, HOME_COVERS, PLACEMENTS, TRIPTIC, assertPlacements, fotoFiles, fotoSrc, panelClasses, panelSizes, placementOf, ratioClass } from '../src/lib/foto.ts';
import { srcsetOf } from '../src/lib/technologies.ts';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));

/** Dimensiunile unui WebP, din antet (VP8, VP8L sau VP8X). */
export function webpSize(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`chunk WebP necunoscut: ${kind}`);
}

test('foto: 17 fotografii, 46 de fișiere în public/img/foto/ (11 poze de panou au cel puțin trei lățimi), fără slotul renunțat', () => {
  assert.equal(FOTO_NAMES.length, 17);
  const large = FOTO_NAMES.filter((n) => fotoFiles(n).variants.length >= 3);
  assert.deepEqual(large.sort(), ['acasa-arh', 'acasa-top', 'arh-limite', 'arh-planuri', 'arh-renovare', 'soc-cerc', 'soc-macheta', 'soc-scoala', 'top-gnss', 'top-teren', 'ws-unghi']);
  const expected = FOTO_NAMES.flatMap((n) => fotoFiles(n).variants.map((v) => v.src.split('/').at(-1))).sort();
  assert.equal(expected.length, 46);
  assert.deepEqual(readdirSync(join(PUBLIC, 'img', 'foto')).sort(), expected);
  assert.ok(!FOTO_NAMES.some((n) => n.startsWith('acasa-proces')));
});

test('foto: fiecare fișier are dimensiunile declarate (antetul WebP) și raportul din clasa cadrului', () => {
  const ratios = { 'photo--3x2': 3 / 2, 'photo--4x3': 4 / 3, 'photo--4x5': 4 / 5, 'photo--16x9': 16 / 9 };
  for (const name of FOTO_NAMES) {
    const files = fotoFiles(name);
    assert.equal(files.src, files.variants.at(-1).src, `${name}: src = varianta cea mare`);
    for (const v of files.variants) {
      const real = webpSize(readFileSync(join(PUBLIC, v.src)));
      assert.deepEqual([v.width, v.height], [real.width, real.height], `${name} ${v.src}`);
      assert.ok(Math.abs(v.width / v.height - ratios[ratioClass(name)]) < 0.01, `${name}: raport`);
    }
    assert.match(srcsetOf(files), /^\S+\.640\.webp 640w(?:, \S+\.\d+\.webp \d+w){1,3}$/, name);
    const widths = files.variants.map((v) => v.width);
    assert.deepEqual(widths, [...new Set(widths)].sort((a, b) => a - b), `${name}: lățimi crescătoare, fără dubluri`);
  }
  // Poza eager de pe /servicii/ e elementul LCP pe desktop: varianta mare rămâne sub 80 KiB (cu 215 KB, LCP creștea cu ~0,3 s la 10 Mbps).
  assert.ok(readFileSync(join(PUBLIC, fotoFiles('acasa-arh').src)).length < 80 * 1024, 'acasa-arh 1920: greutate');
  // top-subsol are varianta mare de 1152, nu de 1280.
  assert.equal(fotoFiles('top-subsol').width, 1152);
  assert.equal(fotoSrc('top-subsol', 1152), '/img/foto/top-subsol.v1.1152.webp');
});

test('foto: harta plasează fiecare fotografie exact o dată (în afară de coperțile reutilizate pe /servicii/ și Acasă)', () => {
  const placed = [
    ...Object.values(PLACEMENTS).flatMap((page) => Object.values(page).map((p) => p.foto)),
    ...TRIPTIC,
    ...Object.values(HOME_COVERS),
  ];
  assert.deepEqual([...new Set(placed)].sort(), [...FOTO_NAMES].sort(), 'toate fotografiile sunt plasate');
  const once = placed.filter((n) => !Object.values(HOME_COVERS).includes(n));
  assert.equal(new Set(once).size, once.length, 'fără dubluri în afara coperților');
  assert.equal(TRIPTIC.length, 3);
});

test('foto: un id din hartă fără secțiune pe pagină oprește build-ul, cu mesaj clar', () => {
  const ids = Object.keys(PLACEMENTS.arhitectura);
  const sections = ids.map((id) => ({ id }));
  assert.doesNotThrow(() => assertPlacements('arhitectura', sections));
  assert.throws(() => assertPlacements('arhitectura', sections.slice(1)), /secțiunea „de-la-cladire-la-date”, dar secțiunea nu există/);
  // Hub-ul verifică doar serviciile publicabile.
  assert.doesNotThrow(() => assertPlacements('servicii', [{ id: 'arhitectura' }], ['arhitectura']));
  assert.throws(() => assertPlacements('servicii', [{ id: 'arhitectura' }], ['arhitectura', 'topografie']), /„topografie”/);
});

test('foto: o secțiune are cel mult o poză; panourile alternează stânga / dreapta în ordinea din pagină', () => {
  assert.equal(placementOf('arhitectura', 'releveu')?.foto, 'arh-renovare');
  assert.equal(placementOf('arhitectura', 'inexistent'), null);
  assert.deepEqual([...panelClasses(['a', 'b', 'c'])], [['a', 'photo-panel'], ['b', 'photo-panel photo-panel--end'], ['c', 'photo-panel']]);
  assert.equal(panelClasses([]).size, 0);
});

test('foto: `sizes` din panou = lățimea la care se desenează poza (cadrul de cel puțin 1,32; o poză mai lată e decupată pe laterale)', () => {
  assert.equal(panelSizes(1.32), '(min-width: 89rem) calc(50vw + 97px), (min-width: 60rem) 58vw, 100vw');
  assert.equal(panelSizes(4 / 5), panelSizes(1.32), 'o poză înaltă se întinde pe lățimea cadrului');
  assert.equal(panelSizes(16 / 9), '(min-width: 89rem) calc(68vw + 131px), (min-width: 60rem) 78vw, 100vw');
});

test('foto: un telefon de 390 px cu DPR 3 nu ia varianta de 1.920 (100vw = 1.170 px, prima variantă suficientă e cea de cel mult 1.440)', () => {
  for (const p of Object.values(PLACEMENTS).flatMap((page) => Object.values(page))) {
    const files = fotoFiles(p.foto);
    assert.ok(panelSizes(files.width / files.height).endsWith(', 100vw'), p.foto);
    const picked = files.variants.find((v) => v.width >= 390 * 3) ?? files.variants.at(-1);
    assert.ok(picked.width <= 1440, `${p.foto}: ${picked.width}`);
  }
});

test('foto: CSS-ul — panoul nu folosește lățimi în vw (bara de derulare), iar punctele de interes sunt pe fotografii existente', () => {
  const css = readFileSync(new URL('../src/styles/photo-panel.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /(?:^|[\s;{])(?:width|min-width|max-width|margin[a-z-]*)\s*:[^;]*vw/m);
  const global = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  const focus = [...global.matchAll(/\[data-foto="([a-z0-9-]+)"\]/g)].map((m) => m[1]);
  assert.ok(focus.includes('acasa-arh'), 'decupajul fără pata întunecată');
  for (const name of focus) assert.ok(FOTO_NAMES.includes(name), name);
});
