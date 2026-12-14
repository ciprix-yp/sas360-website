// Ajutoare pentru tests/fonts.test.mjs (și pentru orice test care citește fonturile): lista fișierelor și cititorul de
// tabelă `cmap` dintr-un woff2 (container WOFF2 → brotli → cmap, fără dependențe). NU are sufixul .test.mjs.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const FONT_DIR = join(ROOT, 'public/fonts');

// Subseturile noastre (Space Grotesk și Inter, fără Reserved Font Name): fiecare fișier acoperă singur tot ce trebuie.
export const SUBSET_FILES = [
  'space-grotesk-600.v1.woff2',
  'space-grotesk-700.v1.woff2',
  'inter-400.v1.woff2',
  'inter-500.v1.woff2',
];
// IBM Plex Mono are Reserved Font Name „Plex”: fișierele Fontsource NEMODIFICATE (latin + latin-ext, unicode-range);
// caracterele necesare sunt cerute pe reuniunea lor. SHA-256 din public/fonts/OFL.v1.txt.
export const PLEX_FILES = ['ibm-plex-mono-400-latin.v1.woff2', 'ibm-plex-mono-400-latin-ext.v1.woff2'];
export const FONT_FILES = [...SUBSET_FILES, ...PLEX_FILES];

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
