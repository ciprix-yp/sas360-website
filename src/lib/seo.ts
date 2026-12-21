// Constructori JSON-LD (schema.org): funcții pure care întorc obiecte. Serializarea se face cu `serializeJsonLd`.
//
// - Datele firmei vin din firm.js, contactul din contact.ts, textele paginii din i18n; nimic nu e scris de mână în layout.
// - BaseLayout emite pe orice pagină `localBusiness` (cu `@id` stabil); restul nodurilor (WebSite, Service, BreadcrumbList)
//   le dau paginile prin `jsonLd`. Fără CUI, Reg. Com. sau stradă în JSON-LD (ADR-0016, ADR-0017).
import { firm, FIRMA_JUDET } from './firm.js';
import { CONTACT_EMAIL, CONTACT_TELEPHONE_INTL } from './contact.ts';
import { t, EN_ENABLED, type Lang } from './i18n.ts';
import { pathFor, type RouteKey, type RouteParams } from '../i18n/routes.ts';

export const SITE_ORIGIN = 'https://sas360.ro';
export const BUSINESS_ID = `${SITE_ORIGIN}/#business`;
const WEBSITE_ID = `${SITE_ORIGIN}/#website`;
/** Sigla pătrată (simbolul pe White), generată de docs/design/og/og-image.mjs; versionată în nume. */
export const LOGO_URL = `${SITE_ORIGIN}/img/brand/sas360-logo-512.v1.png`;

export type JsonLdValue = string | number | boolean | null | JsonLdValue[] | { [key: string]: JsonLdValue };
export type JsonLdNode = { [key: string]: JsonLdValue };

const CONTEXT = 'https://schema.org';

/** JSON pentru un <script type="application/ld+json">: `<` devine `<`, ca un text din date să nu poată închide scriptul. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

function homeUrl(lang: Lang): string {
  return lang === 'en' ? `${SITE_ORIGIN}/en/` : `${SITE_ORIGIN}/`;
}

/** Operatorul juridic (fără @context: se folosește și imbricat). */
function legalOperator(): JsonLdNode {
  return { '@type': 'Organization', name: firm('FIRMA_DENUMIRE') };
}

export interface LocalBusinessOptions {
  /** Engleza deschisă? Implicit comutatorul de build. Doar atunci limbile firmei sunt ambele. */
  enEnabled?: boolean;
}

/**
 * Afacerea (un singur obiect pe pagină), mereu cu `@id` stabil: Service și WebSite o referă prin `@id`.
 * Operatorul juridic rămâne `parentOrganization` (doar denumirea; fără CUI, Reg. Com. sau stradă).
 */
export function localBusiness(lang: Lang, { enEnabled = EN_ENABLED }: LocalBusinessOptions = {}): JsonLdNode {
  return {
    '@context': CONTEXT,
    '@type': 'LocalBusiness',
    '@id': BUSINESS_ID,
    name: t(lang, 'meta.schemaName'),
    // Descrierea de sine stătătoare a firmei (nu textul din hero, care continuă fraza de deasupra): text simplu, fără marcaje `{…}`.
    description: t(lang, 'meta.schemaDescription'),
    url: homeUrl(lang),
    // Sigla (ADR-0018): URL absolut spre un PNG pătrat 512 x 512 din public/, cum cere Google pentru `logo`.
    logo: LOGO_URL,
    // Limbile firmei, nu ale paginii: ambele când EN e deschis, doar româna când e închis.
    knowsLanguage: enEnabled ? ['ro', 'en'] : 'ro',
    telephone: CONTACT_TELEPHONE_INTL,
    email: CONTACT_EMAIL,
    address: {
      '@type': 'PostalAddress',
      addressLocality: t(lang, 'meta.schemaLocality'),
      addressRegion: FIRMA_JUDET,
      addressCountry: 'RO',
    },
    parentOrganization: legalOperator(),
  };
}

export interface BreadcrumbItem {
  name: string;
  /** URL absolut. */
  url: string;
}

export function breadcrumbList(items: readonly BreadcrumbItem[]): JsonLdNode {
  if (items.length === 0) throw new Error('breadcrumbList: lista nu poate fi goală');
  return {
    '@context': CONTEXT,
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => {
      if (item.name.trim() === '' || item.url.trim() === '') throw new Error(`breadcrumbList: elementul ${i + 1} are nume sau url gol`);
      return { '@type': 'ListItem', position: i + 1, name: item.name, item: item.url };
    }),
  };
}

/** Adresa canonică absolută a unei rute din harta de rute (`params` pentru `{slug}`), în limba cerută. */
export function absoluteUrl(key: RouteKey, lang: Lang, params?: RouteParams): string {
  return `${SITE_ORIGIN}${pathFor(key, lang, params)}`;
}

export interface PageBreadcrumbOptions {
  /** Parametrii rutei paginii (`slug` la rutele dinamice). */
  params?: RouteParams;
  /** Nivel intermediu între Acasă și pagină (ex. Servicii). */
  parent?: { key: RouteKey; name: string };
}

/** Acasă → (părinte opțional) → pagina curentă, cu adrese absolute în limba paginii. */
export function pageBreadcrumbs(lang: Lang, key: RouteKey, pageName: string, { params, parent }: PageBreadcrumbOptions = {}): JsonLdNode {
  return breadcrumbList([
    { name: t(lang, 'breadcrumb.home'), url: absoluteUrl('home', lang) },
    ...(parent ? [{ name: parent.name, url: absoluteUrl(parent.key, lang) }] : []),
    { name: pageName, url: absoluteUrl(key, lang, params) },
  ]);
}

export interface ServiceInput {
  name: string;
  description: string;
  url?: string;
}

/** Serviciu oferit de afacere (`provider` referă `@id`-ul din `localBusiness`, emis pe aceeași pagină). */
export function service({ name, description, url }: ServiceInput): JsonLdNode {
  if (name.trim() === '') throw new Error('service: name nu poate fi gol');
  return {
    '@context': CONTEXT,
    '@type': 'Service',
    name,
    description,
    ...(url === undefined ? {} : { url }),
    provider: { '@id': BUSINESS_ID },
  };
}

export interface EventInput {
  name: string;
  description: string;
  /** Ziua de început, `AAAA-LL-ZZ` (sau data-oră ISO 8601 când ora e sigură). */
  startDate: string;
  /** Numele locului (fără stradă, ADR-0016). */
  locationName: string;
  /** Localitatea. */
  locality: string;
  url: string;
}

/** Eveniment (workshop) organizat de afacere. Toate câmpurile sunt cerute: lipsa uneia aruncă, nu emite un nod incomplet. */
export function event({ name, description, startDate, locationName, locality, url }: EventInput): JsonLdNode {
  for (const [field, value] of Object.entries({ name, description, startDate, locationName, locality, url })) {
    if (value.trim() === '') throw new Error(`event: ${field} nu poate fi gol`);
  }
  return {
    '@context': CONTEXT,
    '@type': 'Event',
    name,
    description,
    startDate,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: locationName, address: { '@type': 'PostalAddress', addressLocality: locality, addressCountry: 'RO' } },
    organizer: { '@id': BUSINESS_ID },
    url,
  };
}

/** Site-ul, în limba paginii; editorul e afacerea (referită prin `@id`, emisă pe aceeași pagină). */
export function webSite(lang: Lang): JsonLdNode {
  return {
    '@context': CONTEXT,
    '@type': 'WebSite',
    '@id': lang === 'en' ? `${WEBSITE_ID}-en` : WEBSITE_ID,
    url: homeUrl(lang),
    name: t(lang, 'meta.siteName'),
    inLanguage: lang,
    publisher: { '@id': BUSINESS_ID },
  };
}
