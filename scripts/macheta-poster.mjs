// Posterul static al scenei „Macheta” (docs/design/implementare-B.md §4.4): starea finală, desenată din ACELEAȘI căi
// ca marcajul din MachetaScene.astro (src/lib/macheta-geometry.js pentru foi, src/lib/macheta-building.js pentru clădirea
// „Spirala”, aceeași funcție `buildingSvg()` ca în scenă). Fără perspectivă, rotația e o transformare afină:
// pe plan `matrix(0.766, -0.3595, 0.6428, 0.4283, 0, 0)`, iar un punct (x, y, z) față de centrul foii ajunge la
//   X = x·cos θ − y·sin θ,  Y = cos φ·(x·sin θ + y·cos θ) − z·sin φ,  θ = −40°, φ = 56°,
// apoi `translateY` al nivelului. Unități: lățimea machetei = 1000, înălțimea = 900 (1 cqw = 10).
//
// Ca fișier de sine stătător (`<img>`), SVG-ul nu poate citi variabilele CSS ale paginii. Clasele clădirii se transformă
// în atribute de prezentare (`fill="#…"` / `stroke="#…"`) cu valorile fixe ale tokenilor (TOKEN_HEX; testul
// tests/macheta-poster.test.mjs verifică că fiecare valoare e cea a tokenului cu același nume din global.css). Fără <style>:
// CSP-ul `style-src 'self'` din public/_headers poate bloca un <style> din SVG-ul încărcat ca imagine, iar atributele de
// prezentare nu intră sub CSP.
// Regenerare: `node scripts/macheta-poster.mjs --write` scrie public/img/macheta.v2.svg (fără argument, pe ieșirea standard);
// testul pică dacă fișierul din repo diferă de ce produce scriptul.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUILDING_PAINT, buildingSvg, rounded, sheetMatrix } from '../src/lib/macheta-building.js';
import { EDGE_OFFSET, LIFT_CQW, MODEL_RATIO, SHEET_PATHS } from '../src/lib/macheta-geometry.js';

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
/** Culorile posterului pe roluri, de jos în sus: foile tint-5 … tint-1, surface; sticla fg … glass-4; rama tint-5, tint-3, tint-1, surface. */
export const POSTER_COLORS = {
  sheets: ['tint-5', 'tint-4', 'tint-3', 'tint-2', 'tint-1', 'surface'].map((t) => TOKEN_HEX[t]),
  edge: TOKEN_HEX.line, // line (Titanium)
  outline: TOKEN_HEX.accent,
  glass: ['fg', 'glass-1', 'glass-2', 'glass-3', 'glass-4'].map((t) => TOKEN_HEX[t]),
  frame: ['tint-5', 'tint-3', 'tint-1', 'surface'].map((t) => TOKEN_HEX[t]),
};

const n = (value, digits = 2) => String(Number(value.toFixed(digits)));
const lift = LIFT_CQW.desktop * (W / 100);
const matrix = (level, offset) => `matrix(${sheetMatrix(level, lift, offset).map((v) => n(v, 4)).join(' ')})`;

/** Conținutul fișierului public/img/macheta.v2.svg. */
export function posterSvg() {
  const defs = SHEET_PATHS.map((d, k) => `<path id="s${k}" d="${rounded(d)}" vector-effect="non-scaling-stroke"/>`).join('');
  const sheets = SHEET_PATHS.map((_, k) => (
    `<use href="#s${k}" fill="${POSTER_COLORS.edge}" transform="${matrix(k, EDGE_OFFSET)}"/>`
    + `<use href="#s${k}" fill="${POSTER_COLORS.sheets[k]}" stroke="${POSTER_COLORS.outline}" stroke-width="1.25" transform="${matrix(k)}"/>`
  )).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${defs}</defs>${sheets}${posterBuilding(lift)}</svg>\n`;
}

/** `buildingSvg()` cu clasele înlocuite de atribute de prezentare (`fill="#…"` / `stroke="#…"`), valorile fixe ale tokenilor. */
export function posterBuilding(buildingLift = lift) {
  return buildingSvg(buildingLift).replace(/\bclass="([a-z0-9]+)"/g, (_, cls) => {
    const [prop, token] = BUILDING_PAINT[cls];
    return `${prop}="${TOKEN_HEX[token]}"`;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // `--write` scrie direct public/img/macheta.v2.svg; fără argument, conținutul iese pe ieșirea standard.
  if (process.argv[2] === '--write') writeFileSync(new URL('../public/img/macheta.v2.svg', import.meta.url), posterSvg());
  else process.stdout.write(posterSvg());
}
