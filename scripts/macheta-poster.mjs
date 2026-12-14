// Posterul static al scenei „Macheta” (docs/design/implementare-B.md §4.4): starea finală, desenată din ACELEAȘI căi
// ca marcajul din MachetaScene.astro (src/lib/macheta-geometry.js). Fără perspectivă, rotația e o transformare afină:
// pe plan `matrix(0.766, -0.3595, 0.6428, 0.4283, 0, 0)`, iar un punct (x, y, z) față de centrul foii ajunge la
//   X = x·cos θ − y·sin θ,  Y = cos φ·(x·sin θ + y·cos θ) − z·sin φ,  θ = −40°, φ = 56°,
// apoi `translateY` al nivelului. Unități: lățimea machetei = 1000, înălțimea = 900 (1 cqw = 10).
//
// Ca fișier de sine stătător (`<img>`), SVG-ul nu poate citi variabilele CSS ale paginii: culorile sunt literale,
// copiate din tokenii din global.css (testul tests/macheta-poster.test.mjs verifică că fiecare culoare e un token).
// Regenerare: `node scripts/macheta-poster.mjs` scrie pe ieșirea standard conținutul lui public/img/macheta.v1.svg;
// testul pică dacă fișierul din repo diferă de ce produce scriptul.
import { fileURLToPath } from 'node:url';
import {
  BOXES, BUILDING_LEVEL, EDGE_OFFSET, LIFT_CQW, MODEL_RATIO, PHI_DEG, SHEET_BOX, SHEET_PATHS, SHEET_VIEWBOX, THETA_DEG,
} from '../src/lib/macheta-geometry.js';

const W = 1000;
const H = W * MODEL_RATIO;
/** Culorile din tokenii --color-* (global.css), de jos în sus: tint-5 … tint-1, surface. */
export const POSTER_COLORS = {
  sheets: ['#C4CED7', '#CCD5DC', '#D5DCE2', '#DDE3E8', '#E5E9EE', '#F5F7FA'],
  edge: '#A4B3BF', // line (Titanium)
  outline: '#006D78', // accent
  roof: '#A4B3BF',
  south: '#263746', // fg-muted (Steel)
  west: '#101820', // fg (Graphite)
};

const rad = (deg) => (deg * Math.PI) / 180;
const COS_T = Math.cos(rad(THETA_DEG));
const SIN_T = Math.sin(rad(THETA_DEG));
const COS_P = Math.cos(rad(PHI_DEG));
const SIN_P = Math.sin(rad(PHI_DEG));
const n = (value, digits = 2) => String(Number(value.toFixed(digits)));

const size = W * SHEET_BOX.size;
const center = { x: W * (SHEET_BOX.left + SHEET_BOX.size / 2), y: H * SHEET_BOX.top + size / 2 };
const lift = LIFT_CQW.desktop * (W / 100);
const unit = size / SHEET_VIEWBOX.size; // unități de plan per unitate SVG

/** Proiecția unui punct (x, y, z) față de centrul foii, la nivelul `level`. */
function project(x, y, z, level) {
  return [
    center.x + COS_T * x - SIN_T * y,
    center.y - level * lift + COS_P * (SIN_T * x + COS_T * y) - z * SIN_P,
  ];
}

/** Numerele din căi, rotunjite la întreg: la 460 de unități SVG diferența e sub un pixel și poster-ul încape în 8 KB. */
const rounded = (d) => d.replace(/-?\d+(?:\.\d+)?/g, (m) => String(Math.round(Number(m))));

function sheetMatrix(level, offset = { x: 0, y: 0 }) {
  const a = COS_T * unit;
  const b = SIN_T * COS_P * unit;
  const c = -SIN_T * unit;
  const d = COS_T * COS_P * unit;
  // p_local = unit·(p + offset) + (15·unit − size/2) pe ambele axe, față de centrul foii
  const shift = SHEET_VIEWBOX.min * -1 * unit - size / 2;
  const lx = unit * offset.x + shift;
  const ly = unit * offset.y + shift;
  const [tx, ty] = project(lx, ly, 0, level);
  return `matrix(${[a, b, c, d, tx, ty].map((v) => n(v, 4)).join(' ')})`;
}

function polygon(points, fill) {
  return `<polygon points="${points.map(([x, y]) => `${n(x, 1)},${n(y, 1)}`).join(' ')}" fill="${fill}"/>`;
}

function boxFaces(box) {
  const x0 = box.left * size - size / 2;
  const y0 = box.top * size - size / 2;
  const x1 = x0 + box.width * size;
  const y1 = y0 + box.height * size;
  const h = box.h * (W / 100);
  const p = (x, y, z) => project(x, y, z, BUILDING_LEVEL);
  return [
    polygon([p(x0, y0, 0), p(x0, y1, 0), p(x0, y1, h), p(x0, y0, h)], POSTER_COLORS.west),
    polygon([p(x0, y1, 0), p(x1, y1, 0), p(x1, y1, h), p(x0, y1, h)], POSTER_COLORS.south),
    polygon([p(x0, y0, h), p(x1, y0, h), p(x1, y1, h), p(x0, y1, h)], POSTER_COLORS.roof),
  ].join('');
}

/** Conținutul fișierului public/img/macheta.v1.svg. */
export function posterSvg() {
  const defs = SHEET_PATHS.map((d, k) => `<path id="s${k}" d="${rounded(d)}" vector-effect="non-scaling-stroke"/>`).join('');
  const sheets = SHEET_PATHS.map((_, k) => (
    `<use href="#s${k}" fill="${POSTER_COLORS.edge}" transform="${sheetMatrix(k, EDGE_OFFSET)}"/>`
    + `<use href="#s${k}" fill="${POSTER_COLORS.sheets[k]}" stroke="${POSTER_COLORS.outline}" stroke-width="1.25" transform="${sheetMatrix(k)}"/>`
  )).join('');
  const boxes = `<g stroke="${POSTER_COLORS.west}" stroke-width="1" stroke-linejoin="round">${BOXES.map(boxFaces).join('')}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${defs}</defs>${sheets}${boxes}</svg>\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(posterSvg());
