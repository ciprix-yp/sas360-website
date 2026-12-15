// Intrarea Worker-ului `sas360-site` (wrangler.jsonc `main`).
// Cu `assets.run_worker_first: ["/api/*"]`, Cloudflare serveste fisierele statice din dist/ fara sa ruleze codul de aici;
// doar caile /api/* ajung la Worker. Verificarile de mai jos nu depind de acea setare: orice alta cale merge la ASSETS.
import { handleLead, fail, LEAD_PATH } from '../server/lead.js';

/** Calea unei cereri; o cerere cu URL nevalid nu ajunge la fisiere, ci la 404 JSON. */
function pathnameOf(request) {
  try {
    return new URL(request.url).pathname;
  } catch (_error) {
    return null;
  }
}

export default {
  /**
   * @param {Request} request
   * @param {{ ASSETS: { fetch: (request: Request) => Promise<Response> } } & Record<string, any>} env
   * @param {{ waitUntil: (promise: Promise<unknown>) => void }} ctx
   */
  async fetch(request, env, ctx) {
    const pathname = pathnameOf(request);
    if (pathname === null) return fail('not_found', 404);
    if (pathname === LEAD_PATH) {
      if (request.method !== 'POST') return fail('method', 405, { Allow: 'POST' });
      return handleLead(request, env, { waitUntil: ctx.waitUntil.bind(ctx) });
    }
    // Orice alta cale /api/* (inclusiv /api/lead/): 404 JSON, cu aceleasi antete ca restul raspunsurilor de eroare.
    // `/api` fara slash e defensiv: din cauza `run_worker_first: ["/api/*"]`, Cloudflare o trimite oricum la assets.
    if (pathname === '/api' || pathname.startsWith('/api/')) return fail('not_found', 404);
    return env.ASSETS.fetch(request);
  },
};
