// Posterul static al scenei „Macheta” (docs/design/implementare-B.md §4.4): starea finală, desenată din ACELEAȘI căi
// ca marcajul din MachetaScene.astro (src/lib/macheta-terrain.js pentru foi, src/lib/macheta-building.js pentru clădirea
// „Bucla”, aceeași funcție `buildingSvg()` ca în scenă). Fără perspectivă, rotația e o transformare afină:
//   X = 500 + x·cos θ − y·sin θ,  Y = 450 + cos φ·(x·sin θ + y·cos θ) − z·sin φ,  θ = −40°, φ = 56°,
// iar foaia k (0 jos … 5 sus) coboară cu (5 − k)·15 unități; muchia ei, cu încă 7. Lățimea machetei = 1000, înălțimea = 900.
//
// Ca fișier de sine stătător (`<img>`), SVG-ul nu poate citi variabilele CSS ale paginii. Clasele clădirii se transformă
// în atribute de prezentare (`fill="#…"` / `stroke="#…"`) cu valorile fixe ale tokenilor (TOKEN_HEX; testul
// tests/macheta-poster.test.mjs verifică că fiecare valoare e cea a tokenului cu același nume din global.css). Fără <style>:
// CSP-ul `style-src 'self'` din public/_headers poate bloca un <style> din SVG-ul încărcat ca imagine, iar atributele de
// prezentare nu intră sub CSP.
// Regenerare: `node scripts/macheta-poster.mjs --write` scrie public/img/macheta.v3.svg (fără argument, pe ieșirea standard);
// testul pică dacă fișierul din repo diferă de ce produce scriptul.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildingSvg } from '../src/lib/macheta-building.js';
import { AXIS_X, AXIS_Y, BUILDING_LEVEL, CP, EDGE, LIFT, MODEL_RATIO, camera } from '../src/lib/macheta-geometry.js';
import { BUILDING_PAINT } from '../src/lib/macheta-paint.js';
import { SHEET_PATHS } from '../src/lib/macheta-terrain.js';

const W = 1000;
const H = W * MODEL_RATIO;
/** Valorile tokenilor --color-* din global.css (numele fără prefix), folosite de poster. */
export const TOKEN_HEX = {
  surface: '#F5F7FA',
  fg: '#101820',
  accent: '#006D78',
  line: '#A4B3BF',
  'tint-1': '#E5E9EE',
  'tint-2': '#DDE3E8',
  'tint-3': '#D5DCE2',
  'tint-4': '#CCD5DC',
  'tint-5': '#C4CED7',
  'glass-1': '#13242D',
  'glass-2': '#16303B',
  'glass-3': '#183B48',
  'glass-4': '#1B4755',
};
/** Culorile foilor, de jos în sus: tint-5 … tint-1, surface; muchia line, conturul accent. */
export const POSTER_COLORS = {
  sheets: ['tint-5', 'tint-4', 'tint-3', 'tint-2', 'tint-1', 'surface'].map((t) => TOKEN_HEX[t]),
  edge: TOKEN_HEX.line, // line (Titanium)
  outline: TOKEN_HEX.accent,
};

const { c, s } = camera(0);
const n = (value) => String(Number(value.toFixed(4)));
/** Matricea foii `level`, coborâtă cu `drop` unități pe ecran (muchia). */
export const sheetMatrix = (level, drop = 0) => [c, CP * s, -s, CP * c, AXIS_X, AXIS_Y + (BUILDING_LEVEL - level) * LIFT + drop];
const matrix = (level, drop) => `matrix(${sheetMatrix(level, drop).map(n).join(' ')})`;

/** Conținutul fișierului public/img/macheta.v3.svg. */
export function posterSvg() {
  const defs = SHEET_PATHS.map((d, k) => `<path id="s${k}" d="${relative(d)}" vector-effect="non-scaling-stroke"/>`).join('');
  const sheets = SHEET_PATHS.map((_, k) => (
    `<use href="#s${k}" fill="${POSTER_COLORS.edge}" transform="${matrix(k, EDGE)}"/>`
    + `<use href="#s${k}" fill="${POSTER_COLORS.sheets[k]}" stroke="${POSTER_COLORS.outline}" stroke-width="1.25" transform="${matrix(k)}"/>`
  )).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${defs}</defs>${sheets}${posterBuilding()}</svg>\n`;
}

/** Conturul unei foi (perechi absolute, la 0,1) rescris cu perechi relative: același poligon, mai puțini octeți. */
function relative(d) {
  const v = d.match(/-?[\d.]+/g).map((x) => Math.round(Number(x) * 10));
  let out = `M${v[0] / 10} ${v[1] / 10}l`;
  for (let i = 2; i < v.length; i++) {
    const delta = String((v[i] - v[i - 2]) / 10).replace(/^(-?)0\./, '$1.');
    out += i > 2 && !delta.startsWith('-') ? ` ${delta}` : delta;
  }
  return `${out}z`;
}

/** `buildingSvg()` cu clasele înlocuite de atribute de prezentare (`fill="#…"` / `stroke="#…"`), valorile fixe ale tokenilor. */
export function posterBuilding() {
  return buildingSvg().replace(/<(g|path)\b([^>]*?) class="([a-z0-9 ]+)"([^>]*)>/g, (_, tag, before, classes, after) => {
    const attrs = classes.split(' ').map((cls) => {
      const [prop, token] = BUILDING_PAINT[cls];
      // atributul scris deja pe element (stroke="none" la umbră) are prioritate
      return (before + after).includes(` ${prop}=`) ? '' : ` ${prop}="${TOKEN_HEX[token]}"`;
    });
    return `<${tag}${before}${attrs.join('')}${after}>`;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // `--write` scrie direct public/img/macheta.v3.svg; fără argument, conținutul iese pe ieșirea standard.
  if (process.argv[2] === '--write') writeFileSync(new URL('../public/img/macheta.v3.svg', import.meta.url), posterSvg());
  else process.stdout.write(posterSvg());
}
