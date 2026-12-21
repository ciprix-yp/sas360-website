// Calendarul workshopurilor: logică pură (fără Astro, fără DOM), testată la limite.
//
// Site-ul e static, deci un workshop trece în trecut fără build nou. Decizia de grupare se ia la build și se corectează în
// browser (src/pages/workshopuri.astro), în ambele locuri cu aceeași funcție și cu ziua din Europe/Bucharest (nu din fusul
// vizitatorului și nu din UTC: între miezul nopții la București și miezul nopții UTC ziua diferă).
// Granularitatea e ziua: un workshop din ziua de azi rămâne „ce urmează” până la sfârșitul zilei, chiar dacă ora lui a trecut
// (ora e opțională și nu o folosim ca să nu mutăm un eveniment în trecut dintr-o oră greșită).

export const TIME_ZONE = 'Europe/Bucharest';

import { WORKSHOP_NEXT } from './lead-contract.js';

export interface WorkshopLike {
  /** `AAAA-LL-ZZ`. */
  readonly data: string;
  /** `HH:MM`, opțional: departajează workshopurile din aceeași zi. */
  readonly oraStart?: string | undefined;
  /** Id-ul intrării: ultimul criteriu de ordine. */
  readonly id?: string | undefined;
}

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

// Formatorii se creează la prima folosire, nu la import: un browser fără fusuri IANA ar arunca RangeError și ar strica scriptul
// oricărei pagini care importă modulul (ex. /contact/); apelanții din browser prind eroarea și rămân pe starea de la build.
let dayFormat: Intl.DateTimeFormat | undefined;
let wallFormat: Intl.DateTimeFormat | undefined;

/** Ziua calendaristică (`AAAA-LL-ZZ`) a momentului dat, în Europe/Bucharest (ține cont de ora de vară). */
export function bucharestDay(now: Date): string {
  if (Number.isNaN(now.getTime())) throw new RangeError('bucharestDay: dată invalidă');
  dayFormat ??= new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
  const parts = Object.fromEntries(dayFormat.formatToParts(now).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Ca `bucharestDay`, dar `null` când browserul nu poate calcula ziua (fus IANA nesuportat, dată invalidă): scripturile rămân pe starea de la build. */
export function bucharestDayOrNull(now: Date): string | null {
  try {
    return bucharestDay(now);
  } catch {
    return null;
  }
}

/** `true` dacă evenimentul e azi sau mai târziu (ziua lui nu s-a încheiat). Ambele argumente: `AAAA-LL-ZZ`; compararea lexicografică e corectă pe acest format. */
export function isUpcoming(eventDay: string, today: string): boolean {
  if (!ISO_DAY.test(eventDay) || !ISO_DAY.test(today)) throw new RangeError(`isUpcoming: zi invalidă (${eventDay}, ${today})`);
  return eventDay >= today;
}

export interface Grouped<T> {
  /** Cel mai apropiat întâi. */
  readonly upcoming: T[];
  /** Cel mai recent întâi. */
  readonly past: T[];
}

const cmp = (a: string, b: string): number => Number(a > b) - Number(a < b);

/** Ordinea cronologică: data, apoi `oraStart` (fără oră înaintea celor cu oră), apoi id. Comparare lexicografică (formatele sunt fixe). */
export function compareWorkshops(a: WorkshopLike, b: WorkshopLike): number {
  return cmp(a.data, b.data) || cmp(a.oraStart ?? '', b.oraStart ?? '') || cmp(a.id ?? '', b.id ?? '');
}

/** Împarte workshopurile în „ce urmează” (cronologic, vezi `compareWorkshops`) și „au avut loc” (ordinea inversă). */
export function groupWorkshops<T extends WorkshopLike>(items: readonly T[], today: string): Grouped<T> {
  const upcoming = items.filter((w) => isUpcoming(w.data, today)).sort(compareWorkshops);
  const past = items.filter((w) => !isUpcoming(w.data, today)).sort((a, b) => compareWorkshops(b, a));
  return { upcoming, past };
}

/** Un element cu zi opțională (opțiune din formular, rând din calendar): ce a trecut de `today` iese. */
export function partitionExpired<T extends { readonly day: string | undefined }>(items: readonly T[], today: string): { keep: T[]; expired: T[] } {
  const keep: T[] = [];
  const expired: T[] = [];
  for (const item of items) (item.day !== undefined && !isUpcoming(item.day, today) ? expired : keep).push(item);
  return { keep, expired };
}

export interface RegisterCandidate extends WorkshopLike {
  /** Id-ul din formular (`workshop-AAAA-LL-ZZ[-sufix]`). */
  readonly formId: string;
  readonly inscrieri: string;
}

/** Primul workshop încă deschis (azi sau mai târziu, înscrieri `deschis`), în ordine cronologică; `undefined` dacă nu mai e niciunul. Folosită la build și în browser. */
export function firstOpenWorkshop<T extends RegisterCandidate>(items: readonly T[], today: string): T | undefined {
  return items.filter((w) => w.inscrieri === 'deschis' && isUpcoming(w.data, today)).sort(compareWorkshops)[0];
}

/** Poziția în lista „au avut loc” (cel mai recent întâi) la care intră `item`: înaintea primului element mai vechi; ordinea e cea din build (`groupWorkshops`). */
export function pastInsertIndex(existing: readonly WorkshopLike[], item: WorkshopLike): number {
  const index = existing.findIndex((c) => compareWorkshops(c, item) < 0);
  return index === -1 ? existing.length : index;
}

/** Linkul spre formular: preselectează workshopul dat; fără workshop duce la opțiunea fără dată. */
export function registerHref(formId?: string): string {
  return `?workshop=${formId ?? WORKSHOP_NEXT}#inscriere`;
}

const wallClock = (instant: number): string => {
  wallFormat ??= new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const p = Object.fromEntries(wallFormat.formatToParts(new Date(instant)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};

/** `startDate` pentru JSON-LD: `AAAA-LL-ZZ` fără oră, `AAAA-LL-ZZTHH:MM:00+02:00|+03:00` cu oră (offset-ul Europe/Bucharest la acea zi). */
export function startDateIso(day: string, start?: string): string {
  if (!ISO_DAY.test(day)) throw new RangeError(`startDateIso: zi invalidă (${day})`);
  if (start === undefined) return day;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) throw new RangeError(`startDateIso: oră invalidă (${start})`);
  const [y, mo, d] = day.split('-').map(Number) as [number, number, number];
  const [h, mi] = start.split(':').map(Number) as [number, number];
  const wall = `${day}T${start}`;
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  // Vara (+3) întâi: la ora repetată din toamnă se ia prima apariție; la ora inexistentă din primăvară rămâne iarna.
  const offset = [3, 2].find((hours) => wallClock(asUtc - hours * 3_600_000) === wall) ?? 2;
  return `${wall}:00+0${offset}:00`;
}

const MONTHS = ['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.'] as const;
const MONTHS_LONG = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'] as const;
const WEEKDAYS = ['duminică', 'luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă'] as const;

export interface DateParts {
  readonly day: string;
  readonly month: string;
  readonly monthLong: string;
  readonly year: string;
  readonly weekday: string;
  /** „11 decembrie 2026”. */
  readonly long: string;
}

/** Componentele afișate ale unei zile `AAAA-LL-ZZ` (română; zi fără zero în față). Fără ICU: rezultatul nu depinde de mediu. */
export function dateParts(iso: string): DateParts {
  const m = ISO_DAY.exec(iso);
  if (!m) throw new RangeError(`dateParts: zi invalidă (${iso})`);
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) throw new RangeError(`dateParts: zi inexistentă (${iso})`);
  return {
    day: String(day),
    month: MONTHS[month - 1],
    monthLong: MONTHS_LONG[month - 1],
    year: String(year),
    weekday: WEEKDAYS[probe.getUTCDay()],
    long: `${day} ${MONTHS_LONG[month - 1]} ${year}`,
  };
}

/** Intervalul orar afișat („11:00 – 12:00”, „11:00”) sau `null` fără oră de început. */
export function timeRange(start?: string, end?: string): string | null {
  if (start === undefined) return null;
  return end === undefined ? start : `${start} – ${end}`;
}

/** Câmpurile unui workshop care intră în `Event` JSON-LD; fiecare e cerută, altfel evenimentul nu primește JSON-LD. */
export interface EventSource extends WorkshopLike {
  readonly title: string;
  /** Textul afișat în pagină (`rezumat`): același text intră în JSON-LD. */
  readonly rezumat: string;
  readonly loc: string;
  readonly localitate?: string | undefined;
}

/** Workshopul poate primi `Event` JSON-LD? Doar viitor (azi inclusiv) și cu toate câmpurile cerute nevide. */
export function eventEligible(w: EventSource, today: string): boolean {
  return isUpcoming(w.data, today) && [w.title, w.rezumat, w.loc, w.localitate].every((v) => typeof v === 'string' && v.trim() !== '');
}
