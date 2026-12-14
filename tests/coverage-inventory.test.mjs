import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Poarta de acoperire: `test:coverage` raportează doar fișierele încărcate de teste, deci un fișier nou în server/ sau
// src/lib/ fără niciun test ar trece tăcut. Aici, fiecare astfel de fișier trebuie importat (direct) de cel puțin un
// fișier din tests/, sau să fie o excepție explicită, cu motivul scris.
const ROOT = fileURLToPath(new URL('../', import.meta.url));

/** Fișierele care nu se pot importa într-un test Node, cu motivul. */
const EXCEPTIONS = new Map([
  ['src/lib/content.ts', 'depinde de `astro:content` (modul virtual Astro), indisponibil în node --test; schemele lui sunt testate prin content-schemas.ts'],
  ['src/lib/content-types.check.ts', 'verificare de tipuri rulată de `astro check`, nu cod executat'],
]);

/** @param {string} rel director relativ la rădăcină, @param {RegExp} include */
function listFiles(rel, include) {
  return readdirSync(join(ROOT, rel), { withFileTypes: true })
    .filter((entry) => entry.isFile() && include.test(entry.name))
    .map((entry) => `${rel}/${entry.name}`);
}

/** Textul tuturor fișierelor din tests/ (module de test și ajutătoare). */
function testsSource() {
  return listFiles('tests', /\.mjs$/).map((file) => readFileSync(join(ROOT, file), 'utf8')).join('\n');
}

/**
 * Este `file` (ex. src/lib/phone.js) importat de `source`? Se extrag specificările de import statice și dinamice, iar
 * una trebuie să se termine cu `/<dir>/<nume>` (cu sau fără extensie).
 * @param {string} source
 * @param {string} file
 */
function isImported(source, file) {
  const parts = file.split('/');
  const name = parts.pop().replace(/\.(js|ts)$/, '');
  const wanted = `/${parts.at(-1)}/${name}`;
  const specifiers = [...source.matchAll(/(?:from|import\s*\()\s*['"]([^'"]+)['"]/g)].map((m) => m[1].replace(/\.(js|ts)$/, ''));
  return specifiers.some((spec) => spec.endsWith(wanted));
}

const CODE_FILES = [...listFiles('server', /\.js$/), ...listFiles('src/lib', /\.(js|ts)$/)];

test('inventar: fiecare fișier din server/ și src/lib/ e importat de un test sau e o excepție cu motiv', () => {
  const source = testsSource();
  const missing = CODE_FILES.filter((file) => !EXCEPTIONS.has(file) && !isImported(source, file));
  assert.deepEqual(missing, [], `fișiere fără niciun test care să le importe (adaugă un test sau o excepție cu motiv):\n  ${missing.join('\n  ')}`);
});

test('inventar: excepțiile există și au motiv; nicio excepție nu e importată de fapt', () => {
  const source = testsSource();
  for (const [file, reason] of EXCEPTIONS) {
    assert.ok(CODE_FILES.includes(file), `${file}: excepție pentru un fișier care nu mai există`);
    assert.ok(reason.length > 10, `${file}: motiv lipsă`);
    assert.ok(!isImported(source, file), `${file}: e importat de un test, scoate excepția`);
  }
});

test('inventar: detectorul de importuri recunoaște formele folosite și respinge potrivirile false', () => {
  assert.ok(isImported("import { x } from '../src/lib/phone.js';", 'src/lib/phone.js'));
  assert.ok(isImported('import { x } from "../src/lib/seo.ts";', 'src/lib/seo.ts'));
  assert.ok(isImported("const m = await import('../server/lead.js');", 'server/lead.js'));
  assert.ok(!isImported("// ../src/lib/phone.js\nreadFileSync('../src/lib/phone.js')", 'src/lib/phone.js'));
  assert.ok(!isImported("import { x } from '../src/lib/phone-extra.js';", 'src/lib/phone.js'));
});
