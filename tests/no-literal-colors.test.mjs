// Culorile trăiesc într-un singur loc: blocul `@theme` din src/styles/global.css (docs/design/implementare-B.md §1.1).
// Restul codului din `src/` le folosește prin tokeni (`bg-surface`, `var(--color-fg)`). Testul pică la orice culoare
// literală (hex, rgb/rgba, hsl/hsla, hwb, lab, lch, oklab, oklch, color()) din afara lui și la clasele Tailwind din
// paleta implicită sau din paleta veche (`bg-ink`, `text-sand`…): cu `--color-*: initial` ele nu generează nimic, deci
// o greșeală de acest fel ar trece neobservată până la o captură de ecran.
//
// Excepția documentată (una singură): `<meta name="theme-color">` din BaseLayout.astro. Un atribut HTML nu poate citi
// o variabilă CSS, deci valoarea e literală; testul cere să fie identică cu `--color-surface` (§0 din specificație).
// Nu sunt excepții SVG-urile cu `currentColor` (nu conțin culori literale) și nici ancorele (`#contact`: nu sunt hex).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FUNCTIONAL,
  HEX,
  THEME_COLOR_META,
  classLikeTokens,
  isGoneColorClass,
  namedColorViolations,
  withoutComments,
  withoutThemeBlock,
} from './no-literal-colors-helpers.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SRC = join(ROOT, 'src');
const PUBLIC = join(ROOT, 'public');
const CODE_FILE = /\.(css|astro|ts|js|mjs|svg)$/;
// public/: doar fișierele care pot purta o culoare (css, js, svg); fonturile, robots.txt, _headers nu.
const PUBLIC_CODE_FILE = /\.(css|js|mjs|svg)$/;

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const files = walk(SRC).filter((p) => CODE_FILE.test(p));
const publicFiles = walk(PUBLIC).filter((p) => PUBLIC_CODE_FILE.test(p));
// Excepții documentate pentru public/ (cale relativă la rădăcină → motiv).
const PUBLIC_EXCEPTIONS = new Map([
  [
    'public/img/macheta.v2.svg',
    'posterul precedent al scenei „Macheta”, rămas doar pentru imaginea de distribuire (docs/design/og/og.html): un SVG încărcat '
      + 'prin <img> nu citește variabilele CSS ale paginii',
  ],
  [
    'public/img/macheta.v3.svg',
    'posterul static al scenei „Macheta” cu clădirea „Bucla” (§4.4): un SVG încărcat prin <img> nu citește variabilele CSS '
      + 'ale paginii; tests/macheta-poster.test.mjs cere ca fiecare valoare să fie cea a tokenului cu același nume din @theme',
  ],
  [
    'public/favicon.svg',
    'pictograma din simbolul siglei (SEO-04): un SVG de pictogramă nu citește variabilele CSS ale paginii; '
      + 'culorile sunt --color-surface-inverse (#101820) și --color-surface (#F5F7FA), verificate în tests/og-build.mjs',
  ],
]);

test('src/: există fișiere de cod de verificat (testul nu trece degeaba)', () => {
  assert.ok(files.length > 10, `doar ${files.length} fișiere`);
  assert.ok(files.some((p) => p.endsWith('global.css')));
});

test('culori literale: niciuna în src/ în afara blocului @theme din global.css', () => {
  const violations = [];
  for (const file of files) {
    let text = readFileSync(file, 'utf8');
    if (file.endsWith('global.css')) text = withoutThemeBlock(text);
    if (file.endsWith('BaseLayout.astro')) text = text.replace(THEME_COLOR_META, '');
    text = withoutComments(text);
    for (const re of [HEX, FUNCTIONAL]) {
      for (const m of text.matchAll(re)) violations.push(`${file.slice(ROOT.length)}: ${m[0]}`);
    }
  }
  assert.deepEqual(violations, [], `culori literale în afara @theme:\n${violations.join('\n')}`);
});

test('culori cu nume (white, red…): niciuna ca valoare CSS în src/ (în afara @theme) și în public/', () => {
  const violations = [];
  for (const file of [...files, ...publicFiles]) {
    let text = readFileSync(file, 'utf8');
    if (file.endsWith('global.css')) text = withoutThemeBlock(text);
    for (const found of namedColorViolations(withoutComments(text), file)) violations.push(`${file.slice(ROOT.length)}: ${found}`);
  }
  assert.deepEqual(violations, [], `culori cu nume în CSS:\n${violations.join('\n')}`);
});

test('public/: nicio culoare literală (hex, rgb(), hsl()…) în css/js/svg, în afara excepțiilor documentate', () => {
  assert.ok(existsSync(PUBLIC), 'public/ lipsește');
  const violations = [];
  for (const file of publicFiles) {
    const rel = file.slice(ROOT.length);
    if (PUBLIC_EXCEPTIONS.has(rel)) continue;
    const text = withoutComments(readFileSync(file, 'utf8'));
    for (const re of [HEX, FUNCTIONAL]) {
      for (const m of text.matchAll(re)) violations.push(`${rel}: ${m[0]}`);
    }
  }
  assert.deepEqual(violations, [], `culori literale în public/:\n${violations.join('\n')}`);
});

test('theme-color din BaseLayout e exact --color-surface (singura excepție, §0)', () => {
  const layout = readFileSync(join(SRC, 'layouts/BaseLayout.astro'), 'utf8');
  const meta = layout.match(THEME_COLOR_META);
  assert.ok(meta, 'lipsește <meta name="theme-color">');
  const css = readFileSync(join(SRC, 'styles/global.css'), 'utf8');
  const surface = css.match(/--color-surface:\s*(#[0-9A-Fa-f]{6})/)[1];
  assert.equal(meta[1].toUpperCase(), surface.toUpperCase());
  assert.equal(meta[1].toUpperCase(), '#F5F7FA');
});

test('@theme: --color-*: initial, tokenii de rol din §1.1 și niciun nume vechi', () => {
  const css = readFileSync(join(SRC, 'styles/global.css'), 'utf8');
  const theme = css.slice(css.indexOf('@theme'));
  assert.ok(theme.includes('--color-*: initial'), 'paleta implicită Tailwind trebuie scoasă');
  for (const token of [
    'surface', 'surface-alt', 'surface-inverse', 'fg', 'fg-muted', 'accent', 'line', 'line-strong', 'rule', 'fg-inverse',
    'fg-inverse-muted', 'accent-inverse', 'line-inverse', 'tint-1', 'tint-2', 'tint-3', 'tint-4', 'tint-5', 'danger',
  ]) {
    assert.ok(theme.includes(`--color-${token}: #`), `lipsește --color-${token}`);
  }
  for (const old of ['ink', 'charcoal', 'sand', 'grey', 'grey-light', 'cream', 'warm']) {
    assert.ok(!theme.includes(`--color-${old}:`), `numele vechi --color-${old} a rămas în @theme`);
  }
});

test('src/: nicio clasă din paleta implicită sau din paleta veche, nicio variabilă --color-<nume vechi>', () => {
  const violations = [];
  for (const file of files) {
    const text = withoutComments(readFileSync(file, 'utf8'));
    for (const token of classLikeTokens(text)) {
      if (isGoneColorClass(token)) violations.push(`${file.slice(ROOT.length)}: ${token}`);
    }
    for (const old of ['ink', 'charcoal', 'sand', 'grey', 'grey-light', 'cream', 'warm']) {
      if (text.includes(`--color-${old})`) || text.includes(`--color-${old},`)) violations.push(`${file.slice(ROOT.length)}: var(--color-${old})`);
    }
  }
  assert.deepEqual(violations, [], violations.join('\n'));
});

test('src/: fără fonturile vechi (Barlow, font-editorial)', () => {
  const violations = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const word of ['Barlow', 'font-editorial']) {
      if (text.includes(word)) violations.push(`${file.slice(ROOT.length)}: ${word}`);
    }
  }
  assert.deepEqual(violations, [], violations.join('\n'));
});

// Mutație (verificată o dată, manual): `bg-ink` într-o componentă sau `color: #fff` în global.css, în afara @theme,
// face testele de mai sus să pice. Aici doar ajutoarele, ca să nu se strice tăcut:
test('ajutoare: withoutThemeBlock scoate doar blocul, isGoneColorClass vede variantele', () => {
  assert.equal(withoutThemeBlock('a{b:#fff} @theme static { --x: #000; } c{d:e}').includes('#000'), false);
  assert.equal(withoutThemeBlock('a{b:#fff} @theme { --x: #000; } c{d:e}').includes('#fff'), true);
  assert.ok(isGoneColorClass('hover:bg-ink'));
  assert.ok(isGoneColorClass('text-red-500'));
  assert.ok(isGoneColorClass('md:text-white/50'));
  assert.ok(!isGoneColorClass('text-fg-muted'));
  assert.ok(!isGoneColorClass('bg-surface-inverse'));
  assert.ok(!isGoneColorClass('border-line-strong'));
  assert.ok(!isGoneColorClass('text-accent'));
});

test('ajutoare: utilitarele direcționale și ring-offset cu culori vechi sunt prinse', () => {
  for (const token of [
    'border-t-white', 'border-b-red-500', 'border-l-ink', 'border-x-black/20', 'border-y-grey', 'border-s-sand', 'border-e-cream',
    'ring-offset-white', 'hover:ring-offset-ink', 'placeholder-gray-400', 'divide-x-black', 'inset-ring-white', 'drop-shadow-black',
    'underline-red-500',
  ]) assert.ok(isGoneColorClass(token), token);
  for (const token of ['border-t-line', 'border-t-2', 'ring-offset-2', 'ring-offset-surface', 'border-b-line-strong', 'divide-y-2']) {
    assert.ok(!isGoneColorClass(token), token);
  }
});

test('ajutoare: culorile cu nume se prind doar în contexte CSS, nu în text sau nume de clase', () => {
  const astro = (inner) => `<div>${inner}</div>`;
  // în <style>, în style="" și în CSS
  assert.deepEqual(namedColorViolations('<style>.a { color: white; background: Red }</style>', 'x.astro'), ['color: white', 'background: red']);
  assert.deepEqual(namedColorViolations(astro('<p style="border: 1px solid black">x</p>'), 'x.astro'), ['border: black']);
  assert.deepEqual(namedColorViolations('a { box-shadow: 0 0 4px 1px rebeccapurple; fill: red; }', 'x.css'), ['box-shadow: rebeccapurple', 'fill: red']);
  assert.deepEqual(namedColorViolations('<svg><path fill="white" stroke=\'gold\'/></svg>', 'x.svg'), ['fill="white"', 'stroke="gold"']);
  // fără fals-pozitive: text, nume de clase, tokeni, cuvinte-cheie, font-family
  assert.deepEqual(namedColorViolations(astro('<p>The white paper and red tape</p>'), 'x.astro'), []);
  assert.deepEqual(namedColorViolations('<p class="text-white bg-black">x</p>', 'x.astro'), [], 'clasele le prinde isGoneColorClass');
  assert.deepEqual(namedColorViolations('a { color: var(--color-fg); background: transparent; border-color: currentColor }', 'x.css'), []);
  assert.deepEqual(namedColorViolations('a { font-family: "Inter", "Space Grotesk Fallback", sans-serif; background: url(/white.svg) }', 'x.css'), []);
  assert.deepEqual(namedColorViolations('a:hover, .white:focus { margin: 0 }', 'x.css'), []);
});
