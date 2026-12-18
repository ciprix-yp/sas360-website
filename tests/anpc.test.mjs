import test from 'node:test';
import assert from 'node:assert/strict';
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
