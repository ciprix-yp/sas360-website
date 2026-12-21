import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { z } from 'astro/zod';
import { COLLECTIONS, makeSchemas } from '../src/lib/content-schemas.ts';
import { REQUIRED_LANGS, langFromFilePath, keyFromFilePath, validateContent as validateContentIn } from '../src/lib/content-validate.ts';
import { ROUTES } from '../src/i18n/routes.ts';
import { escapeRegExp } from './regex-helpers.mjs';

// Cheile din teste ('x', 'y', 'exemplu', 'ceva-nou') nu sunt rute reale: harta de test le adaugă ca rute dinamice
// (fără slug impus). Regula „cheia de pagină trebuie să fie o rută” se testează separat, pe harta reală.
const dyn = { ro: { path: '/t/{slug}/', status: 'planned' }, en: { path: '/en/t/{slug}/', status: 'planned' } };
const TEST_ROUTES = { ...ROUTES, ...Object.fromEntries(['x', 'y', 'exemplu', 'ceva-nou'].map((k) => [k, dyn])) };
const validateContent = (entries, langs = REQUIRED_LANGS) => validateContentIn(entries, langs, TEST_ROUTES);

const FIXTURES = new URL('./fixtures/content/', import.meta.url);
// `image()` din Astro nu rulează în node --test: înlocuitor care acceptă un string (calea).
const schemas = makeSchemas(() => z.string());

/** Frontmatter minim (`cheie: valoare`, scalari), suficient pentru fixture-uri. */
function parseFrontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---/.exec(text);
  assert.ok(m, 'fixture fără frontmatter');
  const data = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    const raw = line.slice(i + 1).trim();
    data[line.slice(0, i).trim()] = raw === 'true' ? true : raw === 'false' ? false : raw;
  }
  return data;
}

function loadFixtures() {
  const out = [];
  for (const collection of COLLECTIONS) {
    // Fixture-urile `.md` există doar pentru `pages`; `services` și `projects` au fixture-uri obiect în content-d9.test.mjs
    // (frontmatter-ul lor are liste, pe care parserul simplu de aici nu le citește).
    if (!existsSync(new URL(`${collection}/`, FIXTURES))) continue;
    for (const name of readdirSync(new URL(`${collection}/`, FIXTURES))) {
      const filePath = `${collection}/${name}`;
      out.push({ collection, filePath, data: parseFrontmatter(readFileSync(new URL(filePath, FIXTURES), 'utf8')) });
    }
  }
  return out;
}

const fixtures = loadFixtures();
const dataOf = (collection) => fixtures.find((f) => f.collection === collection && f.filePath.endsWith('.ro.md')).data;

test('fiecare fixture `.md` trece schema colecției lui; `pages` are fixture-uri', () => {
  assert.ok(fixtures.some((f) => f.collection === 'pages'), 'fără fixture pentru pages');
  for (const f of fixtures) {
    const r = schemas[f.collection].safeParse(f.data);
    assert.ok(r.success, `${f.filePath}: ${r.error?.message}`);
  }
});

test('fixture-urile sunt marcate ca exemple', () => {
  for (const f of fixtures) assert.match(f.data.title, /^(Exemplu|Example)/, f.filePath);
});

test('colecțiile D9: pages, services, projects, workshops, implicare (și schemele lor)', () => {
  assert.deepEqual([...COLLECTIONS], ['pages', 'services', 'projects', 'workshops', 'implicare']);
  assert.deepEqual(Object.keys(schemas), ['pages', 'services', 'projects', 'implicare', 'workshops']);
});

test('slug cu diacritice sau majuscule e respins', () => {
  for (const bad of ['spațiu', 'Exemplu', 'doua--cratime', '-x', 'a b', '']) {
    assert.equal(schemas.pages.safeParse({ ...dataOf('pages'), slug: bad }).success, false, bad);
  }
});

test('lipsa title sau description e respinsă; descrierea are limita de 300 de caractere', () => {
  const { title: _t, ...noTitle } = dataOf('pages');
  const { description: _d, ...noDesc } = dataOf('pages');
  assert.equal(schemas.pages.safeParse(noTitle).success, false, 'fără title');
  assert.equal(schemas.pages.safeParse(noDesc).success, false, 'fără description');
  assert.equal(schemas.pages.safeParse({ ...dataOf('pages'), description: 'a'.repeat(300) }).success, true);
  assert.equal(schemas.pages.safeParse({ ...dataOf('pages'), description: 'a'.repeat(301) }).success, false);
});

test('noindex: boolean, implicit false; „da” e respins', () => {
  assert.equal(schemas.pages.parse(dataOf('pages')).noindex, false);
  assert.equal(schemas.pages.safeParse({ ...dataOf('pages'), noindex: true }).success, true);
  assert.equal(schemas.pages.safeParse({ ...dataOf('pages'), noindex: 'da' }).success, false);
});

test('langFromFilePath și keyFromFilePath', () => {
  assert.equal(langFromFilePath('src/content/pages/despre.ro.md'), 'ro');
  assert.equal(langFromFilePath('pages/despre.en.md'), 'en');
  assert.equal(keyFromFilePath('src/content/pages/despre.ro.md'), 'despre');
  for (const bad of ['despre.md', 'despre.fr.md', 'despre.ro.mdx', 'README.md', 'x.ro.md.bak', '']) {
    assert.throws(() => langFromFilePath(bad), /invalid/, bad);
    assert.throws(() => keyFromFilePath(bad), /invalid/, bad);
  }
});

test('keyFromFilePath: cheia trebuie să fie kebab-case (fără puncte, majuscule sau underscore)', () => {
  for (const bad of ['x.ro.en.md', 'pages/Despre.ro.md', 'pages/a_b.en.md', 'pages/.ro.md']) {
    assert.throws(() => keyFromFilePath(bad), /invalid/, bad);
  }
  assert.throws(() => keyFromFilePath('pages/x.ro.en.md'), /Cheie invalidă în numele fișierului/);
  assert.equal(keyFromFilePath('pages/despre-noi.ro.md'), 'despre-noi');
  // Cheia rutei `socialImpact` (camelCase) e și numele fișierului paginii; majuscula la început rămâne respinsă.
  assert.equal(keyFromFilePath('pages/socialImpact.ro.md'), 'socialImpact');
  assert.equal(keyFromFilePath('pages/404.ro.md'), '404');
  for (const bad of ['pages/SocialImpact.ro.md', 'pages/social_impact.ro.md', 'pages/social--impact.ro.md', 'pages/social-.ro.md']) {
    assert.throws(() => keyFromFilePath(bad), /invalid/, bad);
  }
});

test('getContent: fără fallback la entry.id, cere filePath', () => {
  const src = readFileSync(new URL('../src/lib/content.ts', import.meta.url), 'utf8');
  assert.ok(!src.includes('?? entry.id'));
  assert.match(src, /nu are filePath/);
});

test('content.config.ts: colecții explicite, fără wrapper de loader', () => {
  const src = readFileSync(new URL('../src/content.config.ts', import.meta.url), 'utf8');
  assert.ok(!src.includes('readdirSync') && !src.includes('Object.fromEntries'));
  assert.match(src, /\bpages: defineCollection\(/);
});

const entry = (collection, key, lang, slug) => ({ collection, key, lang, slug });
const pair = (collection, key, ro, en) => [entry(collection, key, 'ro', ro), entry(collection, key, 'en', en)];
const BOTH = ['ro', 'en'];

function fixtureEntries() {
  return fixtures.map((f) => {
    const file = f.filePath.split('/')[1];
    return entry(f.collection, keyFromFilePath(file), langFromFilePath(file), f.data.slug);
  });
}

test('limbile cerute vin din rutele live: azi doar RO (EN e planned, ADR-0010)', () => {
  assert.deepEqual([...REQUIRED_LANGS], ['ro']);
});

test('validator: fixture-urile sunt valide (cu limbile din rute și cu ambele limbi)', () => {
  assert.deepEqual(validateContent(fixtureEntries()), []);
  assert.deepEqual(validateContent(fixtureEntries(), BOTH), []);
});

test('validator: cu o singură limbă cerută, o cheie doar în RO e validă; cu EN cerută, lipsa se prinde', () => {
  assert.deepEqual(validateContent([entry('pages', 'x', 'ro', 'x-ro')]), []);
  const errs = validateContent([entry('pages', 'x', 'ro', 'x-ro')], BOTH);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /pages\/x\.en\.md/);
  assert.match(errs[0], /lipsește/);
  assert.match(validateContent([entry('pages', 'x', 'en', 'x-en')], BOTH)[0], /pages\/x\.ro\.md/);
  // și RO lipsă se prinde când e cerută (aici: cheie doar în EN, limba cerută fiind RO)
  assert.match(validateContent([entry('pages', 'x', 'en', 'x-en')])[0], /pages\/x\.ro\.md/);
});

test('validator: slug diferit de hartă -> eroare (cheia `privacy`)', () => {
  const errs = validateContent(pair('pages', 'privacy', 'confidentialitate-gresit', 'privacy'));
  assert.equal(errs.length, 1);
  assert.match(errs[0], /pages\/privacy\.ro\.md/);
  assert.match(errs[0], /„confidentialitate”/);
  const errsEn = validateContent(pair('pages', 'privacy', 'confidentialitate', 'privacy-policy'), BOTH);
  assert.match(errsEn[0], /pages\/privacy\.en\.md/);
  assert.deepEqual(validateContent(pair('pages', 'privacy', 'confidentialitate', 'privacy'), BOTH), []);
});

test('validator: rutele dinamice au slug liber (kebab-case)', () => {
  assert.deepEqual(validateContent(pair('pages', 'ceva-nou', 'orice', 'anything'), BOTH), []);
  assert.match(validateContent(pair('pages', 'ceva-nou', 'Slug Rău', 'ok'), BOTH)[0], /invalid/);
});

test('validator: o pagină cu cheie din afara hărții de rute e respinsă (fail-closed), în orice limbă', () => {
  for (const key of ['ceva-nou', 'sub', 'privacy-x']) {
    const errs = validateContentIn(pair('pages', key, 'orice', 'anything'), BOTH);
    assert.equal(errs.length, 2, errs.join('\n'));
    assert.match(errs[0], new RegExp(`pages/${escapeRegExp(key)}\\.ro\\.md: cheia „${escapeRegExp(key)}” nu e o cheie din harta de rute`));
  }
  // colecțiile nelegate de hartă rămân libere, iar cheile din hartă trec
  assert.deepEqual(validateContentIn(pair('altele', 'ceva-nou', 'orice', 'anything'), BOTH), []);
  assert.deepEqual(validateContentIn(pair('pages', 'about', 'despre', 'about'), BOTH), []);
});

test('validator: fără limbi cerute explicit, default-ul vine din rutele primite (nu din ROUTES reale)', () => {
  const live = { path: '/x/', status: 'live' };
  const synthetic = {
    x: { ro: live, en: { path: '/en/x/', status: 'live' } },
  };
  const onlyRo = [entry('altele', 'x', 'ro', 'x')];
  // rute sintetice cu EN live: cheia doar în RO pică (cu default-ul vechi, REQUIRED_LANGS = ['ro'], trecea)
  const errs = validateContentIn(onlyRo, undefined, synthetic);
  assert.equal(errs.length, 1, errs.join('\n'));
  assert.match(errs[0], /altele\/x\.en\.md/);
  // rute sintetice doar RO: o cheie doar în RO trece
  assert.deepEqual(validateContentIn(onlyRo, undefined, { x: { ro: live, en: { path: '/en/x/', status: 'planned' } } }), []);
  // cu limbile date explicit, ele câștigă
  assert.deepEqual(validateContentIn(onlyRo, ['ro'], synthetic), []);
});

test('validator: pagina principală (rădăcină) nu are slug impus', () => {
  assert.deepEqual(validateContent(pair('pages', 'home', 'acasa', 'home'), BOTH), []);
});

test('validator: duplicate cheie+limbă și slug duplicat', () => {
  const dupKey = validateContent([...pair('pages', 'x', 'a', 'a'), entry('pages', 'x', 'ro', 'b')], BOTH);
  assert.ok(dupKey.some((e) => /duplicată/.test(e)));
  const dupSlug = validateContent([...pair('pages', 'x', 'la-fel', 'x-en'), ...pair('pages', 'y', 'la-fel', 'y-en')], BOTH);
  assert.equal(dupSlug.length, 1);
  assert.match(dupSlug[0], /pages\/y\.ro\.md.*duplicat.*pages\/x\.ro\.md/);
  // același slug în colecții diferite e în regulă
  assert.deepEqual(validateContent([...pair('pages', 'x', 'la-fel', 'a'), ...pair('altele', 'x', 'la-fel', 'b')], BOTH), []);
});

test('validator: colecțiile care nu sunt legate de hartă rămân libere, chiar dacă cheia coincide cu una din hartă', () => {
  assert.deepEqual(validateContent(pair('altele', 'privacy', 'orice', 'anything'), BOTH), []);
});

test('validator: câmpurile `parity` trebuie să coincidă între RO și EN, când ambele există', () => {
  const ro = { ...entry('pages', 'x', 'ro', 'a'), parity: { kind: 'a' } };
  const en = { ...entry('pages', 'x', 'en', 'b'), parity: { kind: 'b' } };
  const errs = validateContent([ro, en], BOTH);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /pages\/x\.en\.md: câmpul „kind” diferă între RO/);
  assert.deepEqual(validateContent([ro, { ...en, parity: { kind: 'a' } }], BOTH), []);
});
