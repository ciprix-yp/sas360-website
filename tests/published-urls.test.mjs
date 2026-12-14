// Registrul adreselor publicate (src/lib/published-urls.js), fără build. Garda pe build-ul real e în tests/links-build.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PUBLISHED_URLS,
  permanentRedirectSources,
  registryShapeProblems,
  unservedPublishedUrls,
} from '../src/lib/published-urls.js';

test('registrul adreselor publicate e un array valid, gol azi', () => {
  assert.deepEqual([...PUBLISHED_URLS], []);
  assert.deepEqual(registryShapeProblems(PUBLISHED_URLS), []);
});

test('registrul: forma adreselor', () => {
  assert.deepEqual(registryShapeProblems(['/', '/servicii/', '/404']), []);
  for (const bad of ['servicii/', '/a b/', '/x//y/', '/x/{slug}/', '/x?a=1', '/x#a', 5, null]) {
    assert.equal(registryShapeProblems([bad]).length, 1, String(bad));
  }
  assert.match(registryShapeProblems(['/a/', '/a/'])[0], /dublată/);
  assert.equal(registryShapeProblems({}).length, 1);
});

test('registrul: redirecturile 301 exacte; 302, generice și comentariile nu contează', () => {
  const text = '# comentariu\n\n/vechi/ /nou/ 301\n/temporar /alta/ 302\n/fara-cod /alta/\n/blog/* /articole/:splat 301\n/:slug /x/ 301\n/alt /x/ 301\n';
  assert.deepEqual(permanentRedirectSources(text), ['/vechi/', '/alt']);
});

test('registrul: adresa neservită pică; pagină generată sau 301 (cu sau fără slash final) trece', () => {
  const exists = (url) => url === '/pagina/';
  assert.deepEqual(unservedPublishedUrls([], exists, ''), []);
  assert.deepEqual(unservedPublishedUrls(['/pagina/'], exists, ''), []);
  assert.deepEqual(unservedPublishedUrls(['/mutata/'], exists, '/mutata /pagina/ 301\n'), []);
  assert.deepEqual(unservedPublishedUrls(['/mutata'], exists, '/mutata/ /pagina/ 301\n'), []);
  const bad = unservedPublishedUrls(['/falsa/'], exists, '/falsa/ /pagina/ 302\n');
  assert.equal(bad.length, 1);
  assert.match(bad[0], /^\/falsa\/: /);
});
