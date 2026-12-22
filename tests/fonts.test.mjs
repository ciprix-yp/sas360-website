// Fonturile direcției B (docs/design/implementare-B.md §1.3, §5): șase fișiere woff2, în total ≤ 110 KB. Space Grotesk
// și Inter: câte un subset pe greutate (Latin + diacriticele românești + punctuația folosită). IBM Plex Mono are
// Reserved Font Name „Plex”, deci se livrează nemodificat (latin + latin-ext), nu subsetat. Testul citește tabela `cmap` din fiecare
// woff2 (container WOFF2 → brotli → cmap, fără dependențe) și cere fiecare caracter necesar, inclusiv U+0218–U+021B.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { FONT_DIR, FONT_FILES, PLEX_FILES, ROOT, SUBSET_FILES, woff2CodePoints } from './fonts-helpers.mjs';

const CSS = readFileSync(join(ROOT, 'src/styles/global.css'), 'utf8');
const BUDGET_BYTES = 110 * 1024;
/** Fonturile care dau rândurile din hero (text, butoane, titlu): `optional` + preload, fără schimbare după prima afișare (ADR-0029). */
const HERO_FONTS = ['inter-400.v1.woff2', 'inter-500.v1.woff2', 'space-grotesk-700.v1.woff2'];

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

function missingFrom(codes) {
  const out = [];
  for (const [label, list] of REQUIRED) {
    const missing = list.filter((c) => !codes.has(c)).map((c) => `U+${c.toString(16).toUpperCase().padStart(4, '0')}`);
    if (missing.length > 0) out.push(`${label}: ${missing.join(' ')}`);
  }
  return out;
}

for (const file of SUBSET_FILES) {
  test(`font ${file}: conține diacriticele românești, ghilimelele și semnele din specificație`, () => {
    const codes = woff2CodePoints(readFileSync(join(FONT_DIR, file)));
    assert.deepEqual(missingFrom(codes), [], file);
  });
}

test('IBM Plex Mono (nemodificat, latin + latin-ext): reuniunea fișierelor conține ș ț Ș Ț, ă, â î și ghilimelele românești', () => {
  const union = new Set();
  for (const file of PLEX_FILES) for (const c of woff2CodePoints(readFileSync(join(FONT_DIR, file)))) union.add(c);
  assert.deepEqual(missingFrom(union), []);
  // ș ț stau în latin-ext, nu în latin: de aceea două fișiere cu unicode-range
  const latin = woff2CodePoints(readFileSync(join(FONT_DIR, PLEX_FILES[0])));
  assert.ok(!latin.has(0x219) && !latin.has(0x21b), 'ș ț nu sunt în fișierul latin');
});

// SHA-256 ale fișierelor din @fontsource/ibm-plex-mono 5.3.2, fixate aici (sursă externă, nu valoarea din OFL.v1.txt:
// altfel testul ar fi circular).
const FONTSOURCE_SHA256 = {
  'ibm-plex-mono-400-latin.v1.woff2': '7ced53420784c93cecccb7c27237594f0e41e5a7990581565f0aef8eda9e9d2f',
  'ibm-plex-mono-400-latin-ext.v1.woff2': '7ba7a2b0f611cda114878d9412ed356481ee5232c7b188ac2fad4d01dd6c4263',
};
// `unicode-range` din fișierele CSS Fontsource 5.3.2 (latin și latin-ext), șir exact.
const FONTSOURCE_UNICODE_RANGE = {
  'ibm-plex-mono-400-latin.v1.woff2':
    'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  'ibm-plex-mono-400-latin-ext.v1.woff2':
    'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
};

test('IBM Plex Mono: fișierele au SHA-256 din Fontsource 5.3.2 (constante) și OFL.v1.txt le notează la fel', () => {
  const ofl = readFileSync(join(FONT_DIR, 'OFL.v1.txt'), 'utf8');
  for (const file of PLEX_FILES) {
    const sum = createHash('sha256').update(readFileSync(join(FONT_DIR, file))).digest('hex');
    assert.equal(sum, FONTSOURCE_SHA256[file], `${file}: nu e fișierul din Fontsource 5.3.2`);
    assert.ok(ofl.includes(`${sum}  ${file}`), `${file}: SHA-256 ${sum} lipsește din OFL.v1.txt`);
  }
  assert.ok(ofl.includes('Copyright © 2017 IBM Corp. with Reserved Font Name "Plex"'));
  assert.ok(ofl.includes('MODIFICAT: NU'));
  assert.ok(ofl.includes('@fontsource/ibm-plex-mono 5.3.2'));
  for (const file of SUBSET_FILES) assert.ok(ofl.includes(file), `OFL.v1.txt nu pomenește ${file}`);
  assert.ok(ofl.includes('pyftsubset'), 'comanda de subsetare');
  assert.ok(!ofl.includes('nemodificate din pachetele Fontsource'), 'afirmația veche (fals pentru subseturi)');
});

test('fonturi: exact șase woff2 + OFL.v1.txt în public/fonts, fără Barlow', () => {
  const files = readdirSync(FONT_DIR).sort();
  assert.deepEqual(files, ['OFL.v1.txt', ...FONT_FILES].sort());
  assert.ok(!readdirSync(FONT_DIR).some((f) => f.toLowerCase().includes('barlow')));
  assert.match(readFileSync(join(FONT_DIR, 'OFL.v1.txt'), 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/);
});

test('fonturi: tot ce e în public/fonts are versiune în nume (regula /fonts/* are cache de o oră)', () => {
  for (const f of readdirSync(FONT_DIR)) assert.ok(f.includes('.v1.'), `${f}: fără versiune în nume`);
});

test(`fonturi: total ≤ ${BUDGET_BYTES} de octeți (110 KB)`, () => {
  const total = FONT_FILES.reduce((sum, f) => sum + statSync(join(FONT_DIR, f)).size, 0);
  assert.ok(total <= BUDGET_BYTES, `${total} octeți > ${BUDGET_BYTES}`);
});

test('global.css: un @font-face pe fișier, font-display pe rol, fără Barlow, rezerve de metrici pentru fiecare familie', () => {
  const faces = CSS.match(/@font-face\s*\{[^}]*\}/g) ?? [];
  const real = faces.filter((f) => f.includes('url('));
  assert.equal(real.length, 6);
  for (const file of FONT_FILES) assert.ok(real.some((f) => f.includes(`url(/fonts/${file})`)), `@font-face pentru ${file}`);
  // Plex: latin + latin-ext cu unicode-range, ca latin-ext (ș ț ă) să se descarce doar când e nevoie
  for (const file of PLEX_FILES) {
    const face = real.find((f) => f.includes(file));
    assert.ok(face.includes(`unicode-range: ${FONTSOURCE_UNICODE_RANGE[file]};`), `${file}: unicode-range diferă de Fontsource`);
  }
  // Fonturile din hero nu se schimbă după prima afișare (CLS, ADR-0029); restul rămân `swap`
  for (const file of FONT_FILES) {
    const face = real.find((f) => f.includes(file));
    const display = HERO_FONTS.includes(file) ? 'optional' : 'swap';
    assert.ok(face.includes(`font-display: ${display};`), `${file}: font-display trebuie să fie ${display}`);
  }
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

test('BaseLayout: preload exact pentru fonturile din hero (cele `optional`), cu crossorigin, fișiere care există', () => {
  const layout = readFileSync(join(ROOT, 'src/layouts/BaseLayout.astro'), 'utf8');
  const links = layout.match(/<link rel="preload"[^>]*>/g) ?? [];
  assert.equal(links.length, HERO_FONTS.length);
  const hrefs = links.map((l) => l.match(/href="([^"]+)"/)[1]).sort();
  assert.deepEqual(hrefs, HERO_FONTS.map((f) => `/fonts/${f}`).sort());
  for (const link of links) {
    assert.ok(link.includes('as="font"') && link.includes('type="font/woff2"') && link.includes('crossorigin'), link);
  }
  for (const href of hrefs) assert.ok(existsSync(join(ROOT, 'public', href)), href);
});

// Mutație (verificată o dată): un subset făcut fără U+0219 (ș) face testul de mai sus să pice cu „lipsesc Ș ș Ț ț”.
test('ajutor: cititorul de cmap găsește literele românești într-un fișier real și respinge un fișier care nu e woff2', () => {
  const codes = woff2CodePoints(readFileSync(join(FONT_DIR, 'inter-400.v1.woff2')));
  assert.ok(codes.has(0x219) && codes.has(0x21b) && codes.has(0x103));
  assert.ok(!codes.has(0x4e2d), 'ideogramă chinezească: nu trebuie să fie în subset');
  assert.throws(() => woff2CodePoints(Buffer.from('nu e un font, doar text de patruzeci și opt de octeți!!')));
});
