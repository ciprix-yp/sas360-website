// Fotografiile generice (src/lib/foto.ts): fișierele din public/img/foto/ există cu dimensiunile declarate, harta de
// plasare e completă și o secțiune inexistentă oprește build-ul. Fără Astro; verificarea pe dist/ e în foto-build.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOTO_NAMES, HOME_COVERS, PLACEMENTS, SIZES, TRIPTIC, assertPlacements, fotoFiles, fotoSrc, placementsOf, ratioClass, sectionClass, segments } from '../src/lib/foto.ts';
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

test('foto: 17 fotografii, 34 de fișiere în public/img/foto/, fără slotul renunțat', () => {
  assert.equal(FOTO_NAMES.length, 17);
  const expected = FOTO_NAMES.flatMap((n) => fotoFiles(n).variants.map((v) => v.src.split('/').at(-1))).sort();
  assert.equal(expected.length, 34);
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
    assert.match(srcsetOf(files), /^\S+\.640\.webp 640w, \S+\.\d+\.webp \d+w$/, name);
  }
  // top-subsol are varianta mare de 1152, nu de 1280.
  assert.equal(fotoFiles('top-subsol').width, 1152);
  assert.equal(fotoSrc('top-subsol', 1152), '/img/foto/top-subsol.v1.1152.webp');
});

test('foto: harta plasează fiecare fotografie exact o dată (în afară de coperțile reutilizate pe /servicii/ și Acasă)', () => {
  const placed = [
    ...Object.values(PLACEMENTS).flatMap((page) => Object.values(page).flat().map((p) => p.foto)),
    ...TRIPTIC,
    ...Object.values(HOME_COVERS),
  ];
  assert.deepEqual([...new Set(placed)].sort(), [...FOTO_NAMES].sort(), 'toate fotografiile sunt plasate');
  const once = placed.filter((n) => !Object.values(HOME_COVERS).includes(n));
  assert.equal(new Set(once).size, once.length, 'fără dubluri în afara coperților');
  assert.equal(TRIPTIC.length, 3);
  assert.ok(SIZES.inline.length > 0 && SIZES.band.length > 0);
});

test('foto: un id din hartă fără secțiune pe pagină oprește build-ul, cu mesaj clar', () => {
  const ids = Object.keys(PLACEMENTS.arhitectura);
  const sections = ids.map((id) => ({ id, blocks: [1, 2, 3, 4] }));
  assert.doesNotThrow(() => assertPlacements('arhitectura', sections));
  assert.throws(() => assertPlacements('arhitectura', sections.slice(1)), /secțiunea „de-la-cladire-la-date”, dar secțiunea nu există/);
  assert.throws(() => assertPlacements('arhitectura', sections.map((s) => ({ ...s, blocks: [] }))), /cere 1 blocuri/);
  // Hub-ul verifică doar serviciile publicabile.
  assert.doesNotThrow(() => assertPlacements('servicii', [{ id: 'arhitectura', blocks: [] }], ['arhitectura']));
  assert.throws(() => assertPlacements('servicii', [{ id: 'arhitectura', blocks: [] }], ['arhitectura', 'topografie']), /„topografie”/);
});

test('foto: segmentele pun poza după numărul cerut de blocuri; clasa de layout vine din hartă', () => {
  const blocks = ['a', 'b', 'c'];
  const segs = segments(blocks, placementsOf('arhitectura', 'releveu', 'inline'));
  assert.deepEqual(segs.map((s) => [s.blocks, s.photo?.foto ?? null]), [[['a', 'b'], 'arh-renovare'], [['c'], null]]);
  assert.deepEqual(segments(blocks, []).map((s) => s.blocks), [blocks]);
  assert.equal(sectionClass('topografie', 'cunoaste-terenul'), 'svc-section--band');
  assert.equal(sectionClass('arhitectura', 'limite'), 'svc-section--side');
  assert.equal(sectionClass('arhitectura', 'releveu'), '');
  assert.equal(sectionClass('arhitectura', 'inexistent'), '');
});
