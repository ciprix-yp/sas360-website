// Citirea unui fisier JSONC (JSON cu comentarii `//` si `/* */` si virgule finale, ca wrangler.jsonc), fara dependente.
// Sursa unica: o folosesc scripts/check-deploy.mjs si testele (tests/jsonc-helpers.mjs reexporta de aici).

/**
 * Copiaza sirul care incepe la `start` (ghilimeaua de deschidere) si intoarce [textul sirului, indexul de dupa el].
 * @param {string} text
 * @param {number} start
 * @returns {[string, number]}
 */
function readString(text, start) {
  let j = start + 1;
  while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
  return [text.slice(start, j + 1), j + 1];
}

/**
 * Scoate comentariile `//` (pana la `\n` sau `\r`) si `/* *\/` (inlocuit cu un spatiu) SI virgulele finale de dinaintea
 * `}` / `]`, fara sa atinga sirurile de caractere (un `//` sau o virgula dintr-un sir ramane).
 * @param {string} text
 * @returns {string}
 */
export function stripJsonComments(text) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '"') {
      const [str, end] = readString(text, i);
      out += str;
      i = end;
    } else if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n' && text[i] !== '\r') i += 1;
    } else if (ch === '/' && next === '*') {
      // Comentariul bloc devine un spatiu (nu dispare): `1/*c*/0` nu se lipeste in `10`.
      const end = text.indexOf('*/', i + 2);
      out += ' ';
      i = end === -1 ? text.length : end + 2;
    } else {
      out += ch;
      i += 1;
    }
  }
  return stripTrailingCommas(out);
}

/** Virgulele urmate (peste spatii) de `}` sau `]`, in afara sirurilor. @param {string} text */
function stripTrailingCommas(text) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"') {
      const [str, end] = readString(text, i);
      out += str;
      i = end;
    } else if (ch === ',' && /^\s*[}\]]/.test(text.slice(i + 1))) {
      i += 1;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

/** @param {string} text @returns {any} */
export const parseJsonc = (text) => JSON.parse(stripJsonComments(text));
