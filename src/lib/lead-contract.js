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
const FE0E = 0xfe0e;
const FE0F = 0xfe0f;
const KEYCAP = 0x20e3;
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
// După decodare: doar litere, cifre și `. _ ~ / -`. Deci fără `?`, `#`, `:`, `@`, spații sau semne combinate.
const PAGE_DECODED = /^\/[\p{L}\p{N}._~/-]*$/u;

/**
 * Pagina sursă e intrare din afară: doar o cale relativă pe site. Se resping `//`, `\`, schema, `..` și `.` ca segment,
 * `%2e` / `%2f` / `%5c` (orice majuscule), spațiile și caracterele de control. Apoi se decodează (`decodeURIComponent`):
 * UTF-8 invalid sau overlong dă `null`, iar valoarea decodată trebuie să fie o cale de litere, cifre și `. _ ~ / -`.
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
  if (!PAGE_DECODED.test(decoded) || decoded.includes('//')) return null;
  if (decoded.split('/').some((segment) => segment === '.' || segment === '..')) return null;
  return value;
}

// LISTA DE PERMISE. Un caracter trece doar dacă e în una dintre categoriile de mai jos (sau în excepțiile cu context);
// orice altceva se respinge. Așa nu mai trebuie găsită fiecare clasă nouă de caractere invizibile.
//   L, N, P, S și spațiul (orice `\p{Zs}` devine U+0020 înainte); `\n` doar în mesaj. Semnele combinate (`\p{M}`) NU
//   sunt permise în general, ci doar cele din blocurile de mai jos și doar după o literă (vezi `isAllowedMark`).
const ALLOWED = /^[\p{L}\p{N}\p{P}\p{S}\p{Zs}]$/u;
const SPACE_SEPARATOR = /^\p{Zs}$/u;
const MARK = /^\p{M}$/u;
const LETTER = /^\p{L}$/u;
const KEYCAP_BASE = /^[0-9#*]$/;
const MODIFIER_BASE = /^\p{Emoji_Modifier_Base}$/u;
const PICTOGRAPHIC = /^\p{Extended_Pictographic}$/u;
// Litere (Lo) sau simboluri care se afișează goale: Hangul fillers (115F, 1160, 3164, FFA0), braille blank (2800),
// CGJ (034F, e în blocul 0300–036F dar nu are voie) și U+1D159 (null notehead, So, ar trece categoria S).
const REJECTED_POINTS = new Set([0x115f, 0x1160, 0x3164, 0xffa0, 0x2800, 0x034f, 0x1d159]);
// Semne combinate acceptate: doar diacriticele din aceste blocuri (combining diacritical marks, extended, supplement,
// for symbols, half marks). Tot restul din `\p{M}` se respinge (selectoare de variație, Mongolian FVS, Khmer,
// U+16FE4 etc.: pot ascunde date în spatele unei litere). Limită: scrierile care folosesc alte semne combinate (thai,
// devanagari, arabă cu harakat, ebraică cu niqqud) sunt respinse; site-ul e RO/EN.
const MARK_BLOCKS = [
  [0x0300, 0x036f],
  [0x1ab0, 0x1aff],
  [0x1dc0, 0x1dff],
  [0x20d0, 0x20ff],
  [0xfe20, 0xfe2f],
];
const isMarkInBlock = (cp) => MARK_BLOCKS.some(([from, to]) => cp >= from && cp <= to);
const MAX_MARKS_IN_A_ROW = 4;
const isTextStyleSelector = (cp) => cp === FE0E || cp === FE0F;
const isSkinTone = (cp) => cp >= 0x1f3fb && cp <= 0x1f3ff;
// Emoji noi pe browsere vechi: motorul le vede ca `Cn` (nealocate) și lista de permise le-ar respinge. Se acceptă tot
// blocul U+1F000–U+1FAFF (pictograme, emoji, simboluri). Nu se folosește `\p{Cn}` în altă parte: depinde de versiunea
// Unicode. Risc rezidual acceptat: code points nealocate din bloc și U+FFFC se văd ca simboluri și nu ascund nimic.
const isEmojiBlock = (cp) => cp >= 0x1f000 && cp <= 0x1faff;
const isEmojiLike = (ch) => PICTOGRAPHIC.test(ch) || isEmojiBlock(ch.codePointAt(0));
// Limită cunoscută: drapelele Angliei, Scoției și Țării Galilor sunt secvențe de caractere tag (U+E0020–E007F, categoria
// Cf) și rămân respinse.

/**
 * Pasul 1: tip, TAB → spațiu, CRLF/CR → `\n` (doar în mesaj), invizibilele din listă se scot, orice `\p{Zs}` devine
 * U+0020, trim, apoi FE0F/FE0E dinaintea unui ton al pielii se scoate (`✌️🏽` → `✌🏽`).
 * @returns {string[] | null} code points (ca șiruri) sau `null` dacă valoarea nu e text
 */
function normalizeInput(value, allowNewline) {
  if (typeof value !== 'string') return null;
  let text = value.replaceAll('\t', ' ');
  if (allowNewline) text = text.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
  let flat = '';
  for (const ch of text) {
    if (isStripped(ch.codePointAt(0))) continue;
    flat += SPACE_SEPARATOR.test(ch) ? ' ' : ch;
  }
  const points = [...flat.trim()];
  return points.filter((ch, i) => !(isTextStyleSelector(ch.codePointAt(0)) && points[i + 1] !== undefined && isSkinTone(points[i + 1].codePointAt(0))));
}

/** ZWJ rămâne doar între emoji: înainte pictogramă, FE0F, ton al pielii sau emoji nou; după, pictogramă sau emoji nou. */
function keepJoiner(previous, next) {
  if (previous === undefined || next === undefined || !isEmojiLike(next)) return false;
  const before = previous.codePointAt(0);
  return isEmojiLike(previous) || before === FE0F || isSkinTone(before);
}

/** Semn combinat: doar în blocurile de diacritice, după literă sau după alt semn acceptat, cel mult 4 la rând. */
function isAllowedMark(cp, previous, marks) {
  if (!isMarkInBlock(cp) || cp === KEYCAP || marks >= MAX_MARKS_IN_A_ROW || previous === undefined) return false;
  return LETTER.test(previous) || marks > 0;
}

/** Keycap U+20E3: doar după `[0-9#*]` sau după `[0-9#*]` + FE0F. */
function isAllowedKeycap(previous, beforePrevious) {
  if (previous === undefined) return false;
  if (KEYCAP_BASE.test(previous)) return true;
  return isTextStyleSelector(previous.codePointAt(0)) && beforePrevious !== undefined && KEYCAP_BASE.test(beforePrevious);
}

/** FE0E/FE0F: după `[0-9#*]` doar înaintea keycap-ului; altfel doar după o pictogramă sau un emoji din bloc. */
function isAllowedSelector(previous, next) {
  if (previous === undefined) return false;
  if (KEYCAP_BASE.test(previous)) return next !== undefined && next.codePointAt(0) === KEYCAP;
  return isEmojiLike(previous);
}

/** Un caracter, cu contextul lui: `kept` e ce s-a păstrat până acum, `marks` câte semne combinate sunt la rând. */
function isAllowed(ch, next, kept, marks, allowNewline) {
  const cp = ch.codePointAt(0);
  const previous = kept.at(-1);
  if (ch === '\n') return allowNewline;
  if (REJECTED_POINTS.has(cp)) return false;
  if (cp === KEYCAP) return isAllowedKeycap(previous, kept.at(-2));
  if (isTextStyleSelector(cp)) return isAllowedSelector(previous, next);
  if (isSkinTone(cp)) return previous !== undefined && (MODIFIER_BASE.test(previous) || isEmojiBlock(previous.codePointAt(0)));
  if (MARK.test(ch)) return isAllowedMark(cp, previous, marks);
  return isEmojiBlock(cp) || ALLOWED.test(ch);
}

/**
 * Regula de text, aceeași pe server și la client: TAB devine spațiu, orice spațiu Unicode devine U+0020, invizibilele
 * din listă se scot (și ZWJ în afara emoji-urilor), apoi trece doar ce e în lista de permise. Cu `allowNewline` (doar
 * mesajul), `\r\n` și `\r` devin `\n`, iar `\n` e permis.
 * @param {unknown} value
 * @param {{ allowNewline?: boolean }} [options]
 * @returns {{ ok: true, text: string } | { ok: false }} `text` e tăiat la capete
 */
export function cleanText(value, { allowNewline = false } = {}) {
  const points = normalizeInput(value, allowNewline);
  if (points === null) return { ok: false };
  const kept = [];
  let marks = 0;
  for (const [i, ch] of points.entries()) {
    if (ch.codePointAt(0) === ZWJ) {
      if (keepJoiner(kept.at(-1), points[i + 1])) kept.push(ch);
      marks = 0;
      continue;
    }
    if (!isAllowed(ch, points[i + 1], kept, marks, allowNewline)) return { ok: false };
    marks = MARK.test(ch) && !isTextStyleSelector(ch.codePointAt(0)) && ch.codePointAt(0) !== KEYCAP ? marks + 1 : 0;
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

/** Valoarea „Vreau să aflu data următorului workshop”: cerere fără dată. */
export const WORKSHOP_NEXT = 'urmatoarea-data';
/** Marcaj intern: `workshop` a fost trimis, dar valoarea nu e recunoscută. Valoarea primită nu se păstrează. Nu e id valid. */
export const WORKSHOP_UNRECOGNIZED = 'nerecunoscut';
/** Id de workshop: `workshop-AAAA-LL-ZZ`, cu sufix opțional de 1–12 litere mici sau cifre (`-b`, `-dimineata`). Cu cei 19 de caractere ai datei și cratima, rămân sub WORKSHOP_MAX_LENGTH (32 ≤ 40). */
const WORKSHOP_ID = /^workshop-(\d{4})-(\d{2})-(\d{2})(?:-[a-z0-9]{1,12})?$/;
export const WORKSHOP_MAX_LENGTH = 40;

/** `true` pentru o zi calendaristică reală (nu 2026-02-30). */
function isRealDay(year, month, day) {
  const probe = new Date(Date.UTC(year, month - 1, day));
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

/**
 * Workshopul ales: opțional, doar cu `interest=educatie`. Intrare din afară: tip, lungime, format și dată reală, comparație
 * exactă (fără trim, fără normalizare). Serverul nu are lista workshopurilor, deci o valoare validă NU dovedește că
 * workshopul există; e doar o etichetă în notificare.
 * @param {unknown} value
 * @returns {string | null} `urmatoarea-data`, un id valid sau `null` (valoarea se ignoră, ca `service`)
 */
export function parseWorkshop(value) {
  if (typeof value !== 'string' || value.length > WORKSHOP_MAX_LENGTH) return null;
  if (value === WORKSHOP_NEXT) return value;
  const m = WORKSHOP_ID.exec(value);
  if (!m || !isRealDay(Number(m[1]), Number(m[2]), Number(m[3]))) return null;
  return value;
}

/** Ziua `AAAA-LL-ZZ` dintr-un id de workshop valid, altfel `null`. */
export function workshopDay(id) {
  const value = parseWorkshop(id);
  return value === null || value === WORKSHOP_NEXT ? null : value.slice('workshop-'.length, 'workshop-'.length + 10);
}
