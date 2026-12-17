// /llms.txt pe dist-ul real (SEO-23): fișierul există, e generat din conținutul aprobat (titlu = numele site-ului, descriere =
// schemaDescription, liste cu rutele `live`), fără marcaje `{{…}}`, cu URL-uri canonice absolute pe sas360.ro.
// NU are sufixul .test.mjs: e importat din capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBuild } from './legal-build.mjs';
import { t } from '../src/lib/i18n.ts';
import { ROUTES } from '../src/i18n/routes.ts';

const ORIGIN = new URL('https://sas360.ro').origin;
const ITEM = /^- \[(.+)\]\((\S+)\): (.+)$/;
const CONTENT = fileURLToPath(new URL('../src/content/', import.meta.url));

/** Antetul (frontmatter) unei ciorne `*.ro.md`: doar câmpurile simple `cheie: valoare`, fără ghilimele. */
function frontmatter(file) {
  const head = /^---\n([\s\S]*?)\n---/.exec(readFileSync(file, 'utf8'));
  assert.ok(head, `${file}: fără frontmatter`);
  const out = {};
  for (const line of head[1].split('\n')) {
    const m = /^([A-Za-z]+): ?(.*)$/.exec(line);
    if (m) out[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
  }
  return out;
}

/**
 * Starea conținutului, citită din repo (nu o listă fixă): ce rute `live` au voie în llms.txt (`stare: aprobat`, fără `noindex`)
 * și care nu. Când paginile legale trec la `aprobat` (lansare), ele intră în `listed`, iar testul nu pică.
 */
function contentState() {
  const listed = new Set();
  const excluded = new Set();
  const decide = (path, fm) => (fm.stare === 'aprobat' && fm.noindex !== 'true' ? listed : excluded).add(path);
  for (const name of readdirSync(join(CONTENT, 'pages')).filter((n) => n.endsWith('.ro.md'))) {
    const key = name.slice(0, -'.ro.md'.length);
    if (Object.hasOwn(ROUTES, key) && ROUTES[key].ro.status === 'live') decide(ROUTES[key].ro.path, frontmatter(join(CONTENT, 'pages', name)));
  }
  for (const name of readdirSync(join(CONTENT, 'services')).filter((n) => n.endsWith('.ro.md'))) {
    const fm = frontmatter(join(CONTENT, 'services', name));
    decide(`/servicii/${fm.slug}/`, fm);
  }
  return { listed, excluded };
}
// Rutele care nu au voie în fișier: cele `live` care nu sunt aprobate sau sunt `noindex` (404, ciornele) și orice rută `planned`.
const NEVER = contentState().excluded;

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

test('llms.txt: lista = exact paginile și serviciile aprobate din conținut (derivată din stare, nu din listă fixă)', { timeout: 300_000 }, () => {
  const { listed, excluded } = contentState();
  assert.ok(listed.size >= 5, `prea puține rute aprobate în conținut: ${listed.size}`);
  assert.ok(excluded.size >= 1, 'conținutul de test are cel puțin o rută neaprobată sau noindex (404)');
  const inFile = new Set(
    llms().split('\n').filter((l) => l.startsWith('- ')).map((l) => new URL(/^- \[.+\]\((\S+)\): /.exec(l)?.[1] ?? '').pathname),
  );
  assert.deepEqual([...inFile].sort(), [...listed].sort());
});

test('llms.txt: serviciile în ordinea `ordine` din conținut (aceeași ca pe /servicii/), paginile în ordinea hărții de rute', { timeout: 300_000 }, () => {
  const services = readdirSync(join(CONTENT, 'services'))
    .filter((n) => n.endsWith('.ro.md'))
    .map((n) => frontmatter(join(CONTENT, 'services', n)))
    .filter((fm) => fm.stare === 'aprobat' && fm.noindex !== 'true')
    .sort((a, b) => Number(a.ordine) - Number(b.ordine) || a.slug.localeCompare(b.slug))
    .map((fm) => `/servicii/${fm.slug}/`);
  assert.ok(services.length >= 2, 'testul de ordine cere cel puțin două servicii aprobate');
  const [pagesPart, servicesPart = ''] = llms().split('\n## Servicii\n');
  const pathsOf = (block) =>
    block.split('\n').filter((l) => l.startsWith('- ')).map((l) => new URL(/^- \[.+\]\((\S+)\): /.exec(l)?.[1] ?? '').pathname);
  assert.deepEqual(pathsOf(servicesPart), services);
  const routeOrder = Object.keys(ROUTES).map((k) => ROUTES[k].ro.path);
  const pagePaths = pathsOf(pagesPart);
  assert.deepEqual(pagePaths, [...pagePaths].sort((a, b) => routeOrder.indexOf(a) - routeOrder.indexOf(b)));
});
