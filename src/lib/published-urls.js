// Registrul adreselor publicate: `src/i18n/published-urls.json` (JSON nu are comentarii, deci explicația stă aici).
//
// Conține, ca array de căi (ex. `"/servicii/scanare-3d/"`), adresele care au fost publicate în producție. O adresă din
// registru e „înghețată”: nu dispare și nu-și schimbă calea fără aprobare explicită. Dacă o pagină se mută sau se
// șterge, adresa veche rămâne în registru și trebuie să aibă un redirect 301 în `public/_redirects`.
// Azi registrul e gol: nicio pagină nouă nu a fost încă publicată. Adresa se adaugă în registru în commit-ul care
// publică pagina (la merge în `main`), nu înainte.
//
// Garda (tests/links-build.mjs): fiecare adresă din registru e fie o pagină generată în `dist/`, fie are un redirect
// 301 în `public/_redirects`. Harta de rute (src/i18n/routes.ts) se schimbă liber doar pentru adresele din afara registrului.
import registry from '../i18n/published-urls.json' with { type: 'json' };

/** Adresele publicate, în ordinea din registru. */
export const PUBLISHED_URLS = Object.freeze([...registry]);

/**
 * Probleme de formă ale registrului: fiecare intrare e o cale absolută fără `//`, spații, `{slug}`, `?` sau `#`;
 * nicio adresă nu apare de două ori.
 * @param {unknown} urls
 * @returns {string[]}
 */
export function registryShapeProblems(urls) {
  if (!Array.isArray(urls)) return ['registrul adreselor publicate trebuie să fie un array.'];
  const problems = [];
  const seen = new Set();
  for (const url of urls) {
    if (typeof url !== 'string' || !/^\/[^\s?#{}]*$/.test(url) || url.includes('//')) {
      problems.push(`adresă invalidă în registru: ${JSON.stringify(url)} (cale absolută, fără spații, //, ?, #, {slug}).`);
    } else if (seen.has(url)) {
      problems.push(`adresă dublată în registru: ${url}`);
    }
    seen.add(url);
  }
  return problems;
}

/** Calea fără slash final (cu excepția rădăcinii), ca `/x` și `/x/` să fie aceeași adresă. */
const trimSlash = (path) => (path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path);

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
  const redirected = new Set(permanentRedirectSources(redirectsText).map(trimSlash));
  return urls
    .filter((url) => !pageExists(url) && !redirected.has(trimSlash(url)))
    .map((url) => `${url}: nu e pagină generată în dist/ și nu are redirect 301 în public/_redirects`);
}
