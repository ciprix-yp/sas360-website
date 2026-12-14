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

/**
 * Pagina sursă e intrare din afară: doar o cale relativă pe site. Se resping `//`, `\`, schema, `..` și `.` ca segment,
 * `%2e` / `%2f` / `%5c` (orice majuscule), spațiile și caracterele de control.
 * @returns {string | null} calea sau `null` (cererea nu se respinge din cauza ei)
 */
export function sanitizePage(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > PAGE_MAX_LENGTH) return null;
  if (!PAGE_PATH.test(value) || PAGE_ENCODED_SPECIAL.test(value) || value.includes('//')) return null;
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
// ZWNJ și ZWJ (Cf) se păstrează: le cer emoji-urile și unele scrieri.
const REJECTED_CATEGORIES = /[\p{Cc}\p{Cs}\p{Co}\p{Cf}]/u;
const isRejected = (cp, ch) => {
  if (cp === ZWNJ || cp === ZWJ) return false;
  return cp === LINE_SEPARATOR || cp === PARAGRAPH_SEPARATOR || REJECTED_CATEGORIES.test(ch);
};

/**
 * Regula de text, aceeași pe server și la client: TAB devine spațiu, invizibilele din listă se scot, apoi se resping
 * caracterele interzise. Cu `allowNewline` (doar mesajul), `\r\n` și `\r` devin `\n`, iar `\n` e permis.
 * @param {unknown} value
 * @param {{ allowNewline?: boolean }} [options]
 * @returns {{ ok: true, text: string } | { ok: false }} `text` e tăiat la capete
 */
export function cleanText(value, { allowNewline = false } = {}) {
  if (typeof value !== 'string') return { ok: false };
  let text = '';
  for (const ch of value.replaceAll('\t', ' ')) {
    if (!isStripped(ch.codePointAt(0))) text += ch;
  }
  if (allowNewline) text = text.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
  text = text.trim();
  for (const ch of text) {
    if (allowNewline && ch === '\n') continue;
    if (isRejected(ch.codePointAt(0), ch)) return { ok: false };
  }
  return { ok: true, text };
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
