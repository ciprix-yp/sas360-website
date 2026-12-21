// Calendarul workshopurilor: logică pură (fără Astro, fără DOM), testată la limite.
//
// Site-ul e static, deci un workshop trece în trecut fără build nou. Decizia de grupare se ia la build și se corectează în
// browser (src/pages/workshopuri.astro), în ambele locuri cu aceeași funcție și cu ziua din Europe/Bucharest (nu din fusul
// vizitatorului și nu din UTC: între miezul nopții la București și miezul nopții UTC ziua diferă).
// Granularitatea e ziua: un workshop din ziua de azi rămâne „ce urmează” până la sfârșitul zilei, chiar dacă ora lui a trecut
// (ora e opțională și nu o folosim ca să nu mutăm un eveniment în trecut dintr-o oră greșită).

export const TIME_ZONE = 'Europe/Bucharest';

export interface WorkshopLike {
  /** `AAAA-LL-ZZ`. */
  readonly data: string;
}

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Ziua calendaristică (`AAAA-LL-ZZ`) a momentului dat, în Europe/Bucharest (ține cont de ora de vară). */
export function bucharestDay(now: Date): string {
  if (Number.isNaN(now.getTime())) throw new RangeError('bucharestDay: dată invalidă');
  const parts = Object.fromEntries(dayFormat.formatToParts(now).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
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

/** Împarte workshopurile în „ce urmează” (crescător după dată) și „au avut loc” (descrescător); ordinea relativă la dată egală rămâne cea de intrare. */
export function groupWorkshops<T extends WorkshopLike>(items: readonly T[], today: string): Grouped<T> {
  const upcoming = items.filter((w) => isUpcoming(w.data, today)).sort((a, b) => a.data.localeCompare(b.data));
  const past = items.filter((w) => !isUpcoming(w.data, today)).sort((a, b) => b.data.localeCompare(a.data));
  return { upcoming, past };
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
  readonly description: string;
  readonly loc: string;
  readonly localitate?: string | undefined;
}

/** Workshopul poate primi `Event` JSON-LD? Doar viitor (azi inclusiv) și cu toate câmpurile cerute nevide. */
export function eventEligible(w: EventSource, today: string): boolean {
  return isUpcoming(w.data, today) && [w.title, w.description, w.loc, w.localitate].every((v) => typeof v === 'string' && v.trim() !== '');
}
