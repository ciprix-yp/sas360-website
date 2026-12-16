import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolveTarget } from '../src/lib/site-stage.js';
import { TARGET_VARS, WORKERS_PREVIEW, WORKERS_PRODUCTION } from './target-env.mjs';

const SCRIPT = fileURLToPath(new URL('../scripts/check-deploy.mjs', import.meta.url));
const TEST_KEY = '1x00000000000000000000AA';
const REAL_KEY = '0x4AAAAAAAfake-site-key-for-tests';

// Fiecare rulare primeste un sandbox: scripts/check-deploy.mjs (copie) + src/lib/firm.js (fixture) + dist/.
// Scriptul isi importa firm.js relativ la propria locatie, deci fixture-ul decide ce campuri sunt completate.
// Valori cu caractere care se escapeaza in HTML (&, ghilimele, apostrof, <>) si cu diacritice.
const VALUES = {
  FIRMA_DENUMIRE: 'Firma "Șoșea" & Fiul O\'Neil <SRL>',
  FIRMA_SEDIU: 'Str. Țării Românești nr. 1, Oraș',
  FIRMA_RC: 'J00/000/2000',
  FIRMA_CUI: 'RO1234567',
  FIRMA_CAPITAL: '200 lei',
};
// Aceleasi valori, in forma in care le scrie Astro in HTML.
const ESCAPED = { ...VALUES, FIRMA_DENUMIRE: 'Firma &quot;Șoșea&quot; &amp; Fiul O&#39;Neil &lt;SRL&gt;' };
// Fixture-ul firm.js e cod CONSTANT (fără interpolare de date în cod); datele stau într-un JSON alăturat, citit la import.
const FIRM_MODULE = `import { readFileSync } from 'node:fs';
const data = JSON.parse(readFileSync(new URL('./firm-fixture.json', import.meta.url), 'utf8'));
export const emptyFirmFields = () => data.empty;
export const firmFileValues = () => data.values;
export const FIRMA_STRADA_NUME = data.strada;
export const DATA_PUBLICARII = data.dataPublicarii;
`;
// Fixture-ul server/lead.js: doar CONSENT_VERSION, din același JSON.
const LEAD_MODULE = `import { readFileSync } from 'node:fs';
const data = JSON.parse(readFileSync(new URL('../src/lib/firm-fixture.json', import.meta.url), 'utf8'));
export const CONSENT_VERSION = data.consentVersion;
export const RATE_LIMIT_BINDING = 'LEAD_RATE_LIMITER';
export const RATE_LIMIT_PERIOD_SECONDS = 60;
`;
// wrangler.jsonc din sandbox: comentarii pe linii proprii, ca in cel real.
const WRANGLER_OK = `// comentariu
{
  // limita de rata
  "ratelimits": [{ "name": "LEAD_RATE_LIMITER", "namespace_id": "57302914", "simple": { "limit": 5, "period": 60 } }]
}
`;
const DATA = '2026-01-15';
const firmSource = (empty, values = VALUES, consent = {}) => ({
  empty,
  values,
  strada: 'Țării Românești',
  dataPublicarii: DATA,
  consentVersion: `confidentialitate-${DATA}`,
  ...consent,
});
// Token fals (format valid) si snippet-ul asa cum il scrie Astro (JSON cu &quot;); `run` pune tokenul implicit in mediu.
const ANALYTICS_TOKEN = '0123456789abcdef0123456789abcdef'; // gitleaks:allow token fals de test (secventa evidenta), nu un secret
const OTHER_TOKEN = 'fedcba9876543210fedcba9876543210'; // gitleaks:allow token fals de test, nu un secret
const snippet = (token) => `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon="{&quot;token&quot;:&quot;${token}&quot;}"></script>`;
const SNIPPET = snippet(ANALYTICS_TOKEN);
const FIRM_FILLED = firmSource([]);
const FIRM_EMPTY = firmSource(['FIRMA_DENUMIRE', 'FIRMA_CUI']);
const POLICY_FIELDS = ['FIRMA_DENUMIRE', 'FIRMA_SEDIU', 'FIRMA_RC', 'FIRMA_CUI'];
const POLICY = 'legal/confidentialitate/index.html';
/** Cele 2 pagini de baza: Acasa (fara datele firmei) si politica, cu identificarea firmei (valori escapate ca in Astro) in text. */
function goodPages(escaped = ESCAPED, withSnippet = true) {
  const row = POLICY_FIELDS.map((f) => escaped[f]).join(' · ');
  const tail = withSnippet ? SNIPPET : '';
  return {
    'index.html': `<footer>Finantare</footer>${tail}`,
    [POLICY]: `<main><p>${row}</p></main>${tail}`,
  };
}
// Preview: dist-ul nu are snippetul de statistici (apare doar pe production); paginile implicite il omit.
const isPreviewEnv = (env) => {
  try {
    return resolveTarget(env) === 'preview';
  } catch {
    return false;
  }
};
const SCRIPT_SRC = readFileSync(SCRIPT, 'utf8');
const STAGE_SRC = readFileSync(fileURLToPath(new URL('../src/lib/site-stage.js', import.meta.url)), 'utf8');
const JSONC_SRC = readFileSync(fileURLToPath(new URL('../src/lib/jsonc.js', import.meta.url)), 'utf8');
const ANALYTICS_SRC = readFileSync(fileURLToPath(new URL('../src/lib/web-analytics.js', import.meta.url)), 'utf8');
const GUARDS_SRC = readFileSync(fileURLToPath(new URL('../src/lib/build-guards.js', import.meta.url)), 'utf8');

function sandbox(root, script, source, wrangler) {
  if (wrangler !== null) writeFileSync(join(root, 'wrangler.jsonc'), wrangler);
  mkdirSync(join(root, 'scripts'), { recursive: true });
  mkdirSync(join(root, 'src', 'lib'), { recursive: true });
  mkdirSync(join(root, 'server'), { recursive: true });
  writeFileSync(join(root, 'server', 'lead.js'), LEAD_MODULE);
  writeFileSync(join(root, 'scripts', 'check-deploy.mjs'), script);
  writeFileSync(join(root, 'src', 'lib', 'firm.js'), FIRM_MODULE);
  writeFileSync(join(root, 'src', 'lib', 'firm-fixture.json'), JSON.stringify(source));
  // site-stage.js e modulul real (fara dependente): check:deploy trebuie sa foloseasca aceeasi logica de etapa.
  writeFileSync(join(root, 'src', 'lib', 'site-stage.js'), STAGE_SRC);
  writeFileSync(join(root, 'src', 'lib', 'build-guards.js'), GUARDS_SRC);
  writeFileSync(join(root, 'src', 'lib', 'jsonc.js'), JSONC_SRC);
  writeFileSync(join(root, 'src', 'lib', 'web-analytics.js'), ANALYTICS_SRC);
  return join(root, 'scripts', 'check-deploy.mjs');
}

function run(files, env, extra = {}, { source = FIRM_FILLED, script = SCRIPT_SRC, pages = goodPages(ESCAPED, !isPreviewEnv(env)), wrangler = WRANGLER_OK } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'check-deploy-'));
  const dir = join(root, 'dist');
  try {
    const scriptPath = sandbox(root, script, source, wrangler);
    mkdirSync(dir);
    if (files) {
      mkdirSync(join(dir, '_astro'));
      for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, '_astro', name), content);
    }
    for (const [name, content] of Object.entries({ ...pages, ...extra })) {
      mkdirSync(join(dir, name, '..'), { recursive: true });
      writeFileSync(join(dir, name), content);
    }
    const result = spawnSync(process.execPath, [scriptPath], {
      cwd: root,
      env: { PATH: process.env.PATH, DIST_DIR: dir, PUBLIC_CF_WEB_ANALYTICS_TOKEN: ANALYTICS_TOKEN, ...env },
      encoding: 'utf8',
    });
    return { code: result.status, out: `${result.stdout}${result.stderr}` };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// Mediul de bază: Workers Builds pe main (ținta production), cu cheia reală.
const PAGES_OK = { ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY };

test('dist cu cheia reala din env: ok', () => {
  const r = run({ 'a.js': `const k="${REAL_KEY}";` }, PAGES_OK);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /ok/);
});

test('lipsa cheii in env => esec', () => {
  const r = run({ 'a.js': 'x' }, WORKERS_PRODUCTION);
  assert.equal(r.code, 1);
  assert.match(r.out, /PUBLIC_TURNSTILE_SITE_KEY lipseste/);
});

test('cheia de test in env => esec', () => {
  const r = run({ 'a.js': TEST_KEY }, { ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: TEST_KEY });
  assert.equal(r.code, 1);
  assert.match(r.out, /cheia de test/);
});

test('env corect dar dist construit cu cheia de test => esec', () => {
  const r = run({ 'a.js': `x="${TEST_KEY}"`, 'b.js': `y="${REAL_KEY}"` }, PAGES_OK);
  assert.equal(r.code, 1);
  assert.match(r.out, /cheia de test/);
});

test('env corect dar cheia nu apare in dist => esec', () => {
  assert.equal(run({ 'a.js': 'nimic' }, PAGES_OK).code, 1);
});

test('fara dist/_astro => esec', () => {
  assert.equal(run(null, PAGES_OK).code, 1);
});

test('nu afiseaza valori de chei', () => {
  for (const [files, env] of [
    [{ 'a.js': TEST_KEY }, PAGES_OK],
    [{ 'a.js': 'x' }, PAGES_OK],
    [{ 'a.js': 'x' }, { ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: TEST_KEY }],
  ]) {
    const r = run(files, env);
    assert.ok(!r.out.includes(REAL_KEY) && !r.out.includes(TEST_KEY));
  }
});

test('pagina cu {{FIRMA_CUI}} => esec, numeste fisierul si campul', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, { 'legal/termeni/index.html': '<p>CUI {{FIRMA_CUI}}</p>' });
  assert.equal(r.code, 1);
  assert.match(r.out, /termeni/);
  assert.match(r.out, /\{\{FIRMA_CUI\}\}/);
});

test('{{...}} intr-un .js din dist => esec', () => {
  const r = run({ 'a.js': `${REAL_KEY} "{{FIRMA_SEDIU}}"` }, PAGES_OK);
  assert.equal(r.code, 1);
  assert.match(r.out, /FIRMA_SEDIU/);
});

test('dist curat (html + js fara {{...}}) => ok', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, { 'legal/cookies/index.html': `{ nu e camp }${SNIPPET}`, 'despre/index.html': `<p>CUI RO123</p>${SNIPPET}` });
  assert.equal(r.code, 0, r.out);
});

test('FIRM_TEST sau FIRM_* in mediu => esec', () => {
  for (const env of [{ FIRM_TEST: '1' }, { FIRM_FIRMA_DENUMIRE: 'x' }]) {
    const r = run({ 'a.js': REAL_KEY }, { ...PAGES_OK, ...env });
    assert.equal(r.code, 1, JSON.stringify(Object.keys(env)));
    assert.match(r.out, /override-uri de test/);
    assert.ok(!r.out.includes('x\n'));
  }
});

test('mutatie: fara scanarea {{...}} testele de mai sus pica', () => {
  const mutant = SCRIPT_SRC.replace('unfilled.length > 0', 'false');
  assert.notEqual(mutant, SCRIPT_SRC);
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, { 'despre/index.html': `{{FIRMA_CUI}}${SNIPPET}` }, { script: mutant });
  assert.equal(r.code, 0, 'mutantul (fara scanare) trece => testele reale detecteaza lipsa scanarii');
});

test('firm.js cu campuri goale => esec, numeste campurile goale', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { source: FIRM_EMPTY });
  assert.equal(r.code, 1);
  assert.match(r.out, /firm\.js/);
  assert.match(r.out, /FIRMA_DENUMIRE, FIRMA_CUI/);
});

test('firm.js completat => ok', () => {
  assert.equal(run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { source: FIRM_FILLED }).code, 0);
});

test('mutatie: fara verificarea firm.js, fixture-ul gol trece (testul real o detecteaza)', () => {
  const mutant = SCRIPT_SRC.replace('emptyFields.length > 0', 'false');
  assert.notEqual(mutant, SCRIPT_SRC);
  assert.equal(run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { source: FIRM_EMPTY, script: mutant }).code, 0);
});

// (a) Productie: politica de confidentialitate poarta identificarea firmei in textul vizibil.
test('(a) politica cu alte valori decat cele din firm.js => esec, numeste campurile, fara valori', () => {
  const other = { ...ESCAPED, FIRMA_CUI: 'RO9999999', FIRMA_RC: 'J99/9/1999' };
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { pages: goodPages(other) });
  assert.equal(r.code, 1);
  assert.match(r.out, /legal\/confidentialitate\/index\.html: in textul vizibil lipsesc FIRMA_RC, FIRMA_CUI/);
  assert.match(r.out, /Legea 365\/2002/);
  for (const v of ['RO9999999', 'RO1234567', 'J99/9/1999', 'J00/000/2000']) assert.ok(!r.out.includes(v), 'fara valori in mesaj');
});

test('(a) politica placeholder (fara identificare) => esec in productie cu mesaj clar; fara politica => esec', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, { [POLICY]: '<main>Politica de confidentialitate: in curs de redactare</main>' });
  assert.equal(r.code, 1);
  assert.match(r.out, /lipsesc FIRMA_DENUMIRE, FIRMA_SEDIU, FIRMA_RC, FIRMA_CUI/);
  const missing = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { pages: { 'index.html': goodPages()['index.html'] } });
  assert.equal(missing.code, 1);
  assert.match(missing.out, /legal\/confidentialitate\/index\.html lipseste din dist/);
});

test('(a) valorile doar in script/comentariu (JSON-LD) nu conteaza ca text vizibil', () => {
  const hidden = POLICY_FIELDS.map((f) => ESCAPED[f]).join(' · ');
  const page = `<main>nimic</main><script type="application/ld+json">{"name":"${hidden}"}</script><!-- ${hidden} -->${SNIPPET}`;
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, { [POLICY]: page });
  assert.equal(r.code, 1);
  assert.match(r.out, /lipsesc FIRMA_DENUMIRE/);
});

test('(a) politica cu cele patru valori in text (escapate ca in Astro) => ok; pe preview nu se cere', () => {
  assert.equal(run({ 'a.js': REAL_KEY }, PAGES_OK, {}).code, 0);
  const placeholder = { [POLICY]: '<main>in curs de redactare</main>', _headers: NOINDEX_HEADERS };
  assert.equal(run({ 'a.js': TEST_KEY }, WORKERS_PREVIEW, placeholder).code, 0);
});

test('mutatie: fara verificarea identificarii, o politica fara valori trece (testele (a) o detecteaza)', () => {
  const mutant = SCRIPT_SRC.replace('absent.length > 0', 'false');
  assert.notEqual(mutant, SCRIPT_SRC);
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, { [POLICY]: `<main>nimic</main>${SNIPPET}` }, { script: mutant });
  assert.equal(r.code, 0);
});

// (b) Orice tinta: strada nu apare in nicio pagina in afara politicii (text sau JSON-LD).
const STREET = 'Str. Țării Românești nr. 1';
const NAME = 'Țării Românești';
const asciiEscape = (s, fn) => s.replace(/[^\u0000-\u007f]/gu, fn);
const LEAKS = [
  ['text exact', `<footer>Sediu: ${STREET}</footer>`],
  ['JSON-LD', `<script type="application/ld+json">{"address":{"streetAddress":"${STREET}"}}</script>`],
  ['str. cu litera mica', '<p>Sediu: str. Țării Românești, Oraș</p>'],
  ['MAJUSCULE', `<p>${STREET.toUpperCase()}</p>`],
  ['fara diacritice', '<p>Str. Tarii Romanesti nr. 1</p>'],
  ['sedila (ş, ţ)', '<p>Str. Ţării Româneşti nr. 1</p>'],
  ['&nbsp;', '<p>Str.&nbsp;Țării&nbsp;Românești nr. 1</p>'],
  ['NBSP', '<p>Str. Țării Românești nr. 1</p>'],
  ['NFD', `<p>Str. ${NAME.normalize('NFD')} nr. 1</p>`],
  ['JSON \\uXXXX', `<script type="application/ld+json">{"a":"${asciiEscape(STREET, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}"}</script>`],
  ['entitati numerice zecimale', `<p>${asciiEscape(STREET, (c) => `&#${c.codePointAt(0)};`)}</p>`],
  ['entitati numerice hex', `<p>${asciiEscape(STREET, (c) => `&#x${c.codePointAt(0).toString(16)};`)}</p>`],
  ['Strada ... 12', '<p>Strada Țării Românești 12</p>'],
  ['virgula inainte de nr.', '<p>Str. Țării Românești, nr. 12</p>'],
  ['entitati cu nume (abreve, tcedil, acirc, scedil)', '<p>Str. &tcedil;&abreve;rii Rom&acirc;ne&scedil;ti nr. 1</p>'],
  ['cratima moale U+00AD', '<p>Str. Ță­rii Româ­nești nr. 1</p>'],
  ['ZWSP U+200B', '<p>Str. Țării​ Românești nr. 1</p>'],
  ['markup in mijlocul numelui', '<p>Str. Țării <strong>Românești</strong> nr. 1</p>'],
];
test('(b) strada in alta pagina decat politica => esec pe productie si pe preview, numeste pagina, fara strada', () => {
  const targets = [
    [{ 'a.js': REAL_KEY }, PAGES_OK],
    [{ 'a.js': TEST_KEY }, WORKERS_PREVIEW],
  ];
  for (const [label, content] of LEAKS.slice(0, 2)) {
    for (const [files, env] of targets) {
      const r = run(files, env, { 'contact/index.html': `<main>${content}</main>`, _headers: NOINDEX_HEADERS });
      assert.equal(r.code, 1, `${label}: ${JSON.stringify(Object.keys(env))}`);
      assert.match(r.out, /FIRMA_STRADA/);
      assert.match(r.out, /contact\/index\.html/);
      assert.ok(!r.out.includes(NAME), 'fara strada in mesaj');
    }
  }
});

test('(b) ocolirile prin forma (str., majuscule, fara diacritice, sedila, nbsp, NFD, \\u, entitati, Strada, virgula) sunt detectate', () => {
  for (const [label, content] of LEAKS.slice(2)) {
    const r = run({ 'a.js': REAL_KEY }, PAGES_OK, { 'contact/index.html': `<main>${content}</main>${SNIPPET}` });
    assert.equal(r.code, 1, label);
    assert.match(r.out, /contact\/index\.html/, label);
  }
});

test('(b) negativ: text fara numele strazii (altă strada, doar „Str.”) trece', () => {
  const page = '<main><p>Str. Libertatii nr. 5, Satu Mare. Tara noastra, romanesti.</p></main>';
  assert.equal(run({ 'a.js': REAL_KEY }, PAGES_OK, { 'contact/index.html': `${page}${SNIPPET}` }).code, 0);
});

test('mutatie: fara normalizeForMatch, „str.” cu litera mica si celelalte forme trec (testul de mai sus le detecteaza)', () => {
  const mutant = SCRIPT_SRC.replace('normalizeForMatch(form).includes(needle)', 'form.includes(needle)').replace('const needle = normalizeForMatch(FIRMA_STRADA_NUME)', 'const needle = FIRMA_STRADA_NUME');
  assert.notEqual(mutant, SCRIPT_SRC);
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, { 'contact/index.html': `<main>${LEAKS[3][1]}</main>${SNIPPET}` }, { script: mutant });
  assert.equal(r.code, 0);
});

test('(b) politica cu sediul complet (text si JSON-LD) => ok; alte pagini fara strada => ok', () => {
  const ld = `<script type="application/ld+json">{"address":{"streetAddress":"${STREET}"}}</script>`;
  const pages = { ...goodPages(), [POLICY]: `<main><p>${POLICY_FIELDS.map((f) => ESCAPED[f]).join(' · ')}</p><p>${STREET}</p></main>${ld}${SNIPPET}` };
  assert.equal(run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { pages }).code, 0);
  assert.equal(run({ 'a.js': REAL_KEY }, PAGES_OK, { 'contact/index.html': `<main>contact@exemplu.ro</main>${SNIPPET}` }).code, 0);
});

test('mutatie: fara verificarea strazii, o pagina cu strada trece (testele (b) o detecteaza)', () => {
  const mutant = SCRIPT_SRC.replace('leaks.length > 0', 'false');
  assert.notEqual(mutant, SCRIPT_SRC);
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, { 'contact/index.html': `<main>${STREET}</main>${SNIPPET}` }, { script: mutant });
  assert.equal(r.code, 0);
});

test('firm.js real: emptyFirmFields numeste exact campurile care raman goale in build fara override', async () => {
  const { emptyFirmFields, FIRM_FIELDS, firm } = await import('../src/lib/firm.js');
  const KEYS = [...TARGET_VARS, 'FIRM_TEST', ...FIRM_FIELDS.map((f) => `FIRM_${f}`)];
  const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  try {
    for (const k of KEYS) delete process.env[k];
    // Adevarul din fisier, obtinut pe alta cale: un camp gol apare in firm() ca {{NUME}}.
    const expected = FIRM_FIELDS.filter((f) => firm(f) === `{{${f}}}`);
    assert.deepEqual(emptyFirmFields(), expected);
    // Ignora suprascrierile din mediu, chiar si cu toate campurile completate prin override.
    process.env.FIRM_TEST = '1';
    for (const f of FIRM_FIELDS) process.env[`FIRM_${f}`] = `v-${f}`;
    assert.deepEqual(emptyFirmFields(), expected);
  } finally {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});

test('emptyFirmFields pe valori sintetice (independent de continutul real): gol, spatii, lipsa => gol; completat => nu', async () => {
  const { emptyFirmFields, FIRM_FIELDS } = await import('../src/lib/firm.js');
  const all = Object.fromEntries(FIRM_FIELDS.map((f) => [f, 'x']));
  assert.deepEqual(emptyFirmFields(all), []);
  assert.deepEqual(emptyFirmFields({ ...all, FIRMA_CUI: '' }), ['FIRMA_CUI']);
  assert.deepEqual(emptyFirmFields({ ...all, FIRMA_RC: '   \t', FIRMA_CAPITAL: '' }), ['FIRMA_RC', 'FIRMA_CAPITAL']);
  const { FIRMA_SEDIU: _omitted, ...withoutOne } = all;
  assert.deepEqual(emptyFirmFields(withoutOne), ['FIRMA_SEDIU']);
  assert.deepEqual(emptyFirmFields({}), [...FIRM_FIELDS]);
  // Suprascrierile din mediu nu intra in calcul.
  process.env.FIRM_TEST = '1';
  for (const f of FIRM_FIELDS) process.env[`FIRM_${f}`] = 'v';
  try {
    assert.deepEqual(emptyFirmFields({}), [...FIRM_FIELDS]);
  } finally {
    delete process.env.FIRM_TEST;
    for (const f of FIRM_FIELDS) delete process.env[`FIRM_${f}`];
  }
});

// Matrice pe tinta (resolveTarget). Productie: dist fara X-Robots-Tag trece, cu noindex pica. In afara productiei:
// invers (noindex obligatoriu). O tinta nedeterminabila pica oricum.
const KEY = { PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY };
const PROD_HEADERS = '/*\n  X-Frame-Options: DENY\n';
const NOINDEX_HEADERS = `${PROD_HEADERS}\n/*\n  X-Robots-Tag: noindex, nofollow\n`;
const TARGET_CASES = [
  ['Workers Builds, main', WORKERS_PRODUCTION, 'production'],
  ['Pages, main', { CF_PAGES: '1', CF_PAGES_BRANCH: 'main' }, 'production'],
  ['local cu SITE_TARGET=production', { SITE_TARGET: 'production' }, 'production'],
  ['local', {}, 'local-refused'],
  ['GitHub Actions', { CI: 'true', GITHUB_ACTIONS: 'true' }, 'preview'],
  ['Workers Builds, alt branch', WORKERS_PREVIEW, 'preview'],
  ['Pages, alt branch', { CF_PAGES: '1', CF_PAGES_BRANCH: 'feat/x' }, 'preview'],
  ['CI necunoscut', { CI: 'true' }, 'throws'],
  ['Workers Builds fara branch', { WORKERS_CI: '1' }, 'throws'],
  ['SITE_TARGET mai permisiv pe main', { ...WORKERS_PRODUCTION, SITE_TARGET: 'local' }, 'throws'],
  ['SITE_TARGET necunoscut', { SITE_TARGET: 'weird' }, 'throws'],
];

for (const [label, env, target] of TARGET_CASES) {
  test(`tinta: ${label} (${target}) => ${{ production: 'noindex interzis', preview: 'noindex obligatoriu', 'local-refused': 'refuzata', throws: 'refuzata' }[target]}`, () => {
    // Pe preview, dist-ul are cheia de test (turnstileSiteKey); pe productie, cea reala.
    const files = { 'a.js': target === 'preview' ? TEST_KEY : REAL_KEY };
    const withProd = run(files, { ...env, ...KEY }, { _headers: PROD_HEADERS });
    const withNoindex = run(files, { ...env, ...KEY }, { _headers: NOINDEX_HEADERS });
    const without = run(files, { ...env, ...KEY });
    for (const r of [withProd, withNoindex, without]) {
      assert.ok(!r.out.includes('weird') && !r.out.includes(REAL_KEY), 'nu afiseaza valori');
    }
    if (target === 'throws') {
      for (const r of [withProd, withNoindex, without]) {
        assert.equal(r.code, 1);
        assert.match(r.out, /site-target:/);
      }
      return;
    }
    if (target === 'local-refused') {
      // Un build local nu se certifica, cu sau fara noindex.
      for (const r of [withProd, withNoindex, without]) {
        assert.equal(r.code, 1);
        assert.match(r.out, /tinta e local: deploy-ul in productie se face doar prin Workers Builds pe main/);
      }
      return;
    }
    if (target === 'production') {
      assert.equal(withProd.code, 0, withProd.out);
      assert.equal(without.code, 0, without.out);
      assert.equal(withNoindex.code, 1);
      assert.match(withNoindex.out, /X-Robots-Tag/);
      return;
    }
    assert.equal(withNoindex.code, 0, withNoindex.out);
    assert.ok(withNoindex.out.includes(`ok (tinta ${target}: noindex prezent, cheia Turnstile de test)`), withNoindex.out);
    for (const r of [withProd, without]) {
      assert.equal(r.code, 1);
      assert.ok(r.out.includes(`tinta e ${target}, dar dist/_headers nu are X-Robots-Tag: noindex`), r.out);
    }
  });
}

test('preview: noindex doar intr-un bloc care nu e /* sau fara valoarea noindex => esec', () => {
  for (const headers of ['/en/*\n  X-Robots-Tag: noindex\n', '/*\n  X-Robots-Tag: nofollow\n', '# /*\n#  X-Robots-Tag: noindex\n']) {
    assert.equal(run({ 'a.js': TEST_KEY }, WORKERS_PREVIEW, { _headers: headers }).code, 1, JSON.stringify(headers));
  }
  assert.equal(run({ 'a.js': TEST_KEY }, WORKERS_PREVIEW, { _headers: '/*\r\n  x-robots-tag: NOINDEX\r\n' }).code, 0, 'CRLF si litere mari');
});

test('preview: dist cu alta cheie decat cea de test => esec (nume de fisier, fara valoarea cheii)', () => {
  const headers = { _headers: NOINDEX_HEADERS };
  // cheie reala (forma 0x4...) in dist, chiar langa cea de test
  for (const content of [`"${REAL_KEY}"`, `"${TEST_KEY}";"${REAL_KEY}"`, '"0x4AAAAAAAQAFAKEKEYFORSIMULATION"', `"${TEST_KEY}";'2x00000000000000000000AB'`]) {
    const r = run({ 'a.js': content }, { ...WORKERS_PREVIEW, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }, headers);
    assert.equal(r.code, 1, content);
    assert.match(r.out, /contine o alta cheie Turnstile/);
    assert.ok(!r.out.includes(REAL_KEY), 'nu afiseaza valori');
  }
  // cheia din variabila, chiar fara forma cunoscuta, nu are voie in dist
  const odd = 'cheie-ciudata-din-variabila';
  assert.equal(run({ 'a.js': `${TEST_KEY};${odd}` }, { ...WORKERS_PREVIEW, PUBLIC_TURNSTILE_SITE_KEY: odd }, headers).code, 1);
});

test('preview: dist fara cheia de test, sau fara _astro/*.js => esec; cu cheia de test si variabila oricare => ok', () => {
  const headers = { _headers: NOINDEX_HEADERS };
  const none = run({ 'a.js': 'x' }, WORKERS_PREVIEW, headers);
  assert.equal(none.code, 1);
  assert.match(none.out, /nu contine cheia de test Turnstile/);
  const missing = run(null, WORKERS_PREVIEW, headers);
  assert.equal(missing.code, 1);
  assert.match(missing.out, /ruleaza intai pnpm build/);
  for (const key of [undefined, '', REAL_KEY, TEST_KEY]) {
    const env = key === undefined ? WORKERS_PREVIEW : { ...WORKERS_PREVIEW, PUBLIC_TURNSTILE_SITE_KEY: key };
    const r = run({ 'a.js': `const k="${TEST_KEY}";` }, env, headers);
    assert.equal(r.code, 0, r.out);
  }
});

test('mutatie: fara verificarea noindex in afara productiei, un preview fara noindex trece', () => {
  const mutant = SCRIPT_SRC.replace('headersText === null || !hasNoindexEverywhere(headersText)', 'false');
  assert.notEqual(mutant, SCRIPT_SRC);
  assert.equal(run({ 'a.js': TEST_KEY }, WORKERS_PREVIEW, {}, { script: mutant }).code, 0);
});

// Build-ul preview (noindex) nu are voie in productie: conteaza doar o LINIE de antet X-Robots-Tag din _headers.
test('dist cu X-Robots-Tag in _headers (bloc /*) => esec; _headers obisnuit => ok', () => {
  const files = { 'a.js': REAL_KEY };
  const bad = run(files, PAGES_OK, { _headers: '/*\n  X-Frame-Options: DENY\n\n/*\n  X-Robots-Tag: noindex, nofollow\n' });
  assert.equal(bad.code, 1);
  assert.match(bad.out, /X-Robots-Tag/);
  assert.equal(run(files, PAGES_OK, { _headers: '/*\n  X-Frame-Options: DENY\n' }).code, 0);
});

test('noindex: X-Robots-Tag cu litere mici/mari, fara newline final sau cu CRLF in _headers => esec', () => {
  const files = { 'a.js': REAL_KEY };
  for (const body of ['/*\n  X-Frame-Options: DENY\n\n/*\n  x-robots-tag: noindex', '/*\n  X-ROBOTS-TAG: none\n', '/*\r\n  X-Robots-Tag : noindex\r\n']) {
    assert.equal(run(files, PAGES_OK, { _headers: body }).code, 1, JSON.stringify(body));
  }
});

test('noindex: un comentariu care pomeneste X-Robots-Tag nu e fals pozitiv', () => {
  const files = { 'a.js': REAL_KEY };
  assert.equal(run(files, PAGES_OK, { _headers: '# nu se pune X-Robots-Tag: noindex in productie\n/*\n  X-Frame-Options: DENY\n' }).code, 0);
  assert.equal(run(files, PAGES_OK, { _headers: '# nu se pune X-Robots-Tag in productie\n/*\n  X-Frame-Options: DENY\n' }).code, 0);
});

test('noindex: robots.txt nu se verifica (Disallow: / pentru * nu opreste check:deploy)', () => {
  assert.equal(run({ 'a.js': REAL_KEY }, PAGES_OK, { 'robots.txt': 'User-agent: *\nDisallow: /\n' }).code, 0);
});

test('noindex: fara _headers si fara robots.txt in dist => check:deploy nu se plange de noindex', () => {
  assert.equal(run({ 'a.js': REAL_KEY }, PAGES_OK).code, 0);
});

// Versiunea de consimtamant (server/lead.js) si data publicarii (src/lib/firm.js): nu sunt in dist, se verifica din cod.
const withConsent = (consent) => ({ source: firmSource([], VALUES, consent) });

test('CONSENT_VERSION cu marcaj => esec, fara valoarea in mesaj', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, withConsent({ consentVersion: 'confidentialitate-{{DATA_PUBLICARII}}' }));
  assert.equal(r.code, 1);
  assert.match(r.out, /CONSENT_VERSION din server\/lead\.js conține un marcaj/);
});

test('situatia actuala (CONSENT_VERSION si DATA_PUBLICARII ambele marcaj) => esec', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, withConsent({ consentVersion: 'confidentialitate-{{DATA_PUBLICARII}}', dataPublicarii: '{{DATA_PUBLICARII}}' }));
  assert.equal(r.code, 1);
  assert.match(r.out, /CONSENT_VERSION/);
  assert.match(r.out, /DATA_PUBLICARII din src\/lib\/firm\.js nu e o dată YYYY-MM-DD/);
});

test('DATA_PUBLICARII care nu e YYYY-MM-DD valida => esec', () => {
  for (const data of ['15.01.2026', '2026-1-15', '2026-02-30', '2026-13-01', '', ' 2026-01-15']) {
    const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, withConsent({ dataPublicarii: data, consentVersion: `confidentialitate-${data}` }));
    assert.equal(r.code, 1, JSON.stringify(data));
    assert.match(r.out, /YYYY-MM-DD/);
  }
});

test('CONSENT_VERSION si DATA_PUBLICARII nu sunt in pas => esec', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, withConsent({ consentVersion: 'confidentialitate-2025-12-01' }));
  assert.equal(r.code, 1);
  assert.match(r.out, /nu e 'confidentialitate-' \+ DATA_PUBLICARII/);
  assert.ok(!r.out.includes('2025-12-01'), 'fara valori in mesaj');
});

test('consimtamantul nu se verifica in afara productiei (preview cu noindex trece)', () => {
  const r = run({ 'a.js': TEST_KEY }, WORKERS_PREVIEW, { _headers: NOINDEX_HEADERS }, withConsent({ consentVersion: 'confidentialitate-{{DATA_PUBLICARII}}' }));
  assert.equal(r.code, 0, r.out);
});

test('mutatie: fara verificarea consimtamantului, CONSENT_VERSION cu marcaj trece', () => {
  const mutant = SCRIPT_SRC.replace('consent.length > 0', 'false');
  assert.notEqual(mutant, SCRIPT_SRC);
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { ...withConsent({ consentVersion: 'confidentialitate-{{DATA_PUBLICARII}}' }), script: mutant });
  assert.equal(r.code, 0);
});

// Limita de rata (wrangler.jsonc `ratelimits`): productia cere binding-ul LEAD_RATE_LIMITER.
const withWrangler = (wrangler) => ({ wrangler });
const REAL_WRANGLER = readFileSync(fileURLToPath(new URL('../wrangler.jsonc', import.meta.url)), 'utf8');

test('rate limit: wrangler.jsonc real trece', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, withWrangler(REAL_WRANGLER));
  assert.equal(r.code, 0, r.out);
});

test('rate limit: fara "ratelimits" sau cu alt nume => esec, numeste binding-ul', () => {
  for (const wrangler of ['{ "name": "x" }', '{ "ratelimits": [] }', '{ "ratelimits": [{ "name": "ALTUL", "namespace_id": "1", "simple": { "limit": 5, "period": 60 } }] }']) {
    const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, withWrangler(wrangler));
    assert.equal(r.code, 1, wrangler);
    assert.match(r.out, /LEAD_RATE_LIMITER/);
  }
});

test('rate limit: limita sau perioada invalide => esec', () => {
  for (const simple of ['{ "limit": 0, "period": 60 }', '{ "limit": 5, "period": 30 }', '{ "limit": 5, "period": 10 }', '{ "limit": "5", "period": 60 }', '{}']) {
    const wrangler = `{ "ratelimits": [{ "name": "LEAD_RATE_LIMITER", "namespace_id": "57302914", "simple": ${simple} }] }`;
    const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, withWrangler(wrangler));
    assert.equal(r.code, 1, simple);
    assert.match(r.out, /simple\.limit/);
  }
});

test('rate limit: wrangler.jsonc lipsa sau ilizibil => esec (fail-closed)', () => {
  assert.equal(run({ 'a.js': REAL_KEY }, PAGES_OK, {}, withWrangler(null)).code, 1);
  assert.equal(run({ 'a.js': REAL_KEY }, PAGES_OK, {}, withWrangler('{ nu e json')).code, 1);
});

test('rate limit: nu se cere pe preview', () => {
  const r = run({ 'a.js': TEST_KEY }, WORKERS_PREVIEW, { _headers: NOINDEX_HEADERS }, withWrangler('{}'));
  assert.equal(r.code, 0, r.out);
});

test('mutatie: fara verificarea binding-ului, un wrangler.jsonc fara limita trece', () => {
  const mutant = SCRIPT_SRC.replace('if (rateProblem !== null) fail(rateProblem);', '');
  assert.notEqual(mutant, SCRIPT_SRC);
  assert.equal(run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { wrangler: '{}', script: mutant }).code, 0);
});

// Statistici Cloudflare Web Analytics: fiecare HTML din dist are exact un snippet, cu tokenul din mediu.
const FIRST_PAGE = goodPages()['index.html'];
const withoutSnippet = FIRST_PAGE.replace(SNIPPET, '');

test('statistici: snippet o data pe fiecare pagina, cu tokenul din mediu => ok', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK);
  assert.equal(r.code, 0, r.out);
});

test('statistici: snippet lipsa pe o pagina => esec care numeste pagina, fara token', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { pages: { ...goodPages(), 'index.html': withoutSnippet } });
  assert.equal(r.code, 1);
  assert.match(r.out, /index\.html: snippet-ul beacon/);
  assert.ok(!r.out.includes(ANALYTICS_TOKEN));
});

test('statistici: snippet de doua ori pe o pagina => esec', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { pages: { ...goodPages(), 'index.html': `${FIRST_PAGE}${SNIPPET}` } });
  assert.equal(r.code, 1);
  assert.match(r.out, /index\.html: snippet-ul beacon/);
  assert.ok(!r.out.includes(ANALYTICS_TOKEN));
});

test('statistici: token diferit de cel din mediu => esec, fara a afisa vreun token', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { pages: { ...goodPages(), 'index.html': withoutSnippet + snippet(OTHER_TOKEN) } });
  assert.equal(r.code, 1);
  assert.match(r.out, /index\.html: tokenul din data-cf-beacon nu e cel din PUBLIC_CF_WEB_ANALYTICS_TOKEN/);
  assert.ok(!r.out.includes(ANALYTICS_TOKEN) && !r.out.includes(OTHER_TOKEN));
});

test('statistici: tokenul din mediu lipsa, gol sau invalid => esec, fara a afisa valoarea', () => {
  for (const token of ['', '   ']) {
    const r = run({ 'a.js': REAL_KEY }, { ...PAGES_OK, PUBLIC_CF_WEB_ANALYTICS_TOKEN: token });
    assert.equal(r.code, 1, JSON.stringify(token));
    assert.match(r.out, /PUBLIC_CF_WEB_ANALYTICS_TOKEN lipseste/);
  }
  const bad = 'NOT-A-TOKEN-0123456789abcdef-XYZ';
  const r = run({ 'a.js': REAL_KEY }, { ...PAGES_OK, PUBLIC_CF_WEB_ANALYTICS_TOKEN: bad });
  assert.equal(r.code, 1);
  assert.match(r.out, /format invalid/);
  assert.ok(!r.out.includes(bad));
});

test('statistici: pe preview tokenul nu e cerut', () => {
  const r = run({ 'a.js': TEST_KEY }, { ...WORKERS_PREVIEW, PUBLIC_CF_WEB_ANALYTICS_TOKEN: '' }, { _headers: NOINDEX_HEADERS });
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /PUBLIC_CF_WEB_ANALYTICS_TOKEN/);
});

test('statistici: pe preview, un HTML cu snippet => esec care numeste pagina; fara snippet => ok', () => {
  const files = { 'a.js': TEST_KEY };
  const ok = run(files, { ...WORKERS_PREVIEW }, { _headers: NOINDEX_HEADERS });
  assert.equal(ok.code, 0, ok.out);
  const r = run(files, { ...WORKERS_PREVIEW }, { _headers: NOINDEX_HEADERS, 'contact/index.html': `<main>${SNIPPET}</main>` });
  assert.equal(r.code, 1);
  assert.match(r.out, /snippetul Cloudflare Web Analytics/);
  assert.ok(r.out.includes(`contact${sep}index.html`), r.out);
  assert.ok(!r.out.includes(ANALYTICS_TOKEN));
});

test('statistici: snippet doar in comentariu HTML nu se numara => esec pe production', () => {
  const commented = FIRST_PAGE.replace(SNIPPET, `<!-- ${SNIPPET} -->`);
  assert.notEqual(commented, FIRST_PAGE);
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { pages: { ...goodPages(), 'index.html': commented } });
  assert.equal(r.code, 1);
  assert.match(r.out, /index\.html: snippet-ul beacon/);
  // Comentariul din jurul unui snippet real nu strica numararea (snippetul real ramane unul).
  const both = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { pages: { ...goodPages(), 'index.html': `<!-- ${SNIPPET} -->${FIRST_PAGE}` } });
  assert.equal(both.code, 0, both.out);
});

test('statistici: al doilea snippet cu ghilimele simple (alta forma) => esec pe production', () => {
  const single = "<script defer src='/x/beacon.min.js' data-cf-beacon='{\"token\": \"x\"}'></script>";
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { pages: { ...goodPages(), 'index.html': FIRST_PAGE + single } });
  assert.equal(r.code, 1);
  assert.match(r.out, /index\.html: snippet-ul beacon/);
  assert.match(r.out, /aparitii beacon\.min\.js: 2/);
});

// QA (T28): golurile găsite la verificarea independentă. Paginile verificate de restul suitei sunt doar `index.html` și
// pagina de confidențialitate; scriptul însă scanează TOATE fișierele .html din dist, recursiv (404, contact, servicii).
test('statistici: snippet lipsa pe orice alta pagina din dist (404, contact, subfoldere adanci) => esec care o numeste', () => {
  for (const page of ['404.html', 'contact/index.html', 'servicii/topografie/index.html', 'en/legal/cookies/index.html']) {
    const ok = run({ 'a.js': REAL_KEY }, PAGES_OK, { [page]: `<main>${SNIPPET}</main>` });
    assert.equal(ok.code, 0, `${page}: cu snippet => ok. ${ok.out}`);
    const r = run({ 'a.js': REAL_KEY }, PAGES_OK, { [page]: '<main>fara statistici</main>' });
    assert.equal(r.code, 1, page);
    assert.ok(r.out.includes(`${page.split('/').join(sep)}: snippet-ul beacon`), `${page}: ${r.out}`);
    assert.ok(!r.out.includes(ANALYTICS_TOKEN));
  }
});

test('statistici: un al doilea snippet cu alt token pe aceeasi pagina => esec, fara a afisa vreun token', () => {
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { pages: { ...goodPages(), 'index.html': FIRST_PAGE + snippet(OTHER_TOKEN) } });
  assert.equal(r.code, 1);
  assert.match(r.out, /index\.html: snippet-ul beacon/);
  assert.ok(!r.out.includes(ANALYTICS_TOKEN) && !r.out.includes(OTHER_TOKEN));
});

test('statistici: script cu token corect dar sursa nu e URL-ul oficial => esec (nu se numara ca snippet)', () => {
  const foreign = SNIPPET.replace('static.cloudflareinsights.com/', 'static.cloudflareinsights.com.exemplu.invalid/');
  assert.notEqual(foreign, SNIPPET);
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { pages: { ...goodPages(), 'index.html': FIRST_PAGE.replace(SNIPPET, foreign) } });
  assert.equal(r.code, 1);
  assert.match(r.out, /index\.html: snippet-ul beacon/);
  assert.ok(!r.out.includes(ANALYTICS_TOKEN));
});

test('statistici: tokenul din dist cu majuscule nu e tokenul din mediu => esec', () => {
  const upper = SNIPPET.replace(ANALYTICS_TOKEN, ANALYTICS_TOKEN.toUpperCase());
  assert.notEqual(upper, SNIPPET);
  const r = run({ 'a.js': REAL_KEY }, PAGES_OK, {}, { pages: { ...goodPages(), 'index.html': FIRST_PAGE.replace(SNIPPET, upper) } });
  assert.equal(r.code, 1);
  assert.match(r.out, /index\.html: tokenul din data-cf-beacon nu e cel din PUBLIC_CF_WEB_ANALYTICS_TOKEN/);
});

test('statistici: tokenul din mediu cu spatii in jur e tuns (dist-ul are tokenul curat) => ok', () => {
  const r = run({ 'a.js': REAL_KEY }, { ...PAGES_OK, PUBLIC_CF_WEB_ANALYTICS_TOKEN: `  ${ANALYTICS_TOKEN}\n` });
  assert.equal(r.code, 0, r.out);
});
