// i18n fără dependențe: un fișier JSON plat pe limbă (src/i18n/ro.json), cheie -> șir. Engleza e `planned`
// (ADR-0010): infrastructura de limbă rămâne în cod, dar nu există texte EN; `EN_ENABLED` e fals cât timp
// nicio rută EN nu e `live` în harta de rute, iar `t('en', …)` cade atunci pe româna.
//
// - `t(lang, 'secțiune.element')` se folosește DOAR în frontmatter-ul .astro (la build). Scripturile din browser
//   NU importă JSON-urile (ar duce toate limbile în fiecare pagină): primesc textele prin atribute `data-*` sau
//   printr-un <script type="application/json" id="…"> generat la build (CSP `script-src 'self'`: fără scripturi
//   inline executabile), de exemplu `form-texts` în CaptureFormScript.astro.
// - Textele cu marcaje trec prin `segments()`: `{link}…{/link}`, `{strong}…{/strong}`, `{n}` (parametri) și `\n`
//   (rând nou). Componenta randează segmentele cu <a>/<strong>/<br />, fără `set:html`.
import roJson from '../i18n/ro.json' with { type: 'json' };
import { NUME_SITE, FIRMA_STRADA, FIRMA_LOCALITATE } from './firm.js';

import { alternatesFor, isLive, keyForPath, liveRoutes, pathFor } from '../i18n/routes.ts';

export type Lang = 'ro' | 'en';
export const LANGS: readonly Lang[] = ['ro', 'en'];
export const DEFAULT_LANG: Lang = 'ro';

/** Cheile existente (din ro.json): o cheie greșită într-un `t(lang, '…')` pică la `astro check`. */
export type TextKey = keyof typeof roJson;

const RO: Readonly<Record<string, string>> = roJson;
/** Textele EN vin odată cu faza EN (fișier `src/i18n/en.json`); azi dicționarul e gol. */
const EN: Readonly<Record<string, string>> = {};

/** `PUBLIC_EN_ENABLED`: `0`, `false`, `off` sau `no` (fără diferență de majuscule, cu spații) închid engleza; altfel e deschisă. */
export function parseEnEnabled(value: unknown): boolean {
  if (typeof value !== 'string') return true;
  return !['0', 'false', 'off', 'no'].includes(value.trim().toLowerCase());
}

/**
 * Engleza e deschisă când comutatorul de build `PUBLIC_EN_ENABLED` nu o oprește ȘI cel puțin o rută EN e `live` în
 * harta de rute. Închisă: nu se generează nicio pagină `/en/**`, nu apar comutatorul de limbă, `hreflang="en"` și
 * intrările `/en/` din sitemap, iar HTML-ul românesc rămâne ca fără EN. (`import.meta.env` lipsește când modulul
 * rulează direct în Node, în teste.)
 */
export const EN_ENABLED: boolean = parseEnEnabled(import.meta.env?.PUBLIC_EN_ENABLED) && liveRoutes().some((r) => r.lang === 'en');

/**
 * Marcajele cu date de firmă din ro.json (`{{NUME_SITE}}` etc.) se completează la build din sursa unică (firm.js),
 * fără să se copieze valorile în JSON. Celelalte marcaje (titluri, descrieri, texte) rămân neatinse: vin cu conținutul
 * aprobat și le oprește garda de producție. `AN_BUILD` e anul la build, în fusul României, nu literal.
 * Fail-closed: o valoare goală lasă marcajul în text, ca garda generică `{{…}}` din producție să-l prindă.
 */
const FIRM_TOKENS: Readonly<Record<string, (now: Date) => string>> = {
  NUME_SITE: () => NUME_SITE,
  STRADA: () => FIRMA_STRADA,
  LOCALITATE: () => FIRMA_LOCALITATE,
  AN_BUILD: (now) => buildYear(now),
};

/** Anul datei în fusul Europe/Bucharest (31.12, 23:30 UTC e deja 1 ianuarie la București), nu pe ora mașinii de build. */
export function buildYear(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en', { timeZone: 'Europe/Bucharest', year: 'numeric' }).format(now);
}

/** Înlocuiește marcajele de firmă dintr-un text; orice alt `{{…}}`, ca și o valoare goală, rămâne ca atare. */
export function fillFirmTokens(
  text: string,
  now: Date = new Date(),
  tokens: Readonly<Record<string, (now: Date) => string>> = FIRM_TOKENS,
): string {
  return text.replace(/\{\{([A-Z_]+)\}\}/g, (whole, name: string) => {
    const value = tokens[name]?.(now) ?? '';
    return value.trim() === '' ? whole : value;
  });
}

/**
 * Textul unei chei din dicționarele date (RO obligatoriu, EN opțional); ambele limbi trec prin `fillFirmTokens`.
 * Separat de `t` ca să se testeze cu un EN sintetic (dicționarul EN real e gol până în faza EN).
 */
export function resolveText(
  lang: Lang,
  key: string,
  dicts: { ro: Readonly<Record<string, string>>; en: Readonly<Record<string, string>>; enEnabled: boolean },
  now: Date = new Date(),
): string {
  const raw = dicts.ro[key];
  if (raw === undefined) throw new Error(`i18n: cheia „${key}” lipsește din ro.json`);
  const ro = fillFirmTokens(raw, now);
  if (lang === 'ro') return ro;
  const en = dicts.en[key];
  if (en !== undefined && en !== '') return fillFirmTokens(en, now);
  // Un șir gol în RO (ex. prefixul monedei) e gol intenționat și în EN.
  if (ro === '') return '';
  if (dicts.enEnabled) throw new Error(`i18n: cheia „${key}” nu are valoare în en.json`);
  return ro;
}

/** Textul cheii în limba cerută. Aruncă dacă cheia lipsește în RO sau (cu EN activat) dacă EN e gol. */
export function t(lang: Lang, key: TextKey): string {
  return resolveText(lang, key, { ro: RO, en: EN, enEnabled: EN_ENABLED });
}

export type SegmentType = 'text' | 'link' | 'strong' | 'br';
export interface Segment {
  type: SegmentType;
  text: string;
}

const MARKUP = /\{(link|strong)\}([\s\S]*?)\{\/\1\}|\n/g;

/** Înlocuiește `{nume}` din `params`; marcajele `{link}`/`{strong}` rămân. Un parametru lipsă aruncă eroare. */
function fill(text: string, params: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(?!\/?(?:link|strong)\})([A-Za-z]\w*)\}/g, (_m, name: string) => {
    const value = params[name];
    if (value === undefined) throw new Error(`i18n: parametrul „{${name}}” lipsește din „${text}”`);
    return String(value);
  });
}

/** Text simplu cu parametri (ex. `alt` cu numărul pozei), fără marcaje. */
export function tf(lang: Lang, key: TextKey, params: Readonly<Record<string, string | number>>): string {
  return fill(t(lang, key), params);
}

/**
 * Desparte un text cu marcaje în segmente. `{n}` (și orice `{nume}`) se înlocuiește din `params`;
 * un parametru lipsă sau un marcaj dezechilibrat aruncă eroare.
 */
export function segments(text: string, params: Readonly<Record<string, string | number>> = {}): Segment[] {
  const filled = fill(text, params);
  const out: Segment[] = [];
  let last = 0;
  const push = (type: SegmentType, chunk: string) => {
    if (type === 'text' && chunk === '') return;
    if (type === 'text' && /\{\/?(?:link|strong)\}/.test(chunk)) {
      throw new Error(`i18n: marcaj dezechilibrat în „${text}”`);
    }
    out.push({ type, text: chunk });
  };
  for (const m of filled.matchAll(MARKUP)) {
    push('text', filled.slice(last, m.index));
    if (m[1] === undefined) push('br', '');
    else push(m[1] === 'link' ? 'link' : 'strong', m[2] ?? '');
    last = (m.index ?? 0) + m[0].length;
  }
  push('text', filled.slice(last));
  return out;
}

/** Textul unei chei, spart în segmente (vezi `segments`). */
export function tSegments(lang: Lang, key: TextKey, params: Readonly<Record<string, string | number>> = {}): Segment[] {
  return segments(t(lang, key), params);
}

/** Pagina principală în limba dată. */
export const homePath = (lang: Lang): string => (lang === 'en' ? '/en/' : '/');

export type LegalPage = 'privacy' | 'cookies';

/**
 * Linkul către o pagină legală, pentru limba paginii; `romanian: true` = pagina e în română (EN fără versiune
 * `live` în `src/i18n/routes.ts`). Cu slash final (forma canonică), ca linkul să nu treacă prin 308.
 */
export function legalLink(lang: Lang, page: LegalPage): { href: string; romanian: boolean } {
  if (lang === 'en' && isLive(page, 'en')) return { href: pathFor(page, 'en'), romanian: false };
  return { href: pathFor(page, 'ro'), romanian: lang === 'en' };
}

/**
 * URL-ul echivalent în cealaltă limbă, pentru comutator și hreflang; `null` dacă pagina nu are echivalent
 * `live` în hartă (sau engleza e închisă). Pagina 404 nu are alternată (nu e indexată).
 */
export function alternateUrl(lang: Lang, pathname: string): string | null {
  if (!EN_ENABLED) return null;
  const match = keyForPath(pathname);
  if (match === null || match.lang !== lang || match.key === '404') return null;
  // Rutele dinamice: slug-urile sunt traduse, deci perechea se rezolvă din conținut (Etapa 1), nu din hartă.
  if (match.slug !== undefined) return null;
  if (!isLive(match.key, lang)) return null;
  return alternatesFor(match.key)[lang === 'ro' ? 'en' : 'ro'] ?? null;
}
