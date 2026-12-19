// Legăturile de evenimente ale panoului „Meniu” (NavBar.astro), fără acces direct la `document` și `window`: elementele
// și mediul vin ca argumente, deci se testează cu obiecte false bazate pe `EventTarget` (tests/nav-panel-init.test.mjs).
// Starea o hotărăște `panelNext` (nav-panel.js); aici se aplică doar efectele.
//
// Două clase pe panou:
//   is-sheet  cât timp butonul „Meniu” se vede (sub prag): panoul stă în pagină, ascuns cu `visibility`, gata de animat;
//   is-open   cât e deschis. Deschiderea și închiderea sunt tranziții CSS pe aceste clase, deci un tap în timpul
//             animației o întoarce din poziția curentă (fără temporizatoare și fără stare de animație în JS).
import { inlineFromWidth } from './nav-layout.js';
import { PANEL_CLOSED, panelNext } from './nav-panel.js';

/** @type {WeakMap<object, { hide(): void, isOpen(): boolean, destroy(): void }>} instanța pe buton (garda de idempotență) */
const instances = new WeakMap();

/**
 * @typedef {object} NavPanelEnv
 * @property {EventTarget & { contains(node: unknown): boolean }} navbar
 * @property {EventTarget & { hidden: boolean | string, focus(): void, setAttribute(name: string, value: string): void }} button
 * @property {EventTarget & { classList: { toggle(name: string, force?: boolean): unknown }, querySelector(sel: string): { focus(): void } | null, contains(node: unknown): boolean }} panel
 * @property {EventTarget & { activeElement: unknown }} doc
 * @property {{ matchMedia(query: string): EventTarget & { matches?: boolean } }} win
 * @property {number} count numărul de elemente de meniu
 * @property {{ inert: boolean }[]} [background] elementele de sub cortină (`main`, subsol): `inert` cât panoul e deschis
 * @property {(open: boolean) => void} [onChange] apelat la fiecare schimbare a stării (ex.: oprește derularea Lenis)
 */

/**
 * @param {NavPanelEnv} env
 * @returns {{ hide(): void, isOpen(): boolean, destroy(): void }} `hide`: antetul s-a ascuns la scroll
 */
export function initNavPanel({ navbar, button, panel, doc, win, count, background = [], onChange }) {
  // Idempotent: a doua inițializare pe același buton întoarce instanța existentă (fără handlere duble).
  const existing = instances.get(button);
  if (existing) return existing;
  const controller = new AbortController();
  const { signal } = controller;
  let state = PANEL_CLOSED;

  // Cât cortina acoperă pagina, restul paginii nu primește focus și nu e citit de cititoarele de ecran (`inert`).
  /** @param {boolean} covered */
  function setCovered(covered) {
    for (const el of background) el.inert = covered;
    onChange?.(covered);
  }

  /** @param {import('./nav-panel.js').PanelEvent} event */
  function send(event) {
    const result = panelNext(state, event);
    const changed = result.open !== state.open;
    state = { open: result.open };
    if (changed) setCovered(result.open);
    panel.classList.toggle('is-open', result.open);
    button.setAttribute('aria-expanded', String(result.open));
    if (result.focus === 'panel') panel.querySelector('a')?.focus();
    else if (result.focus === 'button') button.focus();
  }

  // Fără JS butonul rămâne `hidden`: linkurile sunt în lista „Pagini” din subsol.
  button.hidden = false;
  button.addEventListener('click', () => send('toggle'), { signal });
  panel.addEventListener('click', (e) => {
    const target = /** @type {{ closest?: (sel: string) => unknown } | null} */ (e.target);
    if (target?.closest?.('a')) send('link');
  }, { signal });
  doc.addEventListener('keydown', (e) => {
    if (/** @type {KeyboardEvent} */ (e).key === 'Escape' && state.open) send('escape');
  }, { signal });
  doc.addEventListener('click', (e) => {
    if (!state.open) return;
    if (!navbar.contains(e.target)) send('outside');
  }, { signal });
  // Cortina acoperă tot ecranul: cu Tab focusul n-are voie să treacă pe pagina de sub ea (WCAG 2.4.11). Când iese din
  // antet, panoul se închide (fără mutarea focusului: a ales deja utilizatorul).
  navbar.addEventListener('focusout', (e) => {
    const next = /** @type {FocusEvent} */ (e).relatedTarget;
    if (state.open && next && !navbar.contains(next)) send('outside');
  }, { signal });
  // La trecerea peste prag meniul stă în rând: panoul se închide și iese din modul „sheet” (pragul în rem, ca media
  // query din CSS); sub prag intră înapoi în modul „sheet”, închis.
  const from = inlineFromWidth(count);
  if (from !== null) {
    const mq = win.matchMedia(`(min-width: ${from / 16}rem)`);
    panel.classList.toggle('is-sheet', !mq.matches);
    mq.addEventListener('change', (e) => {
      const inline = /** @type {MediaQueryListEvent} */ (e).matches;
      if (inline) send('inline');
      panel.classList.toggle('is-sheet', !inline);
    }, { signal });
  }

  const api = {
    // Scoate toate handlerele, închide panoul și permite o nouă inițializare.
    destroy() {
      controller.abort();
      instances.delete(button);
      if (state.open) setCovered(false);
      state = PANEL_CLOSED;
      panel.classList.toggle('is-open', false);
      panel.classList.toggle('is-sheet', false);
      button.setAttribute('aria-expanded', 'false');
    },
    // Antetul se ascunde: panoul se închide; dacă focusul era în panou, trece pe buton (nu rămâne pe un element invizibil).
    hide() {
      if (!state.open) return;
      const focusInPanel = panel.contains(doc.activeElement);
      send('hide');
      if (focusInPanel) button.focus();
    },
    isOpen: () => state.open,
  };
  instances.set(button, api);
  return api;
}
