// Contractele paginii Acasă găsite la verificarea independentă (QA T13): legăturile CTA, ascultătorul `cta_click` și
// sincronul dintre constantele din macheta-geometry.js și variabilele din macheta.css.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as geometry from '../src/lib/macheta-geometry.js';

const { BUILDING_LEVEL, LIFT, MODEL_RATIO, PHI_DEG, SHEET_BOX, THETA_DEG } = geometry;

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const INDEX = read('../src/pages/index.astro');
const HOME_LINKS = read('../src/lib/home-links.js');
const CSS = read('../src/styles/macheta.css');

test('Acasă: fiecare CTA duce la interesul lui (oferta, educatie) prin variabila potrivită', () => {
  assert.match(INDEX, /const offerHref = interestHref\('oferta', where, 'nu-stiu'\);/);
  assert.match(INDEX, /const educationHref = interestHref\('educatie', where\);/);
  assert.match(INDEX, /href=\{offerHref\} data-cta-id="solicita_oferta" data-cta-loc="hero"/);
  assert.match(INDEX, /href=\{educationHref\} data-cta-id="participa_educatie" data-cta-loc="impact"/);
});

test('home.css: Impact e un tabel cu rigle (riglă sus pe tabel, riglă jos pe fiecare rând), ca la Servicii', () => {
  const block = (selector) => read('../src/styles/home.css').split('}').find((b) => b.includes(selector)) ?? '';
  assert.match(block('.people-grid {'), /border-top: 1px solid var\(--color-rule\)/);
  assert.match(block('.academy,\n.impact {'), /border-bottom: 1px solid var\(--color-line\)/);
});

test('paginile legale transmit `noindex` din pages/<cheie>.ro.md către layout (nu o valoare fixă)', () => {
  for (const file of ['confidentialitate', 'cookies']) {
    const page = read(`../src/pages/legal/${file}.astro`);
    assert.ok(page.includes('noindex: meta.noindex,'), `${file}.astro: noindex din pageMeta`);
  }
  assert.ok(read('../src/components/LegalDoc.astro').includes('noindex={doc.noindex}'));
  // 404: fără câmpul `noindex` în fișier (ex. un viitor 404.en.md) pagina rămâne noindex (implicit true)
  assert.ok(read('../src/components/NotFoundPage.astro').includes('noindex={meta.noindex ?? true}'));
});

test('Acasă: parametrul din link e cel citit de formular (interes), nu alt nume', () => {
  assert.match(HOME_LINKS, /`\?interes=\$\{encodeURIComponent\(interest\)\}/);
  const form = read('../src/components/CaptureForm.astro');
  assert.match(form, /interes/);
});

test('Acasă: ascultătorul cta_click e importat și legat pe document (fără el, CTA-urile nu se măsoară)', () => {
  assert.match(INDEX, /import \{ ctaClickHandler \} from '\.\.\/lib\/cta-track\.js';/);
  assert.match(INDEX, /document\.addEventListener\('click', ctaClickHandler\(/);
});

test('macheta.css: --lift e LIFT din macheta-geometry.js (în cqw), același pe telefon și desktop; --drop nu mai există', () => {
  const values = [...CSS.matchAll(/--lift:\s*([\d.]+)cqw;/g)].map((m) => Number(m[1]));
  assert.deepEqual(values, [LIFT / 10], 'o singură valoare, fără suprascriere pe media query');
  assert.doesNotMatch(CSS, /--drop/);
});

// Valorile din macheta-geometry.js care rămân și în CSS: fiecare apariție e comparată cu constanta (mutație: schimbă
// un unghi, o ridicare sau o cutie doar în CSS și testele pică). Nicio constantă nu rămâne doar ca documentație.
const all = (re) => [...CSS.matchAll(re)];

test('macheta.css: fiecare rotație a machetei e (PHI, THETA) din macheta-geometry.js', () => {
  const poses = all(/rotateX\((-?[\d.]+)deg\) rotateZ\((-?[\d.]+)deg\)/g).map((m) => [Number(m[1]), Number(m[2])]);
  const tilted = poses.filter(([x, z]) => x !== 0 || z !== 0);
  assert.equal(tilted.length, 4, 'foaia, muchia foii (ADR-0021: strat separat), planul și cadrele (identice) ale lui macheta-hold');
  for (const pose of tilted) assert.deepEqual(pose, [PHI_DEG, THETA_DEG]);
  assert.equal(poses.length - tilted.length, 0, 'nicio poză culcată (0deg): foile nu se mai ridică din plan, apar din opacitate');
});

test('macheta.css: foaia și planul clădirii au cutia SHEET_BOX; tabla are raportul MODEL_RATIO', () => {
  const block = CSS.match(/\.sheet,\s*\[data-scene="macheta"\] \.bplane\s*\{([^}]*)\}/)?.[1] ?? '';
  assert.equal(Number(block.match(/\bleft:\s*([\d.]+)%/)?.[1]) / 100, SHEET_BOX.left);
  assert.equal((Number(block.match(/\btop:\s*([\d.]+)%/)?.[1]) / 100).toFixed(6), SHEET_BOX.top.toFixed(6));
  assert.equal(Number(block.match(/\bwidth:\s*([\d.]+)%/)?.[1]) / 100, SHEET_BOX.size);
  const ratio = CSS.match(/aspect-ratio:\s*(\d+)\s*\/\s*(\d+)/);
  assert.ok(ratio, 'tabla are aspect-ratio');
  assert.equal(Number(ratio[2]) / Number(ratio[1]), MODEL_RATIO);
});

test('macheta.css: nivelul clădirii (BUILDING_LEVEL) e cel din geometrie, la plan și în macheta-hold', () => {
  const levels = all(/calc\((\d+) \* var\(--lift\) \* -1/g).map((m) => Number(m[1]));
  assert.equal(levels.length, 2, 'planul și cadrul `from, to` din macheta-hold');
  for (const level of levels) assert.equal(level, BUILDING_LEVEL);
  assert.equal(all(/translateY\(-[\d.]+cqw\)/g).length, 0, 'nicio ridicare de start a foilor');
});

test('macheta.css: stratul `.bld` acoperă macheta, fără deplasare proprie (e desenat în coordonatele ei)', () => {
  const block = CSS.match(/\[data-scene="macheta"\] \.bld \{([^}]*)\}/)?.[1] ?? '';
  assert.match(block, /position:\s*absolute;\s*inset:\s*0;/);
  assert.doesNotMatch(block, /transform:/);
});

test('MachetaScene.astro: clădirea e stratul SVG `.bld` din buildingSvg(); fără corpurile `.box`/`.f-*` și fără BOXES; `.bplane` rămâne gol', () => {
  const scene = read('../src/components/MachetaScene.astro');
  assert.match(scene, /<svg class="bld" viewBox="0 0 1000 900" aria-hidden="true" focusable="false" set:html=\{building\} \/>/);
  assert.match(scene, /const building = buildingSvg\(\);/);
  assert.match(scene, /<div class="bplane" data-el="building"><\/div>/);
  assert.doesNotMatch(scene, /BOXES|boxStyle|class=\{?[`"']?f f-|\bbox-/);
  assert.doesNotMatch(CSS, /\.box\b|\.f-(top|s|n|w|e)\b|--h:/);
  assert.equal(Object.keys(geometry).includes('BOXES'), false, 'BOXES a fost scos din geometrie');
});
