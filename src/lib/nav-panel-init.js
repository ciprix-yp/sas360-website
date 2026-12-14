// Legăturile de evenimente ale panoului „Meniu” (NavBar.astro), fără acces direct la `document` și `window`: elementele
// și mediul vin ca argumente, deci se testează cu obiecte false bazate pe `EventTarget` (tests/nav-panel-init.test.mjs).
// Starea o hotărăște `panelNext` (nav-panel.js); aici se aplică doar efectele.
import { inlineFromWidth } from './nav-layout.js';
import { PANEL_CLOSED, panelNext } from './nav-panel.js';

/**
 * @typedef {object} NavPanelEnv
 * @property {{ contains(node: unknown): boolean }} navbar
 * @property {EventTarget & { hidden: boolean | string, focus(): void, setAttribute(name: string, value: string): void }} button
 * @property {EventTarget & { classList: { toggle(name: string, force?: boolean): unknown }, querySelector(sel: string): { focus(): void } | null, contains(node: unknown): boolean }} panel
 * @property {EventTarget & { activeElement: unknown }} doc
 * @property {{ matchMedia(query: string): EventTarget }} win
 * @property {number} count numărul de elemente de meniu
 */

/**
 * @param {NavPanelEnv} env
 * @returns {{ hide(): void, isOpen(): boolean }} `hide`: antetul s-a ascuns la scroll
 */
export function initNavPanel({ navbar, button, panel, doc, win, count }) {
  let state = PANEL_CLOSED;

  /** @param {import('./nav-panel.js').PanelEvent} event */
  function send(event) {
    const result = panelNext(state, event);
    state = { open: result.open };
    panel.classList.toggle('is-open', result.open);
    button.setAttribute('aria-expanded', String(result.open));
    if (result.focus === 'panel') panel.querySelector('a')?.focus();
    else if (result.focus === 'button') button.focus();
  }

  // Fără JS butonul rămâne `hidden`: linkurile sunt în lista „Pagini” din subsol.
  button.hidden = false;
  button.addEventListener('click', () => send('toggle'));
  panel.addEventListener('click', (e) => {
    const target = /** @type {{ closest?: (sel: string) => unknown } | null} */ (e.target);
    if (target?.closest?.('a')) send('link');
  });
  doc.addEventListener('keydown', (e) => {
    if (/** @type {KeyboardEvent} */ (e).key === 'Escape' && state.open) send('escape');
  });
  doc.addEventListener('click', (e) => {
    if (state.open && !navbar.contains(e.target)) send('outside');
  });
  // La trecerea peste prag meniul stă în rând: panoul se închide (pragul în rem, ca media query din CSS)
  const from = inlineFromWidth(count);
  if (from !== null) {
    win.matchMedia(`(min-width: ${from / 16}rem)`).addEventListener('change', (e) => {
      if (/** @type {MediaQueryListEvent} */ (e).matches) send('inline');
    });
  }

  return {
    // Antetul se ascunde: panoul se închide; dacă focusul era în panou, trece pe buton (nu rămâne pe un element invizibil).
    hide() {
      if (!state.open) return;
      const focusInPanel = panel.contains(doc.activeElement);
      send('hide');
      if (focusInPanel) button.focus();
    },
    isOpen: () => state.open,
  };
}
