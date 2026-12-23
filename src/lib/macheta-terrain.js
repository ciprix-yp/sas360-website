// Terenul scenei „Macheta”: o parcelă cu laturi drepte și șase foi; curbele de nivel taie un singur versant.
// Rulează doar la build (MachetaScene.astro, posterul, testele): norul citește contururile din DOM, deci modulul nu intră
// în bundle. Coordonatele sunt cele din src/lib/macheta-geometry.js (axa orbitei = originea).

export const PARCEL = [[-302, -332], [302, -334], [438, 60], [307, 327], [-190, 402], [-420, 125]];
/** Distanța tăieturii față de origine, pe direcția D; foaia 0 (cea de jos) e parcela întreagă. */
export const CUTS = [null, 358, 326, 294, 262, 230];
const D = [-0.15, 0.98869]; // direcția versantului
const E = [0.98869, 0.15]; // de-a lungul curbei
const cutAt = (k) => (t) => CUTS[k] + 0.026 * k * t + 15 * Math.sin(t / 105 + 0.4 + k * 0.22) + 7 * Math.sin(t / 43 + k * 0.6)
  - (t > 120 ? (t - 120) ** 2 / 520 : 0);

/** Puncte la cel mult `st` unități pe conturul P. */
function dens(P, st) {
  const o = [];
  P.forEach((a, i) => {
    const b = P[(i + 1) % P.length];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / st);
    for (let j = 0; j < n; j++) o.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  });
  return o;
}

/** Partea parcelei din spatele curbei s = sFn(t); curba intră în contur ca polilinie cu pas de cel mult 8 unități. */
function cutBy(P, sFn) {
  const d = dens(P, 4);
  const f = ([x, y]) => sFn(x * E[0] + y * E[1]) - (x * D[0] + y * D[1]);
  const n = d.length;
  const st = d.findIndex((p, i) => f(p) >= 0 && f(d[(i + n - 1) % n]) < 0);
  if (st < 0) return P;
  const curve = (a, b) => {
    const ta = a[0] * E[0] + a[1] * E[1];
    const tb = b[0] * E[0] + b[1] * E[1];
    const m = Math.max(2, Math.ceil(Math.abs(tb - ta) / 8));
    return Array.from({ length: m + 1 }, (_, j) => {
      const t = ta + ((tb - ta) * j) / m;
      const s = sFn(t);
      return [D[0] * s + E[0] * t, D[1] * s + E[1] * t];
    });
  };
  const o = [];
  let out = null;
  for (let k = 0; k < n; k++) {
    const p = d[(st + k) % n];
    if (f(p) >= 0) {
      if (out) { o.push(...curve(out, p)); out = null; }
      o.push(p);
    } else if (!out) out = o.at(-1) || p;
  }
  if (out) o.push(...curve(out, o[0]));
  return o;
}

/** Scoate punctele care se abat cu cel mult `tol` unități de la dreapta dintre vecinii păstrați (Douglas-Peucker). */
function simplify(Q, tol) {
  const run = (a, b) => {
    const [p, q] = [Q[a], Q[b % Q.length]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    let m = tol;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const e = Math.abs((q[0] - p[0]) * (Q[i][1] - p[1]) - (q[1] - p[1]) * (Q[i][0] - p[0])) / l;
      if (e > m) { m = e; at = i; }
    }
    return at < 0 ? [p] : [...run(a, at), ...run(at, b)];
  };
  const dist = (q) => Math.hypot(q[0] - Q[0][0], q[1] - Q[0][1]);
  let far = 0;
  Q.forEach((q, i) => { if (dist(q) > dist(Q[far])) far = i; });
  return [...run(0, far), ...run(far, Q.length)];
}

/** Contururile celor șase foi (k = 0 jos … 5 sus). */
export const SHEETS = CUTS.map((c, k) => (c == null ? PARCEL : simplify(cutBy(PARCEL, cutAt(k)), 0.2)));

const r1 = (v) => Math.round(v * 10) / 10;
/** Aceleași contururi ca atribut `d` (poligon: M, apoi perechi absolute), rotunjite la 0,1. */
export const SHEET_PATHS = SHEETS.map((P) => `M${P.map(([x, y]) => `${r1(x)} ${r1(y)}`).join(' ')}z`);
