// Geometria scenei „Macheta” (docs/design/implementare-B.md §4.1, §4.4): sursa unică pentru componenta
// MachetaScene.astro și pentru posterul static (scripts/macheta-poster.mjs). Fără culori: tokenii sunt în global.css.

/** Rotațiile machetei, fără perspectivă (§4.4): rotateX(PHI) rotateZ(THETA). */
export const THETA_DEG = -40;
export const PHI_DEG = 56;

/** Foaia: cutie pătrată de 95% din lățimea machetei, la 2,5% de stânga și 9,4% (din înălțime) de sus. */
export const SHEET_BOX = { left: 0.025, top: 0.094, size: 0.95 };
/** Macheta are raport 10:9 (lățime 1, înălțime 0,9). */
export const MODEL_RATIO = 0.9;
/** Viewbox-ul SVG-ului fiecărei foi (centrat pe cutie, cu 15 unități de margine). */
export const SHEET_VIEWBOX = { min: -15, size: 460 };
/** Ridicarea unui nivel, în cqw (lățimea machetei = 100cqw). */
export const LIFT_CQW = { mobile: 3, desktop: 3.5 };

/** Contururile celor șase foi (k = 0 jos … 5 sus); muchia e același contur, mutat cu EDGE_OFFSET. */
export const EDGE_OFFSET = { x: -4.5, y: 5.4 };
export const SHEET_PATHS = [
  'M424.3 205C427.3 231.7 418.9 266 402.7 289C386.6 311.9 354.5 330.8 327.6 342.6C300.6 354.3 269 356.8 241 359.5C212.9 362.1 186.2 362.4 159.3 358.3C132.4 354.2 101.7 348.5 79.5 334.9C57.3 321.4 35.3 298.7 26 277.1C16.6 255.4 18.4 227 23.4 205C28.4 183 42.9 163 56 145.4C69 127.7 83.9 112.3 101.8 99.1C119.6 85.9 140.3 72.8 163.1 66.1C186 59.4 213.4 56.5 238.8 58.8C264.2 61.2 291.4 68.6 315.7 80.3C340 91.9 366.6 107.7 384.7 128.5C402.8 149.3 421.3 178.3 424.3 205Z',
  'M395.7 202C398.5 225.7 390.3 256.2 375.8 276.5C361.3 296.7 332.4 313 308.5 323.3C284.6 333.6 257 336 232.2 338.4C207.4 340.8 183.7 341.4 160 337.8C136.3 334.1 109.3 328.5 89.9 316.4C70.6 304.2 52.1 284 44 265C35.8 245.9 37.1 221.4 41 202C44.9 182.6 56.2 164.6 67.3 148.7C78.4 132.8 91.6 118.3 107.6 106.7C123.6 95 143 84.3 163.3 79C183.7 73.7 207.5 72.4 229.7 74.8C252 77.2 275.1 83.4 296.7 93.4C318.3 103.3 342.8 116.3 359.3 134.4C375.8 152.5 393 178.3 395.7 202Z',
  'M366.4 199C368.9 219.6 361.2 246.2 348.4 263.8C335.6 281.3 310.3 295.2 289.5 304.2C268.7 313.1 245 315.5 223.5 317.6C202 319.8 181.1 320.6 160.6 317.3C140.1 314 116.9 308.5 100.4 297.8C84 287 68.8 269.4 61.8 252.9C54.8 236.5 55.5 215.8 58.4 199C61.2 182.2 69.6 166.2 78.9 152.2C88.1 138.1 99.7 124.7 113.8 114.7C127.9 104.7 145.8 96.1 163.6 92C181.4 87.9 201.7 88 220.8 90.3C240 92.6 259.5 97.6 278.3 105.9C297.1 114.3 319.1 124.8 333.8 140.3C348.5 155.8 364 178.4 366.4 199Z',
  'M336.5 196C338.5 213.5 331.6 236.1 320.6 250.9C309.6 265.8 288.2 277.4 270.6 285.1C253 292.8 233 295.1 214.8 297.1C196.6 299 178.6 299.7 161.3 296.7C143.9 293.7 124.6 288.4 110.9 279.2C97.2 269.9 85.2 254.9 79.3 241C73.4 227.2 73.5 210.2 75.4 196C77.4 181.8 83.3 167.9 90.8 155.8C98.3 143.6 108.4 131.7 120.5 123.2C132.7 114.8 148.6 108.2 163.9 105.2C179.2 102.2 196 103.1 212.1 105.2C228.2 107.4 244.3 111.2 260.3 118C276.4 124.8 295.6 133.2 308.3 146.2C321 159.2 334.5 178.5 336.5 196Z',
  'M306.1 193C307.7 207.3 301.7 225.8 292.6 238C283.6 250.2 266.2 259.7 251.8 266.1C237.4 272.5 221.1 274.9 206.2 276.5C191.2 278.2 176.1 278.7 162 276.1C147.8 273.4 132.2 268.4 121.3 260.6C110.3 252.8 101.1 240.6 96.3 229.3C91.5 218 91.1 204.6 92.2 193C93.4 181.4 97.3 169.6 103.2 159.5C109.1 149.4 117.6 139.2 127.7 132.3C137.9 125.5 151.6 120.6 164.2 118.5C176.9 116.4 190.4 117.7 203.5 119.6C216.6 121.4 229.6 124.2 242.8 129.6C256 135 272.2 141.5 282.8 152.1C293.3 162.7 304.4 178.7 306.1 193Z',
  'M275.3 190C276.5 201.2 271.6 215.5 264.5 225C257.5 234.5 244.2 242 233 247.2C221.8 252.3 209.2 254.5 197.5 255.8C185.8 257.2 173.7 257.5 162.7 255.2C151.7 252.9 139.9 248.5 131.5 242.3C123.2 236 116.6 226.6 112.8 217.9C109 209.1 108.2 199.1 108.7 190C109.3 180.9 111.6 171.5 116 163.5C120.5 155.5 127.3 147.2 135.4 141.9C143.5 136.7 154.7 133.3 164.6 131.9C174.5 130.5 184.9 131.9 195 133.4C205.2 134.9 215.2 136.8 225.6 140.9C235.9 145 248.9 149.9 257.2 158C265.4 166.2 274 178.8 275.3 190Z',
];

/**
 * Camera „dronă” (ADR-0021, prototip, iterația 2 cu buclă): rotirea în jurul axei verticale a turnului (TOWER.center).
 * Unghiul = THETA_DEG + drift × (lt − heroAt) / 1000 + orbit × clamp(scrollY / R, 0, 1) (amortizat), unde lt = timpul
 * buclei (ms; avansează doar cât scena e în ecran și tab-ul e activ). `drift`: viteza constantă a dronei (°/s), în același
 * sens la nesfârșit, deci fără salt între cicluri; `heroAt`: momentul în care drona trece prin unghiul de hero (mijlocul
 * primei stări finale). `orbit`: decalajul adus de scroll; R = scroll-ul la care jumătatea turnului ajunge sub meniu.
 * `smoothMs`: constanta de timp a amortizării decalajului (filtru exponențial de ordinul 1, fără depășire).
 */
export const CAMERA = { drift: 4, heroAt: 6150, orbit: 60, smoothMs: 120 };

/** Numărul de nivele de ridicare al planului clădirii (la nivelul foii de sus). */
export const BUILDING_LEVEL = 5;

/**
 * Clădirea „Spirala” (ADR-0020): un turn de 17 etaje din plăci octogonale, fiecare rotită cu `twistStep` față de cea de
 * dedesubt, cu sticla retrasă, pe un podium de sticlă. Coordonatele sunt în unități de plan (cele ale posterului: lățimea
 * machetei = 1000), față de centrul foii de sus; `z` urcă de la planul foii. Sursa unică pentru SVG-ul clădirii
 * (src/lib/macheta-building.js, doar la build) și pentru fețele norului de puncte (`towerFaces`, în bundle).
 */
export const TOWER = {
  center: [-45, -40],
  podium: { halfWidth: 90, halfDepth: 68, glassHeight: 21, height: 26 },
  plate: { size: 112, chamfer: 19, glassScale: 0.9, glassHeight: 16 },
  floors: 17,
  floorHeight: 21,
  twist: { start: -12, step: 3.4 },
  crown: { scale: 0.56, height: 15 },
  /** Cât se oprește un montant al sticlei etajelor sub placa de deasupra (unități de plan); aceeași valoare în SVG și în nor. */
  mullionCut: 2.5,
};

/** Înălțimea totală a turnului (podium + etaje + coroană). */
export const TOWER_TOP = TOWER.podium.height + TOWER.floors * TOWER.floorHeight + TOWER.crown.height;

/** Poligonul (în planul xy) rotit cu `degrees` în jurul punctului `c`. */
export function rotatePoly(poly, degrees, c) {
  const a = (degrees * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return poly.map(([x, y]) => [c[0] + (x - c[0]) * cos - (y - c[1]) * sin, c[1] + (x - c[0]) * sin + (y - c[1]) * cos]);
}

/** Poligonul scalat cu `s` față de punctul `c`. */
export function scalePoly(poly, s, c) {
  return poly.map(([x, y]) => [c[0] + (x - c[0]) * s, c[1] + (y - c[1]) * s]);
}

/** Podiumul: dreptunghiul din jurul axei turnului. */
export function podiumOutline() {
  const [cx, cy] = TOWER.center;
  const { halfWidth: w, halfDepth: d } = TOWER.podium;
  return [[cx - w, cy - d], [cx + w, cy - d], [cx + w, cy + d], [cx - w, cy + d]];
}

/** Placa etajului `i` (0 jos): un octogon rotit cu `start + i · step` grade. */
export function plateOutline(i) {
  const { size, chamfer: ch } = TOWER.plate;
  const c = TOWER.center;
  const h = size / 2;
  const oct = [[-h + ch, -h], [h - ch, -h], [h, -h + ch], [h, h - ch], [h - ch, h], [-h + ch, h], [-h, h - ch], [-h, -h + ch]];
  return rotatePoly(oct.map(([x, y]) => [x + c[0], y + c[1]]), TOWER.twist.start + i * TOWER.twist.step, c);
}

/**
 * Fețele vizibile ale turnului, în ordinea de desen a SVG-ului: podium, capacele plăcilor, sticla, cantul plăcilor,
 * coroana. Fiecare față: `pts` (x, y, z), `kind` (0 sticlă, 1 cant sau capac), `fl` (treapta construcției: 0 podium,
 * 1–17 etajele, 18 coroana), `o` (montanți `mull` la câte `mull` unități, `cut` = cât se oprește montantul sub placă,
 * `louver` = pasul lamelelor). Vizibilitatea vine din direcția spre cameră a proiecției machetei.
 */
export function towerFaces() {
  const c = TOWER.center;
  const rad = (deg) => (deg * Math.PI) / 180;
  const vx = Math.sin(rad(THETA_DEG)) * Math.sin(rad(PHI_DEG));
  const vy = Math.cos(rad(THETA_DEG)) * Math.sin(rad(PHI_DEG));
  const pod = [];
  const tops = [];
  const glass = [];
  const frame = [];
  const crown = [];
  const prism = (poly, z0, z1, kind, fl, list, o, top) => {
    const n = poly.length;
    const cx = poly.reduce((s, q) => s + q[0] / n, 0);
    const cy = poly.reduce((s, q) => s + q[1] / n, 0);
    for (let j = 0; j < n; j++) {
      const a = poly[j];
      const b = poly[(j + 1) % n];
      let nx = b[1] - a[1];
      let ny = a[0] - b[0];
      if (nx * ((a[0] + b[0]) / 2 - cx) + ny * ((a[1] + b[1]) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
      if (nx * vx + ny * vy <= 1e-6) continue;
      list.push({ pts: [[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], kind, fl, o });
    }
    if (top) top.push({ pts: poly.map((q) => [q[0], q[1], z1]), kind: 1, fl, o: {} });
  };
  const { podium, plate, floorHeight: fh } = TOWER;
  const base = podium.height;
  const podiumPoly = podiumOutline();
  prism(podiumPoly, 0, podium.glassHeight, 0, 0, pod, { mull: 10 }, null);
  prism(podiumPoly, podium.glassHeight, base, 1, 0, pod, {}, pod);
  for (let i = 0; i < TOWER.floors; i++) {
    const z = base + i * fh;
    prism(scalePoly(plateOutline(i), plate.glassScale, c), z, z + plate.glassHeight, 0, i + 1, glass, { mull: 21, cut: TOWER.mullionCut }, tops);
    prism(plateOutline(i), z + plate.glassHeight, z + fh, 1, i + 1, frame, {}, tops);
  }
  const zr = base + TOWER.floors * fh;
  prism(scalePoly(plateOutline(TOWER.floors - 1), TOWER.crown.scale, c), zr, zr + TOWER.crown.height, 0, TOWER.floors + 1, crown, { louver: 3.6 }, crown);
  const faces = pod.concat(tops, glass, frame, crown);
  faces.forEach((f, j) => { f.id = j + 1; });
  return faces;
}
