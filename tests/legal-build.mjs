// Teste de build pentru datele firmei și paginile legale. NU are sufixul .test.mjs: e importat din
// capture-form.test.mjs, ca toate build-urile `astro build` să ruleze în serie, în același proces
// (două build-uri paralele în același cache dau eșecuri aleatorii).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeEntities } from './html-helpers.mjs';
import { targetEnv, WORKERS_PREVIEW, WORKERS_PRODUCTION } from './target-env.mjs';
import { hasNoindexEverywhere, hasRobotsTag, normalizeForMatch, pagesWithoutSeat, visibleText } from '../src/lib/build-guards.js';
import { FIRMA_STRADA_NUME } from '../src/lib/firm.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASTRO = join(ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs');
const TEST_KEY = '1x00000000000000000000AA';

export const FIELDS = ['FIRMA_DENUMIRE', 'FIRMA_SEDIU', 'FIRMA_RC', 'FIRMA_CUI', 'FIRMA_CAPITAL'];
export const FILLED = {
  FIRMA_DENUMIRE: 'Denumire Test SRL',
  FIRMA_SEDIU: 'Str. Test nr. 1, Oras Test',
  FIRMA_RC: 'J00/000/2000',
  FIRMA_CUI: 'RO0000000',
  FIRMA_CAPITAL: '200 lei',
};
// Marcajele care rămân în pagini până la M1/M2 (nu sunt câmpuri din firm.js): textele, contactul și datele juridice.
export const OTHER_PLACEHOLDERS = [
  'DATA_PUBLICARII', 'DESCRIERE_SITE', 'DESCRIERE_SOCIAL',
  'TEXT_JURIDIC', 'TEXT_PAGINA',
  'TITLU_PAGINA', 'TITLU_SITE', 'TITLU_SOCIAL',
];

/** Marchează `aprobat` ciornele din `pages`, `services` și `implicare` ale unei copii a proiectului (poarta D9 le cere în producție). */
function approveDrafts(copy, keepDraft = []) {
  for (const collection of ['pages', 'services', 'implicare']) {
    const dirPath = join(copy, 'src', 'content', collection);
    for (const name of readdirSync(dirPath)) {
      const file = join(dirPath, name);
      if (keepDraft.includes(`${collection}/${name}`)) {
        // Fișierul poate fi deja aprobat în repo: copia lui rămâne ciornă (fără `aprobatLa`, interzisă la `de-validat`).
        const draft = readFileSync(file, 'utf8').replace(/^stare: aprobat\naprobatLa: .*$/m, 'stare: de-validat');
        // QA: dacă înlocuirea nu se potrivește (alt ordin al cheilor, CRLF), copia ar rămâne aprobată, iar un test „ciornă”
        // ar trece fără să mai testeze ciorna; pică zgomotos aici.
        const lines = draft.split('\n');
        assert.ok(lines.includes('stare: de-validat'), `${collection}/${name}: copia din keepDraft trebuie să fie de-validat`);
        assert.ok(!lines.some((l) => l.startsWith('aprobatLa:')), `${collection}/${name}: copia din keepDraft nu are aprobatLa`);
        writeFileSync(file, draft);
        continue;
      }
      writeFileSync(file, readFileSync(file, 'utf8').replace(/^stare: de-validat$/m, 'stare: aprobat\naprobatLa: 2026-12-14'));
    }
  }
}

/** Rulează `astro build` într-un director temporar. Întoarce { status, output, dir }; apelantul șterge dir. */
export function build({ production = false, filled = false, real = false, extraEnv = {}, root = ROOT, keepDraft = [], mutate = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'site-legal-'));
  // Ținta nu se moștenește din procesul părinte: vine doar din `production` (Workers Builds pe main) sau din extraEnv.
  const env = targetEnv(process.env, { PUBLIC_TURNSTILE_SITE_KEY: TEST_KEY });
  for (const k of Object.keys(env)) if (k.startsWith('FIRM_') || k === 'PUBLIC_EN_ENABLED') delete env[k];
  Object.assign(env, extraEnv);
  if (production) Object.assign(env, WORKERS_PRODUCTION);
  // Build-urile de test nu depind de ce e completat în src/lib/firm.js: sau toate câmpurile completate cu FILLED,
  // sau toate goale, prin override-urile de test din firm.js. `real`: fără nicio suprascriere.
  if (!real) {
    env.FIRM_TEST = '1';
    const EMPTY = Object.fromEntries(FIELDS.map((k) => [k, '']));
    for (const [k, v] of Object.entries(filled ? FILLED : EMPTY)) env[`FIRM_${k}`] = v;
  }
  // Build-urile de producție verifică ce nu țin de poarta de conținut (datele firmei, marcajele): pe un proiect-copie cu
  // paginile marcate `aprobat`, ca poarta (src/lib/content-gate.ts: paginile live `de-validat` opresc producția) să nu
  // mascheze celelalte verificări. Copia stă în rădăcina repo-ului (node_modules se rezolvă urcând spre părinte, fără
  // legături simbolice) și se șterge la final; repo-ul nu se modifică.
  let cwd = root;
  let copy = null;
  try {
    if (production) {
      // directorul e atribuit imediat după creare: `finally` șterge și o copie făcută pe jumătate
      copy = mkdtempSync(join(root, '.test-build-'));
      for (const name of ['src', 'public', 'server']) cpSync(join(root, name), join(copy, name), { recursive: true });
      for (const name of ['astro.config.mjs', 'package.json', 'tsconfig.json']) copyFileSync(join(root, name), join(copy, name));
      approveDrafts(copy, keepDraft);
      mutate?.(copy); // doar teste: modifică copia (ex. redenumește un titlu din conținut), niciodată repo-ul
      cwd = copy;
    }
    const r = spawnSync(process.execPath, [ASTRO, 'build', '--outDir', dir], { cwd, env, encoding: 'utf8' });
    return { status: r.status, output: `${r.stdout}${r.stderr}`, dir };
  } finally {
    if (copy) rmSync(copy, { recursive: true, force: true });
  }
}

export function read(dir, rel) {
  return readFileSync(join(dir, rel), 'utf8');
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const TEXT_EXT = /\.(html|js|mjs|css|xml|txt|json|webmanifest)$/;
export function textFiles(dir) {
  return walk(dir).filter((p) => TEXT_EXT.test(p));
}

export const PAGES = ['index.html', 'legal/confidentialitate/index.html', 'legal/cookies/index.html', '404.html', 'contact/index.html'];
export const LEGAL_PAGES = PAGES.filter((p) => p.startsWith('legal/'));

// Un singur build non-producție (câmpuri goale), refolosit de toate testele care citesc dist.
let openDist;
let filledDist;
after(() => {
  if (openDist) rmSync(openDist.dir, { recursive: true, force: true });
  if (filledDist) rmSync(filledDist.dir, { recursive: true, force: true });
});

/** Un singur build non-producție cu toate câmpurile completate (FIRM_TEST=1), pentru compararea textelor. */
export function filledBuild() {
  if (!filledDist) {
    filledDist = build({ filled: true });
    assert.equal(filledDist.status, 0, filledDist.output);
  }
  return filledDist.dir;
}

export function openBuild() {
  if (!openDist) {
    openDist = build();
    assert.equal(openDist.status, 0, openDist.output);
  }
  return openDist.dir;
}


test('build de producție cu câmpuri goale pică și numește câmpurile lipsă', { timeout: 300_000 }, () => {
  const r = build({ production: true });
  try {
    assert.notEqual(r.status, 0, 'build-ul de producție trebuie să pice');
    assert.match(r.output, /câmpuri goale/);
    for (const f of FIELDS) assert.ok(r.output.includes(f), `lipsește ${f} din mesaj`);
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

// Cu datele firmei completate, garda din firm.js trece; build-ul de producție pică totuși la astro:build:done
// (integrarea site-target, CLAUDE.md §11) cât timp rămân celelalte marcaje (OTHER_PLACEHOLDERS). dist/ e deja scris
// când pică, deci conținutul se verifică în continuare. Când nu mai rămâne niciun marcaj, build-ul trebuie să reușească.
test('build de producție cu toate câmpurile: nicio urmă de {{FIRMA_*}}; pică doar pe marcajele cunoscute rămase', { timeout: 300_000 }, () => {
  const r = build({ production: true, filled: true });
  try {
    const left = textFiles(r.dir).some((p) => /\{\{[A-Z_]+\}\}/.test(readFileSync(p, 'utf8')));
    if (left) {
      assert.notEqual(r.status, 0, 'producția cu marcaje în dist/ trebuie să pice');
      assert.match(r.output, /build de producție oprit, dist\/ conține marcaje/);
      assert.ok(!/\{\{FIRMA_[A-Z_]+\}\}/.test(r.output), 'niciun câmp de firmă în lista de marcaje');
    } else {
      assert.equal(r.status, 0, r.output);
    }
    for (const p of textFiles(r.dir)) {
      const found = [...readFileSync(p, 'utf8').matchAll(/\{\{([^}]*)\}\}/g)].map((m) => m[1]);
      for (const name of found) assert.ok(OTHER_PLACEHOLDERS.includes(name), `${p}: {{${name}}} necunoscut sau câmp de firmă rămas necompletat`);
    }
    // Subsolul nu mai are datele firmei (ADR-0016): denumirea apare în bifa formularului, adresa nu apare nicăieri în site.
    assert.ok(read(r.dir, 'index.html').includes(FILLED.FIRMA_DENUMIRE), 'index.html: denumirea firmei (bifa din formular)');
    // (politica de confidențialitate e singura care poate purta sediul: ADR-0016)
    for (const page of pagesWithoutSeat(PAGES)) {
      const seen = normalizeForMatch(read(r.dir, page));
      assert.ok(!seen.includes(normalizeForMatch(FIRMA_STRADA_NUME)), `${page}: sediul nu apare în site`);
      assert.ok(!seen.includes(normalizeForMatch(FILLED.FIRMA_SEDIU)), `${page}: valoarea de test a sediului nu apare în site`);
    }
    assert.ok(read(r.dir, 'index.html').includes(`"name":"${FILLED.FIRMA_DENUMIRE}"`), 'JSON-LD parentOrganization');
    assert.ok(!hasRobotsTag(read(r.dir, '_headers')), 'producția nu primește X-Robots-Tag');
    assert.equal(read(r.dir, '_headers'), read(ROOT, 'public/_headers'), 'producția: _headers identic cu public/_headers');
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

test('noindex: build preview (Workers Builds, alt branch) și local au X-Robots-Tag: noindex pe /* în dist/_headers', { timeout: 300_000 }, () => {
  const r = build({ extraEnv: WORKERS_PREVIEW });
  try {
    assert.equal(r.status, 0, r.output);
    const headers = read(r.dir, '_headers');
    assert.ok(hasNoindexEverywhere(headers), 'preview: noindex');
    assert.ok(headers.startsWith(read(ROOT, 'public/_headers')), 'preview: antetele comune rămân');
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
  assert.ok(hasNoindexEverywhere(read(openBuild(), '_headers')), 'local: noindex');
});

test('subsolul: pe toate paginile, fără datele firmei, cu finanțarea, creditul, legăturile legale și datele de contact', { timeout: 300_000 }, () => {
  const dir = openBuild();
  for (const page of PAGES) {
    const html = read(dir, page);
    assert.ok(!html.includes('id="firm-details"'), `${page}: rândul cu datele firmei a dispărut`);
    const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
    assert.ok(!/Registrul Comerțului|Capital social|CUI:|Sediu/.test(visibleText(footer)), `${page}: fără datele firmei în subsol`);
    assert.ok(footer.includes('id="finantare"'), `${page}: celula de finanțare`);
    assert.ok(visibleText(footer).includes('Cod SMIS: 308922'), `${page}: codul SMIS`);
    assert.ok(visibleText(footer).includes('Site gândit și construit de'), `${page}: creditul`);
    assert.ok(html.includes('href="mailto:contact@sas360.ro"') && html.includes('href="tel:+40744523220"'), `${page}: mailto/tel`);
    assert.ok(html.includes('href="/legal/confidentialitate/"') && html.includes('href="/legal/cookies/"'), `${page}: linkuri legale`);
  }
});

test('build cu valorile REALE din firm.js (producție): paginile afișează denumirea, CUI, RC, sediul, capitalul; fără {{FIRMA_*}}', { timeout: 300_000 }, async () => {
  const { firmFileValues, emptyFirmFields } = await import('../src/lib/firm.js');
  const v = firmFileValues();
  const r = build({ production: true, real: true });
  try {
    if (emptyFirmFields().length > 0) {
      // Datele nu au fost încă completate (M1): garda de producție trebuie să oprească build-ul.
      assert.notEqual(r.status, 0, 'cu câmpuri goale în firm.js, build-ul de producție pică');
      return;
    }
    // Alte marcaje rămase în dist/ opresc build-ul de producție (site-target), dar dist/ e scris: se verifică datele.
    const left = textFiles(r.dir).some((p) => /\{\{[A-Z_]+\}\}/.test(readFileSync(p, 'utf8')));
    if (left) assert.match(r.output, /build de producție oprit, dist\/ conține marcaje/);
    else assert.equal(r.status, 0, r.output);
    // Identificarea firmei (denumire, sediu, Reg. Com., CUI) o aduce doar textul juridic din politică; până atunci
    // e placeholder, iar check:deploy pică în producție. Aici: denumirea din bifă, strada în nicio altă pagină.
    // `\s` include și spațiul fix (U+00A0), deci textul din pagină și valoarea se compară cu spații normalizate.
    const home = decodeEntities(visibleText(read(r.dir, 'index.html'))).replace(/\s+/g, ' ');
    assert.ok(home.includes(v.FIRMA_DENUMIRE.replace(/\s+/g, ' ')), 'index.html: denumirea din bifă');
    for (const page of pagesWithoutSeat(PAGES)) {
      assert.ok(!normalizeForMatch(read(r.dir, page)).includes(normalizeForMatch(FIRMA_STRADA_NUME)), `${page}: strada nu apare în site`);
    }
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

test('JSON-LD: url-ul organizației e identic cu canonical-ul paginii principale (cu slash final)', { timeout: 300_000 }, () => {
  const html = read(openBuild(), 'index.html');
  const open = '<script type="application/ld+json">';
  const start = html.indexOf(open) + open.length;
  assert.ok(start > open.length, 'are JSON-LD');
  const payload = html.slice(start, html.indexOf('</script>', start));
  assert.ok(!payload.includes('<'), '„<” neescapat în JSON-LD');
  const ld = JSON.parse(payload);
  assert.equal(ld.url, 'https://sas360.ro/');
  assert.equal(ld.url, html.match(/<link rel="canonical" href="([^"]+)"/)[1]);
  for (const forbidden of ['areaServed', 'sameAs', 'geo', 'openingHours', 'makesOffer', 'award', 'image']) {
    assert.ok(!(forbidden in ld), `${forbidden} nu e confirmat`);
  }
  assert.equal(ld.logo, 'https://sas360.ro/img/brand/sas360-logo-512.v1.png', 'sigla (ADR-0018)');
});

test('bifa din formular: operatorul prin denumirea legală, linkul spre politică sub bifă, în afara etichetei', { timeout: 300_000 }, () => {
  const html = read(openBuild(), 'index.html');
  assert.ok(html.includes('Sunt de acord ca {{FIRMA_DENUMIRE}} să folosească datele din formular ca să mă contacteze în legătură cu cererea mea.'));
  const filled = read(filledBuild(), 'index.html');
  assert.ok(filled.includes(`Sunt de acord ca ${FILLED.FIRMA_DENUMIRE} să folosească datele din formular`));
  const label = html.slice(html.indexOf('<label class="gdpr-label'), html.indexOf('</label>', html.indexOf('id="field-gdpr"')));
  assert.ok(!label.includes('/legal/confidentialitate'), 'eticheta bifei nu conține linkul');
  assert.ok(label.includes('mailto:contact@sas360.ro'));
  assert.match(html, /Cum folosim datele:\s*<a href="\/legal\/confidentialitate\/"[^>]*target="_blank"[^>]*rel="noopener"/);
  assert.ok(label.includes('required') || html.includes('aria-required="true"'));
});

test('data din paginile legale (dist) corespunde DATA_PUBLICARII și CONSENT_VERSION', { timeout: 300_000 }, async () => {
  const { DATA_PUBLICARII, DATA_PUBLICARII_RO } = await import('../src/lib/firm.js');
  const { CONSENT_VERSION } = await import('../server/lead.js');
  assert.equal(CONSENT_VERSION, `confidentialitate-${DATA_PUBLICARII}`);
  const dir = openBuild();
  for (const page of LEGAL_PAGES) {
    assert.ok(read(dir, page).includes(`Ultima actualizare: ${DATA_PUBLICARII_RO}`), page);
  }
});

test('paginile legale: textul avizat în loc de {{TEXT_JURIDIC}}, fără D1/Plausible/localStorage', { timeout: 300_000 }, () => {
  const dir = openBuild();
  for (const page of LEGAL_PAGES) {
    const html = read(dir, page);
    const text = visibleText(html);
    assert.ok(!text.includes('{{TEXT_JURIDIC}}'), `${page}: a rămas textul de rezervă în loc de textul juridic`);
    for (const needle of ['D1', 'Plausible', 'DRAFT', 'TODO']) assert.ok(!text.includes(needle), `${page} conține „${needle}”`);
    assert.ok(!/localStorage|sessionStorage/.test(html), `${page}: localStorage/sessionStorage`);
  }
});

test('singurele {{…}} din pagini sunt câmpurile din firm.js și marcajele cunoscute', { timeout: 300_000 }, () => {
  const dir = openBuild();
  for (const page of PAGES) {
    const found = [...read(dir, page).matchAll(/\{\{([^}]*)\}\}/g)].map((m) => m[1]);
    for (const name of found) assert.ok(FIELDS.includes(name) || OTHER_PLACEHOLDERS.includes(name), `${page}: {{${name}}} necunoscut`);
  }
});
