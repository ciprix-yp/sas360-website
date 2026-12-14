import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mentionsHost } from './html-helpers.mjs';
import { targetEnv } from './target-env.mjs';

// Rulează `astro build` direct (nu `pnpm build`, ca să nu intre garda). Valoarea din mediul procesului
// (chiar și goală) are prioritate față de orice .env local, deci testul e determinist.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASTRO = join(ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs');
const TEST_KEY = '1x00000000000000000000AA';

function buildHome(key) {
  const out = mkdtempSync(join(tmpdir(), 'site-build-'));
  try {
    // Ținta `local`, oricare ar fi mediul procesului (în GitHub Actions ar fi `preview`).
    const env = targetEnv(process.env, { PUBLIC_TURNSTILE_SITE_KEY: key });
    const r = spawnSync(process.execPath, [ASTRO, 'build', '--outDir', out], {
      cwd: ROOT,
      env,
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    return readFileSync(join(out, 'index.html'), 'utf8');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

test('fara cheie Turnstile: bloc de contact direct, fara formular', { timeout: 300_000 }, () => {
  const html = buildHome('');
  assert.ok(!html.includes('id="capture-form"'), 'formularul nu trebuie randat');
  assert.ok(html.includes('id="contact"'), 'sectiunea #contact ramane');
  assert.ok(html.includes('id="direct-contact"'));
  assert.ok(html.includes('mailto:contact@sas360.ro'));
  assert.ok(html.includes('href="tel:+40744523220"'));
  assert.ok(!mentionsHost(html, 'wa.me'), 'fara WhatsApp');
  // Scriptul formularului nu se livreaza deloc fara cheie (altfel ar rula pe un DOM fara #form-error).
  assert.ok(!html.includes('CaptureFormScript'), 'scriptul formularului nu trebuie referit in HTML fara cheie');
});

test('cu cheie Turnstile: formular, fara bloc de contact direct', { timeout: 300_000 }, () => {
  const html = buildHome(TEST_KEY);
  assert.ok(html.includes('id="capture-form"'));
  assert.ok(!html.includes('id="direct-contact"'));
  assert.ok(html.includes('CaptureFormScript'), 'cu cheie, scriptul formularului este referit in HTML');
});

test('Turnstile nu e in HTML (nici script src, nici preload/preconnect): se incarca doar la trimitere', { timeout: 300_000 }, () => {
  const html = buildHome(TEST_KEY);
  assert.ok(!mentionsHost(html, 'challenges.cloudflare.com'), 'nicio referinta challenges.cloudflare.com in HTML');
});

test('fara banner de cookies in build (cu si fara cheie)', { timeout: 300_000 }, () => {
  for (const key of [TEST_KEY, '']) {
    const html = buildHome(key);
    for (const needle of ['cookie-banner', 'Preferințe cookies', 'cookie-settings-btn']) {
      assert.ok(!html.includes(needle), `dist/index.html nu trebuie sa contina „${needle}”`);
    }
  }
});

test('cheie doar din spatii: tratata ca lipsa (fara formular, cu bloc de contact), la fel ca in garda', { timeout: 300_000 }, () => {
  const html = buildHome('   ');
  assert.ok(!html.includes('id="capture-form"'));
  assert.ok(html.includes('id="direct-contact"'));
});

test('varianta fara cheie: linkurile de contact au forma corecta, fara href="#" si fara scriptul Turnstile in markup', { timeout: 300_000 }, () => {
  const html = buildHome('');
  const block = html.slice(html.indexOf('id="direct-contact"'), html.indexOf('</section>', html.indexOf('id="direct-contact"')));
  const hrefs = [...block.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(hrefs, ['mailto:contact@sas360.ro', 'tel:+40744523220']);
  assert.ok(!/href="#"/.test(html));
  assert.ok(!mentionsHost(html, 'challenges.cloudflare.com'), 'nicio referinta Turnstile in HTML fara cheie');
  assert.ok(!html.includes('id="turnstile-box"'));
});

// Build-urile pentru datele firmei și textele legale: importate aici ca să ruleze în serie cu cele de mai sus.
import './legal-build.mjs';
// Build-urile pentru rute si limba (RO live, EN planned: hreflang, sitemap, comutatorul de build), tot în serie.
import './i18n-routes.mjs';
// Gărzile de linkuri interne și de adrese publicate (D9), pe același build de preview.
import './links-build.mjs';
// Stiluri și fonturi pe dist: niciun <style> (CSP), cinci fonturi, preload, theme-color; tot pe același build.
import './dist-styles-build.mjs';
