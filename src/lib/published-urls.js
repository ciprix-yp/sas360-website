// Registrul adreselor publicate: `src/i18n/published-urls.json` (JSON nu are comentarii, deci explicația stă aici).
//
// Conține, ca array de căi (ex. `"/servicii/scanare-3d/"`), adresele care au fost publicate în producție. O adresă din
// registru e „înghețată”: nu dispare și nu-și schimbă calea fără aprobare explicită. Dacă o pagină se mută sau se
// șterge, adresa veche rămâne în registru și trebuie să aibă un redirect 301 în `public/_redirects`.
// Azi registrul e gol: nicio pagină nouă nu a fost încă publicată. Adresa se adaugă în registru în commit-ul care
// publică pagina (la merge în `main`), nu înainte.
//
// Garda (tests/links-build.mjs): fiecare adresă din registru e fie o pagină generată în `dist/`, fie are un redirect
// 301 în `public/_redirects`, cu sursa EXACT ca adresa din registru. Harta de rute (src/i18n/routes.ts) se schimbă liber doar pentru adresele din afara registrului.
import registry from '../i18n/published-urls.json' with { type: 'json' };

/** Adresele publicate, în ordinea din registru. */
export const PUBLISHED_URLS = Object.freeze([...registry]);

const SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Forma canonică a unei adrese din harta de rute: `/` sau `/seg/seg/`, cu slash final, fiecare segment kebab-case
 * (litere mici, cifre, cratimă), fără majuscule, encoding, `?`, `#`, `//` sau `{slug}` (adresele publicate sunt concrete).
 * @param {unknown} url
 */
export function isCanonicalUrl(url) {
  if (typeof url !== 'string' || !url.startsWith('/') || !url.endsWith('/')) return false;
  return url === '/' || url.slice(1, -1).split('/').every((segment) => SEGMENT.test(segment));
}

/**
 * Probleme de formă ale registrului: fiecare intrare are forma canonică a hărții (`isCanonicalUrl`); nicio adresă nu
 * apare de două ori.
 * @param {unknown} urls
 * @returns {string[]}
 */
export function registryShapeProblems(urls) {
  if (!Array.isArray(urls)) return ['registrul adreselor publicate trebuie să fie un array.'];
  const problems = [];
  const seen = new Set();
  for (const url of urls) {
    if (!isCanonicalUrl(url)) {
      problems.push(`adresă invalidă în registru: ${JSON.stringify(url)} (forma canonică: /segment/segment/, slash final, kebab-case, fără majuscule sau encoding).`);
    } else if (seen.has(url)) {
      problems.push(`adresă dublată în registru: ${url}`);
    }
    seen.add(url);
  }
  return problems;
}

/**
 * Sursele redirecturilor 301 dintr-un `_redirects` Cloudflare (`/sursă /țintă [cod]`; fără cod = 302).
 * Comentariile (`#`) și liniile goale se ignoră; sursele cu `*` sau `:` (reguli generice) nu acoperă o adresă anume.
 * @param {string} text
 * @returns {string[]}
 */
export function permanentRedirectSources(text) {
  const sources = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const [from, to, status] = line.split(/\s+/);
    if (from === undefined || to === undefined || status !== '301') continue;
    if (/[*:]/.test(from)) continue;
    sources.push(from);
  }
  return sources;
}

/**
 * Adresele din registru care nu sunt nici pagină generată, nici redirect 301: [`<adresă>: motiv`].
 * @param {readonly string[]} urls adresele din registru
 * @param {(url: string) => boolean} pageExists adevărat dacă dist/ are pagina
 * @param {string} redirectsText conținutul lui `public/_redirects` (șir gol dacă fișierul lipsește)
 * @returns {string[]}
 */
export function unservedPublishedUrls(urls, pageExists, redirectsText) {
  // Potrivire EXACTĂ: sursa redirectului e chiar adresa din registru (`/x/` nu acoperă `/x`; cine vrea ambele forme
  // pune ambele reguli în `_redirects`).
  const redirected = new Set(permanentRedirectSources(redirectsText));
  return urls
    .filter((url) => !pageExists(url) && !redirected.has(url))
    .map((url) => `${url}: nu e pagină generată în dist/ și nu are redirect 301 în public/_redirects`);
}
