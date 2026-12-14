// Contractul câmpurilor formularului de contact (ADR-0013): O SINGURĂ sursă, fără DOM. O importă serverul
// (server/lead.js), modulul formularului (src/lib/lead-form.js) și componenta (CaptureForm.astro).

export const INTERESTS = ['oferta', 'educatie', 'colaborare', 'altceva'];
/** Serviciul: opțional și doar la `interest=oferta`. */
export const SERVICES = ['arhitectura', 'topografie', 'nu-stiu'];
export const MESSAGE_MAX_CHARS = 2000;
/** Limitele numelui și ale companiei: le folosesc serverul, `validateLeadForm` și `maxlength` din formular. */
export const NAME_MAX_CHARS = 120;
export const COMPANY_MAX_CHARS = 200;

/** Lungimea în code points, nu în unități UTF-16. */
export const charCount = (text) => [...text].length;

// Regula de text se scrie pe code points (nu cu caractere invizibile literale în sursă).
const ZWNJ = 0x200c;
const ZWJ = 0x200d;
// Invizibile care apar la copy-paste și nu au sens în text simplu: se SCOT, fără eroare: soft hyphen (U+00AD),
// ZWSP (U+200B), LRM (U+200E), RLM (U+200F), ALM (U+061C), U+2060–2064 (word joiner și semnele invizibile), BOM (U+FEFF),
// ZWNJ (U+200C).
const STRIPPED_POINTS = new Set([0x00ad, 0x200b, 0x200e, 0x200f, 0x061c, 0xfeff, ZWNJ]);
const isStripped = (cp) => STRIPPED_POINTS.has(cp) || (cp >= 0x2060 && cp <= 0x2064);

const PAGE_MAX_LENGTH = 200;
// Cale relativă pe site: un singur `/` la început, apoi doar caractere de cale.
const PAGE_PATH = /^\/[\w.~%/-]*$/;
// Variante codificate de `.`, `/` și `\`: nu au ce căuta într-o cale pusă la build.
const PAGE_ENCODED_SPECIAL = /%(?:2e|2f|5c)/i;
// `%` e valid doar urmat de 2 cifre hex; se resping dublu-codarea (`%25`) și octeții overlong (`%c0`, `%c1`), iar `%u`
// nu are cifre hex și cade la prima regulă.
const PAGE_PERCENT_REJECTED = /%(?:25|c0|c1)/i;
const PAGE_BAD_PERCENT = /%(?![0-9a-f]{2})/i;

/**
 * Pagina sursă e intrare din afară: doar o cale relativă pe site. Se resping `//`, `\`, schema, `..` și `.` ca segment,
 * `%2e` / `%2f` / `%5c` (orice majuscule), spațiile și caracterele de control. Apoi se decodează (`decodeURIComponent`):
 * UTF-8 invalid sau overlong dă `null`, iar valoarea decodată trebuie să treacă regula de text neschimbată.
 * @returns {string | null} calea sau `null` (cererea nu se respinge din cauza ei)
 */
export function sanitizePage(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > PAGE_MAX_LENGTH) return null;
  if (!PAGE_PATH.test(value) || PAGE_ENCODED_SPECIAL.test(value) || value.includes('//')) return null;
  if (PAGE_BAD_PERCENT.test(value) || PAGE_PERCENT_REJECTED.test(value)) return null;
  if (value.split('/').some((segment) => segment === '.' || segment === '..')) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  const clean = cleanText(decoded);
  if (!clean.ok || clean.text !== decoded) return null;
  if (decoded.includes('\\') || decoded.includes('//')) return null;
  if (decoded.split('/').some((segment) => segment === '.' || segment === '..')) return null;
  return value;
}

// LISTA DE PERMISE. Un caracter trece doar dacă e în una dintre categoriile de mai jos (sau în excepțiile cu context);
// orice altceva se respinge. Așa nu mai trebuie găsită fiecare clasă nouă de caractere invizibile.
//   L, N, P, S, Zs, Mc, Me (Me include keycap U+20E3); `\n` doar în mesaj.
const ALLOWED = /^[\p{L}\p{N}\p{P}\p{S}\p{Zs}\p{Mc}\p{Me}]$/u;
const NONSPACING = /^\p{Mn}$/u;
const MARK = /^\p{M}$/u;
const LETTER = /^\p{L}$/u;
const EMOJI = /^\p{Emoji}$/u;
const MODIFIER_BASE = /^\p{Emoji_Modifier_Base}$/u;
const PICTOGRAPHIC = /^\p{Extended_Pictographic}$/u;
// Litere (Lo) sau simboluri care se afișează ca gol: Hangul fillers (115F, 1160, 3164, FFA0) și braille blank (2800).
// U+1D159 (null notehead) e simbol (So), deci l-ar trece categoria S: se respinge explicit, ca și CGJ-ul la Mn.
const REJECTED_POINTS = new Set([0x115f, 0x1160, 0x3164, 0xffa0, 0x2800, 0x1d159]);
// Mn care nu se acceptă niciodată: selectoare de variație (FE00–FE0F, E0100–E01EF), selectoare Mongolian (180B–180F),
// CGJ (034F), vocale Khmer inerente (17B4–17B5), musical null notehead (1D159). Pot ascunde date în spatele unei litere.
const isBlockedMark = (cp) =>
  (cp >= 0xfe00 && cp <= 0xfe0f) ||
  (cp >= 0xe0100 && cp <= 0xe01ef) ||
  (cp >= 0x180b && cp <= 0x180f) ||
  cp === 0x034f ||
  cp === 0x17b4 ||
  cp === 0x17b5 ||
  cp === 0x1d159;
const MAX_MARKS_IN_A_ROW = 4;
const isTextStyleSelector = (cp) => cp === 0xfe0e || cp === 0xfe0f;
const isSkinTone = (cp) => cp >= 0x1f3fb && cp <= 0x1f3ff;
// Emoji noi pe browsere vechi: motorul le vede ca `Cn` (nealocate) și lista de permise le-ar respinge. Se acceptă tot
// blocul U+1F000–U+1FAFF (pictograme, emoji, simboluri). Nu se folosește `\p{Cn}` în altă parte: depinde de versiunea Unicode.
const isEmojiBlock = (cp) => cp >= 0x1f000 && cp <= 0x1faff;
// Limită cunoscută: drapelele Angliei, Scoției și Țării Galilor sunt secvențe de caractere tag (U+E0020–E007F, categoria
// Cf) și rămân respinse.

// ZWJ rămâne doar dacă înainte e un emoji (pictogramă, FE0F sau modificator de ton) și după e o pictogramă.
const joinsEmoji = (before, after) =>
  before !== undefined &&
  after !== undefined &&
  PICTOGRAPHIC.test(after) &&
  (PICTOGRAPHIC.test(before) || isTextStyleSelector(before.codePointAt(0)) || isSkinTone(before.codePointAt(0)));

/** Un caracter, cu contextul lui: `previous` e ultimul caracter păstrat, `marks` câte semne Mn sunt la rând înaintea lui. */
function isAllowed(ch, cp, previous, marks, allowNewline) {
  if (ch === '\n') return allowNewline;
  if (REJECTED_POINTS.has(cp)) return false;
  if (isTextStyleSelector(cp)) return previous !== undefined && EMOJI.test(previous);
  if (isSkinTone(cp)) return previous !== undefined && MODIFIER_BASE.test(previous);
  if (NONSPACING.test(ch)) {
    if (isBlockedMark(cp) || marks >= MAX_MARKS_IN_A_ROW || previous === undefined) return false;
    return LETTER.test(previous) || (MARK.test(previous) && !isTextStyleSelector(previous.codePointAt(0)));
  }
  return isEmojiBlock(cp) || ALLOWED.test(ch);
}

/**
 * Regula de text, aceeași pe server și la client: TAB devine spațiu, invizibilele din listă se scot (și ZWJ în afara
 * emoji-urilor), apoi trece doar ce e în lista de permise. Cu `allowNewline` (doar mesajul), `\r\n` și `\r` devin `\n`,
 * iar `\n` e permis.
 * @param {unknown} value
 * @param {{ allowNewline?: boolean }} [options]
 * @returns {{ ok: true, text: string } | { ok: false }} `text` e tăiat la capete
 */
export function cleanText(value, { allowNewline = false } = {}) {
  if (typeof value !== 'string') return { ok: false };
  let text = value.replaceAll('\t', ' ');
  if (allowNewline) text = text.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
  const chars = [];
  for (const ch of text) if (!isStripped(ch.codePointAt(0))) chars.push(ch);
  const trimmed = [...chars.join('').trim()];
  const kept = [];
  let marks = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    const cp = ch.codePointAt(0);
    const previous = kept.at(-1);
    if (cp === ZWJ) {
      if (joinsEmoji(previous, trimmed[i + 1])) {
        kept.push(ch);
        marks = 0;
      }
      continue;
    }
    if (!isAllowed(ch, cp, previous, marks, allowNewline)) return { ok: false };
    marks = NONSPACING.test(ch) ? marks + 1 : 0;
    kept.push(ch);
  }
  // Un ZWJ scos poate lăsa spații la capete.
  return { ok: true, text: kept.join('').trim() };
}

/**
 * Mesajul: obligatoriu, cel mult MESSAGE_MAX_CHARS code points.
 * `message` = lipsă, gol, nu e text sau prea lung; `message_chars` = conține caractere interzise.
 * @returns {{ ok: true, text: string } | { ok: false, error: 'message' | 'message_chars' }}
 */
export function parseMessage(value) {
  const cleaned = cleanText(value, { allowNewline: true });
  if (!cleaned.ok) return { ok: false, error: typeof value === 'string' ? 'message_chars' : 'message' };
  if (cleaned.text.length < 1 || charCount(cleaned.text) > MESSAGE_MAX_CHARS) return { ok: false, error: 'message' };
  return { ok: true, text: cleaned.text };
}
