// Garda de pagini și linkuri pe dist/ (rulată la `astro:build:done`, pe TOATE țintele; vezi dist-guard.js).
// Modul pur, doar `node:fs` și constanta LEAD_PATH: harta de rute și domeniul vin ca argumente, ca să se testeze pe un dist sintetic.
//
// Două verificări:
// 1. Fiecare pagină HTML din dist/ corespunde unei rute `live` din harta de rute (în limba ei; rutele dinamice se
//    potrivesc pe tipar, `{slug}` = kebab-case). Excepție: `/404`. O pagină din `src/pages/` fără rută `live` oprește build-ul.
// 2. Fiecare referință internă din HTML duce la o pagină (care, prin 1, e o rută `live`) sau la un fișier static din dist/:
//    `href`, `src`, `srcset`, `poster`, `action` și `content` pe `og:url` / `og:image` / `twitter:image`. Linkurile absolute
//    spre propriul domeniu (`site`: canonical, og:url, hreflang) sunt interne. Ancora (`#x`) e permisă doar pe o pagină
//    existentă (id-ul din pagină nu se verifică). Extern (`http(s)` către alt domeniu, `//host`), `mailto:`, `tel:` și
//    `data:` se ignoră. `action` spre LEAD_PATH (calea exactă a formularului, server/lead.js) e permis (ruta Worker-ului nu e fișier din dist/).
// Căile se compară sensibil la majuscule, pe o mulțime construită din `readdirSync` (APFS e insensibil, `existsSync` nu).
import { readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { LEAD_PATH } from '../../server/lead.js';

const IGNORED_SCHEME = /^(?:mailto|tel|data):/i;
const ANY_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
/** Elementele cu conținut text brut (nu se caută atribute în ele) și închiderea lor, cu regexuri fixe (`lastIndex` se setează la folosire). */
const RAW_TEXT_CLOSE = { script: /<\/script/gi, style: /<\/style/gi, textarea: /<\/textarea/gi };
const RAW_TEXT = new Set(Object.keys(RAW_TEXT_CLOSE));
const REF_ATTRS = new Set(['href', 'src', 'srcset', 'poster', 'action']);
const META_REFS = new Set(['og:url', 'og:image', 'twitter:image']);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** `action` spre aceste căi EXACTE nu se caută în dist/ (rute ale Worker-ului). Nu prefixe: `/api/leed` trebuie să pice. */
export const ACTION_ALLOWED_PATHS = Object.freeze([LEAD_PATH]);

/** Toate fișierele de sub `dist` ca mulțime de căi relative cu `/` (sensibilă la majuscule). */
export function listFiles(dist, prefix = '') {
  const out = new Set();
  for (const entry of readdirSync(join(dist, prefix), { withFileTypes: true })) {
    const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) for (const f of listFiles(dist, rel)) out.add(f);
    else out.add(rel);
  }
  return out;
}

/** Adresa de pagină (`/`, `/legal/x/`, `/404`) a unui fișier HTML (cale relativă). */
export function pageUrlOf(rel) {
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return `/${rel.slice(0, -'index.html'.length)}`;
  return `/${rel.slice(0, -'.html'.length)}`;
}

/** Fișierul din mulțime pentru o cale URL, sau `null`: fișier exact, `<cale>/index.html` sau `<cale>.html`. */
export function resolveFile(files, pathname) {
  // Decodare pe segmente: un `%2F` sau `%5C` codificat nu devine separator de cale (ar putea ascunde o ieșire din dist/).
  if (/%2f|%5c/i.test(pathname)) return null;
  let decoded;
  try {
    decoded = pathname.split('/').map((segment) => decodeURIComponent(segment)).join('/');
  } catch {
    return null;
  }
  const rel = posix.normalize(decoded.replace(/^\/+/, ''));
  if (rel === '..' || rel.startsWith('../')) return null; // în afara lui dist/
  const base = rel === '.' ? '' : rel.replace(/\/$/, '');
  const indexOf = base === '' ? 'index.html' : `${base}/index.html`;
  const candidates = decoded.endsWith('/') || base === '' ? [indexOf] : [base, indexOf, `${base}.html`];
  return candidates.find((c) => files.has(c)) ?? null;
}

/** Există o pagină HTML generată pentru adresa dată? */
export function pageExists(files, url) {
  return resolveFile(files, url)?.endsWith('.html') ?? false;
}

/**
 * Potrivirile (funcții `url => boolean`) ale adreselor rutelor `live`, pe segmente: un segment `{slug}` primește orice
 * kebab-case, restul se compară exact. Fără regex construit din date (ReDoS) și fără caractere speciale de escapat.
 */
export function livePagePatterns(livePaths) {
  return livePaths.map((path) => {
    const wanted = path.split('/');
    return (url) => {
      const got = url.split('/');
      return got.length === wanted.length && wanted.every((seg, i) => (seg === '{slug}' ? SLUG.test(got[i]) : seg === got[i]));
    };
  });
}

const ENTITIES = { amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' };
const decodeEntities = (s) => s.replace(/&(amp|quot|#39|lt|gt);/g, (_m, name) => ENTITIES[name]);

const isSpace = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';

/** Citește o valoare de atribut de la `i`: între ghilimele duble/simple sau fără ghilimele. Întoarce [valoare, indexUrmător]. */
function readValue(html, i) {
  const quote = html[i];
  if (quote === '"' || quote === "'") {
    const end = html.indexOf(quote, i + 1);
    return end === -1 ? [html.slice(i + 1), html.length] : [html.slice(i + 1, end), end + 1];
  }
  let end = i;
  while (end < html.length && !isSpace(html[end]) && html[end] !== '>') end++;
  return [html.slice(i, end), end];
}

/** Atributele unei etichete începând de la `i` (după numele ei): [{ name (minuscule), value }], plus indexul de după `>`. */
function readAttributes(html, start) {
  const attrs = [];
  let i = start;
  while (i < html.length && html[i] !== '>') {
    if (isSpace(html[i]) || html[i] === '/') {
      i++;
      continue;
    }
    let nameEnd = i;
    while (nameEnd < html.length && !isSpace(html[nameEnd]) && !'=>/'.includes(html[nameEnd])) nameEnd++;
    const name = html.slice(i, nameEnd).toLowerCase();
    i = nameEnd;
    while (isSpace(html[i])) i++;
    if (html[i] === '=') {
      i++;
      while (isSpace(html[i])) i++;
      const [value, next] = readValue(html, i);
      attrs.push({ name, value: decodeEntities(value) });
      i = next;
    } else if (name !== '') {
      attrs.push({ name, value: '' });
    }
  }
  return { attrs, next: i + 1 };
}

/**
 * Referințele din HTML: [{ tag, attr, value }] pentru `href`, `src`, `srcset`, `poster`, `action` și pentru `content`
 * pe `<meta property="og:url|og:image|twitter:image">`. Comentariile și conținutul din script/style/textarea se sar;
 * atributele pot avea ghilimele duble, simple sau lipsă, iar numele pot avea majuscule.
 */
export function extractRefs(html) {
  const refs = [];
  let i = 0;
  while (i < html.length) {
    const open = html.indexOf('<', i);
    if (open === -1) break;
    if (html.startsWith('<!--', open)) {
      const end = html.indexOf('-->', open + 4);
      i = end === -1 ? html.length : end + 3;
      continue;
    }
    const m = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(html.slice(open, open + 40));
    if (!m) {
      i = open + 1;
      continue;
    }
    const tag = m[1].toLowerCase();
    const { attrs, next } = readAttributes(html, open + m[0].length);
    const meta = attrs.find((a) => a.name === 'property' || a.name === 'name')?.value.toLowerCase() ?? '';
    for (const { name, value } of attrs) {
      if (REF_ATTRS.has(name)) refs.push({ tag, attr: name, value });
      else if (tag === 'meta' && name === 'content' && META_REFS.has(meta)) refs.push({ tag, attr: `${meta}`, value });
    }
    i = next;
    if (RAW_TEXT.has(tag)) {
      const closing = RAW_TEXT_CLOSE[tag];
      closing.lastIndex = i;
      i = closing.exec(html)?.index ?? html.length;
    }
  }
  return refs;
}

/** Adresele dintr-un `srcset` (primul cuvânt al fiecărui candidat; `data:` se ignoră). */
function srcsetUrls(value) {
  return value.split(',').map((part) => part.trim().split(/\s+/)[0]).filter((u) => u !== '' && !/^data:/i.test(u));
}

/**
 * Ținta internă a unei valori (`{ pathname, hash }`), `null` dacă e externă sau ignorată, sau `{ error }`.
 * @param {string} value
 * @param {string} page adresa paginii care conține referința
 * @param {string | undefined} siteHost gazda propriului domeniu (ex. `sas360.ro`)
 */
function internalTarget(value, page, siteHost) {
  const v = value.trim();
  if (v === '' || IGNORED_SCHEME.test(v)) return null;
  const external = /^https?:/i.test(v) || v.startsWith('//');
  if (!external && ANY_SCHEME.test(v)) return { error: 'schemă necunoscută' };
  let url;
  try {
    url = new URL(v.startsWith('//') ? `https:${v}` : v, `https://dist.invalid${page}`);
  } catch {
    return { error: 'URL invalid' };
  }
  if (external && (siteHost === undefined || url.hostname.toLowerCase() !== siteHost)) return null;
  return { pathname: url.pathname, hash: url.hash };
}

/** Motivul pentru care o referință e greșită, sau `null`. */
function refProblem(files, page, ref, siteHost, actionAllowed) {
  const values = ref.attr === 'srcset' ? srcsetUrls(ref.value) : [ref.value];
  for (const value of values) {
    const target = internalTarget(value, page, siteHost);
    if (target === null) continue;
    if (target.error) return `${value} (${target.error})`;
    if (ref.attr === 'action' && actionAllowed.includes(target.pathname)) continue;
    if (resolveFile(files, target.pathname) === null) {
      const anchor = target.hash === '' ? '' : `; ancora ${target.hash} e pe o pagină inexistentă`;
      return `${value} (nu duce la nicio pagină sau fișier din dist/${anchor})`;
    }
  }
  return null;
}

/**
 * Problemele din dist/: pagini fără rută `live` și referințe interne rupte, ca [`<pagina>: <motiv>`].
 * @param {string} dist
 * @param {{ livePaths: readonly string[], site?: string, actionAllowed?: readonly string[] }} options
 *   `livePaths`: adresele rutelor `live` (cu `{slug}` la cele dinamice); `site`: originea propriului domeniu.
 */
export function distProblems(dist, { livePaths, site, actionAllowed = ACTION_ALLOWED_PATHS }) {
  const files = listFiles(dist);
  const patterns = livePagePatterns(livePaths);
  const siteHost = site === undefined ? undefined : new URL(site).hostname.toLowerCase();
  const problems = [];
  for (const rel of [...files].filter((f) => f.endsWith('.html')).sort((a, b) => a.localeCompare(b))) {
    const page = pageUrlOf(rel);
    if (page !== '/404' && !patterns.some((matches) => matches(page))) {
      problems.push(`${page}: pagina nu corespunde niciunei rute live din src/i18n/routes.ts (fișier din src/pages fără rută live?)`);
    }
    for (const ref of extractRefs(readFileSync(join(dist, rel), 'utf8'))) {
      const reason = refProblem(files, page, ref, siteHost, actionAllowed);
      if (reason !== null) problems.push(`${page}: ${ref.attr} ${reason}`);
    }
  }
  return problems;
}
