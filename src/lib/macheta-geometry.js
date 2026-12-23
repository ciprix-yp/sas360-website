// Geometria scenei „Macheta”: sistemul de coordonate și clădirea „Bucla” ca date (corpuri convexe). Sursa unică pentru
// SVG-ul din pagină, poster, canvasul live și norul de puncte. Fără DOM, fără culori (tokenii sunt în global.css).
// Terenul (curbele de nivel) e în src/lib/macheta-terrain.js, care rulează doar la build.
//
// Unități: 1/1000 din lățimea machetei (0,1cqw); macheta e 1000 × 900. Axa orbitei = originea (0, 0), z = 0 pe foaia de sus.
// Axonometrie fără perspectivă, rotateX(PHI) rotateZ(t), t = THETA + orbita:
//   X = 500 + cos t·x − sin t·y;  Y = 450 + cos PHI·(sin t·x + cos t·y) − z·sin PHI.

export const THETA_DEG = -40;
export const PHI_DEG = 56;
const RAD = Math.PI / 180;
export const SP = Math.sin(PHI_DEG * RAD);
export const CP = Math.cos(PHI_DEG * RAD);

/** Macheta are raport 10:9 (lățime 1, înălțime 0,9). */
export const MODEL_RATIO = 0.9;
/** Proiecția axei orbitei pe machetă. */
export const AXIS_X = 500;
export const AXIS_Y = 450;
/** Coborârea unei foi față de cea de deasupra și grosimea muchiei, în unități pe ecran (axa Y). */
export const LIFT = 15;
export const EDGE = 7;
/** Foaia: cutie pătrată de 900 de unități centrată pe axă (la 5% de stânga și 75 de unități = 8,3333% de sus). */
export const SHEET_BOX = { left: 0.05, top: 0.083333, size: 0.9 };
export const SHEET_VIEWBOX = { min: -450, size: 900 };
/** Numărul de nivele de ridicare al planului clădirii (la nivelul foii de sus). */
export const BUILDING_LEVEL = 5;

/** Camera la unghiul `deg` (față de THETA_DEG); `v` = direcția spre cameră. */
export function camera(deg) {
  const t = (THETA_DEG + deg) * RAD;
  const c = Math.cos(t);
  const s = Math.sin(t);
  return { c, s, v: [s * SP, c * SP, CP] };
}

/** Punctul (x, y, z) pe machetă, în unități. */
export const project = (cam, p) => [AXIS_X + cam.c * p[0] - cam.s * p[1], AXIS_Y + CP * (cam.s * p[0] + cam.c * p[1]) - p[2] * SP];

/** Cota planului `p` (număr sau [a, b, c] = a + b·x + c·y) în (x, y). */
export const pl = (p, x, y) => (typeof p === 'number' ? p : p[0] + p[1] * x + p[2] * y);

// ---------- clădirea: o singură aripă care pornește din teren, urcă în jurul curții și se termină în consolă
export const BUILDING = {
  center: [4, -25], shear: [0.10, 0.03], rot: -2, // local -> parcelă: u = x + .10y, v = y + .03x, rotire, centru
  W: 236, H: 176, w: 102, // semilățime, semiadâncime, lățimea aripii
  tip: -144, // capătul brațului (w1 e la -236): brațul se oprește înaintea aripii joase
  support: -54, // până aici brațul stă pe parter; de aici până la `tip` e consolă (90 de unități)
  zs: [4, 19, 45, 67, 84], // cotele acoperișului: început, colțul 1, colțul 2, colțul 3, capătul brațului
  slab: 7, eave: 8, eaveIn: 7, // grosimea plăcii de acoperiș, streașina spre exterior, spre curte
  band: [22, 27], // planșeul dintre parter și etaj (repetat din 27 în 27)
  soffit: [40, 34], // placa de sub consolă: de la T - 40 la T - 34
};
/** Câmpul de creștere: fiecare punct al clădirii are un moment T în [0, 1], funcție liniară pe fiecare corp și continuă de
    la un corp la vecin. Pereții: `wall` × cotă (de jos în sus); consola la fel, cu până la `arm` mai târziu spre capăt.
    Acoperișul pornește de pe pereții de afară și se închide la curte: `level` = momentul marginii dinspre curte în cele cinci
    noduri ale lui `zs`, minus `across` × distanța de la ea (1 = marginea de afară; colțurile de afară au 2, deci vin primele).
    Suprafața dintr-un loc apare când timpul creșterii (`tau`) trece de T-ul locului: niciun corp nu apare întreg. */
export const GROW = { level: [0.66, 0.68, 0.74, 0.8, 0.8], across: 0.28, wall: 0.004, arm: 0.1 };
/** Lățimea frontului (în unități de T): pe atât trece suprafața de la 0 la 1. */
export const BAND = 0.14;

/** T-ul punctului `p` pe corpul `s`. */
export const growAt = (s, p) => s.timing[0] + s.timing[1] * p[0] + s.timing[2] * p[1] + s.timing[3] * p[2];

/** Coordonate locale ale clădirii -> parcelă. */
export function toParcel([x, y]) {
  const { center, shear, rot } = BUILDING;
  const u = x + shear[0] * y;
  const v = y + shear[1] * x;
  const c = Math.cos(rot * RAD);
  const s = Math.sin(rot * RAD);
  return [u * c - v * s + center[0], u * s + v * c + center[1]];
}

/** Corp convex: contur în plan (sens trigonometric), planul de jos `zb`, planul de sus `zt`. `skip` = laturile comune cu
    vecinii; `recv` / `cast` = primește / lasă umbră pe acoperișuri. */
const solid = (poly, zb, zt, o) => ({ poly, zb, zt, mat: 'frame', skip: [], lines: [], bands: [], recv: true, cast: true, ...o });

/** Liniile de pe acoperiș [a, b, token, grosime, opacitate]: pe rampe, câte una la ~11 unități (a cincea pe toată
    lățimea); pe colțuri, un cadru cu lamele. */
function roofLines(k, R, V) {
  const L = [];
  const add = (p, q, c, w, op) => L.push([p, q, c, w, op]);
  const [X0, Y0] = R[0];
  const [X1, Y1] = R[2];
  if (k[0] === 'w') {
    const horiz = k === 'w2' || k === 'w4' || k === 'w5';
    const n = Math.round((horiz ? X1 - X0 : Y1 - Y0) / 11);
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      const major = j % 5 === 0;
      const [w, op] = major ? [1, 0.9] : [0.7, 0.5];
      if (horiz) {
        const x = X0 + (X1 - X0) * t;
        add(V(x, Y0 + (major ? 0 : 14)), V(x, Y1 - (major ? 0 : 44)), 'accent', w, op);
      } else {
        const y = Y0 + (Y1 - Y0) * t;
        const [l, r] = major ? [0, 0] : k === 'w1' ? [14, 44] : [44, 14];
        add(V(X0 + l, y), V(X1 - r, y), 'accent', w, op);
      }
    }
  } else {
    const F = [[X0 + 20, Y0 + 20], [X1 - 20, Y0 + 20], [X1 - 20, Y1 - 20], [X0 + 20, Y1 - 20]];
    F.forEach((p, i) => add(V(...p), V(...F[(i + 1) % 4]), 'line', 0.8, 1));
    for (let j = 1; j < 8; j++) {
      const y = Y0 + 20 + ((Y1 - Y0 - 40) * j) / 8;
      add(V(X0 + 20, y), V(X1 - 20, y), 'accent', 0.7, 0.45);
    }
  }
  return L;
}

/** Cele 17 corpuri convexe (8 de sticlă, 8 plăci de acoperiș, placa de sub consolă). `b` = parametrii (implicit BUILDING). */
export function building(b = BUILDING) {
  const { W, H, w, tip, support, zs, slab, eave, eaveIn, band, soffit } = b;
  const x0 = -W + w;
  const x1 = W - w;
  const y0 = -H + w;
  const y1 = H - w; // conturul curții
  const q = (a, c, d, e) => [[a, c], [d, c], [d, e], [a, e]]; // laturile: 0 = -y, 1 = +x, 2 = +y, 3 = -x
  /** Cele opt dreptunghiuri, retrase cu `d` spre exterior și cu `g` spre curte; tăieturile dintre ele rămân pe aceleași linii. */
  const plan = (d, g) => {
    const X0 = -W + d;
    const X1 = W - d;
    const Y0 = -H + d;
    const Y1 = H - d;
    return {
      w1: q(X0, y0 + 18 + d, x0 - g, y1), c2: q(X0, y1, x0, Y1), w2: q(x0, y1 + g, x1, Y1), c3: q(x1, y1, X1, Y1),
      w3: q(x1 + g, y0, X1, y1), c4: q(x1, Y0, X1, y0), w4: q(support, Y0, x1, y0 - g), w5: q(tip + d, Y0, support, y0 - g),
    };
  };
  const roof = plan(0, 0);
  const glass = plan(eave, eaveIn);
  // acoperișul: palier pe colțuri, rampă pe laturi; plan [a, b, c] = a + b·x + c·y în coordonate locale
  const ramp = (alongY, a, c, za, zb) => {
    const k = (zb - za) / (c - a);
    return alongY ? [za - k * a, 0, k] : [za - k * a, k, 0];
  };
  const heights = (v) => {
    const r = {
      w1: ramp(true, y0 + 18, y1, v[0], v[1]), c2: [v[1], 0, 0], w2: ramp(false, x0, x1, v[1], v[2]), c3: [v[2], 0, 0],
      w3: ramp(true, y1, y0, v[2], v[3]), c4: [v[3], 0, 0], w4: ramp(false, x1, tip, v[3], v[4]),
    };
    r.w5 = r.w4;
    return r;
  };
  const Z = heights(zs);
  // fețele comune cu vecinii nu se desenează
  // momentele creșterii (GROW), ca planuri locale; `side` = spre ce margine se depărtează acoperișul de curte
  const side = { w1: [-1, 0], c2: [-1, 1], w2: [0, 1], c3: [1, 1], w3: [1, 0], c4: [1, -1], w4: [0, -1], w5: [0, -1] };
  const G = heights(GROW.level);
  const skipG = { w1: [2], c2: [], w2: [1, 3], c3: [], w3: [0, 2], c4: [], w4: [1], w5: [1] };
  // cât clădirea crește, din pereții colțurilor lipiți de aripi se vede doar fâșia dintre retrageri (restul ar fi pereți interiori)
  const e = eaveIn;
  const young = {
    c2: { poly: [[-W + eave, y1], [x0 - e, y1], [x0, y1], [x0, y1 + e], [x0, H - eave], [-W + eave, H - eave]], skip: [0, 3] },
    c3: { poly: [[x1, y1], [x1 + e, y1], [W - eave, y1], [W - eave, H - eave], [x1, H - eave], [x1, y1 + e]], skip: [1, 4] },
    c4: { poly: [[x1, -H + eave], [W - eave, -H + eave], [W - eave, y0], [x1 + e, y0], [x1, y0], [x1, y0 - e]], skip: [2, 5] },
  };
  const skipR = { ...skipG, c2: [0, 1], c3: [0, 3], c4: [2, 3], w4: [1, 3] };
  /** Planul local, exprimat în coordonatele parcelei (din trei puncte). */
  const toPlan = (p) => {
    const f = (x, y) => [...toParcel([x, y]), pl(p, x, y)];
    const [o, a, c] = [f(0, 0), f(100, 0), f(0, 100)];
    const d = (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0]);
    const bx = ((a[2] - o[2]) * (c[1] - o[1]) - (c[2] - o[2]) * (a[1] - o[1])) / d;
    const by = ((c[2] - o[2]) * (a[0] - o[0]) - (a[2] - o[2]) * (c[0] - o[0])) / d;
    return [o[2] - bx * o[0] - by * o[1], bx, by];
  };
  const minus = (p, v) => [p[0] - v, p[1], p[2]];
  const bands = [1, 2, 3].map((f) => [f * band[1] - (band[1] - band[0]), f * band[1]]);
  const S = [];
  for (const k of Object.keys(roof)) {
    const top = Z[k];
    const T = toPlan(top);
    const [sx, sy] = side[k];
    const edge = -GROW.across / w;
    const g = toPlan([G[k][0] - edge * (sx * sx * x1 + sy * sy * y1), G[k][1] + edge * sx, G[k][2] + edge * sy]);
    const V = (x, y) => [...toParcel([x, y]), pl(top, x, y)];
    const cons = k === 'w5';
    const up = [...(cons ? toPlan(ramp(false, support, tip, 0, GROW.arm)) : [0, 0, 0]), GROW.wall];
    S.push(solid(glass[k].map(toParcel), cons ? minus(T, soffit[1]) : 0, minus(T, slab), { mat: 'glass', bands: cons ? [] : bands, skip: skipG[k], timing: up, tag: `g-${k}`, recv: false, cast: false }));
    if (young[k]) S.at(-1).young = { poly: young[k].poly.map(toParcel), skip: young[k].skip };
    // capătul aripii: deasupra plăcii de sub consolă e interior, deci cât crește se vede doar până la ea
    if (k === 'w4') S.at(-1).young = { low: minus(T, soffit[0]) };
    if (cons) S.push(solid(roof[k].map(toParcel), minus(T, soffit[0]), minus(T, soffit[1]), { timing: up, tag: 'soffit', recv: false, cast: false }));
    S.push(solid(roof[k].map(toParcel), minus(T, slab), T, { skip: skipR[k], timing: [...g, 0], facet: true, lines: roofLines(k, roof[k], V), tag: `r-${k}` }));
  }
  // T normalizat: ultimul loc are 1; `t0`, `t1` = primul și ultimul moment al fiecărui corp
  const ends = S.map((s) => s.poly.flatMap((p) => [s.zb, s.zt].map((z) => growAt(s, [...p, pl(z, ...p)]))));
  const max = Math.max(...ends.flat());
  S.forEach((s, i) => {
    s.timing = s.timing.map((v) => v / max);
    s.t0 = Math.min(...ends[i]) / max;
    s.t1 = Math.max(...ends[i]) / max;
    // varianta de șantier: corpul întreg (cu momentele normalizate), cu conturul ei
    if (s.young) s.young = { ...s, young: undefined, ...s.young };
  });
  return S;
}
