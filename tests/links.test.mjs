// Teste fără build pentru garda de linkuri (tests/link-check.mjs) și registrul adreselor publicate
// (src/lib/published-urls.js), pe un dist sintetic. Testele pe build-ul real sunt în tests/links-build.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileForPath, hrefsOf, linkProblems, pageExists, pageUrlOf } from './link-check.mjs';
import {
  PUBLISHED_URLS,
  permanentRedirectSources,
  registryShapeProblems,
  unservedPublishedUrls,
} from '../src/lib/published-urls.js';

function withDist(files, run) {
  const dist = mkdtempSync(join(tmpdir(), 'site-links-'));
  try {
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dist, rel)), { recursive: true });
      writeFileSync(join(dist, rel), text);
    }
    return run(dist);
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
}

const page = (...hrefs) => `<html><body>${hrefs.map((h) => `<a href="${h}">x</a>`).join('')}</body></html>`;
const BASE = { 'index.html': page('/'), '404.html': page('/'), 'legal/cookies/index.html': page('/'), 'x.css': 'a{}', '_astro/a.js': '1' };

test('linkuri: toate adresele existente trec (pagină, slash final lipsă, fișier static, ancoră, relativ, extern)', () => {
  const files = {
    ...BASE,
    'index.html': page('/legal/cookies/', '/legal/cookies', '/x.css', '/#contact', '#sus', '/legal/cookies/#sectiune', '/404', 'legal/cookies/', '/_astro/a.js?v=1',
      'https://exemplu.ro/', 'http://exemplu.ro/', '//cdn.exemplu.ro/x', 'mailto:a@b.ro', 'tel:+40700000000', 'mailto:{{EMAIL_PUBLIC}}', 'data:,'),
  };
  assert.deepEqual(withDist(files, linkProblems), []);
});

test('linkuri: ruta planned (/despre/) pică, cu pagina și linkul numite', () => {
  const problems = withDist({ ...BASE, 'index.html': page('/despre/') }, linkProblems);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^\/: \/despre\/ /);
});

test('linkuri: ancora e permisă doar pe o pagină existentă', () => {
  const problems = withDist({ ...BASE, 'legal/cookies/index.html': page('/despre/#echipa', '/#ok') }, linkProblems);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^\/legal\/cookies\/: \/despre\/#echipa .*ancora #echipa/);
});

test('linkuri: schemă necunoscută, URL invalid, ieșire din dist/ și fișiere lipsă sunt probleme; extern și tel/mailto nu', () => {
  const problems = withDist({ ...BASE, 'index.html': page('javascript:void(0)', '/../secret', '/%2e%2e/secret', '/lipsa.css', '//[') }, linkProblems);
  assert.equal(problems.length, 4, problems.join('\n'));
  assert.match(problems[0], /schemă necunoscută/);
  assert.match(problems[3], /lipsa\.css/);
  withDist(BASE, (dist) => {
    // Calea brută din afara lui dist/ (și cu `..` codificat) nu se rezolvă niciodată.
    assert.equal(fileForPath(dist, '/../index.html'), null);
    assert.equal(fileForPath(dist, '/%2e%2e/index.html'), null);
  });
});

test('linkuri: hrefurile din script, stil și comentarii nu se numără', () => {
  const html = '<script>var a = \'<a href="/nu-exista/">\';</script><style>/* <a href="/nu-exista/"> */</style><!-- <a href="/nu-exista/"> --><a href="/">ok</a>';
  assert.deepEqual(hrefsOf(html), ['/']);
});

test('pageUrlOf, fileForPath și pageExists', () => {
  withDist(BASE, (dist) => {
    assert.equal(pageUrlOf(dist, join(dist, 'index.html')), '/');
    assert.equal(pageUrlOf(dist, join(dist, 'legal/cookies/index.html')), '/legal/cookies/');
    assert.equal(pageUrlOf(dist, join(dist, '404.html')), '/404');
    assert.equal(fileForPath(dist, '/legal/cookies/'), join(dist, 'legal/cookies/index.html'));
    assert.equal(fileForPath(dist, '/legal/cookies'), join(dist, 'legal/cookies/index.html'));
    assert.equal(fileForPath(dist, '/%E0%A4%A'), null, 'percent-encoding invalid');
    assert.equal(pageExists(dist, '/404'), true);
    assert.equal(pageExists(dist, '/x.css'), false, 'un fișier static nu e pagină');
    assert.equal(pageExists(dist, '/despre/'), false);
  });
});

// --- registrul ---------------------------------------------------------------------------------------------------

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
