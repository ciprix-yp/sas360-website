// Ajutor pentru testele care construiesc un RegExp din date (nume, chei, constante): escapare completă, inclusiv `\`,
// ca un caracter special din date să nu schimbe tiparul (CodeQL js/incomplete-sanitization). Unde se poate, testele
// compară direct cu `includes`/`startsWith`, fără regex.

/** @param {string} text */
export function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
