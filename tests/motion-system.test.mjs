import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { MOTION_CLASS, REVEAL, REVEALED_CLASS, initMotion } from '../src/lib/motion-system.ts';

// Contract pe sursă pentru sistemul comun de mișcare (src/lib/motion-system.ts, global.css, BaseLayout), ADR-0009.
// Măsurătoarea reală (hover, capturi) se face în browser; aici se păzesc atributele, clasele și garanțiile de accesibilitate.
const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const LIB = read('src/lib/motion-system.ts');
const CSS = read('src/styles/global.css');
const LAYOUT = read('src/layouts/BaseLayout.astro');

test('modulul se încarcă fără DOM (window/document se folosesc doar în funcții) și exportă contractul', () => {
  assert.equal(typeof initMotion, 'function');
  assert.equal(MOTION_CLASS, 'js-motion');
  assert.equal(REVEALED_CLASS, 'is-revealed');
  assert.equal(typeof REVEAL, 'object');
});

test('mecanismul: atributele data-reveal, data-reveal-stagger, data-reveal-item și data-reveal-y', () => {
  for (const attr of ['[data-reveal]', '[data-reveal-stagger]', '[data-reveal-item]']) {
    assert.ok(LIB.includes(attr), attr);
  }
  assert.match(LIB, /dataset\.revealY/);
  assert.match(LIB, /dataset\.revealStagger/);
});

test('valorile standard ale aparițiilor la scroll', () => {
  assert.match(LIB, /y: 28,/);
  assert.match(LIB, /duration: 0\.65,/);
  assert.match(LIB, /ease: 'power3\.out'/);
  assert.match(LIB, /start: 'top 88%'/);
  assert.match(LIB, /stagger: 0\.08/);
  assert.match(LIB, /once: true/);
});

test('fiecare element primește is-revealed la terminarea tween-ului lui (fără gol de lot); ce e deja în viewport rămâne vizibil', () => {
  // un tween per element, nu un tween cu stagger al cărui onComplete vine după clearProps-ul copiilor
  assert.match(LIB, /delay: i \* stagger/);
  assert.match(LIB, /onComplete: \(\) => \{\s*running\.delete\(tween\);\s*el\.classList\.add\(REVEALED_CLASS\);/);
  assert.doesNotMatch(LIB, /\n\s*stagger,\n/);
  // marcarea celor din viewport se face ÎNAINTE de js-motion
  assert.ok(LIB.indexOf('pendingSingles = singles.filter') < LIB.indexOf('classList.add(MOTION_CLASS)'));
  assert.match(LIB, /alreadyReached/);
});

test('după apariție nu rămâne transform inline (hover CSS poate muta elementul)', () => {
  assert.match(LIB, /clearProps: 'opacity,transform'/);
  assert.match(LIB, /REVEALED_CLASS = 'is-revealed'/);
});

test('clasa js-motion se pune din script și doar fără prefers-reduced-motion', () => {
  assert.match(LIB, /MOTION_CLASS = 'js-motion'/);
  assert.match(LIB, /classList\.add\(MOTION_CLASS\)/);
  assert.match(LIB, /if \(prefersReducedMotion\(\)\) return;/);
  assert.match(LIB, /prefers-reduced-motion: reduce/);
});

test('starea ascunsă există doar sub html.js-motion și în no-preference (fără JS totul e vizibil)', () => {
  // „screen and”: la tipărire (Salvează ca PDF) nimic nu rămâne ascuns
  const m = CSS.match(/@media screen and \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}\n/);
  assert.ok(m, 'blocul screen + no-preference lipsește');
  assert.match(m[1], /html\.js-motion \[data-reveal\]:not\(\.is-revealed\)/);
  assert.match(m[1], /html\.js-motion \[data-reveal-item\]:not\(\.is-revealed\)/);
  assert.match(m[1], /opacity: 0;/);
  // Nicio regulă care ascunde [data-reveal*] în afara lui html.js-motion
  const hidden = CSS.split('\n').filter((l) => /\[data-reveal/.test(l) && !/html\.js-motion/.test(l));
  assert.deepEqual(hidden, []);
});

test('doar transform și opacity: fără transition: all, fără proprietăți de layout în animații', () => {
  assert.doesNotMatch(LIB, /transition: *all/);
  assert.doesNotMatch(CSS, /transition:\s*all/);
  assert.doesNotMatch(LIB, /\b(top|left|width|height|margin)\s*:/);
});

test('BaseLayout: un singur script de mișcare, fără JS inline nou, MotionToggle pe toate paginile', () => {
  assert.match(LAYOUT, /import \{ initMotion \} from '\.\.\/lib\/motion-system'/);
  // MotionToggle e pe toate paginile (fără prop-ul `motion`); nu există alt buton fix sub el
  assert.doesNotMatch(LAYOUT, /\bmotion\??: boolean|motion = (true|false),/);
  // T14b: layout-ul nu mai randează butonul; îl include pagina cu animație (Acasă), lângă scenă.
  assert.doesNotMatch(LAYOUT, /MotionToggle/);
  assert.match(read('src/pages/index.astro'), /<MotionToggle lang=\{lang\} \/>/);
  assert.equal(LAYOUT.match(/^ *<script>$/gm).length, 2, 'Lenis și mișcare: pachetate, fără is:inline');
  assert.doesNotMatch(LAYOUT, /is:inline/);
});

test('pauza globală: aparițiile în curs se finalizează, cele viitoare apar instant', () => {
  assert.match(LIB, /onMotionPause/);
  assert.match(LIB, /isPaused\(\)/);
  assert.match(LIB, /progress\(1\)/);
});

// Toate tipurile de pagină au mișcare comună (data-reveal*, intrare de text), butonul de pauză (motion implicit),
// fără transition-all.
const PAGES = {
  home: ['src/pages/index.astro', 'src/components/CaptureForm.astro'],
  legal: ['src/components/LegalDoc.astro', ...readdirSync(new URL('../src/pages/legal', import.meta.url)).map((f) => `src/pages/legal/${f}`)],
  404: ['src/components/NotFoundPage.astro'],
};

test('paginile nu opresc butonul de pauză: niciun motion={false} și BaseLayout fără prop-ul motion', () => {
  for (const files of Object.values(PAGES)) for (const f of files) assert.doesNotMatch(read(f), /motion=\{false\}/, f);
  assert.doesNotMatch(read('src/pages/index.astro'), /<BaseLayout motion/);
});

test('pe fiecare tip de pagină există mișcare comună (data-reveal*, page-enter) și fără transition-all', () => {
  for (const [name, files] of Object.entries(PAGES)) {
    const src = files.map(read).join('\n');
    assert.match(src, /data-reveal|page-enter/, name);
    assert.doesNotMatch(src, /transition-all|transition: *all/, name);
  }
});

test('textul de intrare (page-enter) are mereu și hero-enter, exclus din regula de pauză', () => {
  for (const files of Object.values(PAGES)) {
    for (const f of files) {
      for (const m of read(f).matchAll(/class="[^"]*\bpage-enter\b[^"]*"/g)) assert.match(m[0], /\bhero-enter\b/, `${f}: ${m[0]}`);
    }
  }
  assert.match(CSS, /\.page-enter \{\s*animation: pageEnter [^;]*cubic-bezier\(0\.215, 0\.61, 0\.355, 1\)[^;]*backwards;/);
  assert.match(CSS, /prefers-reduced-motion: reduce\), print \{\s*\.page-enter \{\s*animation: none;\s*opacity: 1;/);
});

test('paragrafele legale nu se animă individual: data-reveal doar pe secțiuni și pe blocul final', () => {
  for (const f of PAGES.legal) {
    for (const m of read(f).matchAll(/<[a-z0-9]+ [^>]*data-reveal[^>]*>/g)) assert.match(m[0], /^<(section|div) /, `${f}: ${m[0]}`);
  }
});

test('alreadyReached: tot ce e în viewport (inclusiv banda 88-100%) rămâne vizibil; 88% doar pentru start', () => {
  assert.match(LIB, /function alreadyReached\(el: HTMLElement\): boolean \{\s*return el\.getBoundingClientRect\(\)\.top < window\.innerHeight;/);
  assert.doesNotMatch(LIB, /innerHeight \* REVEAL\.startRatio/);
});

test('page-enter: estompare + alunecare, fără întârziere, aceeași mișcare pentru toate elementele', () => {
  const kf = CSS.match(/@keyframes pageEnter \{([\s\S]*?)\n  \}/)[1];
  assert.match(kf, /from \{ opacity: 0; transform: translateY\(var\(--enter-y, 16px\)\); \}/);
  assert.doesNotMatch(kf, /\bto\b/);
  const rules = CSS.match(/\.page-enter \{[^}]*\}|\.enter-[a-z]+ \{[^}]*\}/g).join('\n');
  assert.doesNotMatch(rules, /delay/);
  assert.match(rules, /animation: pageEnter var\(--enter-dur, 0\.6s\) cubic-bezier\(0\.215, 0\.61, 0\.355, 1\) backwards/);
  // enter-* sunt etichete fără stil
  assert.doesNotMatch(CSS, /\.enter-[a-z]+ \{/);
  assert.match(CSS, /prefers-reduced-motion: reduce\), print \{\s*\.page-enter \{\s*animation: none;\s*opacity: 1;/);
});

test('MotionToggle: vizibil (WCAG 2.2.2), ascuns doar la prefers-reduced-motion', () => {
  const toggle = read('src/components/MotionToggle.astro');
  const css = /<style>([\s\S]*?)<\/style>/.exec(toggle)?.[1] ?? '';
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*display:\s*none/);
  assert.doesNotMatch(css.replace(/@media \(prefers-reduced-motion: reduce\)[\s\S]*$/, ''), /display:\s*none/);
  assert.doesNotMatch(toggle, /whatsapp|data-lowered/i);
});

// Runda 3 (QA): fix jos-stânga, butonul acoperea conținut (38 de poziții la 768 px; 19-22 la 960-1440 px, 0 abia la
// 1920 px). Nu există un breakpoint rezonabil de la care să nu acopere nimic, deci stă în flux, lângă scenă, la toate
// lățimile (toggle-overlap la 320, 375, 768 și 1280: 0 intersecții).
test('MotionToggle: în flux lângă scenă la toate lățimile, fără poziționare fixă', () => {
  const cls = /class="(motion-toggle[^"]*)"/.exec(read('src/components/MotionToggle.astro'))?.[1].split(/\s+/) ?? [];
  assert.ok(cls.includes('static'), 'static');
  assert.ok(!cls.some((c) => /(^|:)(fixed|sticky|absolute)$/.test(c)), 'fără fixed/sticky/absolute');
});

test('fără linia infinită moștenită: nici în sistemul de mișcare, nici în antet, nici în CSS', () => {
  const nav = read('src/components/NavBar.astro');
  for (const [name, text] of [['motion-system.ts', LIB], ['global.css', CSS], ['NavBar.astro', nav]]) {
    assert.doesNotMatch(text, /infinite[-_]?line/i, name);
  }
});
