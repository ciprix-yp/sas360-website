// Garda WCAG 2.2.2 (ADR-0014), regulile ei pe fixture-uri în memorie: câte un caz pozitiv și unul negativ pe regulă.
// Garda pe codul real e în motion-system.test.mjs; aici se păzește că regulile prind ce trebuie și nu dau fals pozitiv.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { astroContexts, infiniteOffenders, literalMotionOffenders, reducedMotionDecls, tailwindInfiniteClasses } from './motion-guard-helpers.mjs';

test('Tailwind: animate-spin, -ping, -pulse, -bounce se prind ca clase întregi, și cu variante', () => {
  for (const cls of ['animate-spin', 'animate-ping', 'animate-pulse', 'animate-bounce']) {
    assert.deepEqual(tailwindInfiniteClasses(`<div class="p-2 ${cls} text-fg"></div>`), [cls], cls);
  }
  assert.deepEqual(tailwindInfiniteClasses('<i class="hover:animate-spin md:!animate-pulse"></i>'), ['animate-spin', 'animate-pulse']);
  assert.deepEqual(tailwindInfiniteClasses("const c = cond ? 'animate-bounce' : '';"), ['animate-bounce']);
  assert.deepEqual(infiniteOffenders('src/components/X.astro', '<span class="animate-ping"></span>'), ['src/components/X.astro: animate-ping']);
  assert.deepEqual(infiniteOffenders('src/lib/x.ts', "el.className = 'animate-spin';"), ['src/lib/x.ts: animate-spin']);
});

test('Tailwind: nu se prind subșiruri ale altor cuvinte sau clase (animate-spinner, no-animate-spin, animate-pulse-slow)', () => {
  for (const text of [
    '<div class="animate-spinner"></div>',
    '<div class="no-animate-spin"></div>',
    '<div class="animate-pulse-slow"></div>',
    '<p>Un text despre animate-spin-uri sau animate-pings.</p>',
    '<div class="data-animate-bounce"></div>',
    '<div class="animate-none animate-fade"></div>',
  ]) {
    assert.deepEqual(tailwindInfiniteClasses(text), [], text);
  }
});

test('infinite: se prinde în animation, animation-iteration-count (.css), în <style> din .astro și în style=""', () => {
  assert.deepEqual(infiniteOffenders('src/styles/a.css', '.a { animation: spin 1s linear infinite; }'), ['src/styles/a.css: infinite']);
  assert.deepEqual(infiniteOffenders('src/styles/a.css', '.a { animation-iteration-count: infinite; }'), ['src/styles/a.css: infinite']);
  assert.deepEqual(infiniteOffenders('src/styles/a.css', '.a { -webkit-animation: x 2s INFINITE; }'), ['src/styles/a.css: infinite']);
  assert.deepEqual(
    infiniteOffenders('src/pages/p.astro', '<p>Text</p>\n<style>\n.a { animation: pulse 2s ease infinite; }\n</style>'),
    ['src/pages/p.astro: infinite'],
  );
  assert.deepEqual(infiniteOffenders('src/pages/p.astro', '<div style="animation: x 1s infinite"></div>'), ['src/pages/p.astro: infinite']);
  assert.deepEqual(infiniteOffenders('src/pages/p.astro', "<div style='animation-iteration-count:infinite'></div>"), ['src/pages/p.astro: infinite']);
});

test('infinite: nu dă fals pozitiv pe textul paginii, pe comentarii de text sau pe alte proprietăți', () => {
  // cuvântul din text (inclusiv lângă un <style> fără infinite)
  assert.deepEqual(infiniteOffenders('src/pages/p.astro', '<p>Resursele nu sunt infinite, deci planificăm.</p>'), []);
  assert.deepEqual(infiniteOffenders('src/pages/p.astro', '<h2 class="text-fg">O listă infinite de cerințe</h2>\n<style>.a { color: red; }</style>'), []);
  assert.deepEqual(infiniteOffenders('src/pages/p.astro', '<p title="infinite" style="color: red">x</p>'), []);
  // animație finită și alte proprietăți
  assert.deepEqual(infiniteOffenders('src/styles/a.css', '.a { animation: pageEnter 0.6s ease backwards; animation-iteration-count: 1; }'), []);
  assert.deepEqual(infiniteOffenders('src/styles/a.css', '/* nu folosim infinite aici */ .a { color: red; }'), []);
  assert.deepEqual(infiniteOffenders('src/styles/a.css', '.a { --infinitely-long: 1; }'), []);
  // în .ts/.js: cuvântul singur, în afara unei proprietăți de animație, nu contează
  assert.deepEqual(infiniteOffenders('src/lib/x.ts', "const label = 'infinite';"), []);
  assert.deepEqual(infiniteOffenders('src/lib/x.ts', 'gsap.to(el, { repeat: 2, iterations: 3 });'), []);
  assert.deepEqual(infiniteOffenders('public/js/x.js', "el.style.animationIterationCount = '1';"), []);
  assert.deepEqual(infiniteOffenders('src/pages/p.astro', '<script>const t = "Resurse infinite";</script><p>infinite</p>'), []);
  assert.deepEqual(infiniteOffenders('src/pages/p.astro', '<div class="animate-[fade_1s_ease_both]" style={{ color: "red" }}></div>'), []);
  const ctx = astroContexts('<p>infinite</p>');
  assert.deepEqual(ctx, { css: [], js: [] });
});

const flagged = (file, text) => infiniteOffenders(file, text).length > 0;

test('infinite (completare B1): calea @theme, variabilele, clasele arbitrare Tailwind, style={…} și <script> se prind', () => {
  assert.ok(flagged('src/styles/global.css', '@theme { --animate-wiggle: wiggle 1s ease-in-out infinite; }'));
  assert.ok(flagged('src/styles/global.css', '@theme static { --animate-wiggle: wiggle 1s ease-in-out infinite; }'));
  assert.ok(flagged('src/styles/a.css', '.a { --iter: infinite; animation: x 1s var(--iter); }'));
  assert.ok(flagged('src/pages/p.astro', '<div class="animate-[spin_1s_linear_infinite]"></div>'));
  assert.ok(flagged('src/pages/p.astro', '<div class="[animation:spin_1s_linear_infinite]"></div>'));
  assert.ok(flagged('src/pages/p.astro', '<div class="[animation-iteration-count:infinite]"></div>'));
  assert.ok(flagged('src/pages/p.astro', '<div style={`animation: x 1s infinite`}></div>'));
  assert.ok(flagged('src/pages/p.astro', '<div style={{ animation: "x 1s infinite" }}></div>'));
  assert.ok(flagged('src/pages/p.astro', '<script>el.style.animationIterationCount = "infinite"</script>'));
  assert.ok(flagged('src/components/C.astro', '<p>Text</p><style>.x { animation-iteration-count: infinite }</style>'));
  // frontmatter: forma cu obiect și forma cu șir (literal cu `infinite` și durată)
  assert.ok(flagged('src/pages/p.astro', '---\nconst s = { animation: "x 1s infinite" };\n---\n<div style={s}></div>'));
  assert.ok(flagged('src/pages/p.astro', '---\nconst anim = "x 1s infinite";\n---\n<div style={anim}></div>'));
  assert.ok(flagged('src/pages/p.astro', "---\r\nconst anim = 'spin .3s linear infinite';\r\n---\r\n<div style={anim}></div>"));
  assert.ok(flagged('src/pages/p.astro', '---\nconst anim = `x 200ms infinite`;\n---\n<div></div>'));
  // durata ca token CSS, în literal de șir și în template literal
  assert.ok(flagged('src/pages/p.astro', '---\nconst anim = "x var(--t-base) linear infinite";\n---\n<div style={anim}></div>'));
  assert.ok(flagged('src/pages/p.astro', '---\nconst anim = `x calc(var(--t-base) * 2) infinite`;\n---\n<div style={anim}></div>'));
  // tag de final cu spațiu sau atribute înainte de `>` (CodeQL js/bad-tag-filter)
  assert.ok(flagged('src/pages/p.astro', '<script>el.animate(k, { iterations: Infinity });</script >'));
  assert.ok(flagged('src/pages/p.astro', '<script>el.animate(k, { iterations: Infinity });</script foo="x">'));
  assert.ok(flagged('src/pages/p.astro', '<style>.a { animation-iteration-count: infinite }</style >'));
  // negativ: textul românesc din frontmatter (fără durată) și un literal cu durată dar fără infinite
  assert.ok(!flagged('src/pages/p.astro', '---\nconst t = "Posibilități infinite";\n---\n<p>{t}</p>'));
  assert.ok(!flagged('src/pages/p.astro', '---\nconst t = "Răspundem în 2 zile, posibilități infinite";\nconst a = "x 1s ease";\n---\n<p>{t}</p>'));
  assert.deepEqual(tailwindInfiniteClasses('<i class="animate-[spin_1s_linear_infinite] [animation:a_1s_infinite]"></i>'), [
    'animate-[spin_1s_linear_infinite]',
    '[animation:a_1s_infinite]',
  ]);
});

test('infinite (I2): iterations: Infinity și animation…= "infinite" în .ts/.js și în public/js; fixture pozitiv și negativ', () => {
  assert.deepEqual(infiniteOffenders('public/js/m.js', 'el.animate(k, { duration: 1000, iterations: Infinity });'), ['public/js/m.js: infinite']);
  assert.deepEqual(infiniteOffenders('src/lib/m.ts', 'tl.to(a, { iterations : Infinity })'), ['src/lib/m.ts: infinite']);
  assert.deepEqual(infiniteOffenders('public/js/m.js', 'el.style.animation = "spin 1s linear infinite";'), ['public/js/m.js: infinite']);
  assert.deepEqual(infiniteOffenders('src/lib/m.ts', 'el.style.animationIterationCount = `infinite`;'), ['src/lib/m.ts: infinite']);
  assert.deepEqual(infiniteOffenders('public/js/m.js', 'const o = { animation: "x 1s infinite" };'), ['public/js/m.js: infinite']);
  assert.deepEqual(infiniteOffenders('public/js/m.js', 'el.className = "animate-spin";'), ['public/js/m.js: animate-spin']);
  // negative
  assert.deepEqual(infiniteOffenders('public/js/m.js', 'el.animate(k, { duration: 1000, iterations: 1 });'), []);
  assert.deepEqual(infiniteOffenders('public/js/m.js', 'const max = Infinity; const a = "x";'), []);
  assert.deepEqual(infiniteOffenders('public/js/m.js', 'el.style.animation = "fade 1s ease both";'), []);
});

test('reduced-motion în CSS-ul construit: se recunoaște regula cu virgulă (*, :before, :after) și regula simplă', () => {
  const comma = '.a{x:y}@media (prefers-reduced-motion:reduce){*,:before,:after{animation-duration:.01ms!important}}';
  assert.equal(reducedMotionDecls(comma, ['*', ':before', ':after']), 'animation-duration:.01ms!important');
  const spaced = '@media (prefers-reduced-motion: reduce) {\n  *, :before,\n  :after { animation-duration: 1ms; }\n}';
  assert.equal(reducedMotionDecls(spaced, ['*', ':before', ':after']), ' animation-duration: 1ms; ');
  const single = '@media (prefers-reduced-motion:reduce),print{.page-enter{animation:none}}';
  assert.equal(reducedMotionDecls(single, ['.page-enter']), 'animation:none');
  const doubleColon = '@media (prefers-reduced-motion:reduce){*,::before,::after{animation:none}}';
  assert.equal(reducedMotionDecls(doubleColon, ['*', ':before', ':after']), 'animation:none');
  assert.equal(reducedMotionDecls('@media (prefers-reduced-motion:reduce){*,:before,:after{animation:none}}', ['::before']), 'animation:none');
  const attrScoped ='@media (prefers-reduced-motion:reduce){.a[data-astro-cid-abc123],.b{transition:none}}';
  assert.equal(reducedMotionDecls(attrScoped, ['.a', '.b']), 'transition:none');
});

test('reduced-motion în CSS-ul construit: nu se potrivește cu no-preference, cu selectori lipsă sau cu regula din afara blocului', () => {
  const noPref = '@media (prefers-reduced-motion:no-preference){*,:before,:after{animation:x 1s}}';
  assert.equal(reducedMotionDecls(noPref, ['*', ':before', ':after']), null);
  const missing = '@media (prefers-reduced-motion:reduce){*,:before{animation-duration:.01ms!important}}';
  assert.equal(reducedMotionDecls(missing, ['*', ':before', ':after']), null);
  const outside = '*,:before,:after{animation-duration:.01ms!important}@media (prefers-reduced-motion:reduce){.a{x:y}}';
  assert.equal(reducedMotionDecls(outside, ['*', ':before', ':after']), null);
  assert.equal(reducedMotionDecls('', ['*']), null);
});

// Sistemul de mișcare v2: o singură sursă pentru curbe și durate (tokenii din @theme). Excepții documentate:
// public/js/ și src/styles/macheta.css (cronologia machetei, ADR-0014/0021: categorie separată, în ms și cu animații proprii)
// și tot ce e legat de scroll (`animation-timeline`).
test('v2 (fixture): cubic-bezier( și duratele literale se prind; tokenii, 0s, @theme, scroll-timeline nu', () => {
  assert.equal(literalMotionOffenders('a.css', '.a{transition:opacity .3s ease}').length, 1);
  assert.equal(literalMotionOffenders('a.css', '.a{animation:x 600ms linear both}').length, 1);
  assert.equal(literalMotionOffenders('a.css', '.a{transition-duration:0.2s}').length, 1);
  assert.equal(literalMotionOffenders('a.css', '.a{animation-delay:calc(var(--k) * 50ms)}').length, 1);
  assert.equal(literalMotionOffenders('a.css', '.a{transition:top var(--t-base) cubic-bezier(.2,0,0,1)}').length, 1);
  assert.deepEqual(literalMotionOffenders('a.css', '.a{transition:top var(--t-base) var(--ease-signature)}'), []);
  assert.deepEqual(literalMotionOffenders('a.css', '.a{transition:visibility 0s linear var(--menu-out)}'), []);
  assert.deepEqual(literalMotionOffenders('a.css', '*{animation-duration:0.01ms!important}'), []);
  assert.deepEqual(literalMotionOffenders('a.css', '@theme{--ease-x:cubic-bezier(0,0,1,1);--t-base:240ms}.a{x:y}'), []);
  assert.deepEqual(literalMotionOffenders('a.css', '/* transition: all 3s cubic-bezier(0,0,1,1) */.a{x:y}'), []);
  // `animation-timeline` nu mai e excepție (nimic din src/ nu o folosește): durata literală se prinde și lângă ea
  assert.equal(literalMotionOffenders('a.css', '.a{animation:draw 1s linear both;animation-timeline:view()}').length, 1);
});

test('v2 (fixture, lot 3): durată literală într-o proprietate custom, în afara @theme', () => {
  assert.equal(literalMotionOffenders('a.css', '.p{--menu-in:380ms;transition:transform var(--menu-in)}').length, 1);
  assert.equal(literalMotionOffenders('a.css', '.p{--lead: 20ms; --step: 40ms}').length, 2);
  assert.deepEqual(literalMotionOffenders('a.css', '@theme{--t-sheet-lead:20ms}.p{--lead:var(--t-sheet-lead);--n:0ms;--k:1.5}'), []);
  assert.deepEqual(literalMotionOffenders('a.css', '.p{--d:calc(var(--lead) + var(--step) * 2)}'), []);
});

test('v2 (fixture, lot 3): comentariile HTML și // din .astro nu se scanează; codul real din același fișier da', () => {
  assert.deepEqual(literalMotionOffenders('a.astro', '<!-- .a{transition:opacity .3s} -->\n<p>x</p>'), []);
  // `//` NU e comentariu în CSS: `url(//x.test/a.png);transition:opacity .3s` pe un rând trebuie prins (review MINOR 4)
  assert.equal(literalMotionOffenders('a.astro', '<style>.a{background:url(//x.test/a.png);transition:opacity .3s}</style>').length, 1);
  assert.equal(literalMotionOffenders('a.css', '.a{background:url(//x.test/a.png);transition:opacity .3s}').length, 1);
  // dar în frontmatter și în <script> rămâne comentariu
  assert.deepEqual(literalMotionOffenders('a.astro', '---\n// transition: opacity .3s\n---\n<p>x</p>'), []);
  assert.deepEqual(literalMotionOffenders('a.astro', '<script>\n// el.style.transition = "opacity .3s"\n</script>'), []);
  assert.equal(literalMotionOffenders('a.astro', '<!-- ok -->\n<style>.a{transition:opacity .3s}</style>').length, 1);
  // comentarii imbricate/împletite: după ștergere nu rămâne un comentariu nou care să ascundă sau să arate cod
  assert.deepEqual(literalMotionOffenders('a.astro', '<!<!-- x -->-- .a{transition:opacity .3s} -->'), []);
  assert.equal(literalMotionOffenders('a.astro', '<style>@import "https://x.test/a.css";.a{transition:opacity .3s}</style>').length, 1);
});

test('v2 (fixture, lot 3): curbele-cuvânt (ease, ease-in, ease-out, ease-in-out) se prind; tokenii și linear nu', () => {
  for (const curve of ['ease', 'ease-in', 'ease-out', 'ease-in-out']) {
    assert.equal(literalMotionOffenders('a.css', `.a{transition:opacity var(--t-base) ${curve}}`).length, 1, curve);
    assert.equal(literalMotionOffenders('a.css', `.a{animation:x var(--t-base) ${curve} both}`).length, 1, curve);
    assert.equal(literalMotionOffenders('a.css', `.a{transition-timing-function:${curve}}`).length, 1, curve);
  }
  assert.deepEqual(literalMotionOffenders('a.css', '.a{transition:opacity var(--t-base) var(--ease-signature)}'), []);
  assert.deepEqual(literalMotionOffenders('a.css', '.a{transition:opacity var(--t-base) var(--ease-exit),transform var(--t-base) linear}'), []);
  assert.deepEqual(literalMotionOffenders('a.css', '.a{transition-timing-function:var(--ease-signature)}'), []);
});

test('v2 (fixture, lot 3): clasele Tailwind duration-N, delay-N, ease-in|out|in-out din class se prind; ease-signature și textul nu', () => {
  for (const cls of ['duration-300', 'delay-150', 'ease-in', 'ease-out', 'ease-in-out', 'md:duration-500', '!delay-75']) {
    assert.equal(literalMotionOffenders('a.astro', `<div class="p-2 ${cls} text-fg"></div>`).length, 1, cls);
  }
  assert.equal(literalMotionOffenders('a.astro', "<div class:list={['p-2', 'duration-300']}></div>").length, 1);
  assert.deepEqual(literalMotionOffenders('a.astro', '<div class="ease-signature duration-fast p-2"></div>'), []);
  assert.deepEqual(literalMotionOffenders('a.astro', '<p>Livrăm cu duration-300 în text, delay-150 și ease-in.</p>'), []);
});

test('C16 (fixture): clasele Tailwind arbitrare duration-[…] și delay-[…] se prind; cu var(--token) și textul nu', () => {
  assert.equal(literalMotionOffenders('a.astro', '<div class="p-2 duration-[300ms] text-fg"></div>').length, 1);
  assert.equal(literalMotionOffenders('a.astro', '<div class="md:delay-[.2s]"></div>').length, 1);
  assert.deepEqual(literalMotionOffenders('a.astro', '<div class="duration-[var(--t-base)] delay-[var(--beat)]"></div>'), []);
  assert.deepEqual(literalMotionOffenders('a.astro', '<p>duration-[300ms] în text</p>'), []);
});

test('C16 (fixture): duration:/delay:/stagger: numerice în cod GSAP se prind; tokenii, obiectele sursă și macheta nu', () => {
  assert.equal(literalMotionOffenders('src/lib/x.ts', 'gsap.to(x, { duration: 0.7 });').length, 1);
  assert.equal(literalMotionOffenders('src/lib/x.ts', 'gsap.to(x, { delay: .2, stagger: 0.08 });').length, 2);
  assert.equal(literalMotionOffenders('src/scripts/x.js', 'gsap.to(x, { duration: 1 });').length, 1);
  assert.equal(literalMotionOffenders('a.astro', '<p>x</p><script>gsap.to(x, { duration: 0.7 });</script>').length, 1);
  assert.deepEqual(literalMotionOffenders('src/lib/x.ts', 'gsap.to(x, { duration: REVEAL.duration, delay: 0, stagger: MOTION.beat });'), []);
  assert.deepEqual(literalMotionOffenders('src/lib/x.ts', '// gsap.to(x, { duration: 0.7 })\nconst a = 1;'), []);
  // excepțiile sunt legate de fișier (MINOR 3): obiectele sursă doar în motion-system.ts, `new Lenis` doar în BaseLayout.astro
  assert.deepEqual(literalMotionOffenders('src/lib/motion-system.ts', 'export const MEDIA = { curtain: { duration: 0.9 }, scan: { delay: 0.1 } } as const;'), []);
  assert.deepEqual(literalMotionOffenders('src/layouts/BaseLayout.astro', '<script>const l = new Lenis({ duration: 1.2 });</script>'), []);
  assert.equal(literalMotionOffenders('src/lib/x.ts', 'export const MEDIA = { curtain: { duration: 0.9 } } as const;').length, 1);
  assert.equal(literalMotionOffenders('src/components/x.astro', '<script>const REVEAL = { duration: 0.7 };</script>').length, 1);
  assert.equal(literalMotionOffenders('src/components/x.astro', '<script>const l = new Lenis({duration: 3});</script>').length, 1);
  assert.deepEqual(literalMotionOffenders('src/scripts/macheta-nor.js', 'gsap.to(x, { duration: 0.7 });'), []);
  assert.deepEqual(literalMotionOffenders('a.astro', '<p>duration: 0.7 în text</p>'), []);
});

function sourceFiles(dir, ext) {
  return readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && ext.some((x) => e.name.endsWith(x)))
    .map((e) => `${dir}/${e.parentPath.slice(e.parentPath.indexOf(dir) + dir.length + 1)}/${e.name}`.replace(/\/\//g, '/'));
}

test('v2 (cod real): niciun cubic-bezier( și nicio durată literală de tranziție/animație în src/ în afara @theme', () => {
  const files = [
    ...sourceFiles('src/styles', ['.css']).filter((f) => f !== 'src/styles/macheta.css'),
    ...sourceFiles('src/components', ['.astro']),
    ...sourceFiles('src/layouts', ['.astro']),
    ...sourceFiles('src/pages', ['.astro']),
    // durate GSAP literale (C16): codul din lib și scripts; macheta-*.js e categoria separată (ADR-0014/0021), exclusă în gardă
    ...sourceFiles('src/lib', ['.ts', '.js']),
    ...sourceFiles('src/scripts', ['.js']),
  ];
  assert.ok(files.length >= 10 && files.includes('src/styles/global.css') && files.includes('src/components/NavBar.astro'), files.join());
  const offenders = files.flatMap((f) => literalMotionOffenders(f, readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')));
  assert.deepEqual(offenders, [], `valori de mișcare literale: folosește tokenii din @theme (global.css): ${offenders.join('; ')}`);
});

// Lenis <-> GSAP (v2, pasul 9): GSAP e deja încărcat pe toate paginile pe care rulează Lenis (BaseLayout încarcă și
// initMotion, care importă gsap), deci ticker-ul GSAP conduce Lenis: un singur driver rAF pentru scroll.
test('v2 (cod real): BaseLayout are un singur driver de scroll (gsap.ticker -> lenis.raf), fără rAF propriu; window.lenis rămâne expus', () => {
  const layout = readFileSync(new URL('../src/layouts/BaseLayout.astro', import.meta.url), 'utf8');
  const code = layout.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*/g, '');
  assert.ok(!code.includes('requestAnimationFrame'), 'BaseLayout nu mai are bucla rAF proprie');
  assert.equal(code.match(/lenis\.raf\(/g)?.length, 1, 'lenis.raf apelat într-un singur loc');
  assert.match(code, /gsap\.ticker\.add\(\(time: number\) => lenis\.raf\(time \* 1000\)\)/);
  assert.match(code, /lenis\.on\('scroll', ScrollTrigger\.update\)/);
  assert.match(code, /gsap\.ticker\.lagSmoothing\(0\)/);
  assert.match(code, /\['lenis'\] = lenis/);
  // reduced-motion: nimic din toate astea nu rulează fără Lenis (ramura `if (!prefersReducedMotion)`)
  const branch = code.indexOf('if (!prefersReducedMotion)');
  assert.ok(branch !== -1 && branch < code.indexOf('new Lenis(') && branch < code.indexOf('gsap.ticker.add'));
  // nimeni altcineva nu conduce Lenis
  const others = ['src/components/NavBar.astro', 'src/lib/nav-panel-init.js', 'src/lib/nav-layout.js', 'src/lib/motion-system.ts'].filter((f) =>
    /lenis\.raf\(/.test(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')),
  );
  assert.deepEqual(others, [], 'alt driver rAF pentru scroll');
});

test('v2 (cod real): TS-ul din src/lib nu are cubic-bezier( (curbele GSAP vin din MOTION.ease)', () => {
  const offenders = sourceFiles('src/lib', ['.ts']).filter((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').includes('cubic-bezier('));
  assert.deepEqual(offenders, []);
});
