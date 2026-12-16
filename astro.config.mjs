import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

import { ROUTE_KEYS, isDynamicRoute, isLive, pathFor } from './src/i18n/routes.ts';
import { siteTargetIntegration } from './src/lib/build-guards.js';
import { distGuardIntegration } from './src/lib/dist-guard.js';
import { resolveTarget, TEST_SITE_KEY, turnstileSiteKey } from './src/lib/site-stage.js';
import { webAnalyticsTokenForBuild } from './src/lib/web-analytics.js';

// Cheia Turnstile din build se decide după țintă (src/lib/site-stage.js, turnstileSiteKey): preview și local au mereu
// cheia de test. O țintă imposibilă de decis (CI necunoscut) cade pe cheia de test; garda de build oprește oricum build-ul.
function siteKeyForBuild() {
  try {
    return turnstileSiteKey(resolveTarget(process.env), process.env);
  } catch {
    return TEST_SITE_KEY;
  }
}

// Tokenul Cloudflare Web Analytics: valid => doar pe producție; invalid => build-ul pică (aruncă, pe orice țintă). O țintă
// imposibil de decis cade pe „fără snippet”; garda de build oprește oricum build-ul.
function analyticsTokenForBuild() {
  let target;
  try {
    target = resolveTarget(process.env);
  } catch {
    target = 'local';
  }
  return webAnalyticsTokenForBuild(target, process.env);
}

// Perechile RO ↔ EN (unele pagini au slug-uri diferite, deci integrarea sitemap, care potrivește după cale fără
// prefixul de limbă, nu le leagă singură). Se deduc din harta `src/i18n/routes.ts`: chei statice `live` în ambele
// limbi, fără pagina principală (o leagă integrarea singură) și fără 404 (nu intră în sitemap). Rutele dinamice sunt
// excluse până la prima rută dinamică live (perechile lor vin din conținut). Cât timp nicio rută EN nu e `live`
// (ADR-0010), lista e goală și niciun alternate hreflang nu se emite.
const SITE = 'https://sas360.ro';
const BILINGUAL_PAIRS = ROUTE_KEYS.filter(
  (key) => key !== 'home' && key !== '404' && !isDynamicRoute(key) && isLive(key, 'ro') && isLive(key, 'en'),
).map((key) => [`${SITE}${pathFor(key, 'ro')}`, `${SITE}${pathFor(key, 'en')}`]);
// Paginile care ajung în sitemap (le notează `filter`, care rulează înaintea `serialize`): un alternate se emite doar
// dacă și perechea există (EN închis => nicio pagină /en/ => niciun alternate).
const emitted = new Set();

export default defineConfig({
  site: SITE,
  output: 'static',
  // Astro 7 compression drops spaces between words and inline elements
  // (visible in innerText); keep the markup whitespace as authored.
  compressHTML: false,
  // CSP-ul din public/_headers are `style-src 'self'`: un <style> în pagină e blocat în producție fără nicio eroare.
  // Astro pune implicit în HTML foile mici, deci toate stilurile ies în fișiere (testul din tests/dist-styles-build.mjs).
  build: { inlineStylesheets: 'never' },
  integrations: [
    sitemap({
      // hreflang alternate (xhtml:link) între /… și /en/… ; fără pagini /en/ (EN închis) nu apare nimic.
      i18n: { defaultLocale: 'ro', locales: { ro: 'ro', en: 'en' } },
      // Paginile 404 (RO și EN) nu intră în sitemap.
      filter: (page) => {
        if (/\/404\/?$/.test(page)) return false;
        emitted.add(page);
        return true;
      },
      // Alternate (xhtml:link) între paginile legale cu slug-uri diferite.
      serialize: (item) => {
        const pair = BILINGUAL_PAIRS.find(([ro, en]) => item.url === ro || item.url === en);
        if (pair?.every((url) => emitted.has(url))) {
          item.links = [
            { url: pair[0], lang: 'ro' },
            { url: pair[1], lang: 'en' },
          ];
        }
        return item;
      },
    }),
    // Ținta build-ului (src/lib/site-stage.js): în afara producției, dist/_headers primește X-Robots-Tag: noindex.
    siteTargetIntegration(),
    // Pagini doar pe rute `live` și linkuri interne valide, pe toate țintele (src/lib/dist-guard.js).
    distGuardIntegration({ site: SITE }),
  ],
  vite: {
    plugins: [tailwindcss()],
    // CaptureForm.astro și CaptureFormScript.astro citesc import.meta.env.PUBLIC_TURNSTILE_SITE_KEY: o singură sursă aici.
    define: {
      'import.meta.env.PUBLIC_TURNSTILE_SITE_KEY': JSON.stringify(siteKeyForBuild()),
      // BaseLayout.astro randează snippet-ul Cloudflare Web Analytics doar dacă valoarea de aici nu e goală (src/lib/web-analytics.js).
      'import.meta.env.PUBLIC_CF_WEB_ANALYTICS_TOKEN': JSON.stringify(analyticsTokenForBuild()),
    },
    // Never inline scripts into HTML: keeps own code in files (scanned by semgrep-dist, CSP-friendly).
    build: { assetsInlineLimit: 0 },
  },
});
