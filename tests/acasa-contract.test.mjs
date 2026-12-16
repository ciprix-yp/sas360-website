// Contractele paginii Acasă găsite la verificarea independentă (QA T13): legăturile CTA, ascultătorul `cta_click` și
// sincronul dintre constantele din macheta-geometry.js și variabilele din macheta.css.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOXES, BUILDING_LEVEL, DROP_CQW, LIFT_CQW, MODEL_RATIO, PHI_DEG, SHEET_BOX, START_RISE_CQW, THETA_DEG } from '../src/lib/macheta-geometry.js';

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

test('macheta.css: --lift și --drop (mobil, desktop) sunt cele din macheta-geometry.js', () => {
  const root = CSS.match(/\[data-scene="macheta"\]\s*\{([^}]*)\}/)?.[1] ?? '';
  const media = CSS.match(/@media \(min-width: 60rem\)\s*\{\s*\[data-scene="macheta"\]\s*\{([^}]*)\}/)?.[1] ?? '';
  const val = (block, name) => {
    const line = block.split(';').map((s) => s.trim()).find((s) => s.startsWith(`--${name}:`));
    return Number(line?.slice(name.length + 3).trim().replace('cqw', ''));
  };
  assert.equal(val(root, 'lift'), LIFT_CQW.mobile);
  assert.equal(val(root, 'drop'), DROP_CQW.mobile);
  assert.equal(val(media, 'lift'), LIFT_CQW.desktop);
  assert.equal(val(media, 'drop'), DROP_CQW.desktop);
});

// Valorile din macheta-geometry.js care rămân și în CSS: fiecare apariție e comparată cu constanta (mutație: schimbă
// un unghi, o ridicare sau o cutie doar în CSS și testele pică). Nicio constantă nu rămâne doar ca documentație.
const all = (re) => [...CSS.matchAll(re)];

test('macheta.css: fiecare rotație a machetei e (PHI, THETA) din macheta-geometry.js', () => {
  const poses = all(/rotateX\((-?[\d.]+)deg\) rotateZ\((-?[\d.]+)deg\)/g).map((m) => [Number(m[1]), Number(m[2])]);
  const tilted = poses.filter(([x, z]) => x !== 0 || z !== 0);
  assert.equal(tilted.length, 5, 'foaie, plan, două cadre de animație (land) și cadrul final al foilor');
  for (const pose of tilted) assert.deepEqual(pose, [PHI_DEG, THETA_DEG]);
  assert.equal(poses.length - tilted.length, 2, 'starea culcată (0deg) apare de două ori: starea de start și cadrul `from`');
});

test('macheta.css: foaia și planul clădirii au cutia SHEET_BOX; tabla are raportul MODEL_RATIO', () => {
  const block = CSS.match(/\.sheet,\s*\[data-scene="macheta"\] \.bplane\s*\{([^}]*)\}/)?.[1] ?? '';
  assert.equal(Number(block.match(/\bleft:\s*([\d.]+)%/)?.[1]) / 100, SHEET_BOX.left);
  assert.equal(Number(block.match(/\btop:\s*([\d.]+)%/)?.[1]) / 100, SHEET_BOX.top);
  assert.equal(Number(block.match(/\bwidth:\s*([\d.]+)%/)?.[1]) / 100, SHEET_BOX.size);
  const ratio = CSS.match(/aspect-ratio:\s*(\d+)\s*\/\s*(\d+)/);
  assert.ok(ratio, 'tabla are aspect-ratio');
  assert.equal(Number(ratio[2]) / Number(ratio[1]), MODEL_RATIO);
});

test('macheta.css: nivelul clădirii (BUILDING_LEVEL) și ridicarea de start (START_RISE_CQW) sunt cele din geometrie', () => {
  const levels = all(/calc\((\d+) \* var\(--lift\) \* -1/g).map((m) => Number(m[1]));
  assert.equal(levels.length, 3, 'planul, cadrul `from` și cadrul `to` din macheta-land');
  for (const level of levels) assert.equal(level, BUILDING_LEVEL);
  const rises = all(/translateY\(-([\d.]+)cqw\)/g).map((m) => Number(m[1]));
  assert.equal(rises.length, 2, 'starea de start și cadrul `from` din macheta-assemble');
  for (const rise of rises) assert.equal(rise, START_RISE_CQW);
  assert.equal(all(/calc\(\d+ \* var\(--lift\) \* -1 - var\(--drop\)\)/g).length, 1);
});

test('MachetaScene.astro: poziția și înălțimea corpurilor vin din BOXES, nu din CSS', () => {
  const scene = read('../src/components/MachetaScene.astro');
  assert.match(scene, /style=\{boxStyle\(box\)\}/);
  assert.match(scene, /left:\$\{pct\(box\.left\)\};top:\$\{pct\(box\.top\)\};width:\$\{pct\(box\.width\)\};height:\$\{pct\(box\.height\)\};--h:\$\{box\.h\}cqw/);
  assert.doesNotMatch(CSS, /\.box-(main|wing)|--h:\s*[\d.]+cqw/);
  for (const b of BOXES) assert.ok(b.left + b.width <= 1 && b.top + b.height <= 1 && b.h > 0, b.id);
});
