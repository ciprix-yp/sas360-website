// Garda de deploy: verifica ARTEFACTUL din dist/, nu doar variabila de mediu.
// Build-ul incorporeaza PUBLIC_TURNSTILE_SITE_KEY in JS-ul din dist/_astro; un dist construit cu cheia de test
// (sau fara cheie) ar face formularul sa esueze in productie, chiar daca env-ul curent arata bine.
//
// Deploy-ul in productie se face DOAR prin Workers Builds (GitHub -> Cloudflare) pe `main`, care ruleaza dupa build,
// in aceeasi comanda, pe toate branch-urile: `pnpm build && pnpm check:deploy`. Un build local nu se certifica.
// Tinta vine din resolveTarget (src/lib/site-stage.js), aceeasi ca la build:
// - local: esec (nu exista drum de deploy local);
// - preview: ok doar daca dist/_headers are noindex pe /* si dist/_astro are cheia Turnstile de test si nicio alta cheie;
// - orice tinta (ADR-0016): numele strazii sediului nu apare in nicio pagina HTML in afara politicii de confidentialitate
// (b: text sau JSON-LD, comparat dupa normalizeForMatch);
// - production: pe langa (b), politica de confidentialitate trebuie sa aiba in textul vizibil denumirea, sediul, Reg. Com.
// si CUI din firm.js (a: identificarea ceruta de Legea 365/2002); apoi opreste: artefactul cu campuri {{...}} necompletate (datele firmei,
// contactul, textele legale), mediul cu override-uri de test (FIRM_*), versiunea de consimtamant necompletata
// (CONSENT_VERSION, DATA_PUBLICARII), binding-ul LEAD_RATE_LIMITER lipsa sau gresit din wrangler.jsonc (ori un
// wrangler.json/.toml alaturi), tokenul PUBLIC_CF_WEB_ANALYTICS_TOKEN lipsa/invalid sau un HTML fara exact un snippet
// Cloudflare Web Analytics cu tokenul din mediu, si o linie de antet `X-Robots-Tag` in `_headers` (comentariile nu conteaza).
// Nu afiseaza valori de chei. DIST_DIR (optional) schimba folderul verificat (folosit de teste).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { CONSENT_VERSION, RATE_LIMIT_BINDING, RATE_LIMIT_PERIOD_SECONDS } from '../server/lead.js';
import { consentProblems, DIST_SCANNED, filesMatching, hasNoindexEverywhere, hasRobotsTag, normalizeForMatch, pagesWithoutSeat, POLICY_PAGE, scanPlaceholders, stripHtmlComments, visibleText } from '../src/lib/build-guards.js';
import { parseJsonc } from '../src/lib/jsonc.js';
import { DATA_PUBLICARII, emptyFirmFields, firmFileValues, FIRMA_STRADA_NUME } from '../src/lib/firm.js';
import { resolveTarget, TEST_SITE_KEY } from '../src/lib/site-stage.js';
import { BEACON_SRC, INVALID_TOKEN_MESSAGE, parseWebAnalyticsToken, TOKEN_VAR } from '../src/lib/web-analytics.js';

// Forma unei chei publice Turnstile (reale `0x4…`, de test `[123]x0…`), ca LITERAL intre ghilimele (asa o incorporeaza
// build-ul in JS): orice alta in afara celei de test e interzisa pe preview. Daca un literal din JS-ul site-ului
// are intamplator aceeasi forma (fals pozitiv), check:deploy pica pe preview si nu trece pe tacute: se rezolva
// restrangand tiparul sau schimband literalul, nu relaxand verificarea.
const SITE_KEY_LITERAL = /(["'`])([0-3]x[0-9A-Za-z_-]{20,})\1/g;
const HTML_FILE = /\.html$/;
// Politica de confidentialitate (POLICY_PAGE, POLICY_PAGES din build-guards.js): singura pagina cu identificarea firmei.
const POLICY_FIELDS = ['FIRMA_DENUMIRE', 'FIRMA_SEDIU', 'FIRMA_RC', 'FIRMA_CUI'];
const BEACON_FILE = 'beacon.min.js';
const INSIGHTS_MARK = 'cloudflareinsights';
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

/**
 * Ce lipseste din `ratelimits` in wrangler.jsonc (JSONC: comentarii si virgule finale, src/lib/jsonc.js), sau `null` daca e in regula.
 * @param {string | null} text
 */
function rateLimitProblem(text) {
  if (text === null) return 'nu exista wrangler.jsonc; binding-ul de limita de rata nu poate fi verificat.';
  let config;
  try {
    config = parseJsonc(text);
  } catch (_error) {
    return 'wrangler.jsonc nu se poate citi (JSONC invalid); binding-ul de limita de rata nu poate fi verificat.';
  }
  const entry = Array.isArray(config?.ratelimits) ? config.ratelimits.find((item) => item?.name === RATE_LIMIT_BINDING) : undefined;
  if (entry === undefined) return `wrangler.jsonc nu declara binding-ul ${RATE_LIMIT_BINDING} in "ratelimits"; /api/lead ar fi refuzat in productie.`;
  const { limit, period } = entry.simple ?? {};
  if (!Number.isInteger(limit) || limit < 1 || period !== RATE_LIMIT_PERIOD_SECONDS) {
    return `binding-ul ${RATE_LIMIT_BINDING} are nevoie de simple.limit (intreg >= 1) si simple.period = ${RATE_LIMIT_PERIOD_SECONDS}.`;
  }
  return null;
}

// Tinta (resolveTarget, aceeasi ca la build); o detectie imposibila pica (fail-closed).
let target;
try {
  target = resolveTarget(process.env);
} catch (error) {
  fail(error.message);
}
// noindex in ambele sensuri. robots.txt nu se verifica (build-ul nu il schimba dupa tinta).
const headersText = readIfExists(join(distDir, '_headers'));
if (target === 'local') {
  fail('tinta e local: deploy-ul in productie se face doar prin Workers Builds pe main; un build local nu se certifica.');
}
// Pe ORICE tinta (preview si productie): strada sediului nu apare in nicio pagina HTML din dist in afara politicii de
// confidentialitate, nici in text, nici in JSON-LD (ADR-0016: clientul nu e la sediul din ANAF).
// Comparatie dupa normalizeForMatch pe ambele parti (litere mici, fara diacritice/sedila, entitati si \uXXXX decodate,
// spatii/NBSP stransi): "str.", MAJUSCULE, fara diacritice, &nbsp; etc. nu ocolesc garda. Acul e numele strazii.
{
  const needle = normalizeForMatch(FIRMA_STRADA_NUME);
  // Si pe HTML-ul brut (JSON-LD, atribute), si pe textul vizibil (markup in mijlocul numelui: "Gavril <strong>Lazar</strong>").
  const mentionsStreet = (html) => [html, visibleText(html)].some((form) => normalizeForMatch(form).includes(needle));
  const pages = filesMatching(distDir, HTML_FILE).map((path) => relative(distDir, path).split(sep).join('/'));
  const leaks = pagesWithoutSeat(pages).filter((page) => mentionsStreet(readIfExists(join(distDir, page)) ?? ''));
  if (leaks.length > 0) {
    fail(`adresa sediului (FIRMA_STRADA) apare in paginile de mai jos; ea poate sta doar in politica de confidentialitate (ADR-0016). Scoate-o si reconstruieste (pnpm build):\n  ${leaks.join('\n  ')}`);
  }
}
// Pe preview, dist/_headers trebuie sa aiba noindex pe toate paginile (blocul `/*` scris de integrarea site-target
// din astro.config.mjs); restul verificarilor sunt doar pentru productie.
if (target !== 'production') {
  if (headersText === null || !hasNoindexEverywhere(headersText)) {
    fail(`tinta e ${target}, dar dist/_headers nu are X-Robots-Tag: noindex pe /*; un preview fara noindex ar intra in index. Reconstruieste (pnpm build).`);
  }
  // Previewul foloseste mereu cheia de test (turnstileSiteKey): dist/_astro o contine si nu contine nicio alta cheie.
  const previewFiles = listIfExists(assetsDir)?.filter((name) => name.endsWith('.js'));
  if (previewFiles === undefined) fail(`nu exista ${assetsDir}; ruleaza intai pnpm build.`);
  let previewHasTestKey = false;
  for (const name of previewFiles) {
    const text = readFileSync(join(assetsDir, name), 'utf8');
    if (text.includes(TEST_SITE_KEY)) previewHasTestKey = true;
    const others = [...text.matchAll(SITE_KEY_LITERAL)].map((match) => match[2]).filter((found) => found !== TEST_SITE_KEY);
    if (others.length > 0 || (key !== '' && key !== TEST_SITE_KEY && text.includes(key))) {
      fail(`tinta e ${target}, dar ${join(assetsDir, name)} contine o alta cheie Turnstile decat cea de test; reconstruieste (pnpm build).`);
    }
  }
  if (!previewHasTestKey) fail(`tinta e ${target}, dar ${assetsDir} nu contine cheia de test Turnstile; reconstruieste (pnpm build).`);
  // Previewul nu numara vizite: niciun HTML nu are snippetul de statistici (web-analytics.js: doar pe production).
  const withInsights = filesMatching(distDir, HTML_FILE).filter((path) => readFileSync(path, 'utf8').includes(INSIGHTS_MARK));
  if (withInsights.length > 0) {
    fail(`tinta e ${target}, dar aceste pagini au snippetul Cloudflare Web Analytics (previewul nu numara vizite); reconstruieste (pnpm build):\n  ${withInsights.join('\n  ')}`);
  }
  console.log(`check:deploy: ok (tinta ${target}: noindex prezent, cheia Turnstile de test)`);
  process.exit(0);
}
// In productie, o linie de antet `X-Robots-Tag` in dist/_headers (nu un comentariu) ar scoate sas360.ro din index.
if (headersText !== null && hasRobotsTag(headersText)) {
  fail('dist/_headers contine o linie X-Robots-Tag: dist-ul e construit pentru alta tinta (noindex); reconstruieste pe branch-ul main.');
}
// Limita de rata pe /api/lead: fara binding-ul din wrangler.jsonc, Worker-ul de productie refuza cererile (500 `server`),
// deci lansarea s-ar rupe in tacere. Config-ul se citeste de langa script (radacina repo-ului), nu din cwd.
// Un wrangler.json sau wrangler.toml alaturi ar putea fi citit la deploy in locul celui verificat: esec.
for (const other of ['wrangler.json', 'wrangler.toml']) {
  if (readIfExists(new URL(`../${other}`, import.meta.url)) !== null) {
    fail(`exista ${other} langa wrangler.jsonc; deploy-ul ar putea citi alt fisier decat cel verificat. Pastreaza doar wrangler.jsonc.`);
  }
}
const rateProblem = rateLimitProblem(readIfExists(new URL('../wrangler.jsonc', import.meta.url)));
if (rateProblem !== null) fail(rateProblem);
const testOverrides = Object.keys(process.env).filter((name) => name.startsWith('FIRM_'));
if (testOverrides.length > 0) {
  fail(`in mediu sunt setate override-uri de test pentru datele firmei (${testOverrides.join(', ')}); scoate-le si reconstruieste.`);
}
// Versiunea de consimtamant salvata cu fiecare cerere (server/lead.js) nu e in dist/: se verifica din cod.
// CONSENT_VERSION fara marcaje, DATA_PUBLICARII in forma YYYY-MM-DD, cele doua in pas. Nu afiseaza valorile.
const consent = consentProblems({ consentVersion: CONSENT_VERSION, dataPublicarii: DATA_PUBLICARII });
if (consent.length > 0) {
  fail(`versiunea de consimtamant nu e gata de productie:\n  ${consent.join('\n  ')}`);
}
if (key === '') fail('PUBLIC_TURNSTILE_SITE_KEY lipseste din mediu.');
if (key === TEST_SITE_KEY) fail('PUBLIC_TURNSTILE_SITE_KEY este cheia de test Cloudflare; foloseste cheia reala.');
const files = listIfExists(assetsDir)?.filter((name) => name.endsWith('.js'));
if (files === undefined) fail(`nu exista ${assetsDir}; ruleaza intai pnpm build.`);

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
// Statistici Cloudflare Web Analytics (src/lib/web-analytics.js): tokenul din mediu trebuie sa fie valid, iar FIECARE
// pagina .html din dist/ are exact un script beacon, cu data-cf-beacon al carui token e cel din mediu. Mesajele numesc
// doar paginile, niciodata tokenul.
const analytics = parseWebAnalyticsToken(process.env[TOKEN_VAR]);
if (analytics.state === 'absent') fail(`${TOKEN_VAR} lipseste din mediu (statisticile sunt decise pentru lansare).`);
if (analytics.state === 'invalid') fail(INVALID_TOKEN_MESSAGE);
/** Valorile (cu entitatile `&quot;`, `&amp;` decodate) ale atributului `name` din etichetele unui HTML. */
const attrs = (html, name) =>
  [...html.matchAll(/<[a-zA-Z][^>]*>/g)].flatMap((tag) =>
    [...tag[0].matchAll(/\s([\w:-]+)\s*=\s*"([^"]*)"/g)]
      .filter((m) => m[1] === name)
      .map((m) => m[2].replaceAll('&quot;', '"').replaceAll('&amp;', '&')),
  );
const analyticsProblems = [];
const pages = filesMatching(distDir, HTML_FILE);
if (pages.length === 0) analyticsProblems.push('nu exista pagini .html in dist.');
for (const path of pages) {
  // Un snippet comentat nu se executa: comentariile se scot inainte de numarare.
  const html = stripHtmlComments(readFileSync(path, 'utf8'));
  const beacons = attrs(html, 'src').filter((src) => src === BEACON_SRC).length;
  // Aparitiile brute ale scriptului, in orice forma (si cu ghilimele simple): exact una pe pagina.
  const rawMentions = html.split(BEACON_FILE).length - 1;
  const tokens = attrs(html, 'data-cf-beacon').map((value) => {
    try {
      return JSON.parse(value)?.token;
    } catch {
      return undefined;
    }
  });
  if (beacons !== 1 || tokens.length !== 1 || rawMentions !== 1) {
    analyticsProblems.push(`${path}: snippet-ul beacon trebuie sa apara exact o data (script: ${beacons}, data-cf-beacon: ${tokens.length}, aparitii ${BEACON_FILE}: ${rawMentions}).`);
  }
  else if (tokens[0] !== analytics.token) analyticsProblems.push(`${path}: tokenul din data-cf-beacon nu e cel din ${TOKEN_VAR}.`);
}
// (esecul se da la final, dupa verificarile de continut de mai jos, ca fiecare problema sa-si pastreze mesajul)
// Toate fisierele .html si .js din dist/ (nu doar cateva pagini): numeste fisierul si campul, nu alte valori.
const unfilled = scanPlaceholders(distDir, DIST_SCANNED);
if (unfilled.length > 0) {
  fail(`dist/ contine campuri necompletate; completeaza-le (src/lib/firm.js, src/lib/contact.ts, src/i18n/ro.json, textele legale) si reconstruieste:\n  ${unfilled.join('\n  ')}`);
}
// Campurile din src/lib/firm.js (valorile din fisier, fara override din mediu) trebuie sa fie completate: un dist
// construit cu override-uri, urmat de check:deploy din alt shell, ar trece altfel de verificarea de mai sus.
const emptyFields = emptyFirmFields();
if (emptyFields.length > 0) {
  fail(`campuri goale in src/lib/firm.js: ${emptyFields.join(', ')}; completeaza-le si reconstruieste.`);
}
// Identificarea firmei (Legea 365/2002): politica de confidentialitate trebuie sa arate in TEXTUL VIZIBIL denumirea,
// sediul, nr. Reg. Com. si CUI din src/lib/firm.js (le aduce textul juridic prin campurile {FIRMA_*}); subsolul nu le mai
// are (ADR-0016). Un dist construit cu override-uri de test (FIRM_TEST/FIRM_* intr-un alt shell) are alte valori si nu
// trece. Textul din HTML e escapat de Astro (& < > " '), deci se accepta forma bruta sau cea escapata.
// Nu afiseaza valori. Nu e sanitizare de input: doar forma pe care o produce Astro, ca sa cautam valoarea din fisier
// in HTML-ul generat.
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** @param {string} text */
const escapeHtml = (text) => text.replace(/[&<>"']/g, (ch) => ENTITIES[ch]);
const fileValues = firmFileValues();
const policyHtml = readIfExists(join(distDir, POLICY_PAGE));
if (policyHtml === null) {
  fail(`${POLICY_PAGE} lipseste din dist; politica de confidentialitate poarta identificarea firmei (denumire, sediu, Reg. Com., CUI).`);
}
const policyText = visibleText(policyHtml);
const absent = POLICY_FIELDS.filter((name) => !policyText.includes(fileValues[name]) && !policyText.includes(escapeHtml(fileValues[name])));
if (absent.length > 0) {
  fail(`${POLICY_PAGE}: in textul vizibil lipsesc ${absent.join(', ')} (identificarea firmei ceruta de Legea 365/2002; textul juridic le pune prin campurile {FIRMA_*}) sau dist-ul e construit cu alte valori decat cele din src/lib/firm.js; completeaza textul politicii si reconstruieste fara FIRM_*.`);
}
if (analyticsProblems.length > 0) {
  fail(`statistici Cloudflare Web Analytics: dist-ul nu e in regula; reconstruieste cu tokenul din mediu (pnpm build):\n  ${analyticsProblems.join('\n  ')}`);
}
console.log('check:deploy: ok');
