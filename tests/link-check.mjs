// Garda de linkuri interne pe dist/ (ajutător; NU are sufixul .test.mjs). Fiecare `href` intern din HTML trebuie să
// ducă la o pagină generată în dist/ sau la un fișier static existent. Ancora (`#x`) e permisă doar pe o pagină
// existentă (existența elementului cu acel id nu se verifică). Extern (`http(s)://`, `//host`), `mailto:` și `tel:` se ignoră.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { attrValues, stripElements, stripHtmlComments } from './html-helpers.mjs';

// `data:` apare la `<link rel="icon" href="data:,">` (fără favicon): resursă inline, nu navigare.
const IGNORED_SCHEME = /^(?:https?|mailto|tel|data):/i;
const ANY_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** Toate fișierele `.html` de sub `dir` (căi absolute), sortate. */
export function htmlFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...htmlFiles(full));
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

/** Adresa de pagină (`/legal/x/`, `/404`) a unui fișier HTML din dist. */
export function pageUrlOf(dist, file) {
  const rel = relative(dist, file).split(sep).join('/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return `/${rel.slice(0, -'index.html'.length)}`;
  return `/${rel.slice(0, -'.html'.length)}`;
}

/** Fișierul din dist pentru o cale URL, sau `null`: fișier static exact, `<cale>/index.html` sau `<cale>.html`. */
export function fileForPath(dist, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const base = resolve(dist, `.${decoded}`);
  if (base !== resolve(dist) && !base.startsWith(resolve(dist) + sep)) return null; // în afara lui dist/
  const candidates = decoded.endsWith('/') ? [join(base, 'index.html')] : [base, join(base, 'index.html'), `${base}.html`];
  return candidates.find((c) => existsSync(c) && statSync(c).isFile()) ?? null;
}

/** Există în dist o pagină HTML generată pentru adresa dată? */
export function pageExists(dist, url) {
  const file = fileForPath(dist, url);
  return file !== null && file.endsWith('.html');
}

/** Valorile `href` din HTML, fără scripturi, stiluri și comentarii. */
export function hrefsOf(html) {
  return attrValues(stripElements(stripHtmlComments(html), ['script', 'style']), 'href');
}

/**
 * Problemele de linkuri interne din dist/: [`<pagina>: <href> (<motiv>)`].
 * @param {string} dist
 */
export function linkProblems(dist) {
  const problems = [];
  for (const file of htmlFiles(dist)) {
    const page = pageUrlOf(dist, file);
    for (const href of hrefsOf(readFileSync(file, 'utf8'))) {
      const reason = hrefProblem(dist, page, href);
      if (reason !== null) problems.push(`${page}: ${href} (${reason})`);
    }
  }
  return problems;
}

/** Motivul pentru care un `href` de pe pagina `page` nu e valid, sau `null` dacă trece (sau e extern). */
function hrefProblem(dist, page, href) {
  const value = href.trim();
  if (IGNORED_SCHEME.test(value) || value.startsWith('//')) return null;
  if (ANY_SCHEME.test(value)) return 'schemă necunoscută';
  let url;
  try {
    url = new URL(value, `https://dist.invalid${page}`);
  } catch {
    return 'URL invalid';
  }
  if (fileForPath(dist, url.pathname) !== null) return null;
  const anchor = url.hash === '' ? '' : `; ancora ${url.hash} e pe o pagină inexistentă`;
  return `nu duce la nicio pagină sau fișier din dist/${anchor}`;
}
