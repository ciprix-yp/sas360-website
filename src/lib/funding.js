// Datele de vizibilitate ale finanțării (docs/design/implementare-B.md §3.2, celula „Finanțare” din subsol; ADR-0016).
//
// Site-ul e finanțat. Clientul a decis (16.12.2026) că în subsol apar doar titlul proiectului și codul SMIS: fără sigle,
// link sau mențiune. Valorile sunt cele oficiale ale proiectului; nu se reformulează. Build-ul de PRODUCȚIE pică dacă
// lipsesc sau sunt incomplete (scripts/guard-build.mjs, prin `fundingProblems`).
//
// Structura (ambele câmpuri sunt obligatorii):
//   project: titlul oficial al proiectului (text; cratima e „-”, U+002D, ca în titlul oficial);
//   smis:    codul SMIS (doar cifre).

/**
 * @typedef {{ project: string, smis: string }} Funding
 */

/** @type {Funding | null} */
export const FUNDING = {
  project: 'RISE UP - Revigorarea comunităților urbane prin implicare socială',
  smis: '308922',
};

/** @param {unknown} v */
const isText = (v) => typeof v === 'string' && v.trim() !== '' && !/\{\{[A-Z_]+\}\}/.test(v);

/**
 * Problemele datelor de finanțare, ca mesaje fără valori (build-ul le afișează în log). Listă goală = complet.
 * @param {unknown} value
 * @returns {string[]}
 */
export function fundingProblems(value) {
  if (value === null || value === undefined) {
    return ['FUNDING din src/lib/funding.js e null: titlul proiectului și codul SMIS lipsesc; ele sunt obligatorii în producție.'];
  }
  if (typeof value !== 'object' || Array.isArray(value)) return ['FUNDING din src/lib/funding.js nu e un obiect.'];
  const f = /** @type {Record<string, unknown>} */ (value);
  const problems = [];
  if (!isText(f.project)) problems.push('FUNDING.project (titlul proiectului) lipsește sau e gol.');
  if (typeof f.smis !== 'string' || !/^[0-9]+$/.test(f.smis)) problems.push('FUNDING.smis (codul SMIS) lipsește sau nu e format doar din cifre.');
  return problems;
}

/**
 * Datele de randat în subsol: obiectul, doar dacă e complet; altfel `null` (celula nu apare).
 * @param {unknown} [value]
 * @returns {Funding | null}
 */
export function fundingForFooter(value = FUNDING) {
  return fundingProblems(value).length === 0 ? /** @type {Funding} */ (value) : null;
}
