// D9: câmpurile comune (sursa, stare, aprobatLa), colecțiile `services` și `projects`, garda de conținut pe țintă.
// Fixture-urile sunt obiecte (nu fișiere): frontmatter-ul lor are liste, iar colecțiile reale rămân goale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { z } from 'astro/zod';
import { makeSchemas } from '../src/lib/content-schemas.ts';
import { DRAFT_COLLECTIONS, assertGate, gateProblems, isPublishable, selectContent } from '../src/lib/content-gate.ts';

const schemas = makeSchemas(() => z.string());

const PAGE = { slug: 'despre', title: 'Despre', description: 'D', sursa: 'derivat', stare: 'de-validat' };
const APPROVED = { stare: 'aprobat', aprobatLa: '2026-12-14' };
const SERVICE = {
  slug: 'scanare-3d', title: 'Scanare 3D', description: 'D', sursa: 'client', stare: 'de-validat',
  grupa: 'topografie', ordine: 1, problema: 'P', livrabile: ['Nor de puncte'], limite: [],
};
const PROJECT = {
  slug: 'proiect-x', title: 'Proiect X', description: 'D', sursa: 'derivat', stare: 'de-validat',
  context: 'C', nevoie: 'N', metoda: 'M', livrabile: ['L'], limite: ['Li'], rezultate: 'R', permisiune: false,
};
const ok = (collection, data) => schemas[collection].safeParse(data);
const fails = (collection, data, field) => {
  const r = ok(collection, data);
  assert.equal(r.success, false, `ar fi trebuit să pice (${field})`);
  assert.ok(r.error.issues.some((i) => i.path[0] === field), `lipsește eroarea pe „${field}”: ${JSON.stringify(r.error.issues)}`);
};

test('fixture-uri valide: pages, services, projects (ciorne)', () => {
  for (const [c, d] of [['pages', PAGE], ['services', SERVICE], ['projects', PROJECT]]) {
    const r = ok(c, d);
    assert.ok(r.success, `${c}: ${r.error?.message}`);
  }
});

test('sursa și stare sunt obligatorii și din liste închise, în toate colecțiile', () => {
  for (const [c, d] of [['pages', PAGE], ['services', SERVICE], ['projects', PROJECT]]) {
    for (const field of ['sursa', 'stare']) {
      const { [field]: _omit, ...rest } = d;
      fails(c, rest, field);
      fails(c, { ...d, [field]: 'altceva' }, field);
    }
    for (const sursa of ['client', 'derivat']) assert.ok(ok(c, { ...d, sursa }).success, `${c}/${sursa}`);
  }
});

test('aprobatLa: obligatorie la aprobat, interzisă la de-validat, dată ISO reală', () => {
  for (const [c, d] of [['pages', PAGE], ['services', SERVICE], ['projects', { ...PROJECT, permisiune: true }]]) {
    assert.ok(ok(c, { ...d, ...APPROVED }).success, `${c}: aprobat cu dată`);
    fails(c, { ...d, stare: 'aprobat' }, 'aprobatLa');
    fails(c, { ...d, aprobatLa: '2026-12-14' }, 'aprobatLa');
    for (const bad of ['14.12.2026', '2026-13-01', '2026-02-30', '2026-1-1', '', 20261214]) {
      fails(c, { ...d, stare: 'aprobat', aprobatLa: bad }, 'aprobatLa');
    }
  }
});

test('aprobatLa: YAML nequotat (Date) e acceptat și normalizat la AAAA-LL-ZZ', () => {
  const r = ok('pages', { ...PAGE, stare: 'aprobat', aprobatLa: new Date('2026-12-14T00:00:00Z') });
  assert.ok(r.success, r.error?.message);
  assert.equal(r.data.aprobatLa, '2026-12-14');
  fails('pages', { ...PAGE, stare: 'aprobat', aprobatLa: new Date('nu-e-dată') }, 'aprobatLa');
});

test('services: grupa din lista închisă, ordine număr, livrabile nevidă, limite poate fi goală', () => {
  for (const grupa of ['arhitectura', 'topografie']) assert.ok(ok('services', { ...SERVICE, grupa }).success, grupa);
  fails('services', { ...SERVICE, grupa: 'altceva' }, 'grupa');
  fails('services', { ...SERVICE, ordine: '1' }, 'ordine');
  for (const bad of [-1, 1.5, Number.NaN]) fails('services', { ...SERVICE, ordine: bad }, 'ordine');
  assert.ok(ok('services', { ...SERVICE, ordine: 0 }).success, 'ordine 0');
  fails('services', { ...SERVICE, livrabile: [] }, 'livrabile');
  fails('services', { ...SERVICE, livrabile: [''] }, 'livrabile');
  fails('services', { ...SERVICE, problema: '' }, 'problema');
  for (const field of ['grupa', 'ordine', 'problema', 'livrabile', 'limite']) {
    const { [field]: _omit, ...rest } = SERVICE;
    fails('services', rest, field);
  }
  assert.ok(ok('services', { ...SERVICE, limite: ['Nu face X'] }).success);
});

test('projects: câmpurile cerute; livrabile și limite sunt liste (pot fi goale)', () => {
  for (const field of ['context', 'nevoie', 'metoda', 'livrabile', 'limite', 'rezultate', 'permisiune']) {
    const { [field]: _omit, ...rest } = PROJECT;
    fails('projects', rest, field);
  }
  assert.ok(ok('projects', { ...PROJECT, livrabile: [], limite: [] }).success);
  assert.ok(ok('projects', { ...PROJECT, image: 'imagini/x.jpg' }).success, 'image opțional');
});

test('projects: aprobat cere permisiune true; beneficiar doar cu permisiune true', () => {
  fails('projects', { ...PROJECT, ...APPROVED, permisiune: false }, 'permisiune');
  assert.ok(ok('projects', { ...PROJECT, ...APPROVED, permisiune: true }).success);
  assert.ok(ok('projects', { ...PROJECT, permisiune: false }).success, 'ciornă fără permisiune e în regulă');
  fails('projects', { ...PROJECT, permisiune: false, beneficiar: 'Firma SRL' }, 'beneficiar');
  assert.ok(ok('projects', { ...PROJECT, permisiune: true, beneficiar: 'Firma SRL' }).success);
});

// --- garda de conținut -------------------------------------------------------------------------------------------

const variant = (path, status) => ({ path, status });
const routesWith = (live) => ({
  about: { ro: variant('/despre/', live.includes('about') ? 'live' : 'planned'), en: variant('/en/about/', 'planned') },
  services: { ro: variant('/servicii/', live.includes('services') ? 'live' : 'planned'), en: variant('/en/services/', 'planned') },
  service: { ro: variant('/servicii/{slug}/', live.includes('service') ? 'live' : 'planned'), en: variant('/en/services/{slug}/', 'planned') },
  projects: { ro: variant('/proiecte/', live.includes('projects') ? 'live' : 'planned'), en: variant('/en/projects/', 'planned') },
});
const e = (collection, key, stare, lang = 'ro') => ({ collection, key, lang, stare });
/** Fișierele pages ale hub-urilor (un hub live cere și fișierul lui, nu doar intrări în colecție). */
const HUB_PAGES = [e('pages', 'services', 'aprobat'), e('pages', 'projects', 'aprobat')];

test('garda: pe preview și local nu blochează nimic, nici nu filtrează', () => {
  const entries = [e('pages', 'about', 'de-validat'), e('services', 'a', 'de-validat')];
  for (const target of ['preview', 'local']) {
    assert.deepEqual(gateProblems(entries, target, routesWith(['about', 'services'])), [], target);
    assert.equal(selectContent(entries, 'services', 'ro', target, routesWith(['about'])).length, 1, target);
    assert.equal(selectContent(entries, 'pages', 'ro', target, routesWith(['about'])).length, 1, target);
  }
});

test('garda, producție: pagină a unei rute live cu stare de-validat oprește build-ul, cu fișierul numit', () => {
  const problems = gateProblems([e('pages', 'about', 'de-validat')], 'production', routesWith(['about']));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /pages\/about\.ro\.md/);
  assert.match(problems[0], /live/);
  assert.match(problems[0], /de-validat/);
  assert.throws(() => assertGate([e('pages', 'about', 'de-validat')], 'production', routesWith(['about'])), /Garda de conținut/);
  assert.match(gateProblems([e('pages', 'about', undefined)], 'production', routesWith(['about']))[0], /lipsă/);
});

test('garda, producție: pagina aprobată sau cea cu ruta planned trece; cheia din afara hărții nu e raportată aici (o raportează validateContent)', () => {
  assert.deepEqual(gateProblems([e('pages', 'about', 'aprobat')], 'production', routesWith(['about'])), []);
  assert.deepEqual(gateProblems([e('pages', 'about', 'de-validat')], 'production', routesWith([])), []);
  for (const stare of ['de-validat', 'aprobat']) {
    assert.deepEqual(gateProblems([e('pages', 'about', 'aprobat'), e('pages', 'nu-e-in-harta', stare)], 'production', routesWith(['about'])), [], stare);
  }
  assert.deepEqual(gateProblems([e('pages', 'nu-e-in-harta', 'de-validat')], 'preview', routesWith(['about'])), [], 'pe preview nu blochează');
  assert.deepEqual(gateProblems([e('pages', 'about', 'aprobat'), e('pages', 'about', 'de-validat', 'en')], 'production', routesWith(['about'])), [], 'EN e planned');
  assert.doesNotThrow(() => assertGate([], 'production', routesWith([])));
});

test('garda, producție: ciornele services/projects nu se publică, cele aprobate da, pages nu e filtrată', () => {
  assert.equal(isPublishable(e('services', 'a', 'de-validat'), 'production'), false);
  assert.equal(isPublishable(e('projects', 'a', undefined), 'production'), false);
  assert.equal(isPublishable(e('services', 'a', 'aprobat'), 'production'), true);
  assert.equal(isPublishable(e('pages', 'about', 'de-validat'), 'production'), true);
  assert.deepEqual(Object.keys(DRAFT_COLLECTIONS), ['services', 'projects']);
  assert.deepEqual(DRAFT_COLLECTIONS.services, { list: 'services', detail: 'service' });
  assert.deepEqual(DRAFT_COLLECTIONS.projects, { list: 'projects', detail: 'project' });
});

test('selectContent (selecția din getContent): filtrează după colecție, limbă și țintă; garda aruncă în producție', () => {
  const entries = [
    e('services', 'a', 'aprobat'), e('services', 'b', 'de-validat'), e('services', 'c', 'aprobat', 'en'),
    e('projects', 'p', 'aprobat'), e('pages', 'about', 'aprobat'), ...HUB_PAGES,
  ];
  const routes = routesWith(['services']);
  assert.deepEqual(selectContent(entries, 'services', 'ro', 'production', routes).map((x) => x.key), ['a']);
  assert.deepEqual(selectContent(entries, 'services', 'ro', 'preview', routes).map((x) => x.key), ['a', 'b']);
  assert.deepEqual(selectContent(entries, 'services', 'en', 'production', routes).map((x) => x.key), ['c']);
  assert.deepEqual(selectContent(entries, 'projects', 'ro', 'local', routes).map((x) => x.key), ['p']);
  // garda rulează pe TOATE intrările, nu doar pe cele selectate: o ciornă a altei colecții live oprește build-ul
  assert.throws(() => selectContent([e('pages', 'about', 'de-validat')], 'services', 'ro', 'production', routesWith(['about'])), /Garda de conținut/);
  assert.throws(() => selectContent([], 'services', 'ro', 'production', routes), /nicio intrare aprobată/);
  assert.deepEqual(selectContent([], 'services', 'ro', 'preview', routes), []);
  // elementele păstrează câmpurile suplimentare (getContent își poartă `entry`)
  assert.equal(selectContent([{ ...e('services', 'a', 'aprobat'), entry: 42 }, ...HUB_PAGES], 'services', 'ro', 'production', routes)[0].entry, 42);
});

test('garda, producție: services live fără nicio intrare aprobată oprește build-ul (și cu zero intrări)', () => {
  for (const live of [['services'], ['service']]) {
    const routes = routesWith(live);
    assert.match(gateProblems([...HUB_PAGES], 'production', routes)[0], /„services”.*nicio intrare aprobată/);
    assert.match(gateProblems([e('services', 'a', 'de-validat'), ...HUB_PAGES], 'production', routes)[0], /nicio intrare aprobată/);
    assert.deepEqual(gateProblems([e('services', 'a', 'de-validat'), e('services', 'b', 'aprobat'), ...HUB_PAGES], 'production', routes), []);
  }
  // Intrările aprobate ale altei colecții sau limbi nu ajută.
  assert.equal(gateProblems([e('projects', 'a', 'aprobat'), ...HUB_PAGES], 'production', routesWith(['services'])).length, 1);
  assert.equal(gateProblems([e('services', 'a', 'aprobat', 'en'), ...HUB_PAGES], 'production', routesWith(['services'])).length, 1);
});

test('garda, producție: projects live fără intrări aprobate oprește build-ul; planned nu cere nimic', () => {
  assert.match(gateProblems([...HUB_PAGES], 'production', routesWith(['projects']))[0], /„projects”.*nicio intrare aprobată/);
  assert.deepEqual(gateProblems([e('projects', 'a', 'aprobat'), ...HUB_PAGES], 'production', routesWith(['projects'])), []);
  assert.deepEqual(gateProblems([], 'production', routesWith([])), []);
});

test('garda pe harta reală: paginile live (acasă, legale, 404, hub-ul servicii) cer fișierul lor din pages, iar serviciile cer o intrare aprobată', () => {
  const problems = gateProblems([], 'production');
  assert.equal(problems.length, 11);
  for (const file of ['home', 'privacy', 'cookies', '404', 'services', 'contact', 'technologies', 'education', 'socialImpact']) assert.ok(problems.some((p) => p.startsWith(`pages/${file}.ro.md lipsește`)), file);
  assert.ok(problems.some((p) => p.startsWith('colecția „services”')));
  assert.ok(problems.some((p) => p.startsWith('colecția „implicare”')));
  const all = [...['home', 'privacy', 'cookies', '404', 'services', 'contact', 'technologies', 'education', 'socialImpact'].map((key) => e('pages', key, 'aprobat')), e('services', 'arhitectura', 'aprobat'), e('implicare', 'proiect-exemplu', 'aprobat')];
  assert.deepEqual(gateProblems(all, 'production'), []);
});

// Poarta de aprobare a textelor: o rută live fără fișier în `pages` nu trece (lipsa fișierului ar ocoli `stare`).
const liveRoutes = (keys) => Object.fromEntries(keys.map((key) => [key, { ro: variant(`/${key}/`, 'live'), en: variant(`/en/${key}/`, 'planned') }]));

test('garda, producție: rută live fără fișier în pages pică; cu fișier de-validat pică prin regula stării; aprobat trece', () => {
  const routes = liveRoutes(['home']);
  assert.match(gateProblems([], 'production', routes)[0], /^pages\/home\.ro\.md lipsește: ruta „home” \(\/home\/\) e live/);
  assert.match(gateProblems([e('pages', 'home', 'de-validat')], 'production', routes)[0], /stare „de-validat”/);
  assert.deepEqual(gateProblems([e('pages', 'home', 'aprobat')], 'production', routes), []);
});

test('garda, producție: o rută nouă adăugată în hartă, fără fișier, pică și e numită; celelalte rămân neatinse', () => {
  const entries = [e('pages', 'home', 'aprobat')];
  assert.deepEqual(gateProblems(entries, 'production', liveRoutes(['home'])), []);
  const problems = gateProblems(entries, 'production', liveRoutes(['home', 'newpage']));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^pages\/newpage\.ro\.md lipsește/);
});

test('garda, producție: fiecare rută live e verificată separat, inclusiv 404 și paginile legale', () => {
  const keys = ['home', 'privacy', 'cookies', '404'];
  const routes = liveRoutes(keys);
  for (const missing of keys) {
    const entries = keys.filter((k) => k !== missing).map((k) => e('pages', k, 'aprobat'));
    const problems = gateProblems(entries, 'production', routes);
    assert.equal(problems.length, 1, missing);
    assert.ok(problems[0].startsWith(`pages/${missing}.ro.md lipsește`));
  }
});

test('garda, producție: fișierul cerut e pages/<cheie> în limba rutei; aceeași cheie în altă colecție sau în altă limbă nu îl înlocuiește', () => {
  const routes = liveRoutes(['home']);
  for (const other of [e('services', 'home', 'aprobat'), e('projects', 'home', 'aprobat'), e('pages', 'home', 'aprobat', 'en')]) {
    const problems = gateProblems([other], 'production', routes);
    assert.equal(problems.length, 1, `${other.collection}/${other.key}.${other.lang}`);
    assert.match(problems[0], /^pages\/home\.ro\.md lipsește/);
  }
});

test('garda: rutele de detaliu (service, project) nu cer fișier în pages; EN planned nu cere nimic', () => {
  const detail = { service: { ro: variant('/servicii/{slug}/', 'live'), en: variant('/en/services/{slug}/', 'planned') }, project: { ro: variant('/proiecte/{slug}/', 'live'), en: variant('/en/projects/{slug}/', 'planned') } };
  assert.deepEqual(gateProblems([e('services', 'a', 'aprobat'), e('projects', 'b', 'aprobat')], 'production', detail), []);
  assert.deepEqual(gateProblems([], 'production', routesWith([])), []);
});

test('garda, producție: hub-urile services și projects, odată live, cer fișierul lor din pages (și o intrare aprobată în colecție)', () => {
  const live = routesWith(['services', 'projects']);
  const problems = gateProblems([e('services', 'a', 'aprobat'), e('projects', 'b', 'aprobat')], 'production', live);
  assert.deepEqual(problems.map((p) => p.split(' lipsește')[0]), ['pages/services.ro.md', 'pages/projects.ro.md']);
  // cu fișierul de-validat pică prin regula stării; aprobat trece
  const entries = [e('services', 'a', 'aprobat'), e('projects', 'b', 'aprobat')];
  assert.match(gateProblems([...entries, e('pages', 'services', 'de-validat'), e('pages', 'projects', 'aprobat')], 'production', live)[0], /pages\/services\.ro\.md: .*de-validat/);
  assert.deepEqual(gateProblems([...entries, e('pages', 'services', 'aprobat'), e('pages', 'projects', 'aprobat')], 'production', live), []);
});

test('garda: preview și local nu cer fișierele pages (regula nouă e doar pentru producție)', () => {
  for (const target of ['preview', 'local']) assert.deepEqual(gateProblems([], target, liveRoutes(['home', 'privacy'])), [], target);
});

test('mutație: fără regula fișierului lipsă, ruta live fără intrare trece (testele de mai sus o detectează)', async () => {
  const gateSrc = readFileSync(new URL('../src/lib/content-gate.ts', import.meta.url), 'utf8');
  const guard = "if (entry[lang].status !== 'live' || detailRouteKeys.has(key)) continue;";
  const detailKeys = '.map(({ detail }) => detail)';
  assert.ok(gateSrc.includes(guard) && gateSrc.includes(detailKeys), 'regula nouă trebuie să existe în sursă');
  const root = mkdtempSync(join(tmpdir(), 'gate-mutant-'));
  const load = async (name, source) => {
    mkdirSync(join(root, name, 'lib'), { recursive: true });
    mkdirSync(join(root, name, 'i18n'));
    writeFileSync(join(root, name, 'lib', 'content-gate.ts'), source);
    writeFileSync(join(root, name, 'i18n', 'routes.ts'), readFileSync(new URL('../src/i18n/routes.ts', import.meta.url)));
    return import(pathToFileURL(join(root, name, 'lib', 'content-gate.ts')).href);
  };
  try {
    const mutant = await load('a', gateSrc.replace(guard, 'continue;'));
    assert.deepEqual(mutant.gateProblems([], 'production', liveRoutes(['home'])), [], 'mutantul lasă ruta fără fișier să treacă');
    assert.equal(gateProblems([], 'production', liveRoutes(['home'])).length, 1, 'codul real o oprește');
    // mutantul care scutește și hub-urile (toate cheile colecțiilor, nu doar cele de detaliu)
    const hubMutant = await load('b', gateSrc.replace(detailKeys, '.flatMap(({ list, detail }) => [list, detail])'));
    const hubs = [e('services', 'a', 'aprobat'), e('projects', 'b', 'aprobat')];
    assert.deepEqual(hubMutant.gateProblems(hubs, 'production', routesWith(['services', 'projects'])), [], 'mutantul lasă hub-urile fără fișier');
    assert.equal(gateProblems(hubs, 'production', routesWith(['services', 'projects'])).length, 2, 'codul real cere fișierul hub-urilor');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// --- garda în scriptul de build (scripts/check-content.mjs) -------------------------------------------------------

const SCRIPT = fileURLToPath(new URL('../scripts/check-content.mjs', import.meta.url));
/** Mediu curat: ținta o decid doar variabilele date aici. */
const run = (dir, env) => spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env } });

/** Celelalte pagini live ale hărții reale (acasă, cookies, 404, servicii, contact), aprobate: fiecare rută live cere fișierul ei în pages. */
const OTHER_LIVE = {
  'pages/home.ro.md': '---\nslug: acasa\nstare: aprobat\n---\n',
  'pages/cookies.ro.md': '---\nslug: cookies\nstare: aprobat\n---\n',
  'pages/404.ro.md': '---\nslug: "404"\nstare: aprobat\n---\n',
  'pages/services.ro.md': '---\nslug: servicii\nstare: aprobat\n---\n',
  'pages/contact.ro.md': '---\nslug: contact\nstare: aprobat\n---\n',
  'pages/technologies.ro.md': '---\nslug: tehnologii\nstare: aprobat\n---\n',
  'pages/education.ro.md': '---\nslug: workshopuri\nstare: aprobat\n---\n',
  'pages/socialImpact.ro.md': '---\nslug: implicare-sociala\nstare: aprobat\n---\n',
  'implicare/proiect-exemplu.ro.md': '---\nslug: proiect-exemplu\nstare: aprobat\n---\n',
  'services/arhitectura.ro.md': '---\nslug: arhitectura\nstare: aprobat\n---\n',
};

test('check-content: harta reală, fără conținut, trece pe production, preview și local', () => {
  const root = mkdtempSync(join(tmpdir(), 'check-content-d9-'));
  try {
    mkdirSync(join(root, 'pages'));
    mkdirSync(join(root, 'services'));
    mkdirSync(join(root, 'implicare'));
    for (const [path, text] of Object.entries(OTHER_LIVE)) writeFileSync(join(root, path), text);
    writeFileSync(join(root, 'pages', 'privacy.ro.md'), '---\nslug: confidentialitate\nstare: aprobat\n---\n');
    assert.equal(run(root, { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' }).status, 0, 'aprobat pe production');
    writeFileSync(join(root, 'pages', 'privacy.ro.md'), '---\nslug: confidentialitate\nstare: de-validat\n---\n');
    // `privacy` e rută live: de-validat pică doar în producție.
    const prod = run(root, { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' });
    assert.equal(prod.status, 1);
    assert.match(prod.stderr, /pages\/privacy\.ro\.md/);
    assert.match(prod.stderr, /de-validat/);
    assert.equal(run(root, { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'feat/x' }).status, 0, 'preview');
    assert.equal(run(root, {}).status, 0, 'local');
    assert.equal(run(root, { CI: 'true' }).status, 1, 'CI necunoscut: ținta nu se poate decide, build-ul pică');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/** Rulează check-content pe fișierele date ({ 'pages/x.ro.md': text }) cu mediul dat. */
function runWith(files, env) {
  const root = mkdtempSync(join(tmpdir(), 'check-content-d9-'));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(root, path, '..'), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    return run(root, env);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const PROD = { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' };
const fm = (extra) => `---\nslug: confidentialitate\n${extra}---\n`;

test('check-content: un fișier din subdirector e respins pe orice țintă (nu scapă de garda de stare)', () => {
  const files = { 'pages/sub/privacy.ro.md': fm('stare: de-validat\n') };
  for (const env of [PROD, { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'feat/x' }, {}]) {
    const r = runWith(files, env);
    assert.equal(r.status, 1, JSON.stringify(env));
    assert.match(r.stderr, /pages\/sub\/privacy\.ro\.md: fișierele de conținut stau direct în src\/content\/pages\//);
  }
  // adânc imbricat, în altă colecție
  assert.equal(runWith({ 'services/a/b/c.ro.md': fm('') }, {}).status, 1);
  // fișierele care nu sunt de conținut din subdirector nu contează (loader-ul nu le încarcă)
  assert.equal(runWith({ 'pages/sub/note.txt': 'x' }, {}).status, 0);
});

test('check-content: comentariile și ghilimelele YAML se citesc ca YAML (stare: aprobat # nota)', () => {
  const ok = runWith({ ...OTHER_LIVE, 'pages/privacy.ro.md': fm('stare: aprobat # validat de client\n') }, PROD);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(runWith({ ...OTHER_LIVE, 'pages/privacy.ro.md': fm('stare: "aprobat"\n') }, PROD).status, 0, 'ghilimele duble');
  assert.equal(runWith({ ...OTHER_LIVE, 'pages/privacy.ro.md': fm("stare: 'aprobat'\n") }, PROD).status, 0, 'ghilimele simple');
  // un comentariu nu face dintr-un `de-validat` un `aprobat`, iar o stare doar în comentariu nu există
  // (celelalte pagini live sunt aprobate, deci singurul motiv de eșec e starea lui privacy, nu lipsa fișierelor)
  for (const stareLine of ['stare: de-validat # aprobat\n', '# stare: aprobat\n']) {
    const r = runWith({ ...OTHER_LIVE, 'pages/privacy.ro.md': fm(stareLine) }, PROD);
    assert.equal(r.status, 1, stareLine);
    assert.ok(r.stderr.includes('pages/privacy.ro.md'), stareLine);
    assert.ok(!r.stderr.includes('lipsește'), `${stareLine}: ${r.stderr}`);
  }
  // slug cu comentariu
  assert.equal(runWith({ ...OTHER_LIVE, 'pages/privacy.ro.md': '---\nslug: confidentialitate # x\nstare: aprobat\n---\n' }, PROD).status, 0);
  // YAML stricat: eroare, nu trecere
  assert.equal(runWith({ 'pages/privacy.ro.md': '---\nslug: [\n---\n' }, {}).status, 1);
});

test('check-content: o pagină cu cheie din afara hărții e respinsă pe orice țintă', () => {
  for (const env of [PROD, {}]) {
    const r = runWith({ 'pages/ceva-nou.ro.md': fm('stare: aprobat\n') }, env);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /pages\/ceva-nou\.ro\.md: cheia „ceva-nou” nu e o cheie din harta de rute/);
    assert.equal(r.stderr.split('nu e o cheie din harta de rute').length - 1, 1, 'un singur mesaj, nu două (validateContent + garda)');
  }
});
