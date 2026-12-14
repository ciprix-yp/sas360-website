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
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripHtmlComments } from './html-helpers.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SRC = join(ROOT, 'src');
const CODE_FILE = /\.(css|astro|ts|js|mjs|svg)$/;

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

// Textul fără comentarii (blocuri CSS/JS, comentarii HTML, rânduri cu //), ca o culoare dintr-o explicație să nu conteze.
function withoutComments(text) {
  const noBlock = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const noLine = noBlock.replace(/(^|\s)\/\/.*$/gm, '$1');
  return stripHtmlComments(noLine);
}

/** Scoate blocul `@theme …{ … }` (cu acolade potrivite). */
export function withoutThemeBlock(css) {
  let out = css;
  for (;;) {
    const at = out.indexOf('@theme');
    if (at === -1) return out;
    const open = out.indexOf('{', at);
    assert.notEqual(open, -1, '@theme fără acoladă');
    let depth = 0;
    let end = -1;
    for (let i = open; i < out.length; i++) {
      if (out[i] === '{') depth++;
      else if (out[i] === '}' && --depth === 0) {
        end = i;
        break;
      }
    }
    assert.notEqual(end, -1, '@theme neînchis');
    out = out.slice(0, at) + out.slice(end + 1);
  }
}

const THEME_COLOR_META = /<meta name="theme-color" content="(#[0-9A-Fa-f]{6})"\s*\/?>/;
const HEX = /(?<![&\w])#[0-9a-fA-F]{3,8}\b/g;
const FUNCTIONAL = /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/g;
// Paleta implicită Tailwind și numele vechi ale paletei SAS 360: clase care nu mai generează nimic.
const GONE_NAMES = [
  'white', 'black', 'slate', 'gray', 'zinc', 'neutral', 'stone', 'red', 'orange', 'amber', 'yellow', 'lime', 'green',
  'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose',
  'ink', 'charcoal', 'sand', 'grey', 'grey-light', 'cream', 'warm',
];
const UTILITIES = ['bg', 'text', 'border', 'ring', 'outline', 'fill', 'stroke', 'from', 'via', 'to', 'divide', 'decoration', 'shadow', 'caret', 'accent'];

/** Clasele dintr-un fișier, ca simboluri separate (fără RegExp construit din date). */
function classLikeTokens(text) {
  return text.split(/[\s"'`<>={}()]+/).filter(Boolean);
}
function isGoneColorClass(token) {
  const bare = token.split(':').at(-1).replace(/^!/, ''); // fără variante (hover:, md:) și fără important
  for (const util of UTILITIES) {
    if (!bare.startsWith(`${util}-`)) continue;
    const rest = bare.slice(util.length + 1).split('/')[0]; // fără opacitate (/50)
    for (const name of GONE_NAMES) {
      if (rest === name) return true;
      if (rest.startsWith(`${name}-`) && /^\d{2,3}$/.test(rest.slice(name.length + 1))) return true; // red-500
    }
  }
  return false;
}

const files = walk(SRC).filter((p) => CODE_FILE.test(p));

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
