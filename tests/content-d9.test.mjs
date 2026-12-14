// D9: câmpurile comune (sursa, stare, aprobatLa), colecțiile `services` și `projects`, garda de conținut pe țintă.
// Fixture-urile sunt obiecte (nu fișiere): frontmatter-ul lor are liste, iar colecțiile reale rămân goale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { z } from 'astro/zod';
import { makeSchemas } from '../src/lib/content-schemas.ts';
import { DRAFT_COLLECTIONS, assertGate, gateProblems, isPublishable, publishableEntries } from '../src/lib/content-gate.ts';

const schemas = makeSchemas(() => z.string());

const PAGE = { slug: 'despre', title: 'Despre', description: 'D', sursa: 'derivat', stare: 'de-validat' };
const APPROVED = { stare: 'aprobat', aprobatLa: '2026-12-14' };
const SERVICE = {
  slug: 'scanare-3d', title: 'Scanare 3D', description: 'D', sursa: 'client', stare: 'de-validat',
  grupa: 'scanare', ordine: 1, problema: 'P', livrabile: ['Nor de puncte'], limite: [],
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
  for (const grupa of ['scanare', 'masuratori', 'cercetare']) assert.ok(ok('services', { ...SERVICE, grupa }).success, grupa);
  fails('services', { ...SERVICE, grupa: 'altceva' }, 'grupa');
  fails('services', { ...SERVICE, ordine: '1' }, 'ordine');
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

test('garda: pe preview și local nu blochează nimic, nici nu filtrează', () => {
  const entries = [e('pages', 'about', 'de-validat'), e('services', 'a', 'de-validat')];
  for (const target of ['preview', 'local']) {
    assert.deepEqual(gateProblems(entries, target, routesWith(['about', 'services'])), [], target);
    assert.equal(publishableEntries(entries, target).length, 2, target);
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

test('garda, producție: pagina aprobată sau cea cu ruta planned trece; cheia necunoscută e ignorată', () => {
  assert.deepEqual(gateProblems([e('pages', 'about', 'aprobat')], 'production', routesWith(['about'])), []);
  assert.deepEqual(gateProblems([e('pages', 'about', 'de-validat')], 'production', routesWith([])), []);
  assert.deepEqual(gateProblems([e('pages', 'nu-e-in-harta', 'de-validat')], 'production', routesWith(['about'])), []);
  assert.deepEqual(gateProblems([e('pages', 'about', 'de-validat', 'en')], 'production', routesWith(['about'])), [], 'EN e planned');
  assert.doesNotThrow(() => assertGate([], 'production', routesWith([])));
});

test('garda, producție: ciornele services/projects nu se publică, cele aprobate da, pages nu e filtrată', () => {
  assert.equal(isPublishable(e('services', 'a', 'de-validat'), 'production'), false);
  assert.equal(isPublishable(e('projects', 'a', undefined), 'production'), false);
  assert.equal(isPublishable(e('services', 'a', 'aprobat'), 'production'), true);
  assert.equal(isPublishable(e('pages', 'about', 'de-validat'), 'production'), true);
  assert.deepEqual(
    publishableEntries([e('services', 'a', 'aprobat'), e('services', 'b', 'de-validat')], 'production').map((x) => x.key),
    ['a'],
  );
  assert.deepEqual(Object.keys(DRAFT_COLLECTIONS), ['services', 'projects']);
});

test('garda, producție: services live fără nicio intrare aprobată oprește build-ul (și cu zero intrări)', () => {
  for (const live of [['services'], ['service']]) {
    const routes = routesWith(live);
    assert.match(gateProblems([], 'production', routes)[0], /„services”.*nicio intrare aprobată/);
    assert.match(gateProblems([e('services', 'a', 'de-validat')], 'production', routes)[0], /nicio intrare aprobată/);
    assert.deepEqual(gateProblems([e('services', 'a', 'de-validat'), e('services', 'b', 'aprobat')], 'production', routes), []);
  }
  // Intrările aprobate ale altei colecții sau limbi nu ajută.
  assert.equal(gateProblems([e('projects', 'a', 'aprobat')], 'production', routesWith(['services'])).length, 1);
  assert.equal(gateProblems([e('services', 'a', 'aprobat', 'en')], 'production', routesWith(['services'])).length, 1);
});

test('garda, producție: projects live fără intrări aprobate oprește build-ul; planned nu cere nimic', () => {
  assert.match(gateProblems([], 'production', routesWith(['projects']))[0], /„projects”.*nicio intrare aprobată/);
  assert.deepEqual(gateProblems([e('projects', 'a', 'aprobat')], 'production', routesWith(['projects'])), []);
  assert.deepEqual(gateProblems([], 'production', routesWith([])), []);
});

test('garda pe harta reală: azi nicio rută D9 nu e live, deci producția trece fără intrări', () => {
  assert.deepEqual(gateProblems([], 'production'), []);
});

// --- garda în scriptul de build (scripts/check-content.mjs) -------------------------------------------------------

const SCRIPT = fileURLToPath(new URL('../scripts/check-content.mjs', import.meta.url));
/** Mediu curat: ținta o decid doar variabilele date aici. */
const run = (dir, env) => spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env } });

test('check-content: harta reală, fără conținut, trece pe production, preview și local', () => {
  const root = mkdtempSync(join(tmpdir(), 'check-content-d9-'));
  try {
    mkdirSync(join(root, 'pages'));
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
