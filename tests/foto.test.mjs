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

test('foto: 17 fotografii, 47 de fișiere în public/img/foto/ (12 poze de panou au cel puțin trei lățimi), fără slotul renunțat', () => {
  assert.equal(FOTO_NAMES.length, 17);
  const large = FOTO_NAMES.filter((n) => fotoFiles(n).variants.length >= 3);
  assert.deepEqual(large.sort(), ['acasa-arh', 'acasa-top', 'arh-limite', 'arh-planuri', 'arh-renovare', 'soc-cerc', 'soc-macheta', 'soc-scoala', 'top-gnss', 'top-teren', 'ws-receptor', 'ws-unghi']);
  const expected = FOTO_NAMES.flatMap((n) => fotoFiles(n).variants.map((v) => v.src.split('/').at(-1))).sort();
  assert.equal(expected.length, 47);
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
  // top-subsol are varianta mare de 1440, nu de 1920.
  assert.equal(fotoFiles('top-subsol').width, 1440);
  assert.equal(fotoSrc('top-subsol', 1440), '/img/foto/top-subsol.v2.1440.webp');
  // Versiunea e per poză: cele neînlocuite rămân v1.
  assert.equal(fotoSrc('top-teren', 640), '/img/foto/top-teren.v1.640.webp');
});

test('foto: niciun fișier nu poartă metadate (doar chunk-uri de imagine: fără EXIF, XMP, ICCP sau VP8X)', () => {
  for (const name of FOTO_NAMES) {
    for (const v of fotoFiles(name).variants) {
      const buf = readFileSync(join(PUBLIC, v.src));
      assert.equal(buf.readUInt32LE(4) + 8, buf.length, `${v.src}: lungime RIFF`);
      const chunks = [];
      for (let i = 12; i + 8 <= buf.length; i += 8 + buf.readUInt32LE(i + 4) + (buf.readUInt32LE(i + 4) % 2)) chunks.push(buf.toString('ascii', i, i + 4));
      assert.deepEqual(chunks.filter((c) => c !== 'VP8 ' && c !== 'VP8L'), [], v.src);
    }
  }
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

test('foto: `sizes` din panou = lățimea la care se desenează poza (cadrul de 4:3; o poză mai lată e decupată pe laterale)', () => {
  const frame = '(min-width: 89rem) 716px, (min-width: 60rem) calc(50vw + 12px), 100vw';
  assert.equal(panelSizes(4 / 3), frame);
  assert.equal(panelSizes(1.32), frame);
  assert.equal(panelSizes(4 / 5), frame, 'o poză înaltă se întinde pe lățimea cadrului');
  assert.equal(panelSizes(3 / 2), '(min-width: 89rem) 806px, (min-width: 60rem) calc(56vw + 14px), 100vw');
  assert.equal(panelSizes(16 / 9), '(min-width: 89rem) 955px, (min-width: 60rem) calc(66vw + 16px), 100vw');
});

test('foto: CSS-ul — de la 60rem poza rămâne în grila de 80rem, în ambele variante', () => {
  const css = readFileSync(new URL('../src/styles/photo-panel.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const at = css.indexOf('@media (min-width: 60rem)');
  assert.ok(at >= 0, 'blocul de desktop');
  const rules = [...css.slice(css.indexOf('{', at) + 1).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim(),
    decls: new Map(body.split(';').map((d) => d.trim()).filter(Boolean).map((d) => [d.slice(0, d.indexOf(':')), d.slice(d.indexOf(':') + 1).trim()])),
  }));
  const rule = (selector) => {
    const found = rules.filter((r) => r.selector === selector);
    assert.equal(found.length, 1, selector);
    return found[0].decls;
  };
  const grid = rule('.svc-section.photo-panel > .section-container');
  assert.equal(grid.get('max-width'), 'calc(80rem + 2 * var(--margin))');
  assert.equal(grid.get('padding'), '0 var(--margin)');
  assert.equal(grid.get('grid-template-columns'), 'repeat(2, minmax(0, 1fr))');
  // Muchia exterioară: poza din stânga iese doar spre dreapta, cea din dreapta doar spre stânga.
  const left = rule('.photo-panel > .section-container > .photo-panel-media');
  assert.equal(left.get('grid-area'), '1 / 1 / 4 / 2');
  assert.equal(left.get('margin-right'), 'calc(-24px - var(--notch))');
  assert.equal(left.get('margin'), undefined);
  assert.equal(left.get('margin-left'), undefined);
  const right = rule('.photo-panel--end > .section-container > .photo-panel-media');
  assert.equal(right.get('grid-area'), '1 / 2 / 4 / 3');
  assert.equal(right.get('margin'), '0 0 0 calc(-24px - var(--notch))', 'margine negativă doar în stânga (spre interior)');
  // Nicio altă declarație de margine pe cadru (longhand, margin-inline-*, regulă nouă): altfel muchia exterioară se mută.
  const margins = rules
    .filter((r) => /\.photo-panel-media[^\s>]*$/.test(r.selector))
    .flatMap((r) => [...r.decls.keys()].filter((k) => k.startsWith('margin')).map((k) => `${r.selector} | ${k}`));
  assert.deepEqual(margins, [
    '.photo-panel > .section-container > .photo-panel-media | margin-right',
    '.photo-panel--end > .section-container > .photo-panel-media | margin',
  ]);
  // Cadrul: 4:3, plafonat în înălțime, cu lățimea impusă de coloană și lipit sub antet.
  const photo = rule('.photo-panel .photo');
  assert.equal(photo.get('aspect-ratio'), '4 / 3');
  assert.equal(photo.get('max-height'), 'calc(100svh - var(--nav-h) - 48px)');
  assert.equal(left.get('width'), 'calc(100% + 24px + var(--notch))');
  assert.equal(left.get('top'), 'calc(var(--nav-h) + 24px)');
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
