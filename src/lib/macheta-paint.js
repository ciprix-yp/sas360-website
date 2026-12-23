// Cum se desenează clădirea „Bucla”: clasele de culoare, ordinea corpurilor, umbrele și lista de desen. O singură
// funcție (`paint`) pentru SVG, poster și canvas, deci cele trei ies identice prin construcție. Fără DOM, fără culori:
// fiecare față poartă o CLASĂ legată de un token (BUILDING_PAINT).
import { pl, project } from './macheta-geometry.js';

/** Clasele clădirii: proprietatea SVG și tokenul `--color-<token>` din global.css. */
export const BUILDING_PAINT = {
  gl0: ['fill', 'fg'], // sticla, de la întunecat la luminat
  gl1: ['fill', 'glass-1'],
  gl2: ['fill', 'glass-2'],
  gl3: ['fill', 'glass-3'],
  gl4: ['fill', 'glass-4'],
  fr0: ['fill', 'tint-5'], // canturi, benzi de planșeu, placa de sub consolă
  fr1: ['fill', 'tint-3'],
  fr2: ['fill', 'tint-1'],
  fr3: ['fill', 'surface'],
  t0: ['fill', 'tint-5'], // acoperișuri înclinate
  t1: ['fill', 'tint-4'],
  t2: ['fill', 'tint-3'],
  t3: ['fill', 'tint-2'],
  t4: ['fill', 'tint-1'],
  t5: ['fill', 'surface'],
  j0: ['stroke', 'tint-5'], // conturul acoperișului lipit de vecin: culoarea feței, fără linie pe latura comună
  j1: ['stroke', 'tint-4'],
  j2: ['stroke', 'tint-3'],
  j3: ['stroke', 'tint-2'],
  j4: ['stroke', 'tint-1'],
  j5: ['stroke', 'surface'],
  sh: ['fill', 'fg'], // umbra purtată
  ln: ['stroke', 'line'], // montanți și cadrul colțurilor
  ac: ['stroke', 'accent'], // liniile acoperișului
  ol: ['stroke', 'fg'], // conturul
};

/** Spre lumină: din spate-stânga, sus. */
const L = [-0.42, -0.3, 0.86];
export const LIGHT = L.map((v) => v / Math.hypot(...L));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const clamp = (v) => Math.max(0, Math.min(1, v));
const glassClass = (n) => `gl${Math.round(clamp(dot(n, LIGHT) + 0.5) * 4)}`;
const frameClass = (n) => (n[2] > 0.9 ? 'fr2' : `fr${Math.round(clamp(dot(n, LIGHT) + 0.5) * 3)}`);
const facetClass = (n) => `t${Math.round(clamp((dot(n, LIGHT) - 0.5) / 0.48) * 5)}`;
const planeN = (p) => {
  if (typeof p === 'number') return [0, 0, 1];
  const l = Math.hypot(1, p[1], p[2]);
  return [-p[1] / l, -p[2] / l, 1 / l];
};

/** Partea poligonului cu f = a + b·x + c·y >= 0. */
export function clipPoly(Q, f) {
  const o = [];
  Q.forEach((a, i) => {
    const b = Q[(i + 1) % Q.length];
    const fa = pl(f, a[0], a[1]);
    const fb = pl(f, b[0], b[1]);
    if (fa >= 0) o.push(a);
    if ((fa >= 0) !== (fb >= 0)) {
      const t = fa / (fa - fb);
      o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  });
  return o;
}
/** Semiplanul din stânga laturii a→b (interiorul unui poligon în sens trigonometric). */
export const leftOf = (a, b) => [(b[1] - a[1]) * a[0] - (b[0] - a[0]) * a[1], -(b[1] - a[1]), b[0] - a[0]];

/** Înfășurătoarea convexă, în sens trigonometric. */
export function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const h = [];
    for (const q of list) {
      while (h.length > 1 && cr(h.at(-2), h.at(-1), q) <= 0) h.pop();
      h.push(q);
    }
    return h.slice(0, -1);
  };
  return half(p).concat(half(p.reverse()));
}

// ---------- ordinea: relațiile dintre perechi se calculează o dată; semnul lor se află pe cadru
/** [i, j, normală]: axa de separare în plan, de la i spre j; [i, j, ±1]: se suprapun în plan, j e deasupra (+1) sau
    dedesubt (-1). Corpurile întrepătrunse aruncă eroare. */
export function relations(S) {
  const R = [];
  for (let i = 0; i < S.length; i++) {
    for (let j = i + 1; j < S.length; j++) {
      const A = S[i];
      const B = S[j];
      let best = null;
      for (const [Q, O, sg] of [[A, B, 1], [B, A, -1]]) {
        Q.poly.forEach((a, k) => {
          const b = Q.poly[(k + 1) % Q.poly.length];
          const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (l < 1e-6) return;
          const nx = (b[1] - a[1]) / l;
          const ny = -(b[0] - a[0]) / l;
          const m = Math.min(...O.poly.map((q) => (q[0] - a[0]) * nx + (q[1] - a[1]) * ny));
          if (m > -1e-3 && (!best || m > best.m)) best = { m, n: [nx * sg, ny * sg] };
        });
      }
      if (best) { R.push([i, j, best.n]); continue; }
      let I = A.poly;
      B.poly.forEach((a, k) => { if (I.length > 2) I = clipPoly(I, leftOf(a, B.poly[(k + 1) % B.poly.length])); });
      if (I.length < 3) continue;
      const c = I.reduce((s, q) => [s[0] + q[0] / I.length, s[1] + q[1] / I.length], [0, 0]);
      const up = pl(B.zb, ...c) >= pl(A.zt, ...c) - 0.01;
      if (!up && pl(A.zb, ...c) < pl(B.zt, ...c) - 0.01) throw new Error(`corpuri întrepătrunse: ${A.tag}, ${B.tag}`);
      R.push([i, j, up ? 1 : -1]);
    }
  }
  return R;
}

/** Ordinea de desen (din spate în față) la camera dată; `cyc` = corpuri rămase într-un ciclu (trebuie să fie 0). */
export function order(S, R, cam) {
  const n = S.length;
  const out = Array.from({ length: n }, () => []);
  const deg = new Int32Array(n);
  const box = S.map((s) => {
    const q = s.poly.flatMap(([x, y]) => [project(cam, [x, y, pl(s.zb, x, y)]), project(cam, [x, y, pl(s.zt, x, y)])]);
    const xs = q.map((p) => p[0]);
    const ys = q.map((p) => p[1]);
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  });
  for (const [i, j, r] of R) {
    const A = box[i];
    const B = box[j];
    if (A[1] < B[0] || B[1] < A[0] || A[3] < B[2] || B[3] < A[2]) continue; // nu se ating pe ecran
    const jAfter = typeof r === 'number' ? r > 0 : r[0] * cam.v[0] + r[1] * cam.v[1] > 0;
    const a = jAfter ? i : j;
    const b = jAfter ? j : i;
    out[a].push(b);
    deg[b]++;
  }
  const q = [];
  const res = [];
  for (let i = 0; i < n; i++) if (!deg[i]) q.push(i);
  while (q.length) {
    q.sort((a, b) => a - b);
    const i = q.shift();
    res.push(i);
    for (const j of out[i]) if (!--deg[j]) q.push(j);
  }
  const cyc = n - res.length;
  if (cyc) for (let i = 0; i < n; i++) if (!res.includes(i)) res.push(i); // niciodată în produs: testele cer 0
  return { res, cyc };
}

// ---------- umbra purtată: proiecția corpului pe un plan, în direcția luminii
export function shadowOn(casters, plane) {
  const q = typeof plane === 'number' ? [plane, 0, 0] : plane;
  const onPlane = (p) => {
    const t = (p[2] - pl(q, p[0], p[1])) / (LIGHT[2] - q[1] * LIGHT[0] - q[2] * LIGHT[1]);
    return [p[0] - LIGHT[0] * t, p[1] - LIGHT[1] * t];
  };
  const o = [];
  for (const s of casters) {
    const W = s.poly.flatMap(([x, y]) => [[x, y, pl(s.zb, x, y)], [x, y, pl(s.zt, x, y)]]).filter((p) => p[2] > pl(q, p[0], p[1]) - 0.01);
    if (W.length < 2) continue;
    const h = hull(W.map(onPlane));
    if (h.length > 2) o.push(h.map((v) => [v[0], v[1], pl(q, v[0], v[1])]));
  }
  return o;
}

/** Corpurile a căror umbră atinge acoperișul lui `s` (în plan; arie > 0,1). Nu depind de cameră, deci se calculează o
    dată: restul umbrelor ar cădea în afara decupajului și n-ar desena nimic. */
export function shadowCasters(S, s) {
  if (s.casters) return s.casters;
  const low = Math.min(...s.poly.map((p) => pl(s.zt, ...p)));
  const size = (Q) => Math.abs(Q.reduce((sum, a, i) => { const b = Q[(i + 1) % Q.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  return (s.casters = S.filter((t) => {
    if (t === s || !t.cast || Math.max(...t.poly.map((p) => pl(t.zt, ...p))) <= low + 0.5) return false;
    return shadowOn([t], s.zt).some((h) => {
      let I = s.poly;
      h.forEach((a, k) => { if (I.length > 2) I = clipPoly(I, leftOf(a, h[(k + 1) % h.length])); });
      return I.length > 2 && size(I) > 0.1;
    });
  }));
}

/** Umbrele grupate după opacitatea corpului care le aruncă: [opacitate, poligoane], de la cea mai tare la cea mai slabă.
    Ținta de desen nu cumulează treptele: zona umbrită de una mai tare nu se mai umple. */
function shadowLevels(casters, plane, alphaOf) {
  return [...new Set(casters.map(alphaOf))]
    .sort((a, b) => b - a)
    .map((v) => [v, shadowOn(casters.filter((s) => alphaOf(s) === v), plane)])
    .filter(([, polys]) => polys.length);
}

/** Fețele unui corp (toate; cele cu spatele la cameră se sar la desen). Se calculează o dată. */
export function facesOf(s) {
  if (s.faces) return s.faces;
  const F = [];
  s.poly.forEach((a, i) => {
    if (s.skip.includes(i)) return;
    const b = s.poly[(i + 1) % s.poly.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0];
    const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const f = {
      pts: [[...a, pl(s.zb, ...a)], [...b, pl(s.zb, ...b)], [...b, pl(s.zt, ...b)], [...a, pl(s.zt, ...a)]],
      n, cls: s.mat === 'glass' ? glassClass(n) : frameClass(n), lines: [], bands: [],
    };
    if (s.mat === 'glass') {
      const k = Math.max(1, Math.round(l / 8)); // montanți la ~8 unități
      for (let j = 1; j < k; j++) {
        const p = at(j / k);
        f.lines.push([[...p, pl(s.zb, ...p)], [...p, pl(s.zt, ...p)], 'line', 0.55, 0.5]);
      }
    }
    for (const [h0, h1] of s.bands) { // banda de planșeu, tăiată sub planul acoperișului
      const za = pl(s.zt, ...a);
      const zb = pl(s.zt, ...b);
      if (Math.max(za, zb) <= h0) continue;
      const cut = (h) => (h - za) / (zb - za);
      const ts = [za < h0 ? cut(h0) : 0, zb < h0 ? cut(h0) : 1];
      if ((za - h1) * (zb - h1) < 0) ts.push(cut(h1));
      ts.sort((x, y) => x - y);
      f.bands.push({ pts: ts.map((t) => [...at(t), h0]).concat(ts.map((t) => [...at(t), Math.min(h1, za + (zb - za) * t)]).reverse()), cls: frameClass(n) });
    }
    F.push(f);
  });
  const n = planeN(s.zt);
  F.push({ pts: s.poly.map((p) => [...p, pl(s.zt, ...p)]), n, cls: s.facet ? facetClass(n) : 'fr2', lines: s.lines, bands: [], roof: true });
  return (s.faces = F);
}

/**
 * Lista de desen a clădirii (după teren). `alpha(treaptă)` = opacitatea fiecărui corp (implicit 1); `plateau` = conturul
 * foii de sus, [x, y, 0]. `sink`: `alpha(a)`, `shade(trepte, decupaj)` (vezi `shadowLevels`), `face(puncte, clasă, contur)` (contur `ol`, sau
 * `jN` = în culoarea feței; întoarce fața), `lines(linii, fața)` ([a, b, 'line' | 'accent' | 'fg', grosime, opacitate]). Întoarce numărul de
 * corpuri rămase într-un ciclu.
 */
export function paint(S, R, cam, plateau, alpha, sink) {
  const al = alpha || (() => 1);
  const lit = S.filter((s) => al(s.fl) > 0.02);
  if (lit.length) sink.shade(shadowLevels(lit, 0, (s) => al(s.fl)), plateau);
  const { res, cyc } = order(S, R, cam);
  for (const i of res) {
    const s = S[i];
    const a = al(s.fl);
    if (a <= 0) continue;
    sink.alpha(a);
    for (const f of facesOf(s)) {
      if (dot(f.n, cam.v) <= 1e-6) continue;
      // „jN” există doar pentru clasele de acoperiș înclinat (`tN`); restul fețelor de sus au conturul comun
      const own = sink.face(f.pts, f.cls, f.roof && s.facet && s.skip.length ? `j${f.cls.slice(1)}` : 'ol');
      for (const b of f.bands) sink.face(b.pts, b.cls, 'ol');
      // liniile sunt ale feței, nu ale ultimei benzi desenate peste ea: `own` leagă lista de ea
      if (f.lines.length) sink.lines(f.lines, own);
      if (!f.roof) continue;
      if (s.recv) {
        const above = shadowCasters(S, s).filter((t) => al(t.fl) > 0.02);
        const cast = shadowLevels(above, s.zt, (t) => Math.min(a, al(t.fl)));
        if (cast.length) { sink.shade(cast, f.pts); sink.alpha(a); }
      }
      if (s.skip.length) {
        sink.lines(f.pts.flatMap((p, k) => (s.skip.includes(k) ? [] : [[p, f.pts[(k + 1) % f.pts.length], 'fg', 0.9, 1]])), own);
      }
    }
  }
  return cyc;
}
