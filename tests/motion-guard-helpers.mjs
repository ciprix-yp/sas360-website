// Ajutoare pentru garda WCAG 2.2.2 (ADR-0014) și pentru blocul `prefers-reduced-motion` din CSS-ul construit.
// Fără sufixul .test.mjs: se importă din motion-system.test.mjs (pe fișierele reale), din motion-guard.test.mjs (pe fixture-uri
// în memorie) și din dist-styles-build.mjs. Toate expresiile regulate sunt literale (niciun RegExp din șiruri dinamice).

/** Clasele Tailwind de animație care se repetă la nesfârșit. */
export const INFINITE_TAILWIND = ['animate-spin', 'animate-ping', 'animate-pulse', 'animate-bounce'];

/**
 * Clasele Tailwind de animație infinită folosite ca token întreg (cu sau fără variante: `hover:animate-spin`, `!animate-ping`).
 * `animate-spinner`, `no-animate-spin` sau `data-animate-pulse` nu sunt clase de animație infinită și nu se raportează.
 * @param {string} text
 * @returns {string[]}
 */
export function tailwindInfiniteClasses(text) {
  const found = [];
  for (const m of text.matchAll(/(?<![\w-])animate-(spin|ping|pulse|bounce)(?![\w-])/g)) found.push(m[0]);
  return found;
}

/** Declarație CSS `animation` / `animation-iteration-count` care are valoarea `infinite`. */
const INFINITE_DECL = /(?<!\w)animation(?:-iteration-count)?\s*:[^;}]*\binfinite\b/i;

/**
 * Valoarea `infinite` într-un context de stil CSS (nu în text): o declarație `animation` / `animation-iteration-count`.
 * @param {string} css
 */
export const cssHasInfinite = (css) => INFINITE_DECL.test(css);

/**
 * Contextele de stil dintr-o sursă `.astro`: corpurile blocurilor `<style>` și valorile atributelor `style="…"` / `style='…'`.
 * Textul paginii (inclusiv cuvântul „infinite”) nu intră.
 * @param {string} astro
 * @returns {string[]}
 */
export function astroStyleContexts(astro) {
  const out = [];
  for (const m of astro.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) out.push(m[1]);
  for (const m of astro.matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) out.push(m[1] ?? m[2]);
  return out;
}

/**
 * Încălcările gărzii „fără animații infinite” pentru un fișier din `src/`.
 * @param {string} file calea (extensia hotărăște contextul)
 * @param {string} text conținutul
 * @returns {string[]}
 */
export function infiniteOffenders(file, text) {
  const offenders = [];
  for (const cls of tailwindInfiniteClasses(text)) offenders.push(`${file}: ${cls}`);
  if (file.endsWith('.css') && cssHasInfinite(text)) offenders.push(`${file}: infinite`);
  if (file.endsWith('.astro') && astroStyleContexts(text).some(cssHasInfinite)) offenders.push(`${file}: infinite`);
  return offenders;
}

/**
 * Corpurile (între acolade, echilibrate) blocurilor @media ale căror condiții se potrivesc cu `headPattern`.
 * @param {string} css
 * @param {RegExp} headPattern aplicat pe textul dintre `@media` și `{`
 * @returns {string[]}
 */
export function mediaBodies(css, headPattern) {
  const bodies = [];
  for (const head of css.matchAll(/@media([^{]*)\{/g)) {
    if (!headPattern.test(head[1])) continue;
    let depth = 1;
    let i = head.index + head[0].length;
    const start = i;
    for (; i < css.length && depth > 0; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') depth--;
    }
    bodies.push(css.slice(start, i - 1));
  }
  return bodies;
}

const normalizeSelector = (s) => s.replace(/\[data-astro-cid-[a-z0-9]+\]/g, '').replace(/\s+/g, ' ').trim();

/**
 * Declarațiile primei reguli (fără imbricări) din `body` a cărei listă de selectori, despărțită la virgulă, le conține pe toate
 * cele din `required` (`a, b { … }` se recunoaște). `null` dacă nicio regulă nu se potrivește.
 * @param {string} body
 * @param {string[]} required
 * @returns {string | null}
 */
export function declsForSelectors(body, required) {
  for (const rule of body.split('}')) {
    const brace = rule.indexOf('{');
    if (brace === -1) continue;
    const list = rule.slice(0, brace).split(',').map(normalizeSelector);
    if (required.every((s) => list.includes(s))) return rule.slice(brace + 1);
  }
  return null;
}

/**
 * Declarațiile regulii de sub `@media (prefers-reduced-motion: reduce)` care acoperă toți selectorii ceruți, indiferent dacă
 * stau într-o regulă cu virgulă (`*, :before, :after { … }`) sau într-una singură. Merge și cu `reduce), print`.
 * @param {string} css
 * @param {string[]} required
 * @returns {string | null}
 */
export function reducedMotionDecls(css, required) {
  for (const body of mediaBodies(css, /prefers-reduced-motion:\s*reduce/)) {
    const decls = declsForSelectors(body, required);
    if (decls !== null) return decls;
  }
  return null;
}
