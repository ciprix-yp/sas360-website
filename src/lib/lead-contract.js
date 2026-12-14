// Contractul câmpurilor formularului de contact (ADR-0013): O SINGURĂ sursă, fără DOM. O importă serverul
// (server/lead.js), modulul formularului (src/lib/lead-form.js) și componenta (CaptureForm.astro).

export const INTERESTS = ['oferta', 'educatie', 'colaborare', 'altceva'];
/** Serviciul: opțional și doar la `interest=oferta`. */
export const SERVICES = ['arhitectura', 'topografie', 'nu-stiu'];
export const MESSAGE_MAX_CHARS = 2000;

/** Lungimea în code points, nu în unități UTF-16. */
export const charCount = (text) => [...text].length;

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
 * `%2e` / `%2f` / `%5c` (orice majuscule), spațiile și caracterele de control.
 * @returns {string | null} calea sau `null` (cererea nu se respinge din cauza ei)
 */
export function sanitizePage(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > PAGE_MAX_LENGTH) return null;
  if (!PAGE_PATH.test(value) || PAGE_ENCODED_SPECIAL.test(value) || value.includes('//')) return null;
  if (PAGE_BAD_PERCENT.test(value) || PAGE_PERCENT_REJECTED.test(value)) return null;
  if (value.split('/').some((segment) => segment === '.' || segment === '..')) return null;
  return value;
}

// Regula de text se scrie pe code points (nu cu caractere invizibile literale în sursă).
const ZWNJ = 0x200c;
const ZWJ = 0x200d;
const LINE_SEPARATOR = 0x2028;
const PARAGRAPH_SEPARATOR = 0x2029;
// Invizibile care apar la copy-paste și nu au sens în text simplu: se SCOT, fără eroare: soft hyphen (U+00AD),
// ZWSP (U+200B), LRM (U+200E), RLM (U+200F), ALM (U+061C), U+2060–2064 (word joiner și semnele invizibile), BOM (U+FEFF).
const STRIPPED_POINTS = new Set([0x00ad, 0x200b, 0x200e, 0x200f, 0x061c, 0xfeff]);
const isStripped = (cp) => STRIPPED_POINTS.has(cp) || (cp >= 0x2060 && cp <= 0x2064);
// Se RESPING: control (Cc), surogate izolate (Cs), uz privat (Co) și orice format (Cf) rămas. Cf include bidi explicit
// (U+202A–202E, U+2066–2069) și caracterele tag (U+E0000–E007F). În plus, separatoarele de linie și de paragraf.
// ZWNJ se scoate mereu. ZWJ se păstrează doar între emoji (vezi `cleanText`), în rest se scoate.
const REJECTED_CATEGORIES = /[\p{Cc}\p{Cs}\p{Co}\p{Cf}]/u;
// Caractere invizibile pe care Unicode le tratează ca litere sau ca nealocate, deci nu intră în categoriile de mai sus,
// dar se afișează ca spațiu gol: combining grapheme joiner (034F), Hangul filler (115F, 1160, 3164, FFA0),
// braille blank (2800) și U+2065 (nealocat, între cele invizibile). Se enumeră explicit, NU cu `\p{Cn}`: `\p{Cn}` depinde
// de versiunea Unicode a browserului și ar respinge emoji-uri noi pe browsere vechi.
const REJECTED_POINTS = new Set([0x034f, 0x115f, 0x1160, 0x3164, 0xffa0, 0x2800, 0x2065]);
// Variation selectors: FE00–FE0F (VS1–16) se acceptă cel mult unul, imediat după un caracter care nu e selector
// (ex. `❤️`, `#️⃣`). E0100–E01EF (VS17–256) se resping: pot ascunde text în spatele unui emoji („emoji smuggling”).
const isVariationSelector = (cp) => cp >= 0xfe00 && cp <= 0xfe0f;
const isSupplementarySelector = (cp) => cp >= 0xe0100 && cp <= 0xe01ef;
const FE0F = 0xfe0f;
const EMOJI_MODIFIER = /[\u{1F3FB}-\u{1F3FF}]/u;
const PICTOGRAPHIC = /\p{Extended_Pictographic}/u;
// Limită cunoscută: drapelele Angliei, Scoției și Țării Galilor sunt secvențe de caractere tag (U+E0020–E007F, categoria
// Cf) și rămân respinse. Mesajul de eroare cere rescrierea textului fără ele.
const isRejected = (cp, ch) =>
  REJECTED_POINTS.has(cp) ||
  cp === LINE_SEPARATOR ||
  cp === PARAGRAPH_SEPARATOR ||
  REJECTED_CATEGORIES.test(ch);
// ZWJ rămâne doar dacă înainte e un emoji (pictogramă, FE0F sau modificator de ton) și după e o pictogramă.
const joinsEmoji = (before, after) =>
  before !== undefined &&
  after !== undefined &&
  PICTOGRAPHIC.test(after) &&
  (PICTOGRAPHIC.test(before) || before.codePointAt(0) === FE0F || EMOJI_MODIFIER.test(before));

/**
 * Regula de text, aceeași pe server și la client: TAB devine spațiu, invizibilele din listă se scot, apoi se resping
 * caracterele interzise. Cu `allowNewline` (doar mesajul), `\r\n` și `\r` devin `\n`, iar `\n` e permis.
 * @param {unknown} value
 * @param {{ allowNewline?: boolean }} [options]
 * @returns {{ ok: true, text: string } | { ok: false }} `text` e tăiat la capete
 */
export function cleanText(value, { allowNewline = false } = {}) {
  if (typeof value !== 'string') return { ok: false };
  const chars = [];
  for (const ch of value.replaceAll('\t', ' ')) {
    const cp = ch.codePointAt(0);
    if (!isStripped(cp) && cp !== ZWNJ) chars.push(ch);
  }
  let text = chars.join('');
  if (allowNewline) text = text.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
  const trimmed = [...text.trim()];
  const kept = [];
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    const cp = ch.codePointAt(0);
    const previous = kept.at(-1);
    if (cp === ZWJ) {
      if (joinsEmoji(previous, trimmed[i + 1])) kept.push(ch);
      continue;
    }
    if (isSupplementarySelector(cp)) return { ok: false };
    if (isVariationSelector(cp)) {
      if (previous === undefined || isVariationSelector(previous.codePointAt(0))) return { ok: false };
      kept.push(ch);
      continue;
    }
    if (!(allowNewline && ch === '\n') && isRejected(cp, ch)) return { ok: false };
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
