import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attrValues, mentionsHost, stripElements } from './html-helpers.mjs';
import { build, read } from './legal-build.mjs';
import { targetEnv, WORKERS_PREVIEW } from './target-env.mjs';
import './web-analytics-build.mjs'; // build-uri Cloudflare Web Analytics, în serie cu restul

// Rulează `astro build` direct (nu `pnpm build`, ca să nu intre garda). Valoarea din mediul procesului
// (chiar și goală) are prioritate față de orice .env local, deci testul e determinist.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASTRO = join(ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs');
const TEST_KEY = '1x00000000000000000000AA';

/** Build-ul în folder temporar: { html: index.html, js: textul tuturor fișierelor .js din _astro }. */
function buildDist(key, targetVars = {}) {
  const out = mkdtempSync(join(tmpdir(), 'site-build-'));
  try {
    // Ținta `local` implicit, oricare ar fi mediul procesului (în GitHub Actions ar fi `preview`).
    const env = targetEnv(process.env, { PUBLIC_TURNSTILE_SITE_KEY: key, ...targetVars });
    const r = spawnSync(process.execPath, [ASTRO, 'build', '--outDir', out], {
      cwd: ROOT,
      env,
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    const assets = join(out, '_astro');
    const js = readdirSync(assets)
      .filter((name) => name.endsWith('.js'))
      .map((name) => readFileSync(join(assets, name), 'utf8'))
      .join('\n');
    return { html: readFileSync(join(out, 'index.html'), 'utf8'), js };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

const buildHome = (key) => buildDist(key).html;

// Cheia Turnstile vine din țintă (turnstileSiteKey), nu din variabilă: pe local și preview e mereu cea de test.
// Varianta „fără cheie” (bloc de contact direct) există doar pe producție; o acoperă mai jos testele de build pe
// producție (pe copia cu ciornele aprobate), iar `turnstileSiteKey` e testată unitar în tests/site-stage.test.mjs.
const FAKE_REAL_KEY = '0x4AAAAAAAfake-site-key-for-tests';

test('preview cu variabila setata la o cheie reala (falsa): dist are cheia de test si nu cheia din variabila', { timeout: 300_000 }, () => {
  const { html, js } = buildDist(FAKE_REAL_KEY, WORKERS_PREVIEW);
  assert.ok(js.includes(TEST_KEY), 'cheia de test in dist/_astro');
  assert.ok(!js.includes(FAKE_REAL_KEY) && !html.includes(FAKE_REAL_KEY), 'cheia din variabila nu ajunge in dist');
  assert.ok(html.includes('id="capture-form"'));
});

test('local cu variabila setata la o cheie reala (falsa): tot cheia de test', { timeout: 300_000 }, () => {
  const { js } = buildDist(FAKE_REAL_KEY);
  assert.ok(js.includes(TEST_KEY));
  assert.ok(!js.includes(FAKE_REAL_KEY));
});

// Un singur build: cazurile cu variabila goala sau doar spatii sunt acoperite unitar (site-stage.test.mjs).
test('preview fara variabila: formularul exista, cu cheia de test', { timeout: 300_000 }, () => {
  const { html, js } = buildDist('', WORKERS_PREVIEW);
  assert.ok(html.includes('id="capture-form"'), 'formularul se randeaza');
  assert.ok(!html.includes('id="direct-contact"'));
  assert.ok(js.includes(TEST_KEY));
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

test('fara banner de cookies in build', { timeout: 300_000 }, () => {
  const html = buildHome(TEST_KEY);
  for (const needle of ['cookie-banner', 'Preferințe cookies', 'cookie-settings-btn']) {
    assert.ok(!html.includes(needle), `dist/index.html nu trebuie sa contina „${needle}”`);
  }
});

// Ramura „fără cheie” (bloc de contact direct) există doar pe producție. `astro build` direct pe producție rulează pe
// o copie cu ciornele aprobate (`build` din legal-build.mjs, `production: true`); build-ul pică la integrarea
// site-target cât timp rămân marcajele cunoscute, dar dist/ e deja scris, deci pagina se verifică oricum.
test('producție fără cheie (sau doar spații): bloc de contact direct, fără formular, linkuri corecte', { timeout: 600_000 }, () => {
  for (const key of ['', '   ']) {
    const r = build({ production: true, filled: true, extraEnv: { PUBLIC_TURNSTILE_SITE_KEY: key } });
    try {
      // Singurul eșec acceptat e cel al integrării site-target (marcajele cunoscute); orice altă eroare de build pică testul.
      assert.ok(r.status === 0 || r.output.includes('site-target: build de producție oprit'), r.output);
      const html = read(r.dir, 'index.html');
      assert.ok(!html.includes('id="capture-form"'), 'formularul nu se randeaza');
      assert.ok(!html.includes('CaptureFormScript'), 'scriptul formularului nu e referit in HTML fara cheie');
      assert.ok(!html.includes('id="turnstile-box"'));
      const start = html.indexOf('id="direct-contact"');
      assert.notEqual(start, -1, 'blocul de contact direct exista');
      const block = html.slice(start, html.indexOf('</section>', start));
      const hrefs = attrValues(block, 'href');
      assert.deepEqual(hrefs, ['mailto:contact@sas360.ro', 'tel:+40744523220']);
      assert.ok(!attrValues(html, 'href').includes('#'), 'niciun href="#"');
      assert.ok(!mentionsHost(stripElements(html, ['script', 'style']), 'challenges.cloudflare.com'), 'nicio referinta Turnstile in HTML');
      assert.ok(!mentionsHost(html, 'wa.me'), 'fara WhatsApp');
      assert.ok(!html.includes(TEST_KEY), 'fara cheia de test pe productie');
    } finally {
      rmSync(r.dir, { recursive: true, force: true });
    }
  }
});

test('producție cu cheie reală (falsă) în variabilă: formular cu cheia din variabilă, nu cheia de test', { timeout: 600_000 }, () => {
  const r = build({ production: true, filled: true, extraEnv: { PUBLIC_TURNSTILE_SITE_KEY: `  ${FAKE_REAL_KEY}  ` } });
  try {
    assert.ok(r.status === 0 || r.output.includes('site-target: build de producție oprit'), r.output);
    const html = read(r.dir, 'index.html');
    assert.ok(html.includes('id="capture-form"'));
    assert.ok(!html.includes('id="direct-contact"'));
    const assets = join(r.dir, '_astro');
    const js = readdirSync(assets)
      .filter((name) => name.endsWith('.js'))
      .map((name) => readFileSync(join(assets, name), 'utf8'))
      .join('\n');
    assert.ok(js.includes(FAKE_REAL_KEY), 'cheia din variabila (fara spatii) in dist/_astro');
    assert.ok(!js.includes(TEST_KEY), 'cheia de test nu ajunge pe productie');
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

// Build-urile pentru datele firmei și textele legale: importate aici ca să ruleze în serie cu cele de mai sus.
import './legal-build.mjs';
// Textul paginilor legale = ciorna avizată v1.2 (fără Google Analytics); folosește build-ul din legal-build.mjs.
import './legal-text-v12.mjs';
// Pictograma ANPC SAL și linkul ANPC în subsolul fiecărei pagini (build-ul din legal-build.mjs).
import './anpc-build.mjs';
// Build-urile pentru rute si limba (RO live, EN planned: hreflang, sitemap, comutatorul de build), tot în serie.
import './i18n-routes.mjs';
// Gărzile de linkuri interne și de adrese publicate (D9), pe același build de preview.
import './links-build.mjs';
// Stiluri și fonturi pe dist: niciun <style> (CSP), cinci fonturi, preload, theme-color; tot pe același build.
import './dist-styles-build.mjs';
// Date structurate pe dist (ADR-0017): JSON-LD valid, @id rezolvate, Service/BreadcrumbList/WebSite; tot pe același build.
import './jsonld-build.mjs';
// Imaginea de distribuire și pictograma pe dist (SEO-04); tot pe același build.
import './og-build.mjs';
// Sigla în antet și subsol pe dist; tot pe același build.
import './logo-build.mjs';
// llms.txt pe dist (SEO-23); tot pe același build.
import './llms-build.mjs';

// Norul de puncte al machetei pe dist (ADR-0019): buget de mărime, concordanța duratei cu CSS-ul, paginile care îl încarcă.
import './nor-build.mjs';

// Pagina /tehnologii/ pe dist (text = fișierul de conținut, SEO, CTA, mișcare, legături).
import './tehnologii-build.mjs';
import './implicare-build.mjs'; // pagina Implicare socială și calendarul Workshopuri pe dist
import './motion-hooks-build.mjs'; // fiecare bloc de text are hook de mișcare, pe dist
import './foto-build.mjs'; // fotografiile generice pe dist (src/lib/foto.ts), în serie cu restul
