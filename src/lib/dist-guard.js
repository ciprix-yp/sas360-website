// Garda de pagini și linkuri pe dist/, ca integrare Astro (`astro:build:done`), pe TOATE țintele (production, preview, local).
// Logica e în src/lib/link-check.js; aici o legăm de harta de rute și de build. E separată de build-guards.js, ca scripturile
// care importă build-guards.js (guard-build, check-deploy) să rămână fără dependență de harta de rute.
//
// Fiecare pagină din dist/ trebuie să fie o rută `live` (în afară de /404), iar fiecare referință internă (href, src,
// srcset, action, canonical, og:url) trebuie să ducă la o pagină sau la un fișier din dist/. Rutele `planned` nu pot avea
// deci nici pagină (un `src/pages/despre.astro` cu ruta încă `planned` oprește build-ul), nici linkuri spre ele.
import { fileURLToPath } from 'node:url';
import { distProblems } from './link-check.js';
import { liveRoutes } from '../i18n/routes.ts';

/**
 * Aruncă cu toate problemele din dist/, dacă există.
 * @param {string} distDir
 * @param {{ site?: string, routes?: readonly { path: string }[] }} [options] `site`: originea propriului domeniu (linkurile
 *   absolute spre el sunt interne); `routes`: rutele `live` (implicit din harta de rute)
 */
export function assertDistLinks(distDir, { site, routes = liveRoutes() } = {}) {
  const problems = distProblems(distDir, { livePaths: routes.map((r) => r.path), site });
  if (problems.length > 0) {
    throw new Error(`link-check: build oprit, pagini sau linkuri invalide în dist/:\n  ${problems.join('\n  ')}`);
  }
}

/**
 * Integrarea Astro: după build, verifică paginile și linkurile din dist/.
 * @param {{ site?: string }} [options] `site`: originea propriului domeniu (în `astro.config.mjs`: `SITE`)
 */
export function distGuardIntegration({ site } = {}) {
  return {
    name: 'dist-guard',
    hooks: {
      /** @param {{ dir: URL }} options */
      'astro:build:done': ({ dir }) => assertDistLinks(fileURLToPath(dir), { site }),
    },
  };
}
