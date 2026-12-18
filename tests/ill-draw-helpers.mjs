// Garda desenării ilustrațiilor din /tehnologii/ (WCAG 2.2.2, ADR-0014), pe CSS-ul CONSTRUIT (după minificare).
// Bug-ul reparat: minificatorul lipea `animation-timeline` în prescurtarea `animation:`, unde nu e permis, iar browserul
// ignora toată declarația: liniile rămâneau ascunse sau animația nu rula. De aceea regulile se verifică pe dist, nu pe sursă.
import { mediaBodies } from './motion-guard-helpers.mjs';

/** Corpul echilibrat al primului bloc `head { … }` din `css`, sau `null`. */
export function blockBody(css, head) {
  const at = css.search(head);
  if (at === -1) return null;
  const start = css.indexOf('{', at) + 1;
  let depth = 1;
  let i = start;
  for (; i < css.length && depth > 0; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') depth--;
  }
  return css.slice(start, i - 1);
}

const count = (text, re) => (text.match(re) ?? []).length;

/** Regulile cele mai interioare (`selector{declarații}`) ale căror selectoare țintesc ilustrațiile (`.ill …`, `.tech-figure-ill`), lipite. */
export function illRules(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => /\.(?:tech-figure-)?ill\b/.test(m[1]))
    .map((m) => `${m[1].trim()}{${m[2]}}`)
    .join('');
}

/**
 * Problemele desenării liniilor în CSS-ul construit; listă goală = în regulă.
 * Cerințe: totul sub `@media (prefers-reduced-motion: no-preference)` și `@supports (animation-timeline: view())` (fără ele
 * desenul stă gata, complet); proprietăți separate, niciodată prescurtarea `animation:`; o singură rulare (fără `infinite`);
 * `stroke-dasharray: 1` (care ascunde linia) doar în blocul de animație; cheile ajung la `stroke-dashoffset: 0`.
 * @param {string} rawCss
 * @returns {string[]}
 */
export function drawProblems(rawCss) {
  const css = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const problems = [];
  const motion = mediaBodies(css, /prefers-reduced-motion:\s*no-preference/).filter((b) => /\.ill\b/.test(b));
  if (motion.length !== 1) return [`blocuri no-preference cu .ill: ${motion.length}, trebuie exact unul`];
  const supports = blockBody(motion[0], /@supports\s*\(\s*animation-timeline:\s*view\(\)\s*\)/);
  if (supports === null) return ['lipsește @supports (animation-timeline: view()) sub no-preference'];

  // Doar regulile ilustrațiilor: alte reguli din același chunk (ex. `.bplane{animation:macheta-hold 2.8s}`) nu sunt ale gardei
  const ill = illRules(css);
  if (/(?:^|[{;}\s])animation\s*:/.test(ill)) problems.push('prescurtarea `animation:` (animation-timeline nu e permis în ea)');
  if (count(ill, /(?<=[{;\s])animation-timeline\s*:/g) !== count(supports, /(?<=[{;\s])animation-timeline\s*:/g)) problems.push('animation-timeline în afara @supports/no-preference');
  if (count(ill, /(?<=[{;\s])animation-timeline\s*:/g) === 0) problems.push('nicio declarație animation-timeline');
  if (count(ill, /stroke-dasharray\s*:\s*1(?![\d.])/g) !== count(supports, /stroke-dasharray\s*:\s*1(?![\d.])/g)) {
    problems.push('stroke-dasharray: 1 în afara blocului de animație: liniile ar rămâne ascunse fără animație');
  }
  const illKeyframes = [...css.matchAll(/@keyframes ill-[\w-]+\{/g)].map((m) => blockBody(css.slice(m.index), /@keyframes/) ?? '').join('');
  if (/infinite/.test(ill + illKeyframes)) problems.push('infinite în CSS-ul ilustrațiilor');
  if (/animation-iteration-count\s*:\s*(?!1\s*[;}])/.test(supports)) problems.push('animation-iteration-count diferit de 1');

  const rules = [...supports.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), decls: m[2] }));
  for (const name of ['ill-draw', 'ill-show']) {
    const rule = rules.find((r) => (r.decls.match(/animation-name\s*:\s*([\w-]+)/)?.[1] ?? '') === name);
    if (!rule) { problems.push(`nicio regulă cu animation-name: ${name}`); continue; }
    for (const [prop, re] of [['animation-timeline', /animation-timeline\s*:\s*--[\w-]+/], ['animation-fill-mode', /animation-fill-mode\s*:\s*both/], ['animation-timing-function', /animation-timing-function\s*:\s*linear/], ['animation-range', /animation-range\s*:/]]) {
      if (!re.test(rule.decls)) problems.push(`${name}: lipsește ${prop}`);
    }
  }
  const draw = /@keyframes\s+ill-draw\s*\{([\s\S]*?\})\s*\}/.exec(css);
  if (!draw) problems.push('lipsește @keyframes ill-draw');
  else {
    if (!/(?:to|100%)\s*\{\s*stroke-dashoffset\s*:\s*0(?:px)?\s*[;}]/.test(draw[1])) problems.push('ill-draw nu se termină la stroke-dashoffset: 0');
    if (!/(?:from|0%)\s*\{\s*stroke-dashoffset\s*:\s*1(?:px)?\s*[;}]/.test(draw[1])) problems.push('ill-draw nu pornește de la stroke-dashoffset: 1');
  }
  return problems;
}
