// Cloudflare Web Analytics, snippet manual (docs/ARCHITECTURE.md, „Statistici”). JS pur, fără dependențe: se importă din
// astro.config.mjs, scripts/guard-build.mjs și din layout.
//
// Tokenul vine din variabila de build PUBLIC_CF_WEB_ANALYTICS_TOKEN. E public (ajunge în HTML), dar e intrare externă:
// exact 32 de caractere hexa, litere mici, după trim. Lipsă sau goală: fără snippet. Prezentă dar invalidă: eroare
// (build-ul pică); mesajul nu afișează valoarea. Snippet-ul apare doar pe ținta `production`: pe preview și local
// tokenul se ignoră, chiar dacă variabila e setată (statisticile nu numără vizitele de test).

/** Scriptul oficial Cloudflare; singurul host extern de statistici (și în CSP: public/_headers). */
export const BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';

/** Numele variabilei de build. */
export const TOKEN_VAR = 'PUBLIC_CF_WEB_ANALYTICS_TOKEN';

const TOKEN_PATTERN = /^[0-9a-f]{32}$/;

/** Mesajul pentru o valoare invalidă (fără valoarea). */
export const INVALID_TOKEN_MESSAGE = `${TOKEN_VAR} are un format invalid: se așteaptă exact 32 de caractere hexazecimale, litere mici (tokenul din Cloudflare → Web Analytics).`;

/**
 * @param {unknown} value valoarea variabilei de build
 * @returns {{ state: 'absent' | 'valid' | 'invalid', token: string }} `token` e gol dacă nu e valid
 */
export function parseWebAnalyticsToken(value) {
  if (value === undefined || value === null) return { state: 'absent', token: '' };
  if (typeof value !== 'string') return { state: 'invalid', token: '' };
  const trimmed = value.trim();
  if (trimmed === '') return { state: 'absent', token: '' };
  return TOKEN_PATTERN.test(trimmed) ? { state: 'valid', token: trimmed } : { state: 'invalid', token: '' };
}

/**
 * Tokenul pe care îl încorporează build-ul: valoarea validă pe `production`, altfel șirul gol (fără snippet).
 * O valoare invalidă aruncă pe orice țintă.
 * @param {string} target ținta build-ului (site-stage.js)
 * @param {Record<string, string | undefined> | null | undefined} env
 * @returns {string}
 */
export function webAnalyticsTokenForBuild(target, env) {
  const { state, token } = parseWebAnalyticsToken(env?.[TOKEN_VAR]);
  if (state === 'invalid') throw new Error(INVALID_TOKEN_MESSAGE);
  return target === 'production' ? token : '';
}

/**
 * Valoarea atributului `data-cf-beacon`: JSON construit cu JSON.stringify, niciodată prin concatenare.
 * @param {string} token un token valid
 * @returns {string}
 */
export function beaconAttribute(token) {
  return JSON.stringify({ token });
}
