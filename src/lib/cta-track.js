// Măsurarea `cta_click` (ADR-0013, docs/DB_MAP.md): `cta_id` și `cta_loc`, valori din liste; niciun alt parametru, fără
// date personale. Ca `generate_lead` (src/lib/lead-form.js), doar pune evenimentul în `dataLayer`: nu încarcă niciun
// script și nu face nicio cerere. Evenimentele sunt pregătite pentru o eventuală măsurare ulterioară (ADR-0015); nimic nu le
// citește la lansare. Butoanele poartă `data-cta-id` și
// `data-cta-loc`; un singur ascultător delegat pe document (`ctaClickHandler`) le citește.

export const CTA_IDS = ['solicita_oferta', 'descopera_proiecte', 'participa_educatie'];
/** Locul butonului în pagină (secțiunea): doar valorile folosite; lista din docs/DB_MAP.md e comparată cu ea în test. */
export const CTA_LOCS = ['hero', 'impact', 'final', 'tehnologii'];

/**
 * Pune `cta_click` în `dataLayer`; o valoare din afara listelor nu produce niciun eveniment.
 * @param {{ dataLayer?: unknown[] }} win
 * @param {{ cta_id?: unknown, cta_loc?: unknown }} cta
 * @returns {boolean} true dacă evenimentul a fost pus
 */
export function trackCta(win, { cta_id, cta_loc }) {
  if (typeof cta_id !== 'string' || typeof cta_loc !== 'string') return false;
  if (!CTA_IDS.includes(cta_id) || !CTA_LOCS.includes(cta_loc)) return false;
  win.dataLayer = win.dataLayer ?? [];
  win.dataLayer.push({ event: 'cta_click', cta_id, cta_loc });
  return true;
}

/**
 * Ascultătorul de click delegat: caută cel mai apropiat element cu `data-cta-id` și îl măsoară.
 * @param {{ dataLayer?: unknown[] }} win
 * @returns {(event: { target: unknown }) => void}
 */
export function ctaClickHandler(win) {
  return (event) => {
    const target = /** @type {{ closest?: (selector: string) => { dataset?: Record<string, string> } | null } | null} */ (event.target);
    const el = typeof target?.closest === 'function' ? target.closest('[data-cta-id]') : null;
    if (el?.dataset) trackCta(win, { cta_id: el.dataset.ctaId, cta_loc: el.dataset.ctaLoc });
  };
}
