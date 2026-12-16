// Teste de build pentru snippet-ul Cloudflare Web Analytics. NU are sufixul .test.mjs: e importat din
// capture-form.test.mjs, ca toate build-urile `astro build` să ruleze în serie, în același proces
// (două build-uri paralele în același cache dau eșecuri aleatorii).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { relative } from 'node:path';
import { attrValues } from './html-helpers.mjs';
import { build, textFiles } from './legal-build.mjs';
import { WORKERS_PREVIEW } from './target-env.mjs';
import { BEACON_SRC, INVALID_TOKEN_MESSAGE, TOKEN_VAR } from '../src/lib/web-analytics.js';

const TOKEN = '0123456789abcdef0123456789abcdef'; // gitleaks:allow token fals de test (secvență evidentă), nu un secret
const SRCS = new Set([BEACON_SRC]);

const htmlFiles = (dir) => textFiles(dir).filter((path) => path.endsWith('.html'));

/** Build-ul de producție scrie dist/ chiar dacă integrarea site-target îl oprește la final (marcajele cunoscute). */
const acceptable = (r) => r.status === 0 || r.output.includes('site-target: build de producție oprit');

/** Niciun fișier text din dist nu pomenește Cloudflare Insights. */
const assertNoInsights = (dir) => {
  for (const path of textFiles(dir)) assert.ok(!readFileSync(path, 'utf8').includes('cloudflareinsights'), path);
};

/**
 * Formularul de captare are `method="post"` și `action="/api/lead"` pe fiecare pagină unde apare: fără JS, trimiterea
 * nativă n-are voie să fie un GET (datele personale ar ajunge în URL și de acolo la statistici). Pe atribute, nu pe subșiruri.
 */
const assertFormPostsNatively = (dir) => {
  let pagesWithForm = 0;
  for (const path of htmlFiles(dir)) {
    const html = readFileSync(path, 'utf8');
    const forms = [...html.matchAll(/<form\b[^>]*>/g)].map((m) => m[0]).filter((tag) => attrValues(tag, 'id').includes('capture-form'));
    if (forms.length === 0) continue;
    pagesWithForm += 1;
    assert.equal(forms.length, 1, `${path}: un singur formular de captare`);
    assert.deepEqual(attrValues(forms[0], 'method'), ['post'], `${path}: method`);
    assert.deepEqual(attrValues(forms[0], 'action'), ['/api/lead'], `${path}: action`);
  }
  assert.ok(pagesWithForm >= 2, 'formularul apare pe cel puțin două pagini (acasă și contact)');
};

test('web-analytics: preview și local cu token valid setat: niciun fișier din dist nu are cloudflareinsights', { timeout: 600_000 }, () => {
  for (const extraEnv of [{ ...WORKERS_PREVIEW, [TOKEN_VAR]: TOKEN }, { [TOKEN_VAR]: TOKEN }]) {
    const r = build({ extraEnv });
    try {
      assert.equal(r.status, 0, r.output);
      assert.ok(htmlFiles(r.dir).length > 1, 'sunt pagini HTML în dist');
      assertNoInsights(r.dir);
      assertFormPostsNatively(r.dir);
      for (const path of textFiles(r.dir)) assert.ok(!readFileSync(path, 'utf8').includes(TOKEN), 'tokenul nu ajunge în dist');
    } finally {
      rmSync(r.dir, { recursive: true, force: true });
    }
  }
});

test('web-analytics: producție cu token valid: exact un snippet pe fiecare pagină (inclusiv 404 și legale), cu JSON corect', { timeout: 600_000 }, () => {
  const r = build({ production: true, filled: true, extraEnv: { [TOKEN_VAR]: `  ${TOKEN}  ` } });
  try {
    assert.ok(acceptable(r), r.output);
    const pages = htmlFiles(r.dir);
    const names = pages.map((path) => relative(r.dir, path));
    assert.ok(names.some((name) => name.startsWith('404')), `pagina 404 există: ${names.join(', ')}`);
    assert.ok(pages.length > 3, 'pagini legale și de conținut');
    for (const [index, path] of pages.entries()) {
      const html = readFileSync(path, 'utf8');
      const name = names[index];
      assert.equal(attrValues(html, 'src').filter((src) => SRCS.has(src)).length, 1, `${name}: un singur script`);
      assert.equal(html.split('beacon.min.js').length - 1, 1, `${name}: beacon.min.js apare o dată`);
      const beacons = attrValues(html, 'data-cf-beacon');
      assert.equal(beacons.length, 1, name);
      assert.deepEqual(JSON.parse(beacons[0]), { token: TOKEN }, name);
    }
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

test('web-analytics: producție fără token (sau doar spații): niciun snippet', { timeout: 600_000 }, () => {
  const r = build({ production: true, filled: true, extraEnv: { [TOKEN_VAR]: '  ' } });
  try {
    assert.ok(acceptable(r), r.output);
    assertNoInsights(r.dir);
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

test('web-analytics: token invalid: build-ul pică pe orice țintă, cu mesaj clar fără valoare', { timeout: 600_000 }, () => {
  const bad = 'NOT-A-TOKEN-0123456789abcdef-XYZ';
  for (const extraEnv of [{ [TOKEN_VAR]: bad }, { ...WORKERS_PREVIEW, [TOKEN_VAR]: bad }]) {
    const r = build({ extraEnv });
    try {
      assert.notEqual(r.status, 0, 'build-ul trebuie să pice');
      assert.ok(r.output.includes(INVALID_TOKEN_MESSAGE), r.output);
      assert.ok(!r.output.includes(bad), 'mesajul nu afișează valoarea');
    } finally {
      rmSync(r.dir, { recursive: true, force: true });
    }
  }
});
