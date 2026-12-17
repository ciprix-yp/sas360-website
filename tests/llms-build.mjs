// /llms.txt pe dist-ul real (SEO-23): fișierul există, e generat din conținutul aprobat (titlu = numele site-ului, descriere =
// schemaDescription, liste cu rutele `live`), fără marcaje `{{…}}`, cu URL-uri canonice absolute pe sas360.ro.
// NU are sufixul .test.mjs: e importat din capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openBuild } from './legal-build.mjs';
import { t } from '../src/lib/i18n.ts';
import { ROUTES } from '../src/i18n/routes.ts';

const ORIGIN = new URL('https://sas360.ro').origin;
const ITEM = /^- \[(.+)\]\((\S+)\): (.+)$/;
// Rutele care nu au voie în fișier: 404 (noindex), paginile legale (de-validat până la jurist) și orice rută `planned`.
const NEVER = new Set(['/404', '/legal/confidentialitate/', '/legal/cookies/']);

const llms = () => readFileSync(join(openBuild(), 'llms.txt'), 'utf8');

test('llms.txt: există, are titlul și descrierea din conținutul site-ului', { timeout: 300_000 }, () => {
  const lines = llms().split('\n');
  assert.equal(lines[0], `# ${t('ro', 'meta.siteName')}`);
  assert.equal(lines[1], '');
  assert.equal(lines[2], `> ${t('ro', 'meta.schemaDescription')}`);
  assert.ok(llms().endsWith('\n') && !llms().endsWith('\n\n'), 'un singur newline la final');
});

test('llms.txt: fără marcaje {{…}} și fără caractere de control', { timeout: 300_000 }, () => {
  const text = llms();
  assert.ok(!/\{\{|\}\}/.test(text), 'marcaj {{…}} în llms.txt');
  assert.ok(!/[\u0000-\u0008\u000b-\u001f]/.test(text));
});

test('llms.txt: doar rute live aprobate, cu URL canonic absolut pe sas360.ro și pagină existentă în dist', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const livePaths = new Set(
    Object.values(ROUTES)
      .filter((r) => r.ro.status === 'live' && !r.ro.path.includes('{slug}'))
      .map((r) => r.ro.path),
  );
  const items = llms().split('\n').filter((l) => l.startsWith('- '));
  assert.ok(items.length >= 5, `prea puține linii: ${items.length}`);
  const seen = new Set();
  for (const line of items) {
    const m = ITEM.exec(line);
    assert.ok(m, `linie de listă invalidă: ${line}`);
    const url = new URL(m[2]);
    assert.equal(url.protocol, 'https:', m[2]);
    assert.equal(url.origin, ORIGIN, m[2]);
    assert.equal(url.search + url.hash, '', `${m[2]}: fără query sau fragment`);
    assert.ok(url.pathname.endsWith('/'), `${m[2]}: adresă canonică, cu slash final`);
    assert.ok(!NEVER.has(url.pathname), `${m[2]}: rută care nu are loc în llms.txt`);
    const isService = url.pathname.startsWith('/servicii/') && url.pathname !== '/servicii/';
    assert.ok(isService || livePaths.has(url.pathname), `${m[2]}: nu e rută live din harta de rute`);
    assert.ok(!seen.has(url.pathname), `${m[2]}: dublură`);
    seen.add(url.pathname);
    const file = join(dir, url.pathname, 'index.html');
    assert.ok(existsSync(file), `${m[2]}: nu există pagina în dist`);
  }
  for (const p of ['/', '/servicii/', '/contact/']) assert.ok(seen.has(p), `${p} lipsește din llms.txt`);
  assert.ok(seen.has('/servicii/arhitectura/') && seen.has('/servicii/topografie/'));
});
