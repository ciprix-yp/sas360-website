// Construirea unui RegExp din date (nume, chei, constante) cere escapare completă, inclusiv `\`, ca un caracter special
// din date să nu schimbe tiparul (CodeQL js/incomplete-sanitization). Unde se poate, se compară direct cu
// `includes`/`startsWith`, fără regex. Regulile semgrep din .semgrep/regexp-from-data.yaml cer această funcție.

/**
 * Escapează metacaracterele unui text, ca să se potrivească literal într-un RegExp.
 * @param {string} text
 * @returns {string}
 */
export function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
