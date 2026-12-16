// Garda WCAG 2.2.2 (ADR-0014), regulile ei pe fixture-uri în memorie: câte un caz pozitiv și unul negativ pe regulă.
// Garda pe codul real e în motion-system.test.mjs; aici se păzește că regulile prind ce trebuie și nu dau fals pozitiv.
import test from 'node:test';
import assert from 'node:assert/strict';
import { astroStyleContexts, infiniteOffenders, reducedMotionDecls, tailwindInfiniteClasses } from './motion-guard-helpers.mjs';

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
  assert.deepEqual(infiniteOffenders('src/styles/a.css', '.a { content: "infinite"; }'), []);
  // în .ts/.js se caută doar clasele Tailwind, nu cuvântul
  assert.deepEqual(infiniteOffenders('src/lib/x.ts', "const label = 'infinite';"), []);
  assert.deepEqual(astroStyleContexts('<p>infinite</p>'), []);
});

test('reduced-motion în CSS-ul construit: se recunoaște regula cu virgulă (*, :before, :after) și regula simplă', () => {
  const comma = '.a{x:y}@media (prefers-reduced-motion:reduce){*,:before,:after{animation-duration:.01ms!important}}';
  assert.equal(reducedMotionDecls(comma, ['*', ':before', ':after']), 'animation-duration:.01ms!important');
  const spaced = '@media (prefers-reduced-motion: reduce) {\n  *, :before,\n  :after { animation-duration: 1ms; }\n}';
  assert.equal(reducedMotionDecls(spaced, ['*', ':before', ':after']), ' animation-duration: 1ms; ');
  const single = '@media (prefers-reduced-motion:reduce),print{.page-enter{animation:none}}';
  assert.equal(reducedMotionDecls(single, ['.page-enter']), 'animation:none');
  const attrScoped = '@media (prefers-reduced-motion:reduce){.a[data-astro-cid-abc123],.b{transition:none}}';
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
