// Meniul principal, generat din harta de rute (D9): doar rutele `live` apar, în ordinea de mai jos.
// Modul pur, fără `astro:*`: funcțiile primesc harta ca argument, ca să se testeze pe hărți sintetice.
// Butonul „Contact” nu face parte din listă: are propria țintă (`contactHref`).
import { ROUTES, type RouteEntry, type RouteLang } from './routes.ts';

/** Ordinea elementelor din meniu (etichetele: `nav.menu.<cheie>` în ro.json). */
export const MENU_KEYS = ['about', 'services', 'technologies', 'projects', 'education', 'socialImpact'] as const;
export type MenuKey = (typeof MENU_KEYS)[number];

export interface MenuItem {
  readonly key: MenuKey;
  readonly path: string;
}

type RouteMap = Readonly<Record<string, RouteEntry>>;

/** Elementele de meniu `live` în limba cerută, în ordinea `MENU_KEYS`; o cheie lipsă din hartă sau `planned` nu apare. */
export function menuItems(routes: RouteMap = ROUTES, lang: RouteLang = 'ro'): MenuItem[] {
  const out: MenuItem[] = [];
  for (const key of MENU_KEYS) {
    const variant = Object.hasOwn(routes, key) ? routes[key][lang] : undefined;
    if (variant?.status === 'live') out.push({ key, path: variant.path });
  }
  return out;
}

/** Ținta butonului Contact: pagina `contact` dacă e `live`, altfel `fallback` (ancora formularului de pe prima pagină). */
export function contactHref(fallback: string, routes: RouteMap = ROUTES, lang: RouteLang = 'ro'): string {
  const variant = Object.hasOwn(routes, 'contact') ? routes.contact[lang] : undefined;
  return variant?.status === 'live' ? variant.path : fallback;
}
