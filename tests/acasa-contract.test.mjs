// Contractele paginii Acasă găsite la verificarea independentă (QA T13): legăturile CTA, ascultătorul `cta_click` și
// sincronul dintre constantele din macheta-geometry.js și variabilele din macheta.css.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DROP_CQW, LIFT_CQW } from '../src/lib/macheta-geometry.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const INDEX = read('../src/pages/index.astro');
const HOME_LINKS = read('../src/lib/home-links.js');
const CSS = read('../src/styles/macheta.css');

test('Acasă: fiecare CTA duce la interesul lui (oferta, educatie) prin variabila potrivită', () => {
  assert.match(INDEX, /const offerHref = interestHref\('oferta', where\);/);
  assert.match(INDEX, /const educationHref = interestHref\('educatie', where\);/);
  assert.match(INDEX, /href=\{offerHref\} data-cta-id="solicita_oferta" data-cta-loc="hero"/);
  assert.match(INDEX, /href=\{educationHref\} data-cta-id="participa_educatie" data-cta-loc="impact"/);
});

test('Acasă: parametrul din link e cel citit de formular (interes), nu alt nume', () => {
  assert.match(HOME_LINKS, /`\?interes=\$\{encodeURIComponent\(interest\)\}`/);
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
