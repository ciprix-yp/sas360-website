// Starea panoului „Meniu” (sub pragul meniului în rând), ca funcție pură: scriptul din NavBar.astro doar aplică efectele.
//
// Evenimente:
//   toggle   click pe butonul „Meniu”;
//   escape   tasta Escape (cu panoul deschis, focusul revine pe buton);
//   link     click pe un link din panou;
//   outside  clic sau focus în afara antetului;
//   inline   lățimea a trecut pragul: meniul stă în rând, panoul nu mai există;
//   hide     antetul s-a ascuns la scroll în jos.
// Rezultatul: `open` (starea nouă) și `focus`: unde se mută focusul ('panel' = primul link din panou, 'button' = butonul
// „Meniu”, null = nu se atinge). La `link` focusul nu se mută (pagina se schimbă sau se derulează la ancoră).

/** @typedef {{ open: boolean }} PanelState */
/** @typedef {'toggle' | 'escape' | 'link' | 'outside' | 'inline' | 'hide'} PanelEvent */
/** @typedef {{ open: boolean, focus: 'panel' | 'button' | null }} PanelResult */

/** Starea inițială: închis. */
export const PANEL_CLOSED = Object.freeze({ open: false });

/**
 * @param {PanelState} state
 * @param {PanelEvent} event
 * @returns {PanelResult}
 */
export function panelNext(state, event) {
  switch (event) {
    case 'toggle':
      return state.open ? { open: false, focus: 'button' } : { open: true, focus: 'panel' };
    case 'escape':
      return state.open ? { open: false, focus: 'button' } : { open: false, focus: null };
    case 'link':
    case 'outside':
    case 'inline':
    case 'hide':
      return { open: false, focus: null };
    default:
      throw new RangeError(`nav-panel: eveniment necunoscut „${String(event)}”`);
  }
}
