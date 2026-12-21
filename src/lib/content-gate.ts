// Garda de conținut pe țintă (D9): ce se întâmplă cu intrările `stare: de-validat` în producție.
// Modul pur, fără Astro și fără citit din mediu: ținta (`resolveTarget`, src/lib/site-stage.js) vine ca argument.
// Doar pe `production` garda blochează sau filtrează; pe `preview` și `local` ciornele se văd și nu opresc nimic.
//
// Reguli în producție:
// 1. O intrare `pages` a cărei cheie e o rută `live` (în limba fișierului) cu `stare: de-validat` oprește build-ul.
//    Fiecare rută `live` (pe limbă) care nu aparține unei colecții de ciorne cere fișierul `pages/<cheie>.<lang>.md`;
//    lipsa lui oprește build-ul (poarta de aprobare a textelor paginii: stare: aprobat + aprobatLa după confirmarea
//    scrisă a clientului).
// 2. Intrările `de-validat` din `services` și `projects` sunt ciorne: nu se generează și nu se listează
//    (`publishableEntries`). Dacă ruta colecției (`services`/`service`, `projects`/`project`) e `live` într-o limbă și
//    colecția nu are nicio intrare `aprobat` în acea limbă, build-ul se oprește.
//
// Se aplică în două locuri: `scripts/check-content.mjs` (rulat de `pnpm build` înaintea lui `astro build`, deci
// build-ul pică înainte să se genereze ceva) și `getContent` din `content.ts` (filtrarea listelor din pagini).
import { ROUTES, type RouteEntry, type RouteLang } from '../i18n/routes.ts';
import type { CollectionName } from './content-schemas.ts';
import type { SiteTarget } from './site-stage.js';

export interface GateEntry {
  readonly collection: string;
  readonly key: string;
  readonly lang: RouteLang;
  /** `undefined` dacă frontmatter-ul nu o are (schema o cere oricum): se tratează ca `de-validat`. */
  readonly stare: string | undefined;
}

type RouteMap = Readonly<Record<string, RouteEntry>>;

/** Colecțiile cu ciorne: cheile de rută pe care le deservesc (`list` = hub-ul colecției, `detail` = pagina unei intrări). */
export const DRAFT_COLLECTIONS = {
  services: { list: 'services', detail: 'service' },
  projects: { list: 'projects', detail: 'project' },
} as const satisfies Partial<Record<CollectionName, { readonly list: string; readonly detail: string }>>;

const isApproved = (e: GateEntry): boolean => e.stare === 'aprobat';
const file = (e: GateEntry): string => `${e.collection}/${e.key}.${e.lang}.md`;

const isLiveIn = (routes: RouteMap, key: string, lang: RouteLang): boolean =>
  Object.hasOwn(routes, key) && routes[key][lang].status === 'live';

/**
 * Colecțiile filtrate ca ciornele, dar fără cerința „cel puțin o intrare aprobată”: o listă poate fi legitim goală
 * (calendarul workshopurilor fără evenimente viitoare arată un mesaj, nu pică build-ul).
 */
export const FILTERED_COLLECTIONS: readonly string[] = ['workshops', 'implicare'];

/**
 * Colecțiile care alimentează o singură pagină (cheia rutei ei): ciornele lor nu se listează în producție, iar pagina
 * aprobată fără nicio intrare aprobată ar apărea goală, deci build-ul se oprește (spre deosebire de `workshops`, unde
 * lista goală e o stare normală).
 */
export const PAGE_COLLECTIONS = { implicare: 'socialImpact' } as const satisfies Partial<Record<CollectionName, string>>;

/** Intrarea poate fi generată/listată pe țintă? În producție, ciornele din `services`, `projects` și `workshops` nu. */
export function isPublishable(entry: GateEntry, target: SiteTarget): boolean {
  if (target !== 'production') return true;
  return !(Object.hasOwn(DRAFT_COLLECTIONS, entry.collection) || FILTERED_COLLECTIONS.includes(entry.collection)) || isApproved(entry);
}

/**
 * Selecția pe care o face `getContent` (testată direct, fiindcă `content.ts` depinde de `astro:content`): întâi garda
 * pe TOATE intrările (aruncă în producție la probleme), apoi intrările colecției și limbii cerute care se pot publica.
 */
export function selectContent<T extends GateEntry>(
  entries: readonly T[],
  collection: string,
  lang: RouteLang,
  target: SiteTarget,
  routes: RouteMap = ROUTES,
): T[] {
  assertGate(entries, target, routes);
  return entries.filter((e) => e.collection === collection && e.lang === lang && isPublishable(e, target));
}

/** Erorile care opresc build-ul pe țintă (listă goală = trece). Pe `preview` și `local` nu blochează niciodată. */
export function gateProblems(entries: readonly GateEntry[], target: SiteTarget, routes: RouteMap = ROUTES): string[] {
  if (target !== 'production') return [];
  const problems: string[] = [];

  for (const e of entries) {
    // O cheie `pages` din afara hărții nu se raportează aici: `validateContent` (rulat pe toate țintele) o respinge deja,
    // ca să nu apară două mesaje pentru aceeași problemă. `isLiveIn` tratează cheia necunoscută ca neexistentă.
    if (e.collection === 'pages' && isLiveIn(routes, e.key, e.lang) && !isApproved(e)) {
      problems.push(
        `${file(e)}: ruta „${e.key}” (${routes[e.key][e.lang].path}) e live, dar pagina are stare „${e.stare ?? 'lipsă'}”; ` +
          'aprobă conținutul (stare: aprobat și aprobatLa) sau treci ruta pe planned.',
      );
    }
  }

  // 1b. Fiecare rută `live` are fișierul ei în `pages`: fără el textul paginii n-ar trece prin nicio aprobare (o rută
  // nouă `live` fără fișier ar ajunge în producție neaprobată). Fac excepție doar rutele de detaliu (`service`,
  // `project`): pagina lor vine dintr-o intrare a colecției. Listele (hub-urile) cer fișierul lor, ca orice pagină.
  const detailRouteKeys = new Set<string>(Object.values(DRAFT_COLLECTIONS).map(({ detail }) => detail));
  for (const [key, entry] of Object.entries(routes)) {
    for (const lang of ['ro', 'en'] as const) {
      if (entry[lang].status !== 'live' || detailRouteKeys.has(key)) continue;
      if (!entries.some((e) => e.collection === 'pages' && e.key === key && e.lang === lang)) {
        problems.push(
          `pages/${key}.${lang}.md lipsește: ruta „${key}” (${entry[lang].path}) e live, dar nu are fișier de conținut; ` +
            'creează-l cu stare: de-validat și aprobă-l (stare: aprobat și aprobatLa) după confirmarea scrisă a clientului.',
        );
      }
    }
  }

  for (const [collection, { list, detail }] of Object.entries(DRAFT_COLLECTIONS)) {
    for (const lang of ['ro', 'en'] as const) {
      const live = [list, detail].filter((key) => isLiveIn(routes, key, lang));
      if (live.length === 0) continue;
      const approved = entries.some((e) => e.collection === collection && e.lang === lang && isApproved(e));
      if (!approved) {
        problems.push(
          `colecția „${collection}” (${lang.toUpperCase()}): ruta ${live.map((k) => `„${k}”`).join(', ')} e live, dar nu există nicio intrare aprobată; ` +
            'build-ul de producție s-ar publica fără conținut (ciornele nu se generează).',
        );
      }
    }
  }
  for (const [collection, pageKey] of Object.entries(PAGE_COLLECTIONS)) {
    for (const lang of ['ro', 'en'] as const) {
      if (!isLiveIn(routes, pageKey, lang)) continue;
      if (!entries.some((e) => e.collection === collection && e.lang === lang && isApproved(e))) {
        problems.push(
          `colecția „${collection}” (${lang.toUpperCase()}): pagina „${pageKey}” e live, dar nu există nicio intrare aprobată; ` +
            'pagina s-ar publica fără proiecte (ciornele nu se listează în producție).',
        );
      }
    }
  }
  return problems;
}

/** Aruncă o eroare cu toate problemele găsite, dacă există. */
export function assertGate(entries: readonly GateEntry[], target: SiteTarget, routes: RouteMap = ROUTES): void {
  const problems = gateProblems(entries, target, routes);
  if (problems.length > 0) throw new Error(`Garda de conținut (producție):\n- ${problems.join('\n- ')}`);
}
