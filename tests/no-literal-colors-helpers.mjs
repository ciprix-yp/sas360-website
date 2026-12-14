// Ajutoare pentru tests/no-literal-colors.test.mjs: ce înseamnă „culoare literală” și cum se caută. NU are sufixul .test.mjs.
import assert from 'node:assert/strict';
import { stripHtmlComments } from './html-helpers.mjs';

// Textul fără comentarii (blocuri CSS/JS, comentarii HTML, rânduri cu //), ca o culoare dintr-o explicație să nu conteze.
export function withoutComments(text) {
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

export const THEME_COLOR_META = /<meta name="theme-color" content="(#[0-9A-Fa-f]{6})"\s*\/?>/;
export const HEX = /(?<![&\w])#[0-9a-fA-F]{3,8}\b/g;
export const FUNCTIONAL = /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/g;

// Paleta implicită Tailwind și numele vechi ale paletei SAS 360: clase care nu mai generează nimic.
export const GONE_NAMES = [
  'white', 'black', 'slate', 'gray', 'zinc', 'neutral', 'stone', 'red', 'orange', 'amber', 'yellow', 'lime', 'green',
  'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose',
  'ink', 'charcoal', 'sand', 'grey', 'grey-light', 'cream', 'warm',
];
// Utilitarele Tailwind care iau o culoare, inclusiv cele direcționale (`border-t-*`, `ring-offset-*`).
export const UTILITIES = [
  'bg', 'text', 'border', 'ring', 'outline', 'fill', 'stroke', 'from', 'via', 'to', 'divide', 'decoration', 'shadow', 'caret',
  'accent', 'placeholder', 'ring-offset', 'inset-ring', 'inset-shadow', 'drop-shadow', 'text-shadow', 'underline',
  'border-t', 'border-r', 'border-b', 'border-l', 'border-x', 'border-y', 'border-s', 'border-e',
  'divide-x', 'divide-y',
];

/** Clasele dintr-un fișier, ca simboluri separate (fără RegExp construit din date). */
export function classLikeTokens(text) {
  return text.split(/[\s"'`<>={}()]+/).filter(Boolean);
}

export function isGoneColorClass(token) {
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

// Numele de culori CSS (cuvinte-cheie). `transparent` și `currentcolor` nu sunt culori literale: nu sunt aici.
export const CSS_COLOR_NAMES = new Set(
  (
    'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue ' +
    'chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey ' +
    'darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray ' +
    'darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen ' +
    'fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki ' +
    'lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen ' +
    'lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime ' +
    'limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue ' +
    'mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive ' +
    'olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum ' +
    'powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver ' +
    'skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white ' +
    'whitesmoke yellow yellowgreen'
  ).split(' '),
);

// Proprietăți CSS care iau culori (și variabile custom, `--*`); font-family, content, animation etc. nu se verifică.
const COLOR_PROPERTY = /^(?:color|background(?:-color|-image)?|border(?:-[a-z]+)*|outline(?:-color)?|fill|stroke|box-shadow|text-shadow|text-decoration(?:-color)?|caret-color|accent-color|column-rule(?:-color)?|stop-color|flood-color|lighting-color|--[a-z0-9-]+)$/;
const SVG_COLOR_ATTRIBUTE = /\b(fill|stroke|stop-color|flood-color|lighting-color)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

/** Cuvintele-nume de culoare dintr-o valoare CSS (fără `var(...)`, `url(...)`, șiruri între ghilimele). */
function namedColorsIn(value) {
  const cleaned = value
    .replace(/var\([^)]*\)/gi, ' ')
    .replace(/url\([^)]*\)/gi, ' ')
    .replace(/"[^"]*"|'[^']*'/g, ' ');
  return cleaned
    .toLowerCase()
    .split(/[^a-z-]+/)
    .filter((word) => CSS_COLOR_NAMES.has(word));
}

/**
 * Valorile de culoare scrise ca nume (`white`, `red`) în CSS: în `.css` întreg, în elementele `<style>` și în atributele
 * `style="…"`, plus atributele SVG `fill`/`stroke`/`stop-color`. Doar contexte CSS: cuvântul „white” dintr-un text sau
 * dintr-un nume de clasă (`text-white`, tratat de isGoneColorClass) nu intră aici.
 * @param {string} text conținutul fișierului (fără comentarii)
 * @param {string} file calea, pentru tip (.css = tot fișierul e CSS)
 * @returns {string[]} ex. `background: white`
 */
export function namedColorViolations(text, file) {
  const snippets = [];
  if (file.endsWith('.css')) snippets.push(text);
  else {
    for (const m of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) snippets.push(m[1]);
  }
  if (!file.endsWith('.css')) {
    for (const m of text.matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) snippets.push(m[1] ?? m[2]);
  }
  const out = [];
  for (const snippet of snippets) {
    for (const m of snippet.matchAll(/([a-z-]+|--[\w-]+)\s*:\s*([^;{}]+)/gi)) {
      if (!COLOR_PROPERTY.test(m[1].toLowerCase())) continue;
      for (const name of namedColorsIn(m[2])) out.push(`${m[1]}: ${name}`);
    }
  }
  if (!file.endsWith('.css')) {
    for (const m of text.matchAll(SVG_COLOR_ATTRIBUTE)) {
      for (const name of namedColorsIn(m[2] ?? m[3] ?? '')) out.push(`${m[1]}="${name}"`);
    }
  }
  return out;
}
