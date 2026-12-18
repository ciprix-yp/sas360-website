// Imaginea de distribuire și pictograma pe dist-ul real (SEO-04): fiecare pagină are og:image absolut, dimensiuni, alt și
// twitter:card; fișierele există, iar dimensiunile din antetul PNG (IHDR) se potrivesc cu cele declarate.
// NU are sufixul .test.mjs: e importat din capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openBuild, textFiles } from './legal-build.mjs';
import { decodeEntities } from './html-helpers.mjs';
import { t } from '../src/lib/i18n.ts';

const OG_URL = new URL('https://sas360.ro/img/og/sas360-og.v2.png');
const OG_MAX_BYTES = 200 * 1024;
const TAG = /<(meta|link)\b[^>]*>/gi;
const ATTR = /([a-z][a-z0-9:-]*)="([^"]*)"/gi; // Astro emite atributele cu ghilimele duble

/** Etichetele <meta>/<link> dintr-un HTML, fiecare ca obiect de atribute (valori decodate). */
function tags(html, name) {
  const out = [];
  for (const m of html.matchAll(TAG)) {
    if (m[1].toLowerCase() !== name) continue;
    const attrs = {};
    for (const a of m[0].matchAll(ATTR)) attrs[a[1].toLowerCase()] = decodeEntities(a[2]);
    out.push(attrs);
  }
  return out;
}

const metaContent = (html, key) => {
  const found = tags(html, 'meta').filter((t) => t.property === key || t.name === key);
  assert.equal(found.length, 1, `${key}: exact o etichetă (găsite ${found.length})`);
  return found[0].content;
};

/** Dimensiunile din antetul IHDR al unui PNG (semnătura de 8 octeți, apoi lungime, „IHDR”, lățime, înălțime). */
function pngSize(file) {
  const b = readFileSync(file);
  assert.equal(b.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file}: nu e PNG`);
  assert.equal(b.subarray(12, 16).toString('latin1'), 'IHDR');
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

const pages = () => {
  const dir = openBuild();
  return { dir, files: textFiles(dir).filter((f) => f.endsWith('.html')) };
};

test('fiecare pagină: og:image absolut, 1200 x 630, alt fără marcaje, twitter:card summary_large_image', { timeout: 300_000 }, () => {
  const { dir, files } = pages();
  assert.ok(files.length > 0);
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    const at = file.slice(dir.length);
    const image = new URL(metaContent(html, 'og:image'));
    assert.equal(image.origin, OG_URL.origin, `${at}: og:image pe domeniul site-ului`);
    assert.equal(image.pathname, OG_URL.pathname, `${at}: og:image`);
    assert.equal(metaContent(html, 'twitter:image') && new URL(metaContent(html, 'twitter:image')).pathname, OG_URL.pathname, `${at}: twitter:image`);
    assert.equal(metaContent(html, 'og:image:width'), '1200');
    assert.equal(metaContent(html, 'og:image:height'), '630');
    const alt = metaContent(html, 'og:image:alt');
    assert.ok(alt.trim().length > 0 && alt.length <= 120, `${at}: og:image:alt are 1-120 de caractere`);
    assert.ok(!alt.includes('{{'), `${at}: og:image:alt fără marcaje`);
    assert.ok(alt.includes(t('ro', 'footer.slogan')), `${at}: og:image:alt conține sloganul`);
    assert.equal(metaContent(html, 'twitter:card'), 'summary_large_image');
  }
});

test('imaginea de distribuire: fișierul există în dist, PNG 1200 x 630, cel mult 200 KB', { timeout: 300_000 }, () => {
  const { dir } = pages();
  const file = join(dir, ...OG_URL.pathname.split('/').filter(Boolean));
  const bytes = readFileSync(file).length; // pică dacă fișierul lipsește
  assert.ok(bytes <= OG_MAX_BYTES, `imaginea are ${bytes} octeți`);
  assert.deepEqual(pngSize(file), { width: 1200, height: 630 });
});

test('pictograma: etichetele duc la fișiere din dist cu dimensiunile declarate, fără data:', { timeout: 300_000 }, () => {
  const { dir, files } = pages();
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    const at = file.slice(dir.length);
    const links = tags(html, 'link');
    const icons = links.filter((l) => (l.rel ?? '').split(/\s+/).includes('icon'));
    assert.ok(icons.some((l) => l.type === 'image/svg+xml'), `${at}: pictogramă image/svg+xml`);
    assert.ok(icons.some((l) => l.type === 'image/png'), `${at}: pictogramă PNG`);
    for (const icon of icons) assert.ok(!icon.href.startsWith('data:'), `${at}: pictograma nu e data:`);
    const touch = links.filter((l) => l.rel === 'apple-touch-icon');
    assert.equal(touch.length, 1, `${at}: un apple-touch-icon`);
    for (const l of [...icons, ...touch]) {
      const path = new URL(l.href, 'https://sas360.ro/').pathname;
      const target = join(dir, ...path.split('/').filter(Boolean));
      // Fără verificare separată a existenței (cursă între verificare și citire): readFileSync pică dacă fișierul lipsește.
      if (l.type === 'image/svg+xml') {
        const svg = readFileSync(target, 'utf8');
        const box = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
        assert.ok(box && box[1] === box[2] && Number(box[1]) % 48 === 0, `${path}: pătrat, multiplu de 48`);
      } else {
        assert.ok(l.sizes, `${path}: PNG-ul declară sizes`);
        const [w, h] = l.sizes.split('x').map(Number);
        assert.deepEqual(pngSize(target), { width: w, height: h }, `${path}: dimensiunea declarată`);
        assert.equal(w, h, `${path}: pătrat`);
        if (touch.includes(l)) assert.equal(w, 180);
        else assert.equal(w % 48, 0, `${path}: multiplu de 48 (ghidul Google)`);
      }
    }
  }
});

test('favicon.svg: culorile sunt tokenii --color-surface-inverse și --color-surface', () => {
  const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  const inverse = /--color-surface-inverse:\s*(#[0-9A-Fa-f]{6})/.exec(css)[1].toUpperCase();
  const surface = /--color-surface:\s*(#[0-9A-Fa-f]{6})/.exec(css)[1].toUpperCase();
  const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
  const used = new Set([...svg.matchAll(/#[0-9A-Fa-f]{6}/g)].map((m) => m[0].toUpperCase()));
  assert.deepEqual([...used].sort(), [inverse, surface].sort());
});

test('/favicon.ico există în dist (nu mai e 404 pentru crawlerele care îl cer)', { timeout: 300_000 }, () => {
  const { dir } = pages();
  const b = readFileSync(join(dir, 'favicon.ico'));
  assert.equal(b.readUInt16LE(0), 0);
  assert.equal(b.readUInt16LE(2), 1, 'tip ICO');
  assert.ok(b.readUInt16LE(4) >= 1, 'cel puțin o imagine');
});
