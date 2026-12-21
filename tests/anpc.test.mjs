import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../public/img/anpc/sal-pictograma.v1.png', import.meta.url));

test('pictograma ANPC SAL: PNG valid, 201×50 (fișierul oficial, neschimbat), citit din IHDR', () => {
  const png = readFileSync(FILE);
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'semnătura PNG');
  assert.equal(png.toString('latin1', 12, 16), 'IHDR');
  assert.equal(png.readUInt32BE(16), 201, 'lățime');
  assert.equal(png.readUInt32BE(20), 50, 'înălțime');
  assert.equal(png.toString('latin1', png.length - 8, png.length - 4), 'IEND', 'fișier întreg');
});

// SHA-256 al fișierului oficial, descărcat de la https://www.anpc.ro/download/sal/SAL-PICTOGRAMA.png (QA, 2026-12-18).
// Fără el, orice alt PNG de 201×50 ar trece testul de mai sus (dimensiunile din IHDR nu dovedesc că e pictograma oficială).
const SAL_SHA256 = '22c8a45600aecb9db935d536691766a99b71f4ceb5153ce34681d8788c15d5ed';

test('pictograma ANPC SAL: octeții sunt ai fișierului oficial (SHA-256 fixat, 4520 de octeți)', () => {
  const png = readFileSync(FILE);
  assert.equal(png.length, 4520, 'dimensiunea fișierului');
  assert.equal(createHash('sha256').update(png).digest('hex'), SAL_SHA256, 'conținutul fișierului');
});

test('subsol: pictograma SAL se afișează nescalată (201×50, fără max-width care o comprimă) în Footer.astro', () => {
  const footer = readFileSync(fileURLToPath(new URL('../src/components/Footer.astro', import.meta.url)), 'utf8');
  const rule = footer.slice(footer.indexOf('.anpc-sal img'));
  const body = rule.slice(rule.indexOf('{') + 1, rule.indexOf('}'));
  assert.match(body, /width:\s*201px\s*;/, 'lățime fixă 201px');
  assert.match(body, /height:\s*50px\s*;/, 'înălțime fixă 50px');
  assert.match(body, /max-width:\s*none\s*;/, 'fără max-width care ar deforma imaginea');
});
