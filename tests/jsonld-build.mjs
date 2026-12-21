// Date structurate pe dist-ul real (ADR-0017): fiecare bloc JSON-LD e valid, afacerea apare o dată cu `@id`, orice `@id`
// referit are nodul pe aceeași pagină, nicio identificare legală, iar Service/BreadcrumbList/WebSite stau doar unde trebuie.
// NU are sufixul .test.mjs: e importat din capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { openBuild, textFiles } from './legal-build.mjs';
import { htmlText } from './html-helpers.mjs';
import { BUSINESS_ID, LOGO_URL } from '../src/lib/seo.ts';
import { firm, FIRMA_STRADA, FIRMA_STRADA_NUME } from '../src/lib/firm.js';

const BLOCK = /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi;
const H1 = /<h1\b[^>]*>([\s\S]*?)<\/h1\b[^>]*>/i;
const FORBIDDEN_KEYS = new Set(['vatID', 'taxID', 'streetAddress', 'postalCode']);

const SERVICE_PAGES = ['servicii/arhitectura/index.html', 'servicii/topografie/index.html'];
const HOME = 'index.html';
const SERVICE_SET = new Set(SERVICE_PAGES);
const BREADCRUMB_ONLY = new Set(['servicii/index.html', 'contact/index.html', 'tehnologii/index.html', 'workshopuri/index.html', 'implicare-sociala/index.html']);
const clean = (s) => s.replace(/\s+/g, ' ').trim();

/** Toate paginile HTML din dist: calea relativă -> { html, nodes (JSON-LD parsat, un nod per bloc) }. */
function pages() {
  const dir = openBuild();
  const out = new Map();
  for (const file of textFiles(dir).filter((f) => f.endsWith('.html'))) {
    const html = readFileSync(file, 'utf8');
    const path = relative(dir, file);
    const blocks = [...html.matchAll(BLOCK)].map((m) => m[1]);
    const nodes = blocks.map((block, i) => {
      try {
        return JSON.parse(block);
      } catch (error) {
        throw new Error(`${path}: blocul ${i + 1} nu e JSON valid (${error.message})`, { cause: error });
      }
    });
    out.set(path, { html, blocks, nodes });
  }
  return out;
}

/** Fiecare obiect din arbore (inclusiv imbricat). */
function* walk(value) {
  if (Array.isArray(value)) for (const v of value) yield* walk(v);
  else if (value !== null && typeof value === 'object') {
    yield value;
    for (const v of Object.values(value)) yield* walk(v);
  }
}

const ofType = (nodes, type) => nodes.filter((n) => n['@type'] === type);
const metaDescription = (html) => {
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (/\sname="description"/i.test(tag[0])) return /\scontent="([^"]*)"/i.exec(tag[0])?.[1];
  }
  return undefined;
};
const h1Of = (html) => clean(htmlText(H1.exec(html)?.[1] ?? '', ' '));
const descriptionOf = (html) => clean(htmlText(metaDescription(html) ?? '', ' '));

test('JSON-LD pe dist: logo doar pe LocalBusiness, URL absolut spre un PNG 512 x 512 care există în dist (ADR-0018)', { timeout: 300_000 }, () => {
  const dir = openBuild();
  for (const [path, page] of pages()) {
    const [business] = ofType(page.nodes, 'LocalBusiness');
    assert.equal(business.logo, LOGO_URL, `${path}: logo`);
    for (const obj of walk(page.nodes)) {
      if (obj !== business) assert.ok(!('logo' in obj), `${path}: logo doar pe LocalBusiness`);
    }
  }
  const bytes = readFileSync(join(dir, ...new URL(LOGO_URL).pathname.split('/').filter(Boolean))); // pică dacă lipsește
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [512, 512]);
});

test('JSON-LD pe dist: control, regexul extrage blocurile și tolerează un tag de final cu spații', () => {
  const sample = '<script type="application/ld+json">{"a":1}</script >x<SCRIPT type="application/ld+json">{"b":2}</SCRIPT\t>';
  assert.deepEqual([...sample.matchAll(BLOCK)].map((m) => m[1]), ['{"a":1}', '{"b":2}']);
});

test('JSON-LD pe dist: fiecare pagină are JSON valid, o singură afacere cu @id și nicio cheie de identificare legală', { timeout: 300_000 }, () => {
  const all = pages();
  assert.ok(all.size >= 6, `prea puține pagini în dist: ${all.size}`);
  for (const [path, page] of all) {
    assert.ok(page.blocks.length >= 1, `${path}: fără JSON-LD`);
    const businesses = ofType(page.nodes, 'LocalBusiness');
    assert.equal(businesses.length, 1, `${path}: exact un LocalBusiness`);
    assert.equal(businesses[0]['@id'], BUSINESS_ID, `${path}: LocalBusiness fără @id stabil`);
    for (const obj of walk(page.nodes)) {
      for (const key of Object.keys(obj)) assert.ok(!FORBIDDEN_KEYS.has(key), `${path}: cheia interzisă ${key}`);
    }
  }
});

// QA T31: testul de mai sus verifică doar CHEI interzise. CUI-ul sau Reg. Com. pus ca VALOARE într-un câmp permis
// (ex. `parentOrganization.name`) ar trece, deși ADR-0016/0017 cer zero apariții ale lor în JSON-LD, pe orice nod.
test('JSON-LD pe dist: nicio valoare de identificare legală sau stradă în niciun bloc, nicio cheie de promovare pe niciun nod', { timeout: 300_000 }, () => {
  const secrets = [firm('FIRMA_CUI'), firm('FIRMA_RC'), FIRMA_STRADA, FIRMA_STRADA_NUME].filter((s) => s !== '');
  assert.ok(secrets.length >= 4, 'valorile firmei trebuie să existe, altfel testul nu verifică nimic');
  // Si marcajele de substituție: dist-ul de test are marcaje `{{…}}` în loc de valori (câmpurile firmei sunt goale), deci
  // verificarea efectivă o fac `markers`; valorile reale (`secrets`) prind doar copiile scrise de mână.
  const markers = ['FIRMA_CUI', 'FIRMA_RC', 'FIRMA_SEDIU', 'FIRMA_CAPITAL'];
  const bannedKeys = new Set(['areaServed', 'sameAs', 'image']);
  for (const [path, page] of pages()) {
    for (const [i, block] of page.blocks.entries()) {
      for (const secret of [...secrets, ...markers]) assert.ok(!block.includes(secret), `${path}: blocul ${i + 1} conține o identificare legală sau stradă`);
      assert.ok(!/\bRO\s?\d{6,10}\b/.test(block), `${path}: blocul ${i + 1} arată a CUI cu prefix RO`);
      assert.ok(!/\bJ\d{1,2}[/-]\d+[/-]\d{4}\b/.test(block), `${path}: blocul ${i + 1} arată a număr de Reg. Com.`);
    }
    for (const obj of walk(page.nodes)) {
      for (const key of Object.keys(obj)) assert.ok(!bannedKeys.has(key), `${path}: cheia interzisă ${key}`);
    }
  }
});

test('JSON-LD pe dist: orice @id referit are nodul pe aceeași pagină', { timeout: 300_000 }, () => {
  for (const [path, page] of pages()) {
    const defined = new Set(page.nodes.filter((n) => typeof n['@id'] === 'string' && Object.keys(n).length > 1).map((n) => n['@id']));
    const referenced = [...walk(page.nodes)].filter((o) => Object.keys(o).length === 1 && typeof o['@id'] === 'string').map((o) => o['@id']);
    for (const id of referenced) assert.ok(defined.has(id), `${path}: ${id} e referit, dar nu are nod pe pagină`);
  }
  // Control: Service referă afacerea, deci referințele chiar există pe paginile de serviciu.
  const arch = pages().get(SERVICE_PAGES[0]);
  assert.ok([...walk(arch.nodes)].some((o) => Object.keys(o).length === 1 && o['@id'] === BUSINESS_ID));
});

test('JSON-LD pe dist: WebSite doar pe Acasă; Service și BreadcrumbList exact unde trebuie', { timeout: 300_000 }, () => {
  const all = pages();
  for (const [path, page] of all) {
    const count = (type) => ofType(page.nodes, type).length;
    assert.equal(count('WebSite'), path === HOME ? 1 : 0, `${path}: WebSite`);
    assert.equal(count('Service'), SERVICE_SET.has(path) ? 1 : 0, `${path}: Service`);
    assert.equal(count('BreadcrumbList'), SERVICE_SET.has(path) || BREADCRUMB_ONLY.has(path) ? 1 : 0, `${path}: BreadcrumbList`);
  }
  const site = ofType(all.get(HOME).nodes, 'WebSite')[0];
  assert.deepEqual(site.publisher, { '@id': BUSINESS_ID });
});

test('JSON-LD pe dist: Service are numele = H1, descrierea = meta description, url = canonicalul, provider = afacerea', { timeout: 300_000 }, () => {
  const all = pages();
  for (const path of SERVICE_PAGES) {
    const { html, nodes } = all.get(path);
    const [svc] = ofType(nodes, 'Service');
    assert.equal(svc.name, h1Of(html), `${path}: name = H1`);
    assert.ok(svc.name !== '');
    assert.equal(svc.description, descriptionOf(html), `${path}: description = meta description`);
    assert.ok(svc.description !== '');
    const canonical = /<link\b[^>]*\srel="canonical"[^>]*>/i.exec(html)?.[0] ?? '';
    const href = /\shref="([^"]*)"/i.exec(canonical)?.[1];
    assert.equal(new URL(svc.url).href, new URL(href).href, `${path}: url = canonical`);
    assert.deepEqual(svc.provider, { '@id': BUSINESS_ID });
    for (const forbidden of ['areaServed', 'sameAs', 'logo', 'image', 'review', 'aggregateRating', 'openingHours']) assert.ok(!(forbidden in svc), `${path}: ${forbidden}`);
  }
});

test('JSON-LD pe dist: breadcrumb-urile au pozițiile 1..n, nume din meniu/pagină și adrese canonice ale unor pagini din dist', { timeout: 300_000 }, () => {
  const all = pages();
  // Numele „Acasă”, „Servicii” și „Contact” se compară cu textul vizibil al linkurilor din subsol (nu cu literale).
  const footer = /<footer\b[\s\S]*?<\/footer\b[^>]*>/i.exec(all.get(HOME).html)?.[0] ?? '';
  const linkText = new Map(
    [...footer.matchAll(/<a\b[^>]*\shref="([^"]*)"[^>]*>([\s\S]*?)<\/a\b[^>]*>/gi)].map((m) => [m[1], clean(htmlText(m[2], ' '))]),
  );
  const [home, services, contact] = ['/', '/servicii/', '/contact/'].map((href) => linkText.get(href));
  assert.deepEqual([home, services, contact], ['Acasă', 'Servicii', 'Contact'], 'subsolul are linkuri spre cele trei pagini');
  const expected = new Map([
    ['servicii/index.html', [[home, '/'], [services, '/servicii/']]],
    ['contact/index.html', [[home, '/'], [contact, '/contact/']]],
    ...SERVICE_PAGES.map((p) => [p, null]),
  ]);
  for (const [path, want] of expected) {
    const { html, nodes } = all.get(path);
    const [crumbs] = ofType(nodes, 'BreadcrumbList');
    const list = crumbs.itemListElement;
    assert.deepEqual(list.map((i) => i.position), list.map((_, i) => i + 1), `${path}: poziții`);
    const wanted =
      want ??
      [[home, '/'], [services, '/servicii/'], [h1Of(html), `/${path.replace(/index\.html$/, '')}`]];
    assert.deepEqual(list.map((i) => [i.name, new URL(i.item).pathname]), wanted, `${path}: nume și căi`);
    for (const item of list) {
      const url = new URL(item.item);
      assert.equal(url.origin, 'https://sas360.ro', `${path}: ${item.item}`);
      assert.ok(all.has(join(url.pathname.slice(1), 'index.html')), `${path}: ${item.item} nu există în dist`);
    }
  }
});
