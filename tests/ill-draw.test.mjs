// Garda desenării ilustrațiilor (ADR-0014): regulile `drawProblems` pe CSS în memorie, un caz bun și câte o mutație pe regulă.
// Pe CSS-ul construit rulează tehnologii-build.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawProblems } from './ill-draw-helpers.mjs';

// Forma exactă din dist (lightningcss), cu animația sub no-preference și @supports.
const GOOD =
  '.tech-figure-ill svg{display:block}@media (prefers-reduced-motion:no-preference){@supports (animation-timeline:view()){.tech-figure-ill{view-timeline:--tech-ill block}' +
  '.ill .o,.ill .a{stroke-dasharray:1;animation-name:ill-draw;animation-timing-function:linear;animation-fill-mode:both;animation-timeline:--tech-ill;animation-range:entry entry 75%}' +
  '.ill .late{animation-range:entry 45%}' +
  '.ill .sig{animation-name:ill-show;animation-timing-function:linear;animation-fill-mode:both;animation-timeline:--tech-ill;animation-range:entry 45%}}}' +
  '@keyframes ill-draw{0%{stroke-dashoffset:1px}to{stroke-dashoffset:0}}@keyframes ill-show{0%{opacity:0}to{opacity:1}}';

const SPLIT = 'animation-name:ill-draw;animation-timing-function:linear;animation-fill-mode:both;animation-timeline:--tech-ill;';

test('drawProblems: CSS-ul bun nu are probleme', () => {
  assert.deepEqual(drawProblems(GOOD), []);
});

test('drawProblems: bug-ul reparat (prescurtarea `animation:` cu timeline) e prins, în ambele forme de scriere', () => {
  assert.ok(GOOD.includes(SPLIT));
  const shorthand = GOOD.replace(SPLIT, 'animation:ill-draw linear both --tech-ill;');
  assert.match(drawProblems(shorthand).join('|'), /prescurtarea `animation:`/);
  const spaced = GOOD.replace(SPLIT, 'animation: ill-draw 1s linear both;animation-timeline:--tech-ill;');
  assert.match(drawProblems(spaced).join('|'), /prescurtarea `animation:`/);
  // Și când prescurtarea vine după o altă declarație, fără spațiu.
  assert.match(drawProblems(GOOD.replace('stroke-dasharray:1;', 'stroke-dasharray:1;animation:ill-draw 1s;')).join('|'), /prescurtarea/);
});

// Sugestia de review din PR #42: scanarea acoperea tot fișierul CSS, deci o altă regulă cu `animation:` din același chunk
// (ex. `macheta-hold`, ADR-0019) dădea fals eșec. Acum doar regulile ilustrațiilor contează.
const OTHER = '.bplane{animation:macheta-hold 2.8s}[data-scene=macheta].is-playing .sheet{animation:macheta-fade .5s ease 1.8s both}@keyframes macheta-hold{0%,to{transform:none}}';

test('drawProblems: o altă regulă cu prescurtarea `animation:` în același chunk nu dă fals eșec', () => {
  assert.deepEqual(drawProblems(OTHER + GOOD), []);
  assert.deepEqual(drawProblems(GOOD + OTHER), []);
  assert.deepEqual(drawProblems(`${OTHER}.x{animation-iteration-count:infinite}${GOOD}`), []);
});

test('drawProblems: mutantul vechi (scanarea întregului fișier) ar pica pe fixtura de mai sus, iar prescurtarea din regulile .ill rămâne prinsă', () => {
  // Mutantul: gărzile aplicate pe tot CSS-ul. Fixtura îl dovedește: prescurtarea din OTHER e în text.
  assert.match(OTHER + GOOD, /(?:^|[{;}\s])animation\s*:/);
  assert.match(drawProblems(OTHER + GOOD.replace(SPLIT, 'animation:ill-draw linear both --tech-ill;')).join('|'), /prescurtarea `animation:`/);
});

test('drawProblems: animația în afara @supports sau a no-preference, bucla și cheile greșite sunt prinse', () => {
  const noSupports = GOOD.replace('@supports (animation-timeline:view()){', '@supports (color:red){');
  assert.match(drawProblems(noSupports).join('|'), /@supports/);
  const noMotion = GOOD.replace('@media (prefers-reduced-motion:no-preference)', '@media (min-width:1px)');
  assert.match(drawProblems(noMotion).join('|'), /no-preference/);
  assert.match(drawProblems(GOOD.replace('animation-timing-function:linear;animation-fill-mode:both;animation-timeline:--tech-ill;animation-range:entry entry 75%', 'animation-timing-function:linear;animation-fill-mode:both;animation-timeline:--tech-ill;animation-range:entry entry 75%;animation-iteration-count:infinite')).join('|'), /infinite/);
  assert.match(drawProblems(GOOD.replace('to{stroke-dashoffset:0}', 'to{stroke-dashoffset:0.5}')).join('|'), /nu se termină la stroke-dashoffset: 0/);
  assert.match(drawProblems(GOOD.replace('animation-fill-mode:both;animation-timeline:--tech-ill;animation-range:entry entry 75%', 'animation-fill-mode:none;animation-timeline:--tech-ill;animation-range:entry entry 75%')).join('|'), /animation-fill-mode/);
  // Liniile ascunse (dasharray 1) fără animație: desenul ar dispărea în browserele fără suport.
  assert.match(drawProblems(`.ill .o{stroke-dasharray:1}${GOOD}`).join('|'), /ascunse fără animație/);
  assert.match(drawProblems(GOOD.replace(/animation-timeline:--tech-ill;/g, '')).join('|'), /nicio declarație animation-timeline/);
  assert.ok(drawProblems('.a{color:red}').length > 0);
});
