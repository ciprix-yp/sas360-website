// Poarta de aprobare a textelor (fail-closed, ca la FUNDING din src/lib/funding.js).
//
// Fiecare pagină `live` are aici o intrare. Valoarea unei intrări devine `true` doar după confirmarea scrisă a
// clientului pentru textul paginii respective; până atunci rămâne `false`. Build-ul de PRODUCȚIE
// (scripts/guard-build.mjs, prin `copyApprovalProblems`) pică dacă o rută `live` nu are intrarea `true`.
// Preview-ul și ținta locală nu pică. Mesajele numesc doar pagina, nu textul.

/** Textul paginii, aprobat de client? Doar valoarea `true` (strict) înseamnă aprobat. */
export const APPROVED_COPY = {
  acasa: false,
  confidentialitate: false,
  cookies: false,
  404: false,
};

/** Numele paginii din APPROVED_COPY pentru fiecare cheie de rută din src/i18n/routes.ts. */
export const ROUTE_PAGE = {
  home: 'acasa',
  privacy: 'confidentialitate',
  cookies: 'cookies',
  404: '404',
};

/**
 * Numele paginii unei rute: cele cunoscute din ROUTE_PAGE, altfel chiar cheia (o rută nouă fără intrare nu poate trece).
 * @param {string} routeKey
 */
export function pageForRoute(routeKey) {
  return Object.hasOwn(ROUTE_PAGE, routeKey) ? ROUTE_PAGE[/** @type {keyof typeof ROUTE_PAGE} */ (routeKey)] : routeKey;
}

/**
 * Problemele aprobării, câte una pe pagină `live` fără textul aprobat (mesajul numește doar pagina). Listă goală =
 * toate textele paginilor `live` sunt aprobate. Pură: primește datele ca argumente.
 * @param {unknown} approved obiectul de tip APPROVED_COPY
 * @param {readonly string[]} liveRouteKeys cheile rutelor `live` (src/i18n/routes.ts)
 * @returns {string[]}
 */
export function copyApprovalProblems(approved, liveRouteKeys) {
  const table = approved !== null && typeof approved === 'object' ? /** @type {Record<string, unknown>} */ (approved) : {};
  const pages = [...new Set(liveRouteKeys.map(pageForRoute))];
  return pages.flatMap((page) => (Object.hasOwn(table, page) && table[page] === true ? [] : [`Textul paginii „${page}” nu e aprobat de client.`]));
}
