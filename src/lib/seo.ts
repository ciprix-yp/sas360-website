// Constructori JSON-LD (schema.org): funcții pure care întorc obiecte. Serializarea se face cu `serializeJsonLd`.
//
// - Datele firmei vin din firm.js, contactul din contact.ts, textele paginii din i18n; nimic nu e scris de mână în layout.
// - Doar `localBusiness` e emis azi de BaseLayout; restul constructorilor sunt gata pentru paginile viitoare.
import { firm, FIRMA_JUDET } from './firm.js';
import { CONTACT_EMAIL, CONTACT_TELEPHONE_INTL } from './contact.ts';
import { t, EN_ENABLED, type Lang } from './i18n.ts';
import { pathFor, type RouteKey } from '../i18n/routes.ts';

export const SITE_ORIGIN = 'https://sas360.ro';
export const ORGANIZATION_ID = `${SITE_ORIGIN}/#organization`;
export const BUSINESS_ID = `${SITE_ORIGIN}/#business`;
const WEBSITE_ID = `${SITE_ORIGIN}/#website`;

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

/** Operatorul juridic al site-ului, cu `@id` stabil. */
export function organization(lang: Lang = 'ro'): JsonLdNode {
  return {
    '@context': CONTEXT,
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    name: firm('FIRMA_DENUMIRE'),
    legalName: firm('FIRMA_DENUMIRE'),
    vatID: firm('FIRMA_CUI'),
    address: { '@type': 'PostalAddress', streetAddress: firm('FIRMA_SEDIU', lang) },
  };
}

export interface LocalBusinessOptions {
  /** Engleza deschisă? Implicit comutatorul de build. Doar atunci `@id` e comun și limbile sunt ambele. */
  enEnabled?: boolean;
}

/**
 * Afacerea (un singur obiect pe pagină). `@id` apare doar când EN e deschis: două pagini descriu aceeași entitate.
 * Operatorul juridic rămâne `parentOrganization`.
 */
export function localBusiness(lang: Lang, { enEnabled = EN_ENABLED }: LocalBusinessOptions = {}): JsonLdNode {
  return {
    '@context': CONTEXT,
    '@type': 'LocalBusiness',
    ...(enEnabled ? { '@id': BUSINESS_ID } : {}),
    name: t(lang, 'meta.schemaName'),
    // Descrierea de sine stătătoare a firmei (nu textul din hero, care continuă fraza de deasupra): text simplu, fără marcaje `{…}`.
    description: t(lang, 'meta.schemaDescription'),
    url: homeUrl(lang),
    // Limbile firmei, nu ale paginii: ambele când EN e deschis, doar româna când e închis.
    knowsLanguage: enEnabled ? ['ro', 'en'] : 'ro',
    telephone: CONTACT_TELEPHONE_INTL,
    email: CONTACT_EMAIL,
    address: {
      '@type': 'PostalAddress',
      streetAddress: t(lang, 'meta.schemaStreet'),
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

/** Acasă → pagina curentă (`key` din harta de rute, fără `{slug}`), cu adrese absolute în limba paginii. */
export function pageBreadcrumbs(lang: Lang, key: RouteKey, pageName: string): JsonLdNode {
  return breadcrumbList([
    { name: t(lang, 'breadcrumb.home'), url: `${SITE_ORIGIN}${pathFor('home', lang)}` },
    { name: pageName, url: `${SITE_ORIGIN}${pathFor(key, lang)}` },
  ]);
}

export interface ServiceInput {
  name: string;
  description: string;
  url?: string;
}

/** Serviciu oferit de operatorul juridic (referit prin `@id`). */
export function service({ name, description, url }: ServiceInput): JsonLdNode {
  if (name.trim() === '') throw new Error('service: name nu poate fi gol');
  return {
    '@context': CONTEXT,
    '@type': 'Service',
    name,
    description,
    ...(url === undefined ? {} : { url }),
    provider: { '@id': ORGANIZATION_ID },
  };
}

/** Site-ul, în limba paginii; editorul e operatorul juridic. */
export function webSite(lang: Lang): JsonLdNode {
  return {
    '@context': CONTEXT,
    '@type': 'WebSite',
    '@id': lang === 'en' ? `${WEBSITE_ID}-en` : WEBSITE_ID,
    url: homeUrl(lang),
    name: t(lang, 'meta.siteName'),
    inLanguage: lang,
    publisher: { '@id': ORGANIZATION_ID },
  };
}
