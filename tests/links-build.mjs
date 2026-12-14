// Gărzile de linkuri și de adrese publicate pe build-ul real de preview. NU are sufixul .test.mjs: e importat din
// capture-form.test.mjs, ca toate build-urile `astro build` să ruleze în serie (refolosește `openBuild`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBuild } from './legal-build.mjs';
import { hrefsOf, htmlFiles, linkProblems, pageExists } from './link-check.mjs';
import { PUBLISHED_URLS, registryShapeProblems, unservedPublishedUrls } from '../src/lib/published-urls.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const REDIRECTS = join(ROOT, 'public', '_redirects');
const redirectsText = () => (existsSync(REDIRECTS) ? readFileSync(REDIRECTS, 'utf8') : '');

test('linkuri: fiecare href intern din dist/ duce la o pagină sau la un fișier existent', { timeout: 300_000 }, () => {
  const dist = openBuild();
  assert.ok(htmlFiles(dist).length >= 4, 'dist/ are paginile (index, legal x2, 404)');
  assert.ok(htmlFiles(dist).some((f) => hrefsOf(readFileSync(f, 'utf8')).length > 0), 'garda vede linkuri (nu trece pe gol)');
  const problems = linkProblems(dist);
  assert.deepEqual(problems, [], `linkuri rupte:\n- ${problems.join('\n- ')}`);
});

test('linkuri, mutație: un link spre ruta planned /despre/ face garda să pice și numește pagina și linkul', { timeout: 300_000 }, () => {
  const copy = mkdtempSync(join(tmpdir(), 'site-links-mut-'));
  try {
    cpSync(openBuild(), copy, { recursive: true });
    const index = join(copy, 'index.html');
    writeFileSync(index, readFileSync(index, 'utf8').replace('</body>', '<a href="/despre/">Despre</a></body>'));
    const problems = linkProblems(copy);
    assert.equal(problems.length, 1, problems.join('\n'));
    assert.match(problems[0], /^\/: \/despre\//);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

test('registrul adreselor publicate: fiecare adresă e pagină generată în dist/ sau are redirect 301', { timeout: 300_000 }, () => {
  assert.deepEqual(registryShapeProblems(PUBLISHED_URLS), []);
  const dist = openBuild();
  const problems = unservedPublishedUrls(PUBLISHED_URLS, (url) => pageExists(dist, url), redirectsText());
  assert.deepEqual(problems, [], `adrese publicate fără pagină și fără redirect:\n- ${problems.join('\n- ')}`);
});

test('registrul, mutație: o adresă falsă în registru pică, ștearsă trece', { timeout: 300_000 }, () => {
  const dist = openBuild();
  const withFake = [...PUBLISHED_URLS, '/adresa-falsa/'];
  const problems = unservedPublishedUrls(withFake, (url) => pageExists(dist, url), redirectsText());
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^\/adresa-falsa\//);
  assert.deepEqual(unservedPublishedUrls(PUBLISHED_URLS, (url) => pageExists(dist, url), redirectsText()), []);
  // O pagină care chiar există (`/`) trece, deci garda nu respinge totul.
  assert.deepEqual(unservedPublishedUrls(['/', '/legal/cookies/'], (url) => pageExists(dist, url), ''), []);
});
