// Pictograma pe sursă (public/), fără build: completează tests/og-build.mjs, care prinde doar culori hex de 6 cifre.
// Goluri acoperite: culori în orice notație (rgb(), hsl(), hex scurt, nume; numele le prinde și no-literal-colors),
// style/<style>, url(); element fără fill (negru implicit); resurse sau scripturi în SVG;
// directorul fișierului ICO (poziții și dimensiuni coerente, fiecare imagine e PNG sau BMP real).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(rel, import.meta.url));
const css = read('../src/styles/global.css').toString('utf8');
const inverse = /--color-surface-inverse:\s*(#[0-9A-Fa-f]{6})/.exec(css)[1].toUpperCase();
const surface = /--color-surface:\s*(#[0-9A-Fa-f]{6})/.exec(css)[1].toUpperCase();
const ALLOWED = new Set([inverse, surface, 'NONE']);

const svg = read('../public/favicon.svg').toString('utf8');
const PAINT = /\b(fill|stroke|stop-color|flood-color|lighting-color|color)\s*=\s*"([^"]*)"/gi;

test('favicon.svg: orice atribut de culoare e unul din cei doi tokeni (sau none), în orice notație', () => {
  const found = [...svg.matchAll(PAINT)];
  assert.ok(found.length >= 2, 'pictograma are cel puțin fundal și glif colorate');
  for (const [, attr, value] of found) {
    assert.ok(ALLOWED.has(value.trim().toUpperCase()), `${attr}="${value}" nu e un token (nume, rgb(), hex scurt, url() sunt interzise)`);
  }
});

test('favicon.svg: fără style, <style>, url() sau currentColor (culorile nu pot veni din altă parte)', () => {
  assert.ok(!/\sstyle\s*=/i.test(svg), 'atribut style');
  assert.ok(!/<style\b/i.test(svg), 'element <style>');
  assert.ok(!/url\s*\(/i.test(svg), 'url()');
  assert.ok(!/currentcolor/i.test(svg), 'currentColor');
});

test('favicon.svg: fiecare formă are fill explicit (altfel randarea e neagră implicit)', () => {
  const shapes = [...svg.matchAll(/<(rect|path|circle|ellipse|polygon|polyline|line)\b[^>]*>/gi)];
  assert.ok(shapes.length >= 2);
  for (const [tag, name] of shapes) assert.match(tag, /\sfill\s*=\s*"[^"]+"/i, `<${name}> fără fill`);
});

test('favicon.svg: fără script, evenimente, resurse externe sau foreignObject', () => {
  assert.ok(!/<script\b/i.test(svg), 'script');
  assert.ok(!/\son[a-z]+\s*=/i.test(svg), 'handler de eveniment');
  assert.ok(!/<(foreignObject|image|use)\b/i.test(svg), 'element care poate aduce resurse');
  assert.ok(!/\b(?:xlink:)?href\s*=/i.test(svg), 'href în SVG');
});

test('favicon.ico: director coerent — imagini în interiorul fișierului, dimensiuni care se potrivesc cu antetul PNG', () => {
  const b = read('../public/favicon.ico');
  assert.equal(b.readUInt16LE(0), 0, 'rezervat');
  assert.equal(b.readUInt16LE(2), 1, 'tip ICO');
  const n = b.readUInt16LE(4);
  assert.ok(n >= 1 && n <= 8, `număr de imagini rezonabil (${n})`);
  const seen = new Set();
  for (let i = 0; i < n; i += 1) {
    const e = 6 + 16 * i;
    const w = b[e] || 256; // 0 înseamnă 256
    const h = b[e + 1] || 256;
    const size = b.readUInt32LE(e + 8);
    const offset = b.readUInt32LE(e + 12);
    assert.ok(offset >= 6 + 16 * n, `#${i}: imaginea nu începe în director`);
    assert.ok(size > 0 && offset + size <= b.length, `#${i}: imaginea iese din fișier`);
    assert.equal(w, h, `#${i}: pătrat`);
    assert.ok(!seen.has(w), `#${i}: dimensiune duplicat ${w}`);
    seen.add(w);
    const img = b.subarray(offset, offset + size);
    if (img.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
      assert.equal(img.readUInt32BE(16), w, `#${i}: lățimea PNG ≠ directorul`);
      assert.equal(img.readUInt32BE(20), h, `#${i}: înălțimea PNG ≠ directorul`);
    } else {
      assert.equal(img.readUInt32LE(0), 40, `#${i}: nici PNG, nici antet BMP (BITMAPINFOHEADER)`);
    }
  }
  assert.ok(seen.has(32) || seen.has(48), 'include 32 sau 48 px, pe care îl cer browserele/crawlerele');
});
