import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { infiniteOffenders } from './motion-guard-helpers.mjs';
import { CHOREO, MEDIA, MOTION_CLASS, REVEAL, REVEALED_CLASS, initMotion } from '../src/lib/motion-system.ts';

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
  assert.match(LIB, /dataset\.revealRole/);
  assert.match(LIB, /planSection\(first\)/);
});

test('valorile standard ale aparițiilor la scroll', () => {
  // REVEAL e derivat din MOTION (tokenii v2): power4.out, 0,6 s, y 24 (titlu) / 12 (text), decalaj 0,08 s
  assert.match(LIB, /y: MOTION\.riseLead,/);
  assert.match(LIB, /ySupport: MOTION\.riseSupport,/);
  assert.match(LIB, /duration: MOTION\.enter,/);
  assert.match(LIB, /ease: MOTION\.ease,/);
  assert.match(LIB, /start: 'top 96%'/);
  assert.equal(REVEAL.start, 'top 96%');
  assert.ok(!('startRatio' in REVEAL));
  // golul „în ecran, dar invizibil” (lot 3): declanșatorul secțiunii și al lotului sunt aproape de muchia de jos, lotul se adună repede
  assert.equal(CHOREO.batchStart, REVEAL.start);
  assert.match(LIB, /batchStart: REVEAL\.start,/);
  assert.ok(CHOREO.batchInterval <= 0.05);
  assert.match(LIB, /interval: CHOREO\.batchInterval,/);
  assert.match(LIB, /stagger: MOTION\.beat/);
  assert.match(LIB, /once: true/);
  assert.deepEqual(
    { y: REVEAL.y, ySupport: REVEAL.ySupport, duration: REVEAL.duration, ease: REVEAL.ease, stagger: REVEAL.stagger },
    { y: 24, ySupport: 12, duration: 0.6, ease: 'power4.out', stagger: 0.08 },
  );
});

test('fiecare element primește is-revealed la terminarea tween-ului lui (fără gol de lot); ce e deja în viewport rămâne vizibil', () => {
  // un tween per element, nu un tween cu stagger al cărui onComplete vine după clearProps-ul copiilor
  // (întârzierea vine din planSection, pe element)
  assert.match(LIB, /\n\s*delay,\n/);
  assert.match(LIB, /onComplete: \(\) => b\.el\.classList\.add\(REVEALED_CLASS\)/);
  assert.doesNotMatch(LIB, /\n\s*stagger,\n/);
  // marcarea celor din viewport se face ÎNAINTE de js-motion
  assert.ok(LIB.indexOf('pending.push({ ...b') < LIB.indexOf('classList.add(MOTION_CLASS)'));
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
  // (excepție: plasa tripticului din hero, `html.motion-ok:not(.js-motion)`, care ACOPERĂ cu cortina, nu ascunde conținut)
  const hidden = CSS.split('\n').filter((l) => /\[data-reveal/.test(l) && !/html\.js-motion|html\.motion-ok:not\(\.js-motion\) \[data-reveal-hero\]/.test(l));
  assert.deepEqual(hidden, []);
});

test('doar transform și opacity: fără transition: all, fără proprietăți de layout în animații', () => {
  assert.doesNotMatch(LIB, /transition: *all/);
  assert.doesNotMatch(CSS, /transition:\s*all/);
  assert.doesNotMatch(LIB, /\b(top|left|width|height|margin)\s*:/);
});

test('BaseLayout: un singur script de mișcare, fără JS inline nou, fără buton de pauză', () => {
  assert.match(LAYOUT, /import \{ initMotion \} from '\.\.\/lib\/motion-system'/);
  assert.doesNotMatch(LAYOUT, /\bmotion\??: boolean|motion = (true|false),/);
  // Decizia clientului (16.12): fără buton de pauză, nici în layout, nici pe Acasă.
  assert.doesNotMatch(LAYOUT, /MotionToggle/);
  assert.doesNotMatch(read('src/pages/index.astro'), /MotionToggle/);
  assert.equal(LAYOUT.match(/^ *<script>$/gm).length, 2, 'Lenis și mișcare: pachetate, fără is:inline');
  // Singura excepție: scriptul extern Cloudflare Web Analytics (`src={BEACON_SRC}`, fără corp, deci fără JS inline).
  const inlineLines = LAYOUT.split('\n').filter((line) => line.includes('is:inline'));
  assert.equal(inlineLines.length, 1, 'un singur is:inline în layout');
  assert.match(inlineLines[0], /<script is:inline defer src=\{BEACON_SRC\} data-cf-beacon=\{beaconAttribute\(analyticsToken\)\}><\/script>/);
});

test('fără pauză globală: nici clasa motion-paused, nici evenimentul, nici modulul motion-pause', () => {
  assert.doesNotMatch(LIB, /onMotionPause|isPaused|motion-pause/);
  assert.doesNotMatch(CSS, /motion-paused/);
  assert.doesNotMatch(read('src/styles/macheta.css'), /motion-paused/);
  assert.ok(!readdirSync(new URL('../src/lib/', import.meta.url)).includes('motion-pause.js'));
  assert.ok(!readdirSync(new URL('../src/components/', import.meta.url)).includes('MotionToggle.astro'));
});

// Toate tipurile de pagină au mișcare comună (data-reveal*, intrare de text), fără transition-all.
const PAGES = {
  home: ['src/pages/index.astro', 'src/components/CaptureForm.astro'],
  legal: ['src/components/LegalDoc.astro', ...readdirSync(new URL('../src/pages/legal', import.meta.url)).map((f) => `src/pages/legal/${f}`)],
  404: ['src/components/NotFoundPage.astro'],
};

test('paginile nu opresc mișcarea: niciun motion={false} și BaseLayout fără prop-ul motion', () => {
  for (const files of Object.values(PAGES)) for (const f of files) assert.doesNotMatch(read(f), /motion=\{false\}/, f);
  assert.doesNotMatch(read('src/pages/index.astro'), /<BaseLayout motion/);
});

test('pe fiecare tip de pagină există mișcare comună (data-reveal*; intrarea paginii e fade-ul View Transition) și fără transition-all', () => {
  for (const [name, files] of Object.entries(PAGES)) {
    const src = files.map(read).join('\n');
    if (name !== '404') assert.match(src, /data-reveal/, name);
    assert.doesNotMatch(src, /page-enter/, `${name}: hero-ul e static, fără page-enter`);
    assert.doesNotMatch(src, /transition-all|transition: *all/, name);
  }
});

test('hero-ul e static pe toate paginile: nicio clasă page-enter, niciun pageEnter în CSS; hero-enter / enter-* rămân etichete', () => {
  for (const files of Object.values(PAGES)) {
    for (const f of files) assert.doesNotMatch(read(f), /page-enter/, f);
  }
  assert.doesNotMatch(CSS.replace(/\/\*[\s\S]*?\*\//g, ''), /page-enter|pageEnter/);
  // etichetele semantice rămân în marcaj (LegalDoc, NotFoundPage), fără stil
  for (const f of ['src/components/LegalDoc.astro', 'src/components/NotFoundPage.astro']) assert.match(read(f), /\bhero-enter\b/, f);
  assert.doesNotMatch(CSS, /\.(hero-enter|enter-[a-z]+) \{/);
});

test('paragrafele legale nu se animă individual: data-reveal doar pe secțiuni și pe blocul final', () => {
  for (const f of PAGES.legal) {
    for (const m of read(f).matchAll(/<[a-z0-9]+ [^>]*data-reveal[^>]*>/g)) assert.match(m[0], /^<(section|div) /, `${f}: ${m[0]}`);
  }
});

test('alreadyReached: tot ce e în viewport (inclusiv banda 96-100%) rămâne vizibil; 96% doar pentru start', () => {
  assert.match(LIB, /function alreadyReached\(el: HTMLElement\): boolean \{\s*return el\.getBoundingClientRect\(\)\.top < window\.innerHeight;/);
  assert.doesNotMatch(LIB, /startRatio/);
});

test('intrarea paginii e doar fade-ul View Transition (--t-base, --ease-signature), pe toate paginile, fără excepție pentru hero', () => {
  assert.match(CSS, /::view-transition-new\(root\) \{\s*animation: vt-fade-in var\(--t-base\) var\(--ease-signature\) both;/);
  assert.doesNotMatch(CSS, /html:has\([^)]*\)::view-transition-new\(root\)/);
});

test('fără linia infinită moștenită: nici în sistemul de mișcare, nici în antet, nici în CSS', () => {
  const nav = read('src/components/NavBar.astro');
  for (const [name, text] of [['motion-system.ts', LIB], ['global.css', CSS], ['NavBar.astro', nav]]) {
    assert.doesNotMatch(text, /infinite[-_]?line/i, name);
  }
});

// Gardă WCAG 2.2.2 (ADR-0014): fără buton de pauză, nicio mișcare automată nu are voie să treacă de 5 s sau să se repete.
// Dacă apare una, se adaugă și controlul de pauză, într-un ADR nou.
// Directoarele și extensiile scanate de garda WCAG 2.2.2, fixate explicit: scoaterea lui `public/js` (sau a lui `src`) din
// listă pică testul de mai jos, nu trece neobservată.
const SCANNED = [
  ['src', ['.css', '.astro', '.ts', '.js']],
  ['public/js', ['.js']],
];
test('WCAG 2.2.2: garda scanează src (css, astro, ts, js) și public/js (js), explicit', () => {
  assert.deepEqual(SCANNED, [
    ['src', ['.css', '.astro', '.ts', '.js']],
    ['public/js', ['.js']],
  ]);
  const files = SCANNED.flatMap(([dir, exts]) =>
    readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true }).filter((f) => exts.some((e) => f.endsWith(e))).map((f) => `${dir}/${f}`),
  );
  assert.ok(files.some((f) => f.startsWith('public/js/')), 'public/js are fișiere scanate');
  assert.ok(files.some((f) => f.endsWith('.astro')) && files.some((f) => f.endsWith('.css')), 'src are .astro și .css scanate');
});

test('WCAG 2.2.2 (ADR-0014): fără animații infinite, repeat -1, yoyo, video cu loop/autoplay', () => {
  const files = (dir, exts) =>
    readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true })
      .filter((f) => exts.some((e) => f.endsWith(e)))
      .map((f) => `${dir}/${f}`);
  const offenders = [];
  // src/** și public/js/**: orice `infinite` în .css; în .astro doar în <style>, <script>, style=… (nu în textul paginii);
  // `iterations: Infinity` / animation…= "infinite" în .ts/.js; clasele Tailwind (animate-spin|ping|pulse|bounce, clase
  // arbitrare cu infinite) peste tot. Regulile: tests/motion-guard-helpers.mjs, verificate pe fixture-uri în memorie în
  // tests/motion-guard.test.mjs.
  for (const f of SCANNED.flatMap(([dir, exts]) => files(dir, exts))) offenders.push(...infiniteOffenders(f, read(f)));
  for (const f of [...files('src', ['.ts', '.js']), ...files('public/js', ['.js'])]) {
    const text = read(f);
    if (/repeat:\s*-1/.test(text)) offenders.push(`${f}: repeat: -1`);
    if (/yoyo/.test(text)) offenders.push(`${f}: yoyo`);
  }
  for (const f of files('src', ['.astro', '.html', '.md'])) {
    for (const tag of read(f).match(/<video\b[^>]*>/gi) ?? []) {
      if (/\b(loop|autoplay)\b/i.test(tag)) offenders.push(`${f}: ${tag}`);
    }
  }
  assert.deepEqual(offenders, [], `mișcare automată fără control de pauză (vezi ADR-0014 în docs/DECISIONS.md): ${offenders.join('; ')}`);
});

// Fotografiile decorative: tiparul A (baleiaj, `data-reveal-media`) și C (triptic, `data-reveal-media-group`), ADR-0022.
test('foto A: cortina 0,9 s power4.out, linia de 1 px, imaginea 1,06→1 în 0,9 s power4.out; totul ≤ 1,2 s, fără buclă', () => {
  assert.deepEqual(MEDIA.curtain, { duration: 0.9, ease: 'power4.out' });
  // v2: cortina și imaginea au aceeași durată (0,9 s) și aceeași curbă, deci se termină împreună
  assert.deepEqual(MEDIA.image, { from: 1.06, duration: 0.9, ease: 'power4.out' });
  assert.equal(MEDIA.image.duration, MEDIA.curtain.duration);
  assert.equal(MEDIA.image.ease, MEDIA.curtain.ease);
  assert.deepEqual(MEDIA.scan, { fadeIn: 0.12, fadeOut: 0.3, fadeOutAt: 0.75 });
  assert.ok(MEDIA.image.duration <= 1.2 && MEDIA.curtain.duration <= 1.2);
  assert.match(LIB, /fromTo\(curtain, \{ scaleY: 1 \}, \{ scaleY: 0, transformOrigin: '50% 100%'/);
  assert.match(LIB, /fromTo\(img, \{ scale: MEDIA\.image\.from \}, \{ scale: 1, [^}]*clearProps: 'transform' \}/);
  assert.match(LIB, /fromTo\(scan, \{ y: 0 \}, \{ y: h,/);
  // înălțimea pentru linie se citește o singură dată, înainte de timeline-ul panoului
  assert.equal(LIB.match(/getBoundingClientRect\(\)\.height/g)?.length, 1);
  // fără clip-path, paralaxă sau efect la hover pe fotografii
  assert.doesNotMatch(LIB.slice(LIB.indexOf('export const MEDIA'), LIB.indexOf('export function initMotion')), /clip-?path|parallax|mouseenter|mouseover|hover/i);
});

test('foto A: același mecanism ca [data-reveal] (REVEAL.start, once: true, „deja în ecran” = stare finală, is-revealed la final)', () => {
  assert.match(LIB, /\[data-reveal-media\], \[data-reveal-media-group\]'\)/);
  // intră din planul secțiunii (decalaj +80 ms, fără urcare) sau din lotul de sub primul ecran
  assert.match(LIB, /if \(b\.kind === 'frame'\) return revealMedia\(b\.el, delay\)/);
  assert.match(LIB, /ScrollTrigger\.create\(\{\s*trigger: trigger\.el,\s*start: REVEAL\.start,\s*once: true,/);
  assert.match(LIB, /gsap\.timeline\(\{ delay, onComplete: \(\) => frame\.classList\.add\(REVEALED_CLASS\) \}\)/);
  // marcarea „deja în ecran” se face înainte de js-motion, ca la celelalte
  assert.ok(LIB.indexOf('b.el.classList.add(REVEALED_CLASS)') < LIB.indexOf('classList.add(MOTION_CLASS)'));
  // iese devreme la reduced-motion, deci cortina rămâne la valorile implicite (scaleY 0)
  assert.ok(LIB.indexOf('if (prefersReducedMotion()) return;') < LIB.indexOf("'[data-reveal], [data-reveal-item], [data-reveal-media]"));
});

test('foto C: un singur declanșator pe container, trei panouri decalate 0 / 110 / 190 ms, cortine și imagini 0,9 s', () => {
  assert.deepEqual(MEDIA.triptych, { curtain: 0.9, image: 0.9, delays: [0, 0.11, 0.19] });
  assert.ok(MEDIA.triptych.image <= 1.2 && MEDIA.triptych.delays.at(-1) + MEDIA.triptych.curtain <= 1.2);
  // sub primul ecran intră ca orice bloc (planul secțiunii / lotul); un singur punct de pornire pe container
  assert.match(LIB, /if \(b\.kind === 'group'\) return revealMediaGroup\(b\.el, delay\)/);
  assert.match(LIB, /gsap\.timeline\(\{ delay, onComplete: \(\) => group\.classList\.add\(REVEALED_CLASS\) \}\)/);
  assert.equal(LIB.match(/revealMediaGroup\(/g)?.length, 3, 'definiția + planul + hero la încărcare');
});

test('foto C: rulează la încărcare când e în primul ecran (media din hero e exceptată de la „deja în ecran”)', () => {
  assert.match(LIB, /else if \(b\.kind === 'group' && b\.el\.hasAttribute\('data-reveal-hero'\)\) \{\s*heroNow\.push\(b\.el\);/);
  // pornește după js-motion (cortina e deja la scaleY 1), fără decalaj, nu printr-un ScrollTrigger
  assert.match(LIB, /heroPlay\.forEach\(\(el\) => revealMediaGroup\(el\)\)/);
  assert.ok(LIB.indexOf('classList.add(MOTION_CLASS)') < LIB.indexOf('heroPlay.forEach'));
  // C14/C19: decizia plasei se ia ÎNAINTE de js-motion (care oprește animația plasei), din animație, nu din performance.now() singur;
  // dacă fade-ul e în curs, js-motion și is-revealed așteaptă `finished`
  assert.ok(LIB.indexOf('curtainFailsafe(el)') < LIB.indexOf('classList.add(MOTION_CLASS)'));
  assert.match(LIB, /getComputedTiming\(\)\.progress/);
  assert.doesNotMatch(LIB, /\.phase\b/);
  assert.match(LIB, /Promise\.allSettled\(fading\)\.then\(start\)/);
  assert.match(read('src/pages/tehnologii.astro'), /data-reveal-media-group data-reveal-hero/);
  // ultimul panou: decalaj 0,19 s + 0,9 s = 1,09 s <= 1,2 s
  assert.ok(MEDIA.triptych.delays.at(-1) + MEDIA.triptych.curtain <= 1.2);
});

test('foto: CSS-ul — cortina și linia sunt scaleY(0)/opacity 0 implicit; acoperă imaginea doar sub html.js-motion, screen și no-preference', () => {
  const body = (selector) => {
    const at = CSS.indexOf(`\n${selector} {`);
    assert.notEqual(at, -1, selector);
    return CSS.slice(at, CSS.indexOf('}', at));
  };
  assert.match(body('.photo-curtain,\n.photo-scan'), /opacity: 0;/);
  assert.match(body('.photo-curtain'), /transform: scaleY\(0\);/);
  // Linia își animă doar `y` și opacitatea: cu scaleY(0) implicit ar rămâne de 0 px înălțime și nu s-ar vedea niciodată.
  assert.doesNotMatch(body('.photo-scan'), /transform/);
  assert.doesNotMatch(body('.photo-curtain,\n.photo-scan'), /transform/);
  const block = CSS.match(/@media screen and \(prefers-reduced-motion: no-preference\) \{\s*html\.js-motion \[data-reveal-media\]:not\(\.is-revealed\) \.photo-curtain,\s*html\.js-motion \[data-reveal-media-group\]:not\(\.is-revealed\) \.photo-curtain \{([^}]*)\}/);
  assert.ok(block, 'regula de pornire a cortinei');
  assert.match(block[1], /transform: scaleY\(1\);/);
  assert.match(block[1], /opacity: 1;/);
  // doar transform și opacity în regulile fotografiilor, inclusiv în cadrul „Panoul”
  const from = CSS.indexOf('.photo {');
  const to = CSS.indexOf('/* Tranziții între pagini');
  assert.ok(from !== -1 && to > from, 'blocul fotografiilor din global.css');
  const panel = readFileSync(new URL('../src/styles/photo-panel.css', import.meta.url), 'utf8');
  assert.doesNotMatch(CSS.slice(from, to) + panel, /clip-path|filter:|transition/);
});
