// Harta unică de rute: cheie -> adresa RO, adresa EN și starea fiecărei variante.
//
// Harta urmează decizia D9 (ADR-0012): adresele descriu activitatea, nu numele de brand; rutele `planned` nu apar
// nicăieri (nici pagină, nici sitemap, nici meniu, nici linkuri spre ele).
//
// O adresă devine „înghețată” abia după publicare, prin registrul `src/i18n/published-urls.json` (vezi
// `src/lib/published-urls.js`): de atunci orice schimbare cere redirect 301 și aprobare explicită. Până atunci harta se
// schimbă doar prin decizie. `tests/routes.test.mjs` păstrează un snapshot al întregului tabel și pică la orice diferență.
//
// - `live`: pagina există și își generează ruta, intră în sitemap și în hreflang.
// - `planned`: adresa e rezervată, dar nu se generează nicio rută și nu apare în sitemap.
// - Rutele dinamice au un placeholder `{slug}` (vezi `pathFor`, `keyForPath`).
//
// Fără importuri și fără `astro:*`: fișierul e importat și din `astro.config.mjs` (Node simplu, la încărcarea
// configului). `RouteLang` are aceeași valoare ca `Lang` din `lib/i18n.ts` (structural compatibile),
// ca modulul să rămână fără dependențe circulare.

export type RouteLang = 'ro' | 'en';
export type RouteStatus = 'live' | 'planned';

export interface RouteVariant {
  /** Adresa cu slash final (excepție: 404); `{slug}` marchează segmentul dinamic. */
  readonly path: string;
  readonly status: RouteStatus;
}

export interface RouteEntry {
  readonly ro: RouteVariant;
  readonly en: RouteVariant;
}

const live = (path: string): RouteVariant => ({ path, status: 'live' });
const planned = (path: string): RouteVariant => ({ path, status: 'planned' });

// Rutele D9 sunt `planned` până apar paginile (se trece pe `live` odată cu pagina). Engleza e `planned` peste
// tot (ADR-0010): adresele EN sunt rezervate, dar nicio pagină /en/ nu se generează.
export const ROUTES = {
  home: { ro: live('/'), en: planned('/en/') },
  privacy: { ro: live('/legal/confidentialitate/'), en: planned('/en/legal/privacy/') },
  cookies: { ro: live('/legal/cookies/'), en: planned('/en/legal/cookies/') },
  '404': { ro: live('/404'), en: planned('/en/404') },
  about: { ro: planned('/despre/'), en: planned('/en/about/') },
  services: { ro: planned('/servicii/'), en: planned('/en/services/') },
  service: { ro: planned('/servicii/{slug}/'), en: planned('/en/services/{slug}/') },
  technologies: { ro: planned('/tehnologii/'), en: planned('/en/technologies/') },
  projects: { ro: planned('/proiecte/'), en: planned('/en/projects/') },
  project: { ro: planned('/proiecte/{slug}/'), en: planned('/en/projects/{slug}/') },
  socialImpact: { ro: planned('/impact-social/'), en: planned('/en/social-impact/') },
  education: { ro: planned('/educatie/'), en: planned('/en/education/') },
  contact: { ro: planned('/contact/'), en: planned('/en/contact/') },
  funding: { ro: planned('/finantare/'), en: planned('/en/funding/') },
} as const satisfies Record<string, RouteEntry>;

export type RouteKey = keyof typeof ROUTES;
export const ROUTE_KEYS = Object.keys(ROUTES) as RouteKey[];
export const ROUTE_LANGS: readonly RouteLang[] = ['ro', 'en'];

export interface RouteParams {
  readonly slug?: string;
}

/** Alternatele hreflang: doar variantele `live`; `x-default` arată spre RO (sau spre EN dacă RO nu e live). */
export interface Alternates {
  ro?: string;
  en?: string;
  'x-default'?: string;
}

const PLACEHOLDER = '{slug}';
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Calea fără slash final (cu excepția rădăcinii), ca `/en` și `/en/` să fie aceeași pagină. */
const trimSlash = (p: string): string => (p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p);

const isDynamic = (path: string): boolean => path.includes(PLACEHOLDER);

/**
 * `pathFor` pe o hartă dată (exportată pentru teste cu hărți sintetice). Un slug care ar da adresa unei rute
 * statice din aceeași hartă și limbă e respins (ambiguu); lista adreselor statice se deduce din hartă.
 */
export function pathForIn(routes: Readonly<Record<string, RouteEntry>>, key: string, lang: RouteLang, params: RouteParams = {}): string {
  const { path } = routes[key][lang];
  if (!isDynamic(path)) return path;
  const { slug } = params;
  if (slug === undefined || !SLUG_RE.test(slug)) {
    throw new Error(`Ruta "${key}" cere un slug valid (litere mici, cifre, cratimă); primit: ${String(slug)}`);
  }
  const out = path.replace(PLACEHOLDER, slug);
  const collides = Object.values(routes).some((entry) => !isDynamic(entry[lang].path) && trimSlash(entry[lang].path) === trimSlash(out));
  if (collides) throw new Error(`Slug-ul „${slug}” din ruta "${key}" coliziona cu o rută statică (${out})`);
  return out;
}

/** Adresa unei rute; la rutele dinamice cere `params.slug` (litere mici, cifre, cratimă). */
export function pathFor(key: RouteKey, lang: RouteLang, params: RouteParams = {}): string {
  return pathForIn(ROUTES, key, lang, params);
}

export const isDynamicRoute = (key: RouteKey): boolean => isDynamic(ROUTES[key].ro.path);

/** `true` dacă varianta există azi (generează rută, intră în sitemap). */
export const isLive = (key: RouteKey, lang: RouteLang): boolean => ROUTES[key][lang].status === 'live';

export interface LiveRoute {
  readonly key: RouteKey;
  readonly lang: RouteLang;
  /** Adresa, cu `{slug}` neînlocuit la rutele dinamice. */
  readonly path: string;
}

/** Toate variantele `live`, pentru generarea rutelor și a sitemap-ului. */
export function liveRoutes(): LiveRoute[] {
  const out: LiveRoute[] = [];
  for (const key of ROUTE_KEYS) {
    for (const lang of ROUTE_LANGS) {
      if (isLive(key, lang)) out.push({ key, lang, path: ROUTES[key][lang].path });
    }
  }
  return out;
}

/** Perechile hreflang ale unei chei, doar între variantele `live`. */
export function alternatesFor(key: RouteKey, params: RouteParams = {}): Alternates {
  const out: Alternates = {};
  if (isLive(key, 'ro')) out.ro = pathFor(key, 'ro', params);
  if (isLive(key, 'en')) out.en = pathFor(key, 'en', params);
  const def = out.ro ?? out.en;
  if (def !== undefined) out['x-default'] = def;
  return out;
}

export interface MatchedRoute {
  readonly key: RouteKey;
  readonly lang: RouteLang;
  /** Doar la rutele dinamice. */
  readonly slug?: string;
}

/**
 * Inversa lui `pathFor`: cheia, limba și (la rute dinamice) slug-ul unei adrese; `null` dacă nu o recunoaște.
 * Tolerantă la slash final lipsă sau în plus. Nu ține cont de stare (recunoaște și rutele `planned`).
 * Prioritate: două treceri, întâi rutele statice (potrivire exactă), apoi cele dinamice; o rută statică
 * câștigă întotdeauna în fața uneia dinamice cu același prefix.
 */
export function keyForPath(path: string): MatchedRoute | null {
  const target = trimSlash(path);
  for (const key of ROUTE_KEYS) {
    for (const lang of ROUTE_LANGS) {
      if (!isDynamic(ROUTES[key][lang].path) && trimSlash(ROUTES[key][lang].path) === target) return { key, lang };
    }
  }
  for (const key of ROUTE_KEYS) {
    for (const lang of ROUTE_LANGS) {
      const pattern = trimSlash(ROUTES[key][lang].path);
      if (!isDynamic(pattern)) continue;
      const [prefix] = pattern.split(PLACEHOLDER);
      if (!target.startsWith(prefix)) continue;
      const slug = target.slice(prefix.length);
      if (SLUG_RE.test(slug)) return { key, lang, slug };
    }
  }
  return null;
}
