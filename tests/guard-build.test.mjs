import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORKERS_PREVIEW, WORKERS_PRODUCTION } from './target-env.mjs';

const SCRIPT = fileURLToPath(new URL('../scripts/guard-build.mjs', import.meta.url));
const TEST_KEY = '1x00000000000000000000AA';
const REAL_KEY = '0x4AAAAAAAfake-site-key-for-tests';

const LIB = fileURLToPath(new URL('../src/lib/', import.meta.url));
const CLEAN_SERVER = { 'lead.js': "export const CONSENT_VERSION = 'confidentialitate-2026-01-15';\n/** @returns {{ ok: true }} */\n" };
const CLEAN_FIRM = "export const DATA_PUBLICARII = '2026-01-15';\n";

/**
 * Rulează garda într-un sandbox: scripts/guard-build.mjs și src/lib/ (site-stage.js, build-guards.js) reale, iar
 * server/ e fixture-ul dat (implicit fără marcaje), ca testele să nu depindă de marcajele încă necompletate.
 * Mediul copilului e construit de la zero (doar PATH), deci nicio variabilă CI din procesul de test nu se moștenește.
 * firm.js e un fixture (doar DATA_PUBLICARII), ca testele de consimțământ să controleze data.
 */
const FUNDING_SRC = readFileSync(join(LIB, 'funding.js'), 'utf8');
const NULL_FUNDING = 'export const FUNDING = null;';
const COMPLETE_FUNDING = `export const FUNDING = { program: 'Program de test', notice: 'Mențiune de test', href: 'https://exemplu.ro/', logos: [{ src: '/x.svg', alt: 'Sigla', width: 10, height: 10 }] };`;
// Fixture: funding.js real, cu valoarea FUNDING înlocuită (ca testele de producție să nu depindă de datele de la client).
// Înlocuirea declarației `export const FUNDING = …;` (null azi, obiect cu date reale mai târziu) cu regex; aruncă dacă n-o găsește.
const FUNDING_DECL = /^export const FUNDING = [\s\S]*?;$/m;
const withFunding = (decl) => {
  if (!FUNDING_DECL.test(FUNDING_SRC)) throw new Error('funding.js: declarația `export const FUNDING = …;` nu a fost găsită');
  return FUNDING_SRC.replace(FUNDING_DECL, () => decl);
};

// Aprobarea textelor (src/lib/content-approval.js): implicit toate paginile aprobate (fixture), ca celelalte teste să nu
// depindă de confirmarea clientului; testele de aprobare dau varianta reală (toate `false`).
const APPROVAL_SRC = readFileSync(join(LIB, 'content-approval.js'), 'utf8');
const ALL_APPROVED = APPROVAL_SRC.replace(/^(  \w+: )false,$/gm, '$1true,');
const ROUTES_SRC = readFileSync(fileURLToPath(new URL('../src/i18n/routes.ts', import.meta.url)), 'utf8');

const run = (env, { server = CLEAN_SERVER, script = readFileSync(SCRIPT, 'utf8'), firm = CLEAN_FIRM, funding = withFunding(COMPLETE_FUNDING), approval = ALL_APPROVED, routes = ROUTES_SRC } = {}) => {
  const root = mkdtempSync(join(tmpdir(), 'guard-build-'));
  try {
    for (const dir of ['scripts', 'src/lib', 'src/i18n', 'server', 'public']) mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, 'src', 'lib', 'content-approval.js'), approval);
    writeFileSync(join(root, 'src', 'i18n', 'routes.ts'), routes);
    mkdirSync(join(root, 'public', 'director'), { recursive: true });
    writeFileSync(join(root, 'public', 'x.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
    writeFileSync(join(root, 'scripts', 'guard-build.mjs'), script);
    for (const name of ['site-stage.js', 'build-guards.js']) writeFileSync(join(root, 'src', 'lib', name), readFileSync(join(LIB, name)));
    writeFileSync(join(root, 'src', 'lib', 'firm.js'), firm);
    writeFileSync(join(root, 'src', 'lib', 'funding.js'), funding);
    for (const [name, content] of Object.entries(server)) writeFileSync(join(root, 'server', name), content);
    const r = spawnSync(process.execPath, [join(root, 'scripts', 'guard-build.mjs')], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

// Matrice pe ținta din resolveTarget: mediul, ținta așteptată.
const PRODUCTION_ENVS = [
  ['Workers Builds, main', WORKERS_PRODUCTION],
  ['Pages, main', { CF_PAGES: '1', CF_PAGES_BRANCH: 'main' }],
  ['local cu SITE_TARGET=production', { SITE_TARGET: 'production' }],
  ['Workers Builds, alt branch, SITE_TARGET=production', { ...WORKERS_PREVIEW, SITE_TARGET: 'production' }],
];
const NON_PRODUCTION_ENVS = [
  ['local', {}],
  ['GitHub Actions', { CI: 'true', GITHUB_ACTIONS: 'true' }],
  ['Workers Builds, alt branch', WORKERS_PREVIEW],
  ['Pages, alt branch', { CF_PAGES: '1', CF_PAGES_BRANCH: 'fix/site-formular-gdpr' }],
  ['local cu SITE_TARGET=preview', { SITE_TARGET: 'preview' }],
];
const INVALID_ENVS = [
  ['CI necunoscut', { CI: 'true' }, /CI necunoscut/],
  ['Workers Builds fără branch', { CI: 'true', WORKERS_CI: '1' }, /WORKERS_CI_BRANCH/],
  ['Workers Builds cu branch gol', { CI: 'true', WORKERS_CI: '1', WORKERS_CI_BRANCH: '' }, /WORKERS_CI_BRANCH/],
  ['Pages fără branch', { CF_PAGES: '1' }, /CF_PAGES_BRANCH/],
  ['CF_PAGES=0', { CF_PAGES: '0', CF_PAGES_BRANCH: 'main' }, /CF_PAGES/],
  ['două platforme', { ...WORKERS_PRODUCTION, GITHUB_ACTIONS: 'true' }, /mai multe platforme/],
  ['SITE_TARGET mai permisiv pe main', { ...WORKERS_PRODUCTION, SITE_TARGET: 'preview' }, /mai strictă/],
  ['SITE_TARGET necunoscut', { SITE_TARGET: 'weird' }, /SITE_TARGET/],
];

for (const [label, env] of PRODUCTION_ENVS) {
  test(`producție (${label}): fără cheie sau cu cheia de test => eșec; cu cheie reală => ok`, () => {
    for (const key of [undefined, '', '  ', TEST_KEY]) {
      const r = run({ ...env, ...(key === undefined ? {} : { PUBLIC_TURNSTILE_SITE_KEY: key }) });
      assert.equal(r.code, 1, JSON.stringify(key));
      assert.match(r.out, /PUBLIC_TURNSTILE_SITE_KEY/);
      assert.match(r.out, /Build oprit/);
      assert.ok(!r.out.includes(TEST_KEY), 'nu afișează cheia');
    }
    assert.equal(run({ ...env, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }).code, 0);
  });
}

for (const [label, env] of NON_PRODUCTION_ENVS) {
  test(`non-producție (${label}): nu cere cheie`, () => {
    assert.equal(run(env).code, 0, 'fără cheie');
    assert.equal(run({ ...env, PUBLIC_TURNSTILE_SITE_KEY: TEST_KEY }).code, 0, 'cu cheia de test');
  });
}

for (const [label, env, message] of INVALID_ENVS) {
  test(`țintă nedeterminabilă (${label}): eșec cu mesaj clar, chiar cu cheie reală`, () => {
    const r = run({ ...env, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY });
    assert.equal(r.code, 1);
    assert.match(r.out, message);
    assert.match(r.out, /^guard-build: site-target:/m);
    assert.ok(!r.out.includes(REAL_KEY) && !r.out.includes('weird'), 'nu afișează valori');
  });
}

// Marcajele din server/ (CLAUDE.md §11): opresc doar producția.
const MARKED_SERVER = { ...CLEAN_SERVER, 'lead.js': "export const CONSENT_VERSION = 'confidentialitate-{{DATA_PUBLICARII}}';\n" };

test('producție cu marcaje în server/: eșec care numește fișierul și marcajul, chiar cu cheie reală', () => {
  const r = run({ ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }, { server: MARKED_SERVER });
  assert.equal(r.code, 1);
  assert.match(r.out, /server\/ conține marcaje/);
  assert.match(r.out, /lead\.js: \{\{DATA_PUBLICARII\}\}/);
});

test('producție: cheia de test și marcajele din server/ apar împreună în mesaj', () => {
  const r = run({ ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: TEST_KEY }, { server: MARKED_SERVER });
  assert.equal(r.code, 1);
  assert.match(r.out, /cheia de test/);
  assert.match(r.out, /server\/ conține marcaje/);
});

test('non-producție cu marcaje în server/: trece', () => {
  for (const [, env] of NON_PRODUCTION_ENVS) assert.equal(run(env, { server: MARKED_SERVER }).code, 0, JSON.stringify(env));
});

// Versiunea de consimțământ (consentProblems): opresc doar producția.
const CONSENT_CASES = [
  ['DATA_PUBLICARII în format greșit', "export const DATA_PUBLICARII = '15.01.2026';\n", /DATA_PUBLICARII din src\/lib\/firm\.js nu e o dată YYYY-MM-DD/],
  ['dată inexistentă', "export const DATA_PUBLICARII = '2026-02-31';\n", /nu e o dată YYYY-MM-DD/],
  ['nesincronizată cu CONSENT_VERSION', "export const DATA_PUBLICARII = '2026-02-01';\n", /nu e 'confidentialitate-' \+ DATA_PUBLICARII/],
];
for (const [label, firm, message] of CONSENT_CASES) {
  test(`producție: ${label} oprește build-ul; non-producție trece`, () => {
    const r = run({ ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }, { firm });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, message);
    assert.ok(!r.out.includes(REAL_KEY), 'nu afișează valori');
    for (const [, env] of NON_PRODUCTION_ENVS) assert.equal(run(env, { firm }).code, 0, JSON.stringify(env));
  });
}

test('mutație: fără consentProblems în guard-build, dată greșită trece (testele de mai sus o detectează)', () => {
  const src = readFileSync(SCRIPT, 'utf8');
  const mutant = src.replace('problems.push(...consentProblems(', 'void (consentProblems(');
  assert.notEqual(mutant, src);
  const firm = CONSENT_CASES[0][1];
  assert.equal(run({ ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }, { firm, script: mutant }).code, 0);
});

// Finanțarea (src/lib/funding.js): obligatorie doar în producție.
test('producție: FUNDING null sau incomplet oprește build-ul cu mesaj despre finanțare; non-producție trece', () => {
  const incomplete = withFunding(COMPLETE_FUNDING.replace("logos: [{ src: '/x.svg', alt: 'Sigla', width: 10, height: 10 }]", 'logos: []'));
  const missingFile = withFunding(COMPLETE_FUNDING.replace('/x.svg', '/lipsa.svg'));
  const rootSrc = withFunding(COMPLETE_FUNDING.replace('/x.svg', '/'));
  const dirSrc = withFunding(COMPLETE_FUNDING.replace('/x.svg', '/director'));
  for (const funding of [withFunding(NULL_FUNDING), incomplete, missingFile, rootSrc, dirSrc]) {
    const r = run({ ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }, { funding });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /FUNDING/);
    assert.match(r.out, /Build oprit/);
    assert.ok(!r.out.includes('lipsa.svg'), 'mesajul dă doar indexul siglei, nu calea');
    for (const [, env] of NON_PRODUCTION_ENVS) assert.equal(run(env, { funding }).code, 0, JSON.stringify(env));
  }
});

test('mutație: fără fundingProblems în guard-build, FUNDING null trece (testul de mai sus o detectează)', () => {
  const src = readFileSync(SCRIPT, 'utf8');
  const mutant = src.replace('problems.push(...fundingProblems(FUNDING));', 'void fundingProblems;');
  assert.notEqual(mutant, src);
  assert.equal(run({ ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }, { funding: withFunding(NULL_FUNDING), script: mutant }).code, 0);
});

// Aprobarea textelor (src/lib/content-approval.js): fail-closed în producție, liberă în rest.
test('producție: textele neaprobate (varianta reală, toate false) opresc build-ul; mesajul numește doar pagina; non-producție trece', () => {
  assert.notEqual(ALL_APPROVED, APPROVAL_SRC, 'fixture-ul trebuie să difere de sursa reală');
  const r = run({ ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }, { approval: APPROVAL_SRC });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /Textul paginii „acasa” nu e aprobat/);
  assert.match(r.out, /Build oprit/);
  for (const [, env] of NON_PRODUCTION_ENVS) assert.equal(run(env, { approval: APPROVAL_SRC }).code, 0, JSON.stringify(env));
});

test('producție: o singură pagină neaprobată oprește build-ul și o numește pe ea', () => {
  const approval = ALL_APPROVED.replace('acasa: true', 'acasa: false');
  const r = run({ ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }, { approval });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /„acasa”/);
  assert.ok(!/„cookies”|„confidentialitate”|„404”/.test(r.out));
});

test('mutație: fără copyApprovalProblems în guard-build, textele neaprobate trec (testul de mai sus o detectează)', () => {
  const src = readFileSync(SCRIPT, 'utf8');
  const mutant = src.replace('problems.push(...copyApprovalProblems(', 'void ((');
  assert.notEqual(mutant, src);
  assert.equal(run({ ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }, { approval: APPROVAL_SRC, script: mutant }).code, 0);
});

// Lista rutelor `live` vine din src/i18n/routes.ts (nu e o listă proprie a gărzii): o rută nouă nu scapă porții.
test('producție: o rută live nouă, fără intrare în APPROVED_COPY, oprește build-ul și e numită', () => {
  const routes = ROUTES_SRC.replace("  home: { ro: live('/')", "  newpage: { ro: live('/nou/'), en: planned('/en/nou/') },\n  home: { ro: live('/')");
  assert.notEqual(routes, ROUTES_SRC, 'fixture-ul de rute trebuie să difere de sursa reală');
  const env = { ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY };
  assert.equal(run(env, { routes }).code, 1);
  assert.match(run(env, { routes }).out, /Textul paginii „newpage” nu e aprobat/);
  assert.equal(run(env).code, 0, 'fără ruta nouă, aceleași date trec');
});

test('producție: fiecare rută live existentă e verificată separat (404 neaprobată oprește build-ul)', () => {
  const env = { ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY };
  for (const page of ['acasa', 'confidentialitate', 'cookies', '404']) {
    const approval = ALL_APPROVED.replace(`  ${page}: true,`, `  ${page}: false,`);
    assert.notEqual(approval, ALL_APPROVED, page);
    const r = run(env, { approval });
    assert.equal(r.code, 1, `${page}: ${r.out}`);
    assert.ok(r.out.includes(`Textul paginii „${page}” nu e aprobat`), `${page}: ${r.out}`);
  }
});

test('JSDoc cu acolade duble ({{ ok: true }}) nu e marcaj', () => {
  assert.equal(run({ ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }).code, 0);
});

test('mutație: fără scanarea server/, marcajele trec (testele de mai sus o detectează)', () => {
  const src = readFileSync(SCRIPT, 'utf8');
  const mutant = src.replace('unfilled.length > 0', 'false');
  assert.notEqual(mutant, src);
  assert.equal(run({ ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }, { server: { ...CLEAN_SERVER, 'x.js': '// {{FIRMA_CUI}}\n' }, script: mutant }).code, 0);
});

test('repo-ul real: Workers Builds pe main, cu marcajele actuale din server/lead.js, pică', () => {
  const r = spawnSync(process.execPath, [SCRIPT], {
    env: { PATH: process.env.PATH, ...WORKERS_PRODUCTION, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY },
    encoding: 'utf8',
  });
  const leadSrc = readFileSync(new URL('../server/lead.js', import.meta.url), 'utf8');
  if (!/\{\{[A-Z_]+\}\}/.test(leadSrc)) return; // datele au fost completate: nu mai e nimic de prins aici
  assert.equal(r.status, 1);
  assert.match(`${r.stdout}${r.stderr}`, /lead\.js: \{\{DATA_PUBLICARII\}\}/);
});
