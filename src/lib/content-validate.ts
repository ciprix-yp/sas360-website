// Validări pure peste lista intrărilor de conținut (fără runtime Astro). Mesajele de eroare sunt în română.
//
// `key` = numele fișierului fără `.ro.md` / `.en.md`; `lang` = sufixul din numele fișierului. Nici una nu vine din frontmatter.
import { ROUTES, ROUTE_LANGS, liveRoutes, type RouteEntry, type RouteLang } from '../i18n/routes.ts';
import { SLUG_PATTERN } from './content-schemas.ts';

export type ContentLang = RouteLang;

/**
 * Cheia din numele fișierului: kebab-case sau camelCase (cheile din harta de rute, ca `socialImpact`, se scriu așa; fișierul
 * paginii poartă cheia rutei, altfel garda de conținut n-ar găsi `pages/<cheie>.ro.md`). Nu începe cu literă mare.
 */
const KEY_PATTERN = /^[a-z0-9][a-z0-9]*(?:(?:-[a-z0-9]+)|(?:[A-Z][a-z0-9]*))*$/;

const FILE_RE = /(?:^|\/)([^/]+)\.(ro|en)\.md$/;

/** Limba din numele fișierului (`*.ro.md` / `*.en.md`); aruncă la orice alt nume. */
export function langFromFilePath(filePath: string): ContentLang {
  const m = FILE_RE.exec(filePath);
  if (!m) throw new Error(`Nume de fișier de conținut invalid: „${filePath}” (se cere <cheie>.ro.md sau <cheie>.en.md)`);
  return m[2] as ContentLang;
}

/** Cheia stabilă: numele fișierului fără sufixul de limbă; aruncă la nume invalid sau la cheie care nu e kebab-case. */
export function keyFromFilePath(filePath: string): string {
  const m = FILE_RE.exec(filePath);
  if (!m) throw new Error(`Nume de fișier de conținut invalid: „${filePath}” (se cere <cheie>.ro.md sau <cheie>.en.md)`);
  if (!KEY_PATTERN.test(m[1])) {
    throw new Error(`Cheie invalidă în numele fișierului „${filePath}”: „${m[1]}” (kebab-case sau camelCase ca cheile din harta de rute, fără majusculă la început, fără puncte)`);
  }
  return m[1];
}

export interface ContentEntryInfo {
  readonly collection: string;
  readonly key: string;
  readonly lang: ContentLang;
  readonly slug: string;
  /** Doar `services`: grupa și ordinea trebuie să fie unice pe limbă (hub-ul le leagă de secțiuni și le sortează). */
  readonly grupa?: string | undefined;
  readonly ordine?: number | undefined;
  /**
   * Câmpuri care trebuie să fie identice în RO și EN pentru aceeași cheie (ex. tipul, data, fișierele foto).
   * Se compară doar când ambele variante o au; altfel colecția nu are astfel de câmpuri.
   */
  readonly parity?: Readonly<Record<string, string>>;
}

/** Colecțiile ale căror chei pot coincide cu o cheie din harta de rute; slug-ul lor trebuie să fie cel din hartă. */
const ROUTED_COLLECTIONS: ReadonlySet<string> = new Set(['pages']);

/**
 * Limbile în care fiecare cheie trebuie să existe: cele cu cel puțin o rută `live` (azi doar RO, ADR-0010;
 * când o rută EN devine `live`, fiecare cheie cere și varianta EN).
 */
export const REQUIRED_LANGS: readonly ContentLang[] = ROUTE_LANGS.filter((lang) => liveRoutes().some((r) => r.lang === lang));

const file = (e: ContentEntryInfo): string => `${e.collection}/${e.key}.${e.lang}.md`;

/** Ultimul segment al rutei (`/exemplu/` -> `exemplu`); `undefined` la rădăcină (`/`, `/en/`). */
function lastSegment(path: string): string | undefined {
  const segs = path.split('/').filter(Boolean);
  const last = segs[segs.length - 1];
  return last === 'en' && segs.length === 1 ? undefined : last;
}

/** Limbile cu cel puțin o rută `live` în harta dată. */
function liveLangsOf(routes: Readonly<Record<string, RouteEntry>>): ContentLang[] {
  return ROUTE_LANGS.filter((lang) => Object.values(routes).some((r) => r[lang].status === 'live'));
}

/**
 * Întoarce lista erorilor (goală = valid). `requiredLangs`: limbile în care fiecare cheie trebuie să existe; implicit,
 * limbile cu cel puțin o rută `live` în `routes` (deci pe o hartă sintetică, nu pe cea reală).
 */
export function validateContent(
  entries: readonly ContentEntryInfo[],
  requiredLangs?: readonly ContentLang[],
  routes: Readonly<Record<string, RouteEntry>> = ROUTES,
): string[] {
  const required = requiredLangs ?? liveLangsOf(routes);
  const errors: string[] = [];
  const seen = new Map<string, ContentEntryInfo>();
  const slugs = new Map<string, ContentEntryInfo>();
  const unique = new Map<string, ContentEntryInfo>();

  for (const e of entries) {
    // (b) duplicate cheie+limbă
    const id = `${e.collection}\0${e.key}\0${e.lang}`;
    if (seen.has(id)) errors.push(`${file(e)}: cheie duplicată (același key și aceeași limbă în colecția „${e.collection}”).`);
    else seen.set(id, e);

    // (b) slug duplicat per colecție și limbă
    const sid = `${e.collection}\0${e.lang}\0${e.slug}`;
    const other = slugs.get(sid);
    if (other && other.key !== e.key) {
      errors.push(`${file(e)}: slug „${e.slug}” duplicat, folosit și de ${file(other)}.`);
    } else if (!other) slugs.set(sid, e);

    // (b) `grupa` și `ordine` unice per limbă în `services`
    if (e.collection === 'services') {
      for (const [field, value] of [['grupa', e.grupa], ['ordine', e.ordine]] as const) {
        if (value === undefined) continue;
        const uid = `${e.lang}\0${field}\0${String(value)}`;
        const used = unique.get(uid);
        if (used) errors.push(`${file(e)}: ${field} „${String(value)}” duplicat, folosit și de ${file(used)}.`);
        else unique.set(uid, e);
      }
    }

    if (!SLUG_PATTERN.test(e.slug)) {
      errors.push(`${file(e)}: slug „${e.slug}” invalid (kebab-case, litere mici, fără diacritice).`);
    }

    // (c) slug-ul din harta de rute, la intrările care corespund unei chei de rută
    if (ROUTED_COLLECTIONS.has(e.collection)) {
      if (!Object.hasOwn(routes, e.key)) {
        // Fail-closed: o cheie din afara hărții ar ocoli garda de conținut (care se uită la starea rutei).
        errors.push(`${file(e)}: cheia „${e.key}” nu e o cheie din harta de rute (src/i18n/routes.ts); fiecare pagină din „${e.collection}” corespunde unei rute.`);
      } else if (!routes[e.key][e.lang].path.includes('{slug}')) {
        const { path } = routes[e.key][e.lang];
        const expected = lastSegment(path);
        if (expected !== undefined && e.slug !== expected) {
          errors.push(`${file(e)}: slug „${e.slug}” diferă de cel din harta de rute („${expected}”, ${path}).`);
        }
      }
    }
  }

  // (a) fiecare cheie în ambele limbi, în aceeași colecție
  const langs = new Map<string, Set<ContentLang>>();
  const byLang = new Map<string, Partial<Record<ContentLang, ContentEntryInfo>>>();
  for (const e of entries) {
    const k = `${e.collection}\0${e.key}`;
    langs.set(k, (langs.get(k) ?? new Set()).add(e.lang));
    byLang.set(k, { ...byLang.get(k), [e.lang]: e });
  }
  // (d) câmpurile care trebuie să coincidă între limbi (ex. tipul, data, fișierele foto), când ambele variante există
  for (const pair of byLang.values()) {
    const { ro, en } = pair;
    if (!ro?.parity || !en?.parity) continue;
    for (const field of new Set([...Object.keys(ro.parity), ...Object.keys(en.parity)])) {
      const [a, b] = [ro.parity[field], en.parity[field]];
      if (a !== b) {
        errors.push(`${file(en)}: câmpul „${field}” diferă între RO („${a ?? 'lipsește'}”) și EN („${b ?? 'lipsește'}”) la cheia „${en.key}” din colecția „${en.collection}”; trebuie să fie identic în ambele limbi.`);
      }
    }
  }
  for (const [k, set] of langs) {
    const [collection, key] = k.split('\0');
    for (const lang of required) {
      if (!set.has(lang)) {
        const missing = `${collection}/${key}.${lang}.md`;
        errors.push(`${missing}: lipsește varianta ${lang.toUpperCase()} a cheii „${key}” din colecția „${collection}” (există doar ${[...set].join(', ').toUpperCase()}).`);
      }
    }
  }
  return errors;
}

/** Aruncă o eroare cu toate problemele găsite, dacă există. */
export function assertValidContent(entries: readonly ContentEntryInfo[], requiredLangs: readonly ContentLang[] = REQUIRED_LANGS): void {
  const errors = validateContent(entries, requiredLangs);
  if (errors.length > 0) throw new Error(`Conținut invalid:\n- ${errors.join('\n- ')}`);
}
