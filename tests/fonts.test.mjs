// Fonturile direcției B (docs/design/implementare-B.md §1.3): cinci fișiere woff2, câte unul pe greutate, subsetate pe
// Latin + diacriticele românești + punctuația folosită, în total ≤ 110 KB. Testul citește tabela `cmap` din fiecare
// woff2 (container WOFF2 → brotli → cmap, fără dependențe) și cere fiecare caracter necesar, inclusiv U+0218–U+021B.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const FONT_DIR = join(ROOT, 'public/fonts');
const CSS = readFileSync(join(ROOT, 'src/styles/global.css'), 'utf8');

export const FONT_FILES = [
  'space-grotesk-600.woff2',
  'space-grotesk-700.woff2',
  'inter-400.woff2',
  'inter-500.woff2',
  'ibm-plex-mono-400.woff2',
];
const BUDGET_BYTES = 110 * 1024;

// Tagurile cunoscute din specificația WOFF2 (indexul din flags → tag); doar cele de care avem nevoie ca să sărim tabele.
const KNOWN_TAGS = [
  'cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG',
  'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC',
  'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc',
  'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat',
  'Gloc', 'Feat', 'Sill',
];

/** Mulțimea codurilor Unicode mapate (glifă ≠ 0) de tabela cmap dintr-un fișier woff2. */
export function woff2CodePoints(buffer) {
  assert.equal(buffer.toString('latin1', 0, 4), 'wOF2', 'nu e woff2');
  const numTables = buffer.readUInt16BE(12);
  const compressedSize = buffer.readUInt32BE(20);
  let pos = 48;
  const readBase128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = buffer[pos++];
      value = value * 128 + (byte & 0x7f);
      if ((byte & 0x80) === 0) return value;
    }
    throw new Error('UIntBase128 invalid');
  };
  const tables = [];
  for (let i = 0; i < numTables; i++) {
    const flags = buffer[pos++];
    const index = flags & 0x3f;
    const version = flags >> 6;
    let tag;
    if (index === 63) {
      tag = buffer.toString('latin1', pos, pos + 4);
      pos += 4;
    } else tag = KNOWN_TAGS[index];
    const origLength = readBase128();
    const transformed = tag === 'glyf' || tag === 'loca' ? version !== 3 : version !== 0;
    const length = transformed ? readBase128() : origLength;
    tables.push({ tag, length });
  }
  const data = brotliDecompressSync(buffer.subarray(pos, pos + compressedSize));
  let offset = 0;
  let cmapAt = -1;
  for (const table of tables) {
    if (table.tag === 'cmap') cmapAt = offset;
    offset += table.length;
  }
  assert.notEqual(cmapAt, -1, 'fără tabela cmap');
  const cmap = data.subarray(cmapAt);
  const records = cmap.readUInt16BE(2);
  let sub4;
  let sub12;
  for (let i = 0; i < records; i++) {
    const platform = cmap.readUInt16BE(4 + 8 * i);
    const encoding = cmap.readUInt16BE(6 + 8 * i);
    const at = cmap.readUInt32BE(8 + 8 * i);
    const format = cmap.readUInt16BE(at);
    if (platform === 3 && encoding === 10 && format === 12) sub12 = at;
    if (format === 4 && (platform === 3 || platform === 0) && sub4 === undefined) sub4 = at;
  }
  const out = new Set();
  if (sub12 !== undefined) {
    const groups = cmap.readUInt32BE(sub12 + 12);
    for (let g = 0; g < groups; g++) {
      const base = sub12 + 16 + 12 * g;
      const start = cmap.readUInt32BE(base);
      const end = cmap.readUInt32BE(base + 4);
      const glyph = cmap.readUInt32BE(base + 8);
      for (let c = start; c <= end; c++) if (glyph + (c - start) !== 0) out.add(c);
    }
    return out;
  }
  assert.notEqual(sub4, undefined, 'fără subtabel cmap utilizabil');
  const segX2 = cmap.readUInt16BE(sub4 + 6);
  const seg = segX2 / 2;
  const endAt = sub4 + 14;
  const startAt = endAt + segX2 + 2;
  const deltaAt = startAt + segX2;
  const rangeAt = deltaAt + segX2;
  for (let s = 0; s < seg; s++) {
    const end = cmap.readUInt16BE(endAt + 2 * s);
    const start = cmap.readUInt16BE(startAt + 2 * s);
    const delta = cmap.readUInt16BE(deltaAt + 2 * s);
    const range = cmap.readUInt16BE(rangeAt + 2 * s);
    for (let c = start; c <= end && c !== 0xffff; c++) {
      let glyph;
      if (range === 0) glyph = (c + delta) & 0xffff;
      else {
        const at = rangeAt + 2 * s + range + 2 * (c - start);
        glyph = cmap.readUInt16BE(at);
        if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
      }
      if (glyph !== 0) out.add(c);
    }
  }
  return out;
}

/** Caracterele cerute: literele românești, ghilimelele și semnele din specificație, ASCII, Latin-1 pentru nume. */
const REQUIRED = new Map([
  ['Ș ș Ț ț (virgulă)', [0x0218, 0x0219, 0x021a, 0x021b]],
  ['Ă ă', [0x0102, 0x0103]],
  ['Â â Î î', [0xc2, 0xe2, 0xce, 0xee]],
  ['„ ” “ ’', [0x201e, 0x201d, 0x201c, 0x2019]],
  ['– — … · © € §', [0x2013, 0x2014, 0x2026, 0xb7, 0xa9, 0x20ac, 0xa7]],
  ['ASCII imprimabil', Array.from({ length: 0x7e - 0x20 + 1 }, (_, i) => 0x20 + i)],
  ['Latin-1 (nume maghiare și străine: á é í ó ö ú ü ő ű)', [0xe1, 0xe9, 0xed, 0xf3, 0xf6, 0xfa, 0xfc, 0x0151, 0x0171]],
  ['ș ț cu sedilă (taste vechi): ş ţ Ş Ţ', [0x015f, 0x0163, 0x015e, 0x0162]],
]);

for (const file of FONT_FILES) {
  test(`font ${file}: conține diacriticele românești, ghilimelele și semnele din specificație`, () => {
    const codes = woff2CodePoints(readFileSync(join(FONT_DIR, file)));
    for (const [label, list] of REQUIRED) {
      const missing = list.filter((c) => !codes.has(c)).map((c) => `U+${c.toString(16).toUpperCase().padStart(4, '0')}`);
      assert.deepEqual(missing, [], `${file}: lipsesc ${label}: ${missing.join(' ')}`);
    }
  });
}

test('fonturi: exact cinci woff2 + OFL.txt în public/fonts, fără Barlow', () => {
  const files = readdirSync(FONT_DIR).sort();
  assert.deepEqual(files, ['OFL.txt', ...FONT_FILES].sort());
  assert.ok(!readdirSync(FONT_DIR).some((f) => f.toLowerCase().includes('barlow')));
  assert.match(readFileSync(join(FONT_DIR, 'OFL.txt'), 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/);
});

test(`fonturi: total ≤ ${BUDGET_BYTES} de octeți (110 KB)`, () => {
  const total = FONT_FILES.reduce((sum, f) => sum + statSync(join(FONT_DIR, f)).size, 0);
  assert.ok(total <= BUDGET_BYTES, `${total} octeți > ${BUDGET_BYTES}`);
});

test('global.css: un @font-face pe fișier, font-display: swap, fără Barlow, rezerve de metrici pentru fiecare familie', () => {
  const faces = CSS.match(/@font-face\s*\{[^}]*\}/g) ?? [];
  const real = faces.filter((f) => f.includes('url('));
  assert.equal(real.length, 5);
  for (const file of FONT_FILES) assert.ok(real.some((f) => f.includes(`url(/fonts/${file})`)), `@font-face pentru ${file}`);
  for (const face of real) assert.ok(face.includes('font-display: swap'), face);
  assert.ok(!CSS.includes('Barlow'));
  const fallbacks = faces.filter((f) => f.includes('local('));
  for (const family of ['Inter Fallback', 'Space Grotesk Fallback', 'IBM Plex Mono Fallback']) {
    const mine = fallbacks.filter((f) => f.includes(`"${family}"`));
    assert.ok(mine.length >= 1, family);
    for (const face of mine) {
      for (const prop of ['size-adjust', 'ascent-override', 'descent-override', 'line-gap-override']) {
        assert.ok(face.includes(`${prop}:`), `${family}: lipsește ${prop}`);
      }
    }
  }
  // greutățile cu două rezerve (Inter 400/500, Space Grotesk 600/700) au câte o rezervă pe greutate
  assert.equal(fallbacks.filter((f) => f.includes('"Inter Fallback"')).length, 2);
  assert.equal(fallbacks.filter((f) => f.includes('"Space Grotesk Fallback"')).length, 2);
});

test('global.css: familiile din @theme pun fontul real, apoi rezerva cu metrici potrivite', () => {
  assert.match(CSS, /--font-display:\s*"Space Grotesk",\s*"Space Grotesk Fallback"/);
  assert.match(CSS, /--font-sans:\s*"Inter",\s*"Inter Fallback"/);
  assert.match(CSS, /--font-mono:\s*"IBM Plex Mono",\s*"IBM Plex Mono Fallback"/);
});

test('BaseLayout: preload doar pentru Inter 400 și Space Grotesk 700, cu crossorigin, fișiere care există', () => {
  const layout = readFileSync(join(ROOT, 'src/layouts/BaseLayout.astro'), 'utf8');
  const links = layout.match(/<link rel="preload"[^>]*>/g) ?? [];
  assert.equal(links.length, 2);
  const hrefs = links.map((l) => l.match(/href="([^"]+)"/)[1]).sort();
  assert.deepEqual(hrefs, ['/fonts/inter-400.woff2', '/fonts/space-grotesk-700.woff2']);
  for (const link of links) {
    assert.ok(link.includes('as="font"') && link.includes('type="font/woff2"') && link.includes('crossorigin'), link);
  }
  for (const href of hrefs) assert.ok(existsSync(join(ROOT, 'public', href)), href);
});

// Mutație (verificată o dată): un subset făcut fără U+0219 (ș) face testul de mai sus să pice cu „lipsesc Ș ș Ț ț”.
test('ajutor: cititorul de cmap găsește literele românești într-un fișier real și respinge un fișier care nu e woff2', () => {
  const codes = woff2CodePoints(readFileSync(join(FONT_DIR, 'inter-400.woff2')));
  assert.ok(codes.has(0x219) && codes.has(0x21b) && codes.has(0x103));
  assert.ok(!codes.has(0x4e2d), 'ideogramă chinezească: nu trebuie să fie în subset');
  assert.throws(() => woff2CodePoints(Buffer.from('nu e un font, doar text de patruzeci și opt de octeți!!')));
});
