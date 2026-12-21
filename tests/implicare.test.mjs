// Pagina Implicare socială: blocul de proiect (câmpuri opționale goale nu apar), schema colecției `implicare`, poarta de
// conținut și legăturile dintre fișiere. Datele din teste sunt sintetice; fișierele reale le verifică ultimul test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { z } from 'astro/zod';
import { parseFrontmatter } from 'astro/markdown';
import { projectFacts, rowNumber } from '../src/lib/implicare.ts';
import { ETAPE, makeSchemas } from '../src/lib/content-schemas.ts';
import { PAGE_COLLECTIONS, gateProblems, isPublishable, selectContent } from '../src/lib/content-gate.ts';
import { parsePage } from '../src/lib/md-lite.js';

const schema = makeSchemas(() => z.string()).implicare;
const RO = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));
const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

const base = { etapa: 'planificat', cand: '2027', unde: 'Satu Mare' };
const valid = {
  slug: 'proiect-de-test',
  title: 'Proiect de test',
  sursa: 'derivat',
  stare: 'de-validat',
  sectiune: 'cladiri',
  ordine: 1,
  ...base,
};

test('projectFacts: câmpurile obligatorii apar mereu, în ordinea stare, când, unde', () => {
  assert.deepEqual(projectFacts(base).map((f) => f.key), ['etapa', 'cand', 'unde']);
});

test('projectFacts: un câmp opțional lipsă, gol sau doar cu spații NU apare (nici ca rând gol)', () => {
  for (const key of ['pentruCine', 'cuSprijinul', 'partener']) {
    for (const empty of [undefined, '', '   ', '\n\t']) {
      const facts = projectFacts({ ...base, [key]: empty });
      assert.ok(!facts.some((f) => f.key === key), `${key}=${JSON.stringify(empty)} nu trebuie afișat`);
      assert.ok(facts.every((f) => f.value.trim() !== ''), 'niciun rând cu valoare goală');
    }
  }
  assert.deepEqual(projectFacts({ ...base, pentruCine: ' ', cuSprijinul: '', partener: undefined }).map((f) => f.key), ['etapa', 'cand', 'unde']);
});

test('projectFacts: câmpurile opționale cu valoare apar, tăiate la margini, în ordinea din textul aprobat', () => {
  const facts = projectFacts({ ...base, partener: ' P ', cuSprijinul: 'S', pentruCine: 'C' });
  assert.deepEqual(facts.map((f) => [f.key, f.value]), [['etapa', 'planificat'], ['cand', '2027'], ['unde', 'Satu Mare'], ['pentruCine', 'C'], ['cuSprijinul', 'S'], ['partener', 'P']]);
});

test('rowNumber: numărul din stânga are două cifre', () => {
  assert.equal(rowNumber(0), '01');
  assert.equal(rowNumber(8), '09');
  assert.equal(rowNumber(11), '12');
});

test('etichetele: fiecare stare și fiecare câmp au text în ro.json, iar starea e text citibil (nu doar culoare)', () => {
  assert.deepEqual([...ETAPE], ['planificat', 'in-desfasurare', 'scanare-realizata', 'incheiat']);
  assert.deepEqual(ETAPE.map((e) => RO[`social.etapa.${e}`]), ['Planificat', 'În desfășurare', 'Scanare realizată', 'Încheiat']);
  assert.deepEqual(['state', 'when', 'where', 'forWhom', 'support', 'partner'].map((k) => RO[`social.${k}`]), ['Stare', 'Când', 'Unde', 'Pentru cine', 'Cu sprijinul', 'Partener']);
  const block = read('src/components/ProjectBlock.astro');
  assert.match(block, /projectFacts\(project\)/, 'rândurile vin din funcția testată');
  assert.match(block, /<span class="ws-status" data-status=\{f\.value\}>\{etapaLabel\[f\.value\]\}<\/span>/, 'starea are eticheta ca text');
  assert.ok(!/<dt>[^{]/.test(block), 'nicio etichetă scrisă direct în șablon: toate vin din i18n');
});

test('blocul refolosește limbajul vizual din calendar (aceleași clase, fără stil nou)', () => {
  const block = read('src/components/ProjectBlock.astro');
  for (const cls of ['ws-item', 'ws-body', 'ws-title', 'ws-facts', 'ws-status', 'ws-date']) assert.ok(block.includes(cls), cls);
  const page = read('src/pages/implicare-sociala.astro');
  assert.match(page, /import '\.\.\/styles\/workshopuri\.css';/);
  assert.doesNotMatch(page, /<style/, 'fără stil propriu în pagină');
});

test('schema implicare: acceptă un proiect valid, cu sau fără câmpuri opționale', () => {
  assert.equal(schema.safeParse(valid).success, true);
  assert.equal(schema.safeParse({ ...valid, pentruCine: 'elevi', cuSprijinul: 'X', partener: 'Y', linkText: 'Vezi', linkHref: '/workshopuri/' }).success, true);
});

test('schema implicare: respinge câmpuri obligatorii lipsă, opționale goale, etape necunoscute și linkul pe jumătate', () => {
  for (const field of ['slug', 'title', 'sursa', 'stare', 'sectiune', 'ordine', 'etapa', 'cand', 'unde']) {
    const { [field]: _omitted, ...rest } = valid;
    assert.equal(schema.safeParse(rest).success, false, `fără ${field}`);
  }
  for (const key of ['pentruCine', 'cuSprijinul', 'partener', 'cand', 'unde', 'title']) {
    for (const empty of ['', '   ']) assert.equal(schema.safeParse({ ...valid, [key]: empty }).success, false, `${key}=${JSON.stringify(empty)}`);
  }
  const bad = [{ etapa: 'terminat' }, { ordine: -1 }, { ordine: 1.5 }, { sectiune: 'Cladiri' }, { stare: 'aprobat' }, { aprobatLa: '2026-12-21' }, { linkText: 'Vezi' }, { linkHref: '/workshopuri/' }];
  for (const patch of bad) assert.equal(schema.safeParse({ ...valid, ...patch }).success, false, JSON.stringify(patch));
  assert.equal(schema.safeParse({ ...valid, stare: 'aprobat', aprobatLa: '2026-12-21' }).success, true);
});

test('poarta de conținut: ciornele `implicare` nu se listează în producție, iar pagina live fără nicio intrare aprobată blochează build-ul', () => {
  assert.deepEqual({ ...PAGE_COLLECTIONS }, { implicare: 'socialImpact' });
  const draft = { collection: 'implicare', key: 'a', lang: 'ro', stare: 'de-validat' };
  const approved = { ...draft, key: 'b', stare: 'aprobat' };
  const page = { collection: 'pages', key: 'socialImpact', lang: 'ro', stare: 'aprobat' };
  const routes = { socialImpact: { ro: { path: '/implicare-sociala/', status: 'live' }, en: { path: '/en/social-involvement/', status: 'planned' } } };
  assert.equal(isPublishable(draft, 'production'), false);
  assert.equal(isPublishable(approved, 'production'), true);
  assert.equal(isPublishable(draft, 'preview'), true);
  assert.deepEqual(selectContent([page, approved], 'implicare', 'ro', 'production', routes).map((e) => e.key), ['b']);
  assert.deepEqual(gateProblems([page, approved], 'production', routes), []);
  const empty = gateProblems([page, draft], 'production', routes);
  assert.equal(empty.length, 1);
  assert.match(empty[0], /implicare.*nicio intrare aprobată/);
  assert.deepEqual(gateProblems([page, draft], 'preview', routes), [], 'pe preview nu blochează');
  const planned = { socialImpact: { ro: { path: '/implicare-sociala/', status: 'planned' }, en: routes.socialImpact.en } };
  assert.deepEqual(gateProblems([draft], 'production', planned), [], 'ruta planned: fără cerință');
});

test('fișierele reale: fiecare proiect cade într-o secțiune existentă a paginii, cu ordine și slug unice, cu text', () => {
  const page = parseFrontmatter(read('src/content/pages/socialImpact.ro.md'));
  const ids = parsePage(page.content, 'socialImpact.ro.md').sections.map((s) => s.id);
  assert.deepEqual(ids, ['educatie', 'cladiri', 'ce-ne-propunem', 'rezultate', 'colaborare']);
  const dir = new URL('../src/content/implicare/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.ro.md'));
  assert.ok(files.length >= 3);
  const seen = { ordine: new Set(), slug: new Set() };
  for (const f of files) {
    const { frontmatter, content } = parseFrontmatter(readFileSync(new URL(f, dir), 'utf8'));
    assert.equal(schema.safeParse(frontmatter).success, true, f);
    assert.ok(ids.includes(frontmatter.sectiune), `${f}: secțiune necunoscută`);
    assert.ok(content.trim().length > 0, `${f}: fără text`);
    assert.ok(!seen.ordine.has(frontmatter.ordine) && !seen.slug.has(frontmatter.slug), `${f}: ordine sau slug duplicat`);
    seen.ordine.add(frontmatter.ordine);
    seen.slug.add(frontmatter.slug);
    assert.equal(frontmatter.stare, 'aprobat', `${f}: aprobat la 2026-12-21`);
    assert.equal(String(frontmatter.aprobatLa instanceof Date ? frontmatter.aprobatLa.toISOString().slice(0, 10) : frontmatter.aprobatLa), '2026-12-21', `${f}: aprobatLa`);
  }
  assert.equal(page.frontmatter.stare, 'aprobat');
});
