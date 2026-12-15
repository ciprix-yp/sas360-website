// Citirea unui fișier JSONC (JSON cu comentarii `//` și `/* */`), fără dependențe. NU are sufixul .test.mjs: e un modul ajutător.

/**
 * Scoate comentariile `//` și `/* *\/` dintr-un text JSONC, fără să atingă șirurile de caractere (un `//` dintr-un șir,
 * ex. o adresă, rămâne). Virgula de la final nu se acceptă (wrangler.jsonc nu o folosește).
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
      // șir: se copiază până la ghilimeaua de închidere, cu respectarea secvențelor `\x`
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i += 1;
    } else if (ch === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? text.length : end + 2;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

/** @param {string} text @returns {any} */
export const parseJsonc = (text) => JSON.parse(stripJsonComments(text));
