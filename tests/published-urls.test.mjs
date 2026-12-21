// Registrul adreselor publicate (src/lib/published-urls.js), fără build. Garda pe build-ul real e în tests/links-build.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PUBLISHED_URLS,
  isCanonicalUrl,
  permanentRedirectSources,
  registryShapeProblems,
  unservedPublishedUrls,
} from '../src/lib/published-urls.js';

test('registrul adreselor publicate e un array valid, cu cele 10 pagini live', () => {
  assert.deepEqual([...PUBLISHED_URLS].sort(), ['/', '/contact/', '/implicare-sociala/', '/legal/confidentialitate/', '/legal/cookies/', '/servicii/', '/servicii/arhitectura/', '/servicii/topografie/', '/tehnologii/', '/workshopuri/']);
  assert.deepEqual(registryShapeProblems(PUBLISHED_URLS), []);
});

test('registrul: forma adreselor', () => {
  assert.deepEqual(registryShapeProblems(['/', '/servicii/', '/servicii/scanare-3d/', '/proiecte/a1/']), []);
  // forma canonică a hărții: slash final, segmente kebab-case, fără majuscule, encoding, query, ancoră sau {slug}
  const bad = ['servicii/', '/servicii', '/404', '/a b/', '/x//y/', '/x/{slug}/', '/x?a=1', '/x#a', '/Servicii/', '/x_y/', '/-x/', '/x-/', '/x--y/', '/%C8%99/', '/ș/', '/a/./b/', '/../', '', '//', 5, null];
  for (const url of bad) assert.equal(registryShapeProblems([url]).length, 1, String(url));
  assert.ok(isCanonicalUrl('/') && !isCanonicalUrl(undefined));
  assert.match(registryShapeProblems(['/a/', '/a/'])[0], /dublată/);
  assert.equal(registryShapeProblems({}).length, 1);
});

test('registrul: redirecturile 301 exacte; 302, generice și comentariile nu contează', () => {
  const text = '# comentariu\n\n/vechi/ /nou/ 301\n/temporar /alta/ 302\n/fara-cod /alta/\n/blog/* /articole/:splat 301\n/:slug /x/ 301\n/alt /x/ 301\n';
  assert.deepEqual(permanentRedirectSources(text), ['/vechi/', '/alt']);
});

test('registrul: adresa neservită pică; pagină generată sau 301 cu sursa EXACTĂ trece', () => {
  const exists = (url) => url === '/pagina/';
  assert.deepEqual(unservedPublishedUrls([], exists, ''), []);
  assert.deepEqual(unservedPublishedUrls(['/pagina/'], exists, ''), []);
  assert.deepEqual(unservedPublishedUrls(['/mutata/'], exists, '/mutata/ /pagina/ 301\n'), []);
  // ambele forme cerute explicit: ambele reguli
  assert.deepEqual(unservedPublishedUrls(['/mutata/'], exists, '/mutata /pagina/ 301\n/mutata/ /pagina/ 301\n'), []);
  const bad = unservedPublishedUrls(['/falsa/'], exists, '/falsa/ /pagina/ 302\n');
  assert.equal(bad.length, 1);
  assert.match(bad[0], /^\/falsa\/: /);
});

test('registrul: potrivirea e exactă, fără toleranță la slash final (sursa fără slash nu acoperă adresa cu slash)', () => {
  const exists = () => false;
  // sursa `/mutata` (fără slash) nu acoperă `/mutata/`
  assert.equal(unservedPublishedUrls(['/mutata/'], exists, '/mutata /pagina/ 301\n').length, 1);
  // sursa `/mutata/` nu acoperă adresa fără slash (care nici nu e formă canonică, dar potrivirea e exactă oricum)
  assert.equal(unservedPublishedUrls(['/mutata'], exists, '/mutata/ /pagina/ 301\n').length, 1);
  assert.equal(unservedPublishedUrls(['/mutata/'], exists, '/Mutata/ /pagina/ 301\n').length, 1, 'sensibil la majuscule');
  assert.equal(unservedPublishedUrls(['/'], exists, '').length, 1);
});
