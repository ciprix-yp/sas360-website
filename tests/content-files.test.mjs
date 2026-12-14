// Validează, FĂRĂ build, frontmatter-ul tuturor fișierelor din `src/content/**` față de schemele zod și `validateContent`.
// Scop: o intrare salvată din editor cu un câmp obligatoriu lipsă (ex. `description` în EN, pe care Decap nu-l validează,
// decap-cms #5112) pică aici, cu fișier + limbă + câmp, nu în zeci de teste care rulează un build.
// Parsarea: `parseFrontmatter` din `astro/markdown` (export public), același parser pe care îl folosește Astro la build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'astro/zod';
import { parseFrontmatter } from 'astro/markdown';
import { COLLECTIONS, makeSchemas } from '../src/lib/content-schemas.ts';
import { REQUIRED_LANGS, keyFromFilePath, langFromFilePath, validateContent } from '../src/lib/content-validate.ts';
import { ROUTES } from '../src/i18n/routes.ts';
import { escapeRegExp } from './regex-helpers.mjs';

// Cheile din fișierele temporare ('proba', 'a', 'b', 'doar-ro') nu sunt rute reale: harta de test le adaugă ca rute
// dinamice (fără slug impus). Conținutul real din repo se verifică pe harta reală (vezi primul test).
const dyn = { ro: { path: '/t/{slug}/', status: 'planned' }, en: { path: '/en/t/{slug}/', status: 'planned' } };
const TEST_ROUTES = { ...ROUTES, ...Object.fromEntries(['proba', 'a', 'b', 'doar-ro'].map((k) => [k, dyn])) };

const CONTENT_ROOT = fileURLToPath(new URL('../src/content/', import.meta.url));
// `image()` din Astro nu rulează în node --test: înlocuitor care acceptă un string (calea).
const schemas = makeSchemas(() => z.string());
/** Colecțiile gestionate din editor: și corpul (`body`) e obligatoriu, ca în `config.yml`. */
const BODY_REQUIRED = new Set(['pages']);

/** Câmpurile obligatorii ale colecției (cele care nu acceptă `undefined`); `.refine()` poate ascunde `shape` sub `_def.schema`. */
function requiredFields(collection) {
  const schema = schemas[collection];
  const shape = schema.shape ?? schema._def?.schema?.shape ?? schema.def?.in?.shape ?? {};
  return new Set(Object.keys(shape).filter((name) => !shape[name].safeParse(undefined).success));
}

/** Data ca `AAAA-LL-ZZ` (YAML nequotat produce `Date`), restul ca text; identic cu paritatea de la build. */
const asText = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? ''));

/** Câmpul cu problema dintr-o eroare zod: calea întreagă, cu puncte (ex. `image`); `(obiectul)` la erori pe obiect. */
const fieldOf = (issue) => (issue.path.length > 0 ? issue.path.join('.') : '(obiectul)');

/**
 * Toate problemele conținutului de sub `root`, ca texte `fișier — LIMBĂ — câmp: motiv` (listă goală = valid).
 * @param {string} root directorul `content/` (cu un subdirector pe colecție)
 * @param {readonly ('ro'|'en')[]} [requiredLangs] limbile în care fiecare cheie trebuie să existe (implicit: cele din rutele live)
 */
export function contentProblems(root, requiredLangs = REQUIRED_LANGS, routes = TEST_ROUTES) {
  const problems = [];
  const entries = [];
  /** Fișierele cu YAML stricat: lipsesc din `entries`, deci „lipsește perechea” ar dubla mesajul real. */
  const unreadable = [];
  /** Fișierele la care zod a raportat deja `slug`: `validateContent` ar repeta „slug invalid”. */
  const slugReported = [];
  for (const collection of COLLECTIONS) {
    let names;
    try {
      names = readdirSync(join(root, collection));
    } catch {
      continue; // colecție fără director
    }
    for (const name of names.filter((n) => n.endsWith('.md') && n.toLowerCase() !== 'readme.md').sort()) {
      const file = `src/content/${collection}/${name}`;
      let key;
      let lang;
      try {
        key = keyFromFilePath(name);
        lang = langFromFilePath(name);
      } catch (error) {
        problems.push(`${file} — nume de fișier invalid: ${error.message}`);
        continue;
      }
      const LANG = lang.toUpperCase();
      let parsed;
      try {
        parsed = parseFrontmatter(readFileSync(join(root, collection, name), 'utf8'));
      } catch (error) {
        problems.push(`${file} — ${LANG} — frontmatter YAML invalid: ${String(error.message).split('\n')[0]}`);
        unreadable.push(`${collection}/${name}`);
        continue;
      }
      const data = parsed.frontmatter;
      const result = schemas[collection].safeParse(data);
      if (!result.success) {
        for (const issue of result.error.issues) {
          const top = issue.path[0];
          const isTopLevel = typeof top === 'string' && issue.path.length === 1;
          const isEmpty = isTopLevel && (data[top] === undefined || data[top] === null || data[top] === '');
          const reason = !isEmpty
            ? issue.message
            : requiredFields(collection).has(top)
              ? 'câmp obligatoriu, lipsește'
              : 'câmp gol (șterge-l dacă e opțional)';
          if (top === 'slug') slugReported.push(`${collection}/${name}`);
          problems.push(`${file} — ${LANG} — câmpul „${fieldOf(issue)}”: ${reason}`);
        }
      }
      if (BODY_REQUIRED.has(collection) && parsed.content.trim() === '') {
        problems.push(`${file} — ${LANG} — câmpul „body”: câmp obligatoriu, lipsește (conținutul paginii e gol)`);
      }
      entries.push({ collection, key, lang, slug: asText(data.slug) });
    }
  }
  // Perechea de limbă (în limbile cerute), slug-uri duplicate, slug-ul din harta de rute.
  for (const message of validateContent(entries, requiredLangs, routes)) {
    const skip =
      unreadable.some((file) => message.startsWith(`${file}:`)) ||
      slugReported.some((file) => message.startsWith(`${file}: slug „`) && message.includes('” invalid'));
    if (!skip) problems.push(`src/content/${message}`);
  }
  return problems;
}

test('src/content/**: toate fișierele respectă schemele zod și validarea încrucișată (fără build)', () => {
  const problems = contentProblems(CONTENT_ROOT, REQUIRED_LANGS, ROUTES);
  assert.deepEqual(problems, [], `Conținut invalid (${problems.length}):\n- ${problems.join('\n- ')}`);
});

// --- dovada că verificarea prinde cazurile reale, pe un director temporar -------------------------------------------------

const PAGE = (extra) => `---\nslug: proba\ntitle: Probă\nsursa: derivat\nstare: de-validat\n${extra}---\nText.\n`;

/** Creează un director de conținut temporar cu fișierele date ({ 'pages/proba.ro.md': text }). */
function withContent(files, run) {
  const root = mkdtempSync(join(tmpdir(), 'site-content-'));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(root, path, '..'), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    return run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const BOTH = ['ro', 'en'];
const RO_OK = PAGE('description: Descriere.\n');
const withEn = (en, langs = BOTH) => withContent({ 'pages/proba.ro.md': RO_OK, 'pages/proba.en.md': en }, (root) => contentProblems(root, langs));
const enPage = (extra) => PAGE(extra).replace('slug: proba', 'slug: proba-en');

test('EN fără `description` (cazul real din editor) e prins, cu fișier, limbă și câmp', () => {
  const problems = withContent(
    { 'pages/proba.ro.md': PAGE('description: Descriere.\n'), 'pages/proba.en.md': PAGE('') },
    (root) => contentProblems(root, BOTH),
  );
  assert.deepEqual(problems, ['src/content/pages/proba.en.md — EN — câmpul „description”: câmp obligatoriu, lipsește']);
});

test('descriere prea lungă, slug invalid și corp gol sunt prinse; perechea EN lipsește doar când EN e cerută', () => {
  const files = {
    'pages/proba.ro.md': `---\nslug: Probă\ntitle: Probă\nsursa: derivat\nstare: de-validat\ndescription: ${'a'.repeat(301)}\n---\n`,
    'pages/doar-ro.ro.md': PAGE('description: Descriere.\n').replace('slug: proba', 'slug: doar-ro'),
  };
  const text = withContent(files, (root) => contentProblems(root, BOTH)).join('\n');
  assert.match(text, /pages\/proba\.ro\.md — RO — câmpul „slug”/);
  assert.match(text, /pages\/proba\.ro\.md — RO — câmpul „description”/);
  assert.match(text, /pages\/proba\.ro\.md — RO — câmpul „body”: câmp obligatoriu/);
  assert.match(text, /pages\/proba\.en\.md: lipsește varianta EN/);
  assert.match(text, /pages\/doar-ro\.en\.md: lipsește varianta EN/);
  // Cu limbile din rutele live (azi doar RO), lipsa EN nu e o eroare.
  const roOnly = withContent(files, contentProblems).join('\n');
  assert.ok(!/lipsește varianta/.test(roOnly), roOnly);
  assert.match(roOnly, /pages\/proba\.ro\.md — RO — câmpul „slug”/);
});

test('YAML stricat e raportat pe fișier, fără mesaj dublu despre perechea lipsă', () => {
  const ok = '---\nslug: a\ntitle: A\ndescription: D\nsursa: derivat\nstare: de-validat\n---\nText.\n';
  const problems = withContent(
    { 'pages/a.ro.md': ok, 'pages/a.en.md': ok, 'pages/b.ro.md': '---\ntitle: [\n---\n', 'pages/b.en.md': ok.replace('slug: a', 'slug: b') },
    (root) => contentProblems(root, BOTH),
  );
  assert.equal(problems.length, 1, problems.join('\n'));
  assert.match(problems[0], /^src\/content\/pages\/b\.ro\.md — RO — frontmatter YAML invalid/);
});

test('QA: descrierea are limita la 300 de caractere (300 trece, 301 pică, cu limba EN)', () => {
  assert.deepEqual(withEn(enPage(`description: ${'a'.repeat(300)}\n`)), []);
  const problems = withEn(enPage(`description: ${'a'.repeat(301)}\n`));
  assert.equal(problems.length, 1, problems.join('\n'));
  assert.match(problems[0], /^src\/content\/pages\/proba\.en\.md — EN — câmpul „description”: /);
});

test('QA: `noindex` care nu e boolean („da”) e prins, cu fișier, limbă și câmp', () => {
  const problems = withEn(enPage('description: D\nnoindex: "da"\n'));
  assert.equal(problems.length, 1, problems.join('\n'));
  assert.match(problems[0], /^src\/content\/pages\/proba\.en\.md — EN — câmpul „noindex”: /);
  assert.deepEqual(withEn(enPage('description: D\nnoindex: true\n')), []);
});

test('QA: fișier fără frontmatter: lipsesc câmpurile obligatorii, numite pe fișier și limbă', () => {
  const text = withEn('Doar text, fără frontmatter.\n').join('\n');
  for (const field of ['slug', 'title', 'description']) {
    assert.match(text, new RegExp(`pages/proba\\.en\\.md — EN — câmpul „${escapeRegExp(field)}”: câmp obligatoriu, lipsește`), field);
  }
});

test('QA: același slug în două pagini diferite, în aceeași limbă, e prins; același slug în ro și en nu', () => {
  const page = (slug) => PAGE('description: D\n').replace('slug: proba', `slug: ${slug}`);
  const duplicat = withContent(
    { 'pages/a.ro.md': page('acelasi'), 'pages/a.en.md': page('a-en'), 'pages/b.ro.md': page('acelasi'), 'pages/b.en.md': page('b-en') },
    (root) => contentProblems(root, BOTH),
  );
  assert.equal(duplicat.length, 1, duplicat.join('\n'));
  assert.match(duplicat[0], /^src\/content\/pages\/b\.ro\.md: slug „acelasi” duplicat, folosit și de pages\/a\.ro\.md/);
  const cuIntre = withContent({ 'pages/a.ro.md': page('acelasi'), 'pages/a.en.md': page('acelasi') }, (root) => contentProblems(root, BOTH));
  assert.deepEqual(cuIntre, []);
});

test('`null` sau șir gol la câmp obligatoriu = același mesaj ca la câmp lipsă; slug invalid raportat o singură dată', () => {
  const problems = withContent(
    {
      'pages/a.ro.md': '---\nslug: a\ntitle: A\ndescription: D\n---\nText.\n',
      'pages/a.en.md': '---\nslug: Slug Rău\ntitle: ""\ndescription:\n---\nText.\n',
    },
    (root) => contentProblems(root, BOTH),
  );
  const en = problems.filter((p) => p.includes('a.en.md'));
  assert.ok(en.includes('src/content/pages/a.en.md — EN — câmpul „description”: câmp obligatoriu, lipsește'), en.join('\n'));
  assert.ok(en.includes('src/content/pages/a.en.md — EN — câmpul „title”: câmp obligatoriu, lipsește'), en.join('\n'));
  assert.equal(problems.filter((p) => p.includes('slug')).length, 1, problems.join('\n'));
});

test('câmp gol: „obligatoriu” doar dacă schema îl cere; la unul opțional (`image`), text diferit', () => {
  assert.ok(requiredFields('pages').has('title'));
  assert.ok(!requiredFields('pages').has('image'));
  const problems = withContent(
    { 'pages/a.ro.md': '---\nslug: a\ntitle: A\ndescription: D\nimage:\n---\nText.\n' },
    contentProblems,
  );
  assert.match(problems.join('\n'), /pages\/a\.ro\.md — RO — câmpul „image”: câmp gol \(șterge-l dacă e opțional\)/);
});
