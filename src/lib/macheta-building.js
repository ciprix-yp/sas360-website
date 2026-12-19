// Clădirea „Spirala” din scena „Macheta” (ADR-0020), ca SVG: UNICA sursă pentru stratul `.bld` din MachetaScene.astro și
// pentru posterul static (scripts/macheta-poster.mjs), deci scena și posterul ies identice prin construcție. Modul doar
// pentru build (nu intră în bundle-ul norului). Geometria turnului: TOWER din src/lib/macheta-geometry.js; aici sunt
// prismele (fețele vizibile, benzile de sticlă și de cant, montanții, lamelele), umbra purtată pe platou și pe podium și
// codarea compactă a căilor. Aceeași proiecție ca posterul (θ = −40°, φ = 56°), la nivelul de sus al machetei.
//
// Fără culori literale: fiecare față poartă o CLASĂ (BUILDING_PAINT: proprietate + token). Pagina le leagă de tokeni în
// src/styles/macheta.css; posterul (un <img> nu citește variabilele CSS ale paginii) le leagă de valorile fixe ale
// aceluiași token, printr-un <style> în SVG (scripts/macheta-poster.mjs).
import {
  BUILDING_LEVEL, LIFT_CQW, MODEL_RATIO, PHI_DEG, SHEET_BOX, SHEET_PATHS, SHEET_VIEWBOX, THETA_DEG, TOWER,
  plateOutline, podiumOutline, scalePoly,
} from './macheta-geometry.js';

/** Clasele clădirii: proprietatea SVG și tokenul `--color-<token>` din global.css. Sticla, de la întunecat la luminat. */
export const BUILDING_PAINT = {
  gl0: ['fill', 'fg'],
  gl1: ['fill', 'glass-1'],
  gl2: ['fill', 'glass-2'],
  gl3: ['fill', 'glass-3'],
  gl4: ['fill', 'glass-4'],
  fr0: ['fill', 'tint-5'],
  fr1: ['fill', 'tint-3'],
  fr2: ['fill', 'tint-1'],
  fr3: ['fill', 'surface'],
  sh: ['fill', 'fg'],
  ml: ['stroke', 'line'],
  lv: ['stroke', 'tint-2'],
  pp: ['stroke', 'line'],
  ol: ['stroke', 'fg'],
};

const rad = (deg) => (deg * Math.PI) / 180;
const W = 1000;
const H = W * MODEL_RATIO;
const COS_T = Math.cos(rad(THETA_DEG));
const SIN_T = Math.sin(rad(THETA_DEG));
const COS_P = Math.cos(rad(PHI_DEG));
const SIN_P = Math.sin(rad(PHI_DEG));
const SIZE = W * SHEET_BOX.size;
const CX = W * (SHEET_BOX.left + SHEET_BOX.size / 2);
const CY = H * SHEET_BOX.top + SIZE / 2;
const UNIT = SIZE / SHEET_VIEWBOX.size;
/** Spre cameră: o față e vizibilă dacă n·V > 0. */
const V = [SIN_T * SIN_P, COS_T * SIN_P, COS_P];
/** Spre lumină: din spate-stânga, sus (vestul luminat, sudul în umbră). */
const LIGHT = (() => { const v = [-0.42, -0.3, 0.86]; const l = Math.hypot(...v); return v.map((c) => c / l); })();

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v) => Math.max(0, Math.min(1, v));

/** Numerele din căi, rotunjite la întreg: la 460 de unități SVG diferența e sub un pixel. */
export const rounded = (d) => d.replace(/-?\d+(?:\.\d+)?/g, (m) => String(Math.round(Number(m))));

/** Matricea unei foi (nivelul `level`, `offset` în unități SVG): același calcul ca în posterul foilor. */
export function sheetMatrix(level, lift, offset = { x: 0, y: 0 }) {
  const shift = -SHEET_VIEWBOX.min * UNIT - SIZE / 2;
  const lx = UNIT * offset.x + shift;
  const ly = UNIT * offset.y + shift;
  return [
    COS_T * UNIT, SIN_T * COS_P * UNIT, -SIN_T * UNIT, COS_T * COS_P * UNIT,
    CX + COS_T * lx - SIN_T * ly, CY - level * lift + COS_P * (SIN_T * lx + COS_T * ly),
  ];
}

// ---------- fețe ----------
/** Sticla: 5 trepte între fg și glass-4, după cât de luminată e fața (0 = fg, 4 = glass-4). */
const glassClass = (n) => `gl${Math.round(clamp(dot(n, LIGHT) + 0.5) * 4)}`;
/** Cantul: capacele (față în sus) tint-1; pereții, de la tint-5 la surface în 4 trepte (a doua e tint-3, a treia tint-1). */
const frameClass = (n) => (n[2] > 0.9 ? 'fr2' : `fr${Math.round(clamp(dot(n, LIGHT) + 0.5) * 3)}`);

/**
 * Prismă extrudată (plan convex) între z0 și z1: fețele vizibile, liniile de detaliu și capacul. `view` = direcția spre
 * cameră: V pentru SVG; null = toate fețele laterale (randarea live, ADR-0021, le filtrează pe cadru).
 */
function prism(poly, z0, z1, o, view) {
  const obj = { faces: [], lines: [] };
  const cen = poly.reduce(([sx, sy], [x, y]) => [sx + x / poly.length, sy + y / poly.length], [0, 0]);
  const sides = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const l = Math.hypot(b[1] - a[1], b[0] - a[0]);
    let n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0];
    if (n[0] * ((a[0] + b[0]) / 2 - cen[0]) + n[1] * ((a[1] + b[1]) / 2 - cen[1]) < 0) n = n.map((v) => -v);
    if (!view || dot(n, view) > 1e-6) sides.push({ a, b, n });
  }
  const bands = o.bands || [{ z0, z1, mat: o.mat }];
  for (const bd of bands) {
    const b0 = Math.max(bd.z0, z0);
    const b1 = Math.min(bd.z1, z1);
    if (b1 <= b0) continue;
    for (const { a, b, n } of sides) {
      const q = [[a[0], a[1], b0], [b[0], b[1], b0], [b[0], b[1], b1], [a[0], a[1], b1]];
      obj.faces.push({ pts: q, kind: bd.mat, cls: bd.mat === 'glass' ? glassClass(n) : frameClass(n), n });
      if (bd.mat !== 'glass') continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (o.mull) {
        const k = Math.max(1, Math.round(len / o.mull));
        for (let j = 1; j < k; j++) { const p = lerp(a, b, j / k); obj.lines.push({ a: [p[0], p[1], b0], b: [p[0], p[1], b1], cls: 'ml', n }); }
      }
      if (o.louver) for (let z = b0 + o.louver; z < b1 - 0.5; z += o.louver) obj.lines.push({ a: [a[0], a[1], z], b: [b[0], b[1], z], cls: 'lv', n });
    }
  }
  const top = poly.map(([x, y]) => [x, y, z1]);
  obj.faces.push({ pts: top, kind: 'roof', cls: 'fr2', n: [0, 0, 1] });
  if (o.parapet) {
    const inner = scalePoly(poly, o.parapet, cen);
    inner.forEach((p, i) => { const q = inner[(i + 1) % inner.length]; obj.lines.push({ a: [p[0], p[1], z1], b: [q[0], q[1], z1], cls: 'pp', n: [0, 0, 1] }); });
  }
  return obj;
}

// ---------- umbra purtată ----------
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  const up = [];
  for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** Umbra volumelor `casters` ([poligon, z0, z1]) pe planul z = planeZ: înfășurătoarea convexă a vârfurilor împinse în lungul luminii. */
export function shadow(casters, planeZ, clip) {
  const polys = casters.map(([poly, z0, z1]) => {
    const pts = [];
    for (const [x, y] of poly) {
      for (const z of [Math.max(z0, planeZ), z1]) {
        const dz = z - planeZ;
        pts.push([x - (LIGHT[0] / LIGHT[2]) * dz, y - (LIGHT[1] / LIGHT[2]) * dz]);
      }
    }
    return hull(pts).map(([x, y]) => [x, y, planeZ]);
  });
  return { shadow: polys, clip, clipZ: planeZ };
}

/** Scena turnului, în ordinea de desen (aceeași ca a fețelor din `towerFaces`). */
export function towerScene(view = V) { // view: direcția spre cameră (null = toate fețele laterale); fără stare la nivel de modul
  const c = TOWER.center;
  const { podium, plate, floors, floorHeight: fh, crown } = TOWER;
  const base = podium.height;
  const podiumPoly = podiumOutline();
  const plates = Array.from({ length: floors }, (_, i) => plateOutline(i));
  const casters = plates.map((p, i) => [p, base + i * fh, base + (i + 1) * fh]);
  const items = [];
  items.push(shadow(casters.concat([[podiumPoly, 0, base]]), 0, 'plateau'));
  items.push({
    role: 'podium',
    ...prism(podiumPoly, 0, base, {
      bands: [{ z0: 0, z1: podium.glassHeight, mat: 'glass' }, { z0: podium.glassHeight, z1: base, mat: 'frame' }], mull: 10, parapet: 0.95,
    }, view),
  });
  items.push(shadow(casters, base, podiumPoly));
  const parts = [];
  plates.forEach((p, i) => {
    const z = base + i * fh;
    parts.push(prism(scalePoly(p, plate.glassScale, c), z, z + plate.glassHeight, { mat: 'glass', mull: 21 }, view));
    parts.push(prism(p, z + plate.glassHeight, z + fh, { mat: 'frame' }, view));
  });
  // Turnul în straturi, nu etaj cu etaj (SVG mai mic): capacele plăcilor, fațadele de sticlă, cantul plăcilor, montanții.
  // Ordinea e corectă fiindcă în același strat nimic nu se suprapune: sticla etajului i+1 acoperă capacul plăcii i, iar
  // cantul plăcii i stă în fața sticlei i (montanții se opresc cu TOWER.mullionCut sub placă).
  const all = parts.flatMap((o) => o.faces);
  const byClass = (a, b) => (a.cls < b.cls ? -1 : a.cls > b.cls ? 1 : 0);
  const tops = all.filter((f) => f.kind === 'roof');
  // capacele: fără contur (conturul capacului de jos s-ar vedea prin cel de sus); doar ultimul capac își păstrează conturul
  items.push({ role: 'tops', faces: tops.slice(0, -1), lines: [], noStroke: true });
  items.push({ role: 'top', faces: tops.slice(-1), lines: [] });
  items.push({ role: 'glass', faces: all.filter((f) => f.kind === 'glass').sort(byClass), lines: [] });
  items.push({ role: 'frame', faces: all.filter((f) => f.kind === 'frame').sort(byClass), lines: [] });
  items.push({ role: 'mullions', faces: [], lines: parts.flatMap((o) => o.lines).map((l) => ({ ...l, b: [l.b[0], l.b[1], l.b[2] - TOWER.mullionCut] })) });
  const zr = base + floors * fh;
  items.push({ role: 'crown', ...prism(scalePoly(plates[floors - 1], crown.scale, c), zr, zr + crown.height, { mat: 'glass', louver: 3.6, parapet: 0.9 }, view) });
  return items;
}

// ---------- SVG ----------
// Căi compacte: M absolut, apoi perechi relative implicite după „l” (fără separator înaintea unui minus)
const pair = (a, b) => `${a}${b < 0 ? '' : ' '}${b}`;

function renderItems(items, lift) {
  const baseY = CY - BUILDING_LEVEL * lift;
  const proj = ([x, y, z]) => [CX + COS_T * x - SIN_T * y, baseY + COS_P * (SIN_T * x + COS_T * y) - z * SIN_P];
  const compact = (pts) => {
    const q = pts.map((p) => proj(p).map(Math.round));
    let s = `M${pair(q[0][0], q[0][1])}`;
    for (let i = 1; i < q.length; i++) {
      const dx = q[i][0] - q[i - 1][0];
      const dy = q[i][1] - q[i - 1][1];
      s += `${i === 1 ? 'l' : dx < 0 ? '' : ' '}${pair(dx, dy)}`;
    }
    return s;
  };
  const dPoly = (pts) => `${compact(pts)}z`;
  const defs = [];
  const body = [];
  let clipN = 0;
  for (const itm of items) {
    if (itm.shadow) {
      if (!itm.shadow.length) continue;
      let clip = 'bld-pl';
      if (itm.clip !== 'plateau') {
        clip = `bld-c${clipN++}`;
        defs.push(`<clipPath id="${clip}"><path d="${dPoly(itm.clip.map(([x, y]) => [x, y, itm.clipZ]))}"/></clipPath>`);
      }
      body.push(`<path clip-path="url(#${clip})" class="sh" fill-opacity=".11" stroke="none" d="${itm.shadow.map(dPoly).join('')}"/>`);
      continue;
    }
    // fețele cu aceeași clasă, consecutive, într-o singură cale (o prismă convexă nu are fețe vizibile suprapuse)
    let run = null;
    const flush = () => {
      if (run) body.push(`<path class="${run.cls}"${itm.noStroke ? ' stroke="none"' : ''} d="${run.d}"/>`);
      run = null;
    };
    for (const f of itm.faces) {
      if (run && run.cls === f.cls) run.d += dPoly(f.pts);
      else { flush(); run = { cls: f.cls, d: dPoly(f.pts) }; }
    }
    flush();
    const byCls = {};
    for (const l of itm.lines) (byCls[l.cls] ||= []).push(compact([l.a, l.b]));
    for (const [cls, ds] of Object.entries(byCls)) body.push(`<path fill="none" class="${cls}"${LINE_STYLE[cls]} d="${ds.join('')}"/>`);
  }
  const plateau = `<clipPath id="bld-pl"><path d="${rounded(SHEET_PATHS[SHEET_PATHS.length - 1])}" transform="matrix(${sheetMatrix(BUILDING_LEVEL, lift).map((v) => Number(v.toFixed(4))).join(' ')})"/></clipPath>`;
  return `<defs>${plateau}${defs.join('')}</defs><g class="ol" stroke-width=".9" stroke-linejoin="round">${body.join('')}</g>`;
}

/** Grosimea și opacitatea liniilor de detaliu (culoarea vine din clasă). */
const LINE_STYLE = {
  ml: ' stroke-opacity=".5" stroke-width=".55"',
  lv: ' stroke-opacity=".7" stroke-width=".6"',
  pp: ' stroke-width=".7"',
};

/**
 * Conținutul SVG al clădirii (fără elementul <svg>), în viewBox-ul machetei `0 0 1000 900`. `lift` = ridicarea unui nivel în
 * unități de poster (implicit cea de desktop: 3,5cqw = 35); pe mobil scena coboară stratul prin CSS.
 */
export function buildingSvg(lift = LIFT_CQW.desktop * (W / 100)) {
  return renderItems(towerScene(), lift);
}
