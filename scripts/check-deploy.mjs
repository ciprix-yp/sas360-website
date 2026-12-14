// Garda de deploy: verifica ARTEFACTUL din dist/, nu doar variabila de mediu.
// Build-ul incorporeaza PUBLIC_TURNSTILE_SITE_KEY in JS-ul din dist/_astro; un dist construit cu cheia de test
// (sau fara cheie) ar face formularul sa esueze in productie, chiar daca env-ul curent arata bine.
//
// Ordinea: build cu cheia reala -> pnpm check:deploy (cu aceeasi cheie in env) -> deploy.
//   secret run sas360-site -- pnpm build
//   secret run sas360-site -- pnpm check:deploy
// Opreste si artefactul cu campuri {{...}} necompletate (datele firmei, contactul, textele legale) sau construit cu
// override-uri de test (FIRM_TEST, FIRM_*): garda din firm() cade doar in CF_PAGES=1 pe main, iar la deploy manual
// CF_PAGES lipseste.
// Opreste si mediul in care etapa rezolvata (resolveStage: PUBLIC_SITE_STAGE sau CF_PAGES_BRANCH=cms-sandbox) nu e
// production, si o linie de antet `X-Robots-Tag` in `_headers` (marca unui build `preview`, noindex): comentariile nu conteaza.
// Nu afiseaza valori de chei. DIST_DIR (optional) schimba folderul verificat (folosit de teste).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { emptyFirmFields, firmFileValues, FIRMA_SEDIU_EN } from '../src/lib/firm.js';
import { resolveStage } from '../src/lib/site-stage.js';

const PLACEHOLDER = /\{\{[A-Z_]+\}\}/g;

const TEST_SITE_KEY = '1x00000000000000000000AA';
const key = (process.env.PUBLIC_TURNSTILE_SITE_KEY ?? '').trim();
const distDir = process.env.DIST_DIR || 'dist';
const assetsDir = join(distDir, '_astro');

const fail = (message) => {
  console.error(`check:deploy: ${message}`);
  process.exit(1);
};

/** Textul unui fisier, sau `null` daca nu exista (citire directa, fara verificare prealabila a caii). */
function readIfExists(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
}

/** Numele fisierelor dintr-un director, sau `null` daca directorul nu exista. */
function listIfExists(dir) {
  try {
    return readdirSync(dir);
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
}

const testOverrides = Object.keys(process.env).filter((name) => name === 'FIRM_TEST' || name.startsWith('FIRM_'));
if (testOverrides.length > 0) {
  fail(`in mediu sunt setate override-uri de test pentru datele firmei (${testOverrides.join(', ')}); scoate-le si reconstruieste.`);
}
// Etapa: doar production merge in productie. `preview` (PUBLIC_SITE_STAGE=preview sau CF_PAGES_BRANCH=cms-sandbox in
// mediu) e zona de test; o valoare necunoscuta e tratata la fel (fail-closed). Nu afiseaza valori.
let stage;
try {
  stage = resolveStage(process.env);
} catch {
  fail('PUBLIC_SITE_STAGE are o valoare necunoscuta; un artefact de productie se construieste fara variabila sau cu production.');
}
if (stage !== 'production') {
  fail('etapa rezolvata din mediu nu e production (PUBLIC_SITE_STAGE=preview sau CF_PAGES_BRANCH pe branch-ul de preview); un artefact de productie se construieste fara ele.');
}
if (key === '') fail('PUBLIC_TURNSTILE_SITE_KEY lipseste din mediu.');
if (key === TEST_SITE_KEY) fail('PUBLIC_TURNSTILE_SITE_KEY este cheia de test Cloudflare; foloseste cheia reala.');
const files = listIfExists(assetsDir)?.filter((name) => name.endsWith('.js'));
if (files === undefined) fail(`nu exista ${assetsDir}; ruleaza intai pnpm build.`);

// O linie de antet `X-Robots-Tag` in dist/_headers (nu un comentariu) nu are voie in productie, altfel sas360.ro ar
// iesi din index. robots.txt nu se verifica (build-ul preview nu il schimba).
const headersText = readIfExists(join(distDir, '_headers'));
if (headersText !== null && /^\s*x-robots-tag\s*:/im.test(headersText)) {
  fail('dist/_headers contine o linie X-Robots-Tag: dist-ul e construit pentru preview (noindex); reconstruieste fara PUBLIC_SITE_STAGE si nu pe branch-ul de preview.');
}

if (files.length === 0) fail(`nu exista fisiere .js in ${assetsDir}.`);

let hasTestKey = false;
let hasRealKey = false;
for (const name of files) {
  const text = readFileSync(join(assetsDir, name), 'utf8');
  if (text.includes(TEST_SITE_KEY)) hasTestKey = true;
  if (text.includes(key)) hasRealKey = true;
}

if (hasTestKey) fail('dist/ contine cheia de test Cloudflare: reconstruieste cu cheia reala (pnpm build).');
if (!hasRealKey) fail('dist/ nu contine cheia din PUBLIC_TURNSTILE_SITE_KEY: dist-ul e vechi sau construit cu alta cheie; reconstruieste (pnpm build).');
// Toate fisierele .html si .js din dist/ (nu doar cateva pagini): numeste fisierul si campul, nu alte valori.
/** @param {string} dir @returns {string[]} */
function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(full);
    return /\.(html|js)$/.test(entry.name) ? [full] : [];
  });
}
const unfilled = [];
for (const file of listFiles(distDir)) {
  const found = new Set(readFileSync(file, 'utf8').match(PLACEHOLDER) ?? []);
  if (found.size > 0) unfilled.push(`${file}: ${[...found].join(' ')}`);
}
if (unfilled.length > 0) {
  fail(`dist/ contine campuri necompletate; completeaza-le (src/lib/firm.js, src/lib/contact.ts, src/i18n/ro.json, textele legale) si reconstruieste:\n  ${unfilled.join('\n  ')}`);
}
// Campurile din src/lib/firm.js (valorile din fisier, fara override din mediu) trebuie sa fie completate: un dist
// construit cu override-uri, urmat de check:deploy din alt shell, ar trece altfel de verificarea de mai sus.
const emptyFields = emptyFirmFields();
if (emptyFields.length > 0) {
  fail(`campuri goale in src/lib/firm.js: ${emptyFields.join(', ')}; completeaza-le si reconstruieste.`);
}
// Valorile din src/lib/firm.js trebuie sa apara efectiv in dist (subsol si politica de confidentialitate, in fiecare
// limba cu pagina `live`): un dist construit cu override-uri de test (FIRM_TEST/FIRM_* intr-un alt shell) are alte
// valori si nu trece. Textul din HTML e escapat de Astro (& < > " '), deci se accepta forma bruta sau cea escapata.
// Nu afiseaza valori. Nu e sanitizare de input: doar forma pe care o produce Astro, ca sa cautam valoarea din fisier
// in HTML-ul generat.
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** @param {string} text */
const escapeHtml = (text) => text.replace(/[&<>"']/g, (ch) => ENTITIES[ch]);
const FOOTER_FIELDS = ['FIRMA_DENUMIRE', 'FIRMA_SEDIU', 'FIRMA_RC', 'FIRMA_CUI', 'FIRMA_CAPITAL'];
// Doar paginile RO: engleza e `planned` (ADR-0010). Cand o ruta EN devine `live`, se adauga aici perechea ei
// (`en/index.html`, `en/legal/privacy/index.html`, cu `lang: 'en'`).
const PAGES_CHECKED = [
  { page: 'index.html', lang: 'ro', fields: FOOTER_FIELDS },
  { page: 'legal/confidentialitate/index.html', lang: 'ro', fields: FOOTER_FIELDS },
];
const fileValues = firmFileValues();
const missingValues = [];
for (const { page, lang, fields } of PAGES_CHECKED) {
  const html = readIfExists(join(distDir, page));
  if (html === null) {
    missingValues.push(`${page}: lipseste din dist`);
    continue;
  }
  // Paginile EN afiseaza sediul in forma EN (FIRMA_SEDIU_EN), daca e completata.
  const expected = (name) => (name === 'FIRMA_SEDIU' && lang === 'en' && FIRMA_SEDIU_EN !== '' ? FIRMA_SEDIU_EN : fileValues[name]);
  const absent = fields.filter((name) => !html.includes(expected(name)) && !html.includes(escapeHtml(expected(name))));
  if (absent.length > 0) missingValues.push(`${page}: ${absent.join(' ')}`);
}
if (missingValues.length > 0) {
  fail(`dist/ nu contine valorile din src/lib/firm.js (build cu override-uri de test sau cu alte valori?); reconstruieste fara FIRM_*:\n  ${missingValues.join('\n  ')}`);
}
console.log('check:deploy: ok');
