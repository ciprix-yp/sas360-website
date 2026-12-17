// /llms.txt (SEO-23): index minimal pentru asistenți AI, generat la build din conținutul deja aprobat; nu conține text scris de mână
// în afară de titlurile de secțiune. Format: https://llmstxt.org/ (titlu, rând de descriere, liste de linkuri).
//
// - titlul = `meta.siteName`, descrierea = `meta.schemaDescription` (aceeași ca în JSON-LD);
// - intră doar rutele `live`, cu conținut `stare: aprobat` și fără `noindex` (deci nu 404, nu paginile legale încă `de-validat`);
// - URL-urile sunt cele canonice, absolute pe `SITE_ORIGIN` (aceeași origine ca sitemap-ul și JSON-LD).
import type { APIRoute } from 'astro';
import { getContent } from '../lib/content';
import { absoluteUrl } from '../lib/seo';
import { t } from '../lib/i18n';
import { ROUTES, ROUTE_KEYS, type RouteKey } from '../i18n/routes';

const lang = 'ro';

interface Approved {
  data: { title: string; description: string; stare?: string; noindex?: boolean };
}

const isListed = ({ data }: Approved): boolean => data.stare === 'aprobat' && data.noindex !== true;

/** O linie de listă: `- [titlu](url): descriere`. Fără marcaje `{{…}}` în text (build-ul de producție le oprește oricum). */
const line = (title: string, url: string, description: string): string => `- [${title}](${url}): ${description}`;

export const GET: APIRoute = async () => {
  const pages = (await getContent('pages', lang))
    .filter(({ key, entry }) => Object.hasOwn(ROUTES, key) && ROUTES[key as RouteKey][lang].status === 'live' && isListed(entry))
    // Ordinea din harta de rute (Acasă, Servicii, Contact), nu cea alfabetică a fișierelor.
    .sort((a, b) => ROUTE_KEYS.indexOf(a.key as RouteKey) - ROUTE_KEYS.indexOf(b.key as RouteKey))
    .map(({ key, entry }) => line(entry.data.title, absoluteUrl(key as RouteKey, lang), entry.data.description));

  const services = (await getContent('services', lang))
    .filter(({ entry }) => isListed(entry))
    .map(({ entry }) => line(entry.data.title, absoluteUrl('service', lang, { slug: entry.data.slug }), entry.data.description));

  const parts = [`# ${t(lang, 'meta.siteName')}`, `> ${t(lang, 'meta.schemaDescription')}`, '## Pagini', ...pages];
  if (services.length > 0) parts.push('## Servicii', ...services);

  // Linie goală între blocuri, ca în exemplele llmstxt.org; un singur `\n` la final.
  const body: string[] = [];
  for (const part of parts) {
    const isItem = part.startsWith('- ');
    if (body.length > 0 && !(isItem && body.at(-1)?.startsWith('- '))) body.push('');
    body.push(part);
  }
  return new Response(`${body.join('\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
