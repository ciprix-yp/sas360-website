// /llms.txt (SEO-23): index minimal pentru asistenți AI, generat la build din conținutul deja aprobat; nu conține text scris de mână
// în afară de titlurile de secțiune. Format: https://llmstxt.org/ (titlu, rând de descriere, liste de linkuri).
//
// - titlul = `meta.siteName`, descrierea = `meta.schemaDescription` (aceeași ca în JSON-LD);
// - intră doar rutele `live`, cu conținut `stare: aprobat` și fără `noindex` (deci nu 404, nu paginile legale încă `de-validat`);
// - URL-urile sunt cele canonice, absolute pe `SITE_ORIGIN` (aceeași origine ca sitemap-ul și JSON-LD);
// - serviciile în ordinea de pe /servicii/ (`byOrder`); un titlu sau o descriere care strică formatul oprește build-ul (llms-txt.ts).
import type { APIRoute } from 'astro';
import { getContent } from '../lib/content';
import { absoluteUrl } from '../lib/seo';
import { t } from '../lib/i18n';
import { listItem, llmsTxt } from '../lib/llms-txt';
import { byOrder } from '../lib/service-labels';
import { ROUTES, ROUTE_KEYS, type RouteKey } from '../i18n/routes';

const lang = 'ro';

interface Approved {
  data: { title: string; description: string; stare?: string; noindex?: boolean };
}

const isListed = ({ data }: Approved): boolean => data.stare === 'aprobat' && data.noindex !== true;

export const GET: APIRoute = async () => {
  const pages = (await getContent('pages', lang))
    .filter(({ key, entry }) => Object.hasOwn(ROUTES, key) && ROUTES[key as RouteKey][lang].status === 'live' && isListed(entry))
    // Ordinea din harta de rute (Acasă, Servicii, Contact), nu cea alfabetică a fișierelor.
    .sort((a, b) => ROUTE_KEYS.indexOf(a.key as RouteKey) - ROUTE_KEYS.indexOf(b.key as RouteKey))
    .map(({ key, entry }) => listItem(entry.data.title, absoluteUrl(key as RouteKey, lang), entry.data.description));

  const services = (await getContent('services', lang))
    .filter(({ entry }) => isListed(entry))
    .sort((a, b) => byOrder(a.entry.data, b.entry.data))
    .map(({ entry }) => listItem(entry.data.title, absoluteUrl('service', lang, { slug: entry.data.slug }), entry.data.description));

  const body = llmsTxt(t(lang, 'meta.siteName'), t(lang, 'meta.schemaDescription'), [
    { heading: 'Pagini', items: pages },
    { heading: 'Servicii', items: services },
  ]);
  // Fără `headers`: la build static Astro scrie doar corpul în dist/llms.txt. Content-Type îl dă `public/_headers` (blocul /llms.txt).
  return new Response(body);
};
