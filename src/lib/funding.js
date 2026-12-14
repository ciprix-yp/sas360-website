// Datele de vizibilitate ale finanțării (docs/design/implementare-B.md §3.2, celula „Finanțare” din subsol).
//
// Site-ul e finanțat, iar elementele de vizibilitate (programul, mențiunea, siglele) sunt obligatorii. Ele vin de la
// client, după 16.12.2026, din ghidul finanțatorului: NU se inventează și nu se completează din memorie. Până atunci
// `FUNDING` e `null`: subsolul nu randează celula, iar build-ul de PRODUCȚIE pică (scripts/guard-build.mjs, prin
// `fundingProblems`). Preview-ul și ținta locală nu pică.
//
// Structura (toate câmpurile sunt obligatorii):
//   program: numele programului / al fondului, așa cum cere ghidul (text);
//   notice:  mențiunea obligatorie, textul exact din ghid;
//   href:    linkul oficial al programului (https);
//   logos:   cel puțin o siglă; fiecare cu `src` (cale locală din /public, începe cu „/”, fiindcă CSP are img-src 'self'),
//            `alt` (text alternativ, nu gol), `width` și `height` (întregi pozitivi, în px, ca să nu apară salt de layout).

/**
 * @typedef {{ src: string, alt: string, width: number, height: number }} FundingLogo
 * @typedef {{ program: string, notice: string, href: string, logos: FundingLogo[] }} Funding
 */

/** @type {Funding | null} */
export const FUNDING = null;

/** @param {unknown} v */
const isText = (v) => typeof v === 'string' && v.trim() !== '' && !/\{\{[A-Z_]+\}\}/.test(v);

/**
 * Cale locală sigură: începe cu un singur „/”, fără „\”, fără segmente „..”.
 * @param {unknown} v
 */
function isLocalAssetPath(v) {
  if (!isText(v)) return false;
  const s = /** @type {string} */ (v);
  return /^\/(?![/\\])/.test(s) && !s.includes('\\') && !s.split('/').includes('..');
}

/**
 * Siglele fără fișier în public/ (doar indexul în mesaj). `exists` primește calea relativă la public/ (fără „/” la început).
 * @param {unknown} value
 * @param {(relPath: string) => boolean} exists
 * @returns {string[]}
 */
export function fundingAssetProblems(value, exists) {
  if (fundingProblems(value).length > 0) return [];
  const f = /** @type {Funding} */ (value);
  return f.logos.flatMap((logo, i) => (exists(logo.src.slice(1)) ? [] : [`FUNDING.logos[${i}]: fișierul din public/ lipsește.`]));
}

/**
 * Problemele datelor de finanțare, ca mesaje fără valori (build-ul le afișează în log). Listă goală = complet.
 * @param {unknown} value
 * @returns {string[]}
 */
export function fundingProblems(value) {
  if (value === null || value === undefined) {
    return ['FUNDING din src/lib/funding.js e null: datele de vizibilitate ale finanțării (program, mențiune, sigle, link) lipsesc; ele sunt obligatorii în producție și vin de la client.'];
  }
  if (typeof value !== 'object' || Array.isArray(value)) return ['FUNDING din src/lib/funding.js nu e un obiect.'];
  const f = /** @type {Record<string, unknown>} */ (value);
  const problems = [];
  if (!isText(f.program)) problems.push('FUNDING.program lipsește sau e gol.');
  if (!isText(f.notice)) problems.push('FUNDING.notice (mențiunea obligatorie) lipsește sau e goală.');
  if (!isText(f.href)) {
    problems.push('FUNDING.href lipsește sau e gol.');
  } else {
    let url = null;
    try {
      url = new URL(/** @type {string} */ (f.href));
    } catch {
      url = null;
    }
    if (url === null || url.protocol !== 'https:') problems.push('FUNDING.href nu e un URL https valid.');
  }
  if (!Array.isArray(f.logos) || f.logos.length === 0) {
    problems.push('FUNDING.logos are nevoie de cel puțin o siglă.');
  } else {
    f.logos.forEach((logo, i) => {
      const l = /** @type {Record<string, unknown>} */ (logo && typeof logo === 'object' ? logo : {});
      const src = l.src;
      if (!isLocalAssetPath(src)) problems.push(`FUNDING.logos[${i}].src trebuie să fie o cale locală sub /public (începe cu un singur „/”, fără backslash și fără segmente „..”).`);
      if (!isText(l.alt)) problems.push(`FUNDING.logos[${i}].alt (textul alternativ) lipsește sau e gol.`);
      for (const dim of /** @type {const} */ (['width', 'height'])) {
        const n = l[dim];
        if (typeof n !== 'number' || !Number.isInteger(n) || n <= 0) problems.push(`FUNDING.logos[${i}].${dim} trebuie să fie un întreg pozitiv.`);
      }
    });
  }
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
