// Clădirea „Bucla” și terenul ei: invariantele geometrice, pe tot turul camerei (0–359°, pas de 1°). Neieșirea din teren se
// măsoară PE ECRAN (colțurile ridicate trec peste linia platoului doar acolo), iar ordinea de desen se verifică
// independent, prin adâncime.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildingSvg, paintList } from '../src/lib/macheta-building.js';
import { BAND, BUILDING, BUILDING_LEVEL, EDGE, LIFT, PHI_DEG, building, camera, growAt, pl, project } from '../src/lib/macheta-geometry.js';
import { BUILDING_PAINT, LIGHT, clipPoly, facesOf, hull, leftOf, order, paint, relations, shadowCasters, shadowOn } from '../src/lib/macheta-paint.js';
import { CYC, CYC0, DFRONT, DPRE, END, GROW0, GROW1, tauAt, tauBack } from '../src/lib/macheta-timeline.js';
import { SMALL_SCENE, createTower } from '../src/scripts/macheta-tower.js';
import { SHEETS } from '../src/lib/macheta-terrain.js';

const SOLIDS = building();
const REL = relations(SOLIDS); // aruncă la corpuri întrepătrunse
const PLATEAU = SHEETS.at(-1).map(([x, y]) => [x, y, 0]);
const DEGREES = Array.from({ length: 360 }, (_, i) => i);
const VERTICES = SOLIDS.flatMap((s) => s.poly.flatMap(([x, y]) => [[x, y, pl(s.zb, x, y)], [x, y, pl(s.zt, x, y)]]));
const sheetsOnScreen = (cam) => SHEETS.flatMap((sheet, k) => sheet.map(([x, y]) => {
  const [X, Y] = project(cam, [x, y, 0]);
  return [X, Y + (BUILDING_LEVEL - k) * LIFT];
}));

/** Distanța cu semn de la punct la înfășurătoarea convexă `H` (pozitivă înăuntru). */
function margin([x, y], H) {
  let best = Infinity;
  for (let i = 0; i < H.length; i++) {
    const [ax, ay] = H[i];
    const [bx, by] = H[(i + 1) % H.length];
    best = Math.min(best, ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / Math.hypot(bx - ax, by - ay));
  }
  return best;
}

test('17 corpuri convexe, fără întrepătrunderi și fără cicluri de sortare la niciun unghi', () => {
  assert.equal(SOLIDS.length, 17);
  for (const s of SOLIDS) assert.equal(hull(s.poly).length, s.poly.length, `${s.tag}: contur convex`);
  for (const deg of DEGREES) {
    const { res, cyc } = order(SOLIDS, REL, camera(deg));
    assert.equal(cyc, 0, `ciclu de sortare la ${deg}°`);
    assert.equal(new Set(res).size, SOLIDS.length, `${deg}°: fiecare corp o dată`);
  }
});

test('pe ecran, clădirea rămâne în conturul terenului, cu marjă de cel puțin 4 unități, la orice unghi', () => {
  let worst = [Infinity, -1];
  for (const deg of DEGREES) {
    const cam = camera(deg);
    const H = hull(sheetsOnScreen(cam));
    for (const p of VERTICES) {
      const m = margin(project(cam, p), H);
      if (m < worst[0]) worst = [m, deg];
    }
  }
  assert.ok(worst[0] >= 4, `marja minimă ${worst[0].toFixed(2)} la ${worst[1]}°`);
});

test('proporția: lățimea vizibilă / (înălțimea · sin 56°) rămâne ≥ 2 la orice unghi', () => {
  const tall = Math.max(...VERTICES.map((p) => p[2])) * Math.sin((PHI_DEG * Math.PI) / 180);
  for (const deg of DEGREES) {
    const xs = VERTICES.map((p) => project(camera(deg), p)[0]);
    const ratio = (Math.max(...xs) - Math.min(...xs)) / tall;
    assert.ok(ratio >= 2, `${deg}°: ${ratio.toFixed(2)}`);
  }
});

test('capătul brațului: x local ≥ −144, iar consola are 90 de unități', () => {
  assert.ok(BUILDING.tip >= -144, `tip = ${BUILDING.tip}`);
  assert.equal(BUILDING.support - BUILDING.tip, 90);
});

test('scena nu e tăiată: foile (cu muchia) și clădirea rămân în 1000 × 900 la orice unghi', () => {
  for (const deg of DEGREES) {
    const cam = camera(deg);
    const pts = [...sheetsOnScreen(cam).flatMap(([x, y]) => [[x, y], [x, y + EDGE]]), ...VERTICES.map((p) => project(cam, p))];
    for (const [x, y] of pts) assert.ok(x >= 0 && x <= 1000 && y >= 0 && y <= 900, `${deg}°: (${x.toFixed(1)}, ${y.toFixed(1)})`);
  }
});

/** Fețele desenate de `paint()` la unghiul `deg` și momentul `tau`, pe ecran, cu adâncimea (spre cameră) ca funcție afină de (X, Y). */
function drawn(deg, tau) {
  const cam = camera(deg);
  const out = [];
  paint(SOLIDS, REL, cam, SHEETS.at(-1).map(([x, y]) => [x, y, 0]), tau, {
    solid() {},
    shade() {},
    lines() {},
    face(pts) {
      const q = pts.map((p) => project(cam, p));
      const d = pts.map((p) => p[0] * cam.v[0] + p[1] * cam.v[1] + p[2] * cam.v[2]);
      // trei vârfuri cu aria maximă față de primul: planul adâncimii
      let best = null;
      for (let i = 1; i < q.length; i++) {
        for (let j = i + 1; j < q.length; j++) {
          const det = (q[i][0] - q[0][0]) * (q[j][1] - q[0][1]) - (q[j][0] - q[0][0]) * (q[i][1] - q[0][1]);
          if (!best || Math.abs(det) > Math.abs(best.det)) best = { i, j, det };
        }
      }
      if (!best || Math.abs(best.det) < 4) return; // față văzută pe muchie
      const { i, j, det } = best;
      const bx = ((d[i] - d[0]) * (q[j][1] - q[0][1]) - (d[j] - d[0]) * (q[i][1] - q[0][1])) / det;
      const by = ((d[j] - d[0]) * (q[i][0] - q[0][0]) - (d[i] - d[0]) * (q[j][0] - q[0][0])) / det;
      const xs = q.map((p) => p[0]);
      const ys = q.map((p) => p[1]);
      out.push({ q, box: [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], depth: (x, y) => d[0] + bx * (x - q[0][0]) + by * (y - q[0][1]) });
    },
  });
  return out;
}

/** 0 = în afară, 1 = în interior, -1 = la mai puțin de 0,3 unități de o latură (punct nedecis: nu se judecă). */
function where(x, y, Q) {
  let hit = 0;
  for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) {
    const [ax, ay] = Q[i];
    const [bx, by] = Q[j];
    if ((ay > y) !== (by > y) && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) hit ^= 1;
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2)) : 0;
    if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < 0.3) return -1;
  }
  return hit;
}

test('ordinea de desen: în fiecare punct eșantionat, ultima față desenată e cea mai apropiată de cameră, la orice unghi', () => {
  for (const deg of DEGREES) {
    const faces = drawn(deg);
    let samples = 0;
    let wrong = 0;
    for (let y = 203; y < 800; y += 7) {
      for (let x = 103; x < 900; x += 7) {
        let top = null;
        let nearest = -Infinity;
        let edge = false;
        for (const f of faces) {
          if (x < f.box[0] || x > f.box[1] || y < f.box[2] || y > f.box[3]) continue;
          const at = where(x, y, f.q);
          if (at < 0) edge = true;
          if (at <= 0) continue;
          top = f.depth(x, y);
          nearest = Math.max(nearest, top);
        }
        if (top === null || edge) continue;
        samples++;
        if (nearest - top > 1) wrong++;
      }
    }
    assert.ok(samples > 500, `${deg}°: ${samples} eșantioane`);
    assert.equal(wrong, 0, `${deg}°: ${wrong} din ${samples} puncte arată o față din spate`);
  }
});

test('câmpul de creștere: T în [0, 1], nu mai mare jos decât sus pe pereți, continuu între corpurile vecine', () => {
  const T = SOLIDS.map((s) => s.poly.flatMap((p) => [s.zb, s.zt].map((z) => growAt(s, [...p, pl(z, ...p)]))));
  // capătul de jos al rampei w1 coboară puțin sub sol, de unde toleranța
  assert.ok(Math.min(...T.flat()) > -0.02 && Math.abs(Math.max(...T.flat()) - 1) < 1e-9);
  SOLIDS.forEach((s, i) => assert.ok(Math.abs(s.t0 - Math.min(...T[i])) < 1e-9 && Math.abs(s.t1 - Math.max(...T[i])) < 1e-9, s.tag));
  for (const s of SOLIDS.filter((q) => q.mat === 'glass')) {
    // capătul de jos al rampei w1 are sus sub sol (fără perete), de unde filtrul
    for (const p of s.poly.filter((q) => pl(s.zt, ...q) >= pl(s.zb, ...q))) assert.ok(growAt(s, [...p, pl(s.zb, ...p)]) <= growAt(s, [...p, pl(s.zt, ...p)]) + 1e-9, `${s.tag}: susul apare înaintea josului`);
  }
  const roofs = SOLIDS.filter((s) => s.tag.startsWith('r-'));
  for (const a of roofs) for (const b of roofs) for (const p of a.poly) {
    if (a !== b && b.poly.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6)) {
      assert.ok(Math.abs(growAt(a, [...p, 0]) - growAt(b, [...p, 0])) < 1e-6, `${a.tag} / ${b.tag}: front rupt`);
    }
  }
});

test('ritmul: suprafața crește continuu — cel mult 4% din total și cel puțin 0,2% la fiecare 40 ms, la orice unghi, cu și fără pereții din spate', () => {
  const E = [];
  for (const s of SOLIDS) {
    for (const f of facesOf(s.young ?? s)) {
      const [o, ...P] = f.pts;
      for (let i = 0; i + 1 < P.length; i++) {
        const [u, v] = [P[i].map((q, k) => q - o[k]), P[i + 1].map((q, k) => q - o[k])];
        const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
        const n = 12;
        for (let x = 0; x < n; x++) for (let y = 0; x + y < n; y++) for (const d of x + y < n - 1 ? [1 / 3, 2 / 3] : [1 / 3]) {
          E.push([growAt(s, o.map((q, k) => q + (u[k] * (x + d) + v[k] * (y + d)) / n)), area / n / n, f.n, s.mat === 'glass']);
        }
      }
    }
  }
  // din 15 în 15 grade, plus unghiurile cele mai rele la dizolvare (măsurate pe toate cele 360, la pas de 1 ms): acolo
  // pasul e de 1 ms și pragul mai strâns. Măsura e arie × opacitate, fără ocluzie.
  const WORST = [187, 310];
  for (const inside of [false, true]) for (const deg of [...Array.from({ length: 24 }, (_, i) => i * 15), ...WORST]) {
    const [step, most] = WORST.includes(deg) ? [1, 0.039] : [20, 0.04];
    const { v } = camera(deg);
    const w = E.map(([, a, n, glass]) => {
      const q = n[0] * v[0] + n[1] * v[1] + n[2] * v[2];
      return a * (inside && glass ? Math.abs(q) : Math.max(0, q));
    });
    const all = w.reduce((a, b) => a + b);
    const at = (tau) => E.reduce((sum, [T], i) => sum + w[i] * Math.max(0, Math.min(1, (tau - T) / BAND)), 0) / all;
    const S = (t) => at(tauAt(t));
    let last = 0;
    for (let t = GROW0 + 40; t <= GROW1; t += 40) {
      const now = S(t);
      assert.ok(now - last <= 0.04, `${deg}°, ${t} ms: salt ${((now - last) * 100).toFixed(1)}%`);
      if (now > 0.02 && now < 0.98) assert.ok(now - last >= 0.002, `${deg}°, ${t} ms: pauză`);
      last = now;
    }
    // dizolvarea: același câmp, invers
    for (let u = DPRE; u <= DPRE + DFRONT; u += step) {
      const gone = at(tauBack(u)) - at(tauBack(u + 40));
      assert.ok(gone <= most, `${deg}°, dizolvare ${u} ms: salt ${(gone * 100).toFixed(1)}%`);
    }
  }
});

test('ordinea de desen rămâne corectă și pe clădirea neterminată', () => {
  for (const tau of [0.2, 0.4, 0.6, 0.8, 1]) for (let deg = 0; deg < 360; deg += 10) {
    const faces = drawn(deg, tau);
    let wrong = 0;
    for (let y = 203; y < 800; y += 9) for (let x = 103; x < 900; x += 9) {
      const at = faces.map((f) => (x < f.box[0] || x > f.box[1] || y < f.box[2] || y > f.box[3] ? 0 : where(x, y, f.q)));
      if (at.includes(-1) || !at.includes(1)) continue;
      const d = faces.filter((f, i) => at[i] > 0).map((f) => f.depth(x, y));
      if (Math.max(...d) - d.at(-1) > 1) wrong++;
    }
    assert.equal(wrong, 0, `tau ${tau}, ${deg}°: ${wrong} puncte`);
  }
});

test('cronologia rămâne: END 4800, CYC0 9670, CYC 8870', () => {
  assert.deepEqual([END, CYC0, CYC], [4800, 9670, 8870]);
});

test('`paintList()` (SVG-ul) conține doar fețe desenate și de canvas la 0°, în aceeași ordine și cu aceleași clase', () => {
  const canvas = [];
  const cam = camera(0);
  paint(building(), relations(building()), cam, SHEETS.at(-1).map(([x, y]) => [x, y, 0]), undefined, {
    solid() {},
    shade() {},
    lines() {},
    face(pts, cls) { canvas.push(`${cls} ${JSON.stringify(pts.map((p) => project(cam, p)))}`); },
  });
  const svg = paintList().filter((o) => o.pts).map((o) => `${o.cls} ${JSON.stringify(o.pts)}`);
  assert.ok(svg.length > 30);
  let i = 0;
  for (const face of canvas) if (face === svg[i]) i++;
  assert.equal(i, svg.length, 'subșir al listei de pe canvas');
});

/** O probă cu umbră pe acoperiș: un corp jos și, spre lumină, unul înalt. Clădirea de azi n-are
    nicio pereche de acest fel (vezi testul perechilor), deci regula se verifică pe proba asta. */
function shadowProbe() {
  const box = (tag, x0, x1, top) => ({
    tag, poly: [[x0, 0], [x1, 0], [x1, 100], [x0, 100]], zb: 0, zt: top, mat: 'frame', timing: [0, 0, 0, 0], t0: 0, t1: 0, skip: [], lines: [], bands: [], recv: true, cast: true,
  });
  return [box('jos', 0, 100, 10), box('sus', -40, -5, 100)];
}

test('umbra de pe teren crește odată cu clădirea și, cât e neterminată, cade doar în afara pereților', () => {
  const area = (Q) => Math.abs(Q.reduce((sum, p, i) => { const q = Q[(i + 1) % Q.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  const at = (tau) => {
    const calls = [];
    paint(SOLIDS, REL, camera(0), PLATEAU, tau, { solid() {}, shade(polys, clip, holes) { if (clip === PLATEAU) calls.push([polys, holes]); }, lines() {}, face() {} });
    assert.ok(calls.length < 2);
    return calls[0] ?? [[], []];
  };
  assert.deepEqual(at(0), [[], []], 'fără umbră înainte de primul perete');
  const walls = SOLIDS.filter((s) => s.tag.startsWith('g-') && s.tag !== 'g-w5').length;
  let last = 0;
  for (let tau = 0.1; tau < 1 + BAND; tau += 0.05) {
    const [polys, holes] = at(tau);
    const now = polys.reduce((sum, Q) => sum + area(Q), 0);
    assert.ok(now >= last - 1e-6, `tau ${tau}`);
    assert.equal(holes.length, walls, `tau ${tau}: amprenta pereților rămâne descoperită`);
    last = now;
  }
  assert.deepEqual(at(1 + BAND), at(Infinity));
  assert.deepEqual(at(Infinity)[1], []);
});

test('umbra de pe teren e lipită de clădire în orice moment: fără pete desprinse și fără trepte între pereți', () => {
  const inside = (P, x, y) => P.reduce((odd, a, i) => {
    const b = P[(i + 1) % P.length];
    return (a[1] > y) !== (b[1] > y) && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) ? !odd : odd;
  }, false);
  const walls = SOLIDS.filter((s) => !s.zb).map((s) => s.poly);
  // consola e în aer: umbra ei poate sta, pe drept, separat
  const air = shadowOn(SOLIDS.filter((s) => s.tag.endsWith('w5') || s.tag === 'soffit'), 0);
  const [X0, Y0, W, H] = [-340, -300, 640, 560]; // raster în plan, o unitate pe celulă
  const cells = (polys, out) => {
    for (const P of polys) {
      const xs = P.map((p) => p[0]);
      const ys = P.map((p) => p[1]);
      for (let j = Math.floor(Math.min(...ys)) - Y0; j <= Math.max(...ys) - Y0; j++) {
        for (let i = Math.floor(Math.min(...xs)) - X0; i <= Math.max(...xs) - X0; i++) {
          if (inside(P, X0 + i + 0.5, Y0 + j + 0.5)) out[j * W + i] = 1;
        }
      }
    }
    return out;
  };
  const foot = cells(walls, new Uint8Array(W * H));
  const free = cells(air, new Uint8Array(W * H));
  const attached = (c) => free[c] || [-2, -1, 0, 1, 2].some((dj) => [-2, -1, 0, 1, 2].some((di) => foot[c + dj * W + di]));
  // vârfurile comune la doi pereți de pe teren
  const corners = walls.flat().filter((v, i, all) => all.findIndex((u) => Math.hypot(u[0] - v[0], u[1] - v[1]) < 1e-6) !== i);
  assert.ok(corners.length >= 6);
  const slope = [LIGHT[0] / LIGHT[2], LIGHT[1] / LIGHT[2]];
  for (let k = 5; k <= 115; k++) {
    const tau = k / 100;
    let polys = [];
    paint(SOLIDS, REL, camera(0), PLATEAU, tau, { solid() {}, lines() {}, face() {}, shade(p, clip) { if (clip === PLATEAU) polys = p; } });
    const m = cells(polys, new Uint8Array(W * H));
    for (let c = 0; c < m.length; c++) if (foot[c]) m[c] = 0;
    for (let c = 0; c < m.length; c++) {
      if (m[c] !== 1) continue;
      const part = [c];
      m[c] = 2;
      for (let n = 0; n < part.length; n++) {
        for (const q of [part[n] + 1, part[n] - 1, part[n] + W, part[n] - W]) if (m[q] === 1) { m[q] = 2; part.push(q); }
      }
      // sub 4 celule sunt colțuri de raster, nu pete
      assert.ok(part.length < 4 || part.some(attached), `tau ${tau}: pată desprinsă de ${part.length} unități la (${X0 + (c % W)}, ${Y0 + Math.floor(c / W)})`);
    }
    for (const v of corners) {
      const heights = new Set(polys.flat().flatMap((p) => {
        const z = (v[0] - p[0]) / slope[0];
        return z > 0.5 && Math.abs(v[1] - slope[1] * z - p[1]) < 1e-6 ? [z.toFixed(3)] : [];
      }));
      assert.ok(heights.size <= 1, `tau ${tau}: pereții vecini aruncă umbră de la cote diferite (${[...heights]})`);
    }
  }
});

/** Umbra de teren de la momentul `tau`, pentru corpurile date. */
const floorAt = (solids, tau) => {
  let out = [];
  paint(solids, [], camera(0), PLATEAU, tau, { solid() {}, face() {}, lines() {}, shade(polys, clip) { if (clip === PLATEAU) out = polys; } });
  return out;
};

/** Reuniunea poligoanelor pe un raster în plan (o unitate pe celulă), linie cu linie. */
const [RX0, RY0, RW, RH] = [-340, -300, 640, 560];
function raster(polys) {
  const out = new Uint8Array(RW * RH);
  for (const P of polys) {
    const ys = P.map((p) => p[1]);
    for (let j = Math.max(0, Math.floor(Math.min(...ys)) - RY0); j < Math.min(RH, Math.max(...ys) - RY0); j++) {
      const y = RY0 + j + 0.5;
      const xs = P.flatMap((a, i) => {
        const b = P[(i + 1) % P.length];
        return (a[1] > y) !== (b[1] > y) ? [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])] : [];
      }).sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        out.fill(1, j * RW + Math.max(0, Math.ceil(xs[k] - RX0 - 0.5)), j * RW + Math.max(0, Math.ceil(xs[k + 1] - RX0 - 0.5)));
      }
    }
  }
  return out;
}
const FOOT = raster(SOLIDS.filter((s) => !s.zb).map((s) => s.poly));
/** Celulele de umbră din afara amprentei pereților. */
const outside = (polys) => raster(polys).map((v, c) => (v && !FOOT[c] ? 1 : 0));
const count = (cells) => cells.reduce((n, v) => n + v, 0);

test('umbra de pe teren crește continuu: la un pas de 0,001 se schimbă sub 0,6% din aria finală', () => {
  const full = count(outside(floorAt(SOLIDS, Infinity)));
  let prev = outside(floorAt(SOLIDS, 0));
  for (let k = 1; k <= Math.ceil((1 + BAND) * 1000) + 1; k++) {
    const now = outside(floorAt(SOLIDS, k / 1000));
    const changed = now.reduce((n, v, c) => n + (v ^ prev[c]), 0);
    assert.ok(changed < 0.006 * full, `tau ${k / 1000}: ${((100 * changed) / full).toFixed(2)}% dintr-un pas`);
    prev = now;
  }
});

test('plăcile de acoperiș lărgesc umbra de teren treptat, abia după ce toți pereții sunt întregi', () => {
  const bare = SOLIDS.filter((s) => !s.facet);
  const from = Math.max(...SOLIDS.filter((s) => s.mat === 'glass').map((s) => s.t1));
  for (let k = 1; k / 100 <= from + BAND / 2; k++) assert.deepEqual(floorAt(SOLIDS, k / 100), floorAt(bare, k / 100), `tau ${k / 100}: placa lasă umbră prea devreme`);
  const spread = (tau) => count(outside(floorAt(SOLIDS, tau))) - count(outside(floorAt(bare, tau)));
  const full = spread(Infinity);
  const half = spread(BAND / 2 + (from + 1) / 2);
  assert.ok(half > 0.2 * full && half < 0.8 * full, `la jumătate: ${half} din ${full}`);
});

test('canvas: opacitatea locală = (tau − T) / BAND în orice punct al unei fețe atinse de front', () => {
  const ink = '#abcdef';
  const tower = createTower(() => ink);
  const faces = tower.solids.flatMap((s) => [...new Set([s, s.young || s])].flatMap((q) => facesOf(q).map((f) => ({ s, pts: f.pts }))));
  const kp = 2;
  for (const [deg, tau] of [[0, 0.2], [0, 0.4], [95, 0.6], [200, 0.8], [200, 1]]) {
    const cam = camera(deg);
    const screen = (p) => project(cam, p).map((v) => v * kp);
    const fills = [];
    let path = [];
    const g = new Proxy({}, {
      get: (target, prop) => {
        if (prop in target) return target[prop];
        if (prop === 'createLinearGradient') return (...ends) => ({ ends, stops: [], addColorStop(at, color) { this.stops.push([at, color]); } });
        if (prop === 'beginPath') return () => { path = []; };
        if (prop === 'moveTo' || prop === 'lineTo') return (x, y) => { path.push([x, y]); };
        if (prop === 'fill') return () => { fills.push({ path, style: target.fillStyle }); };
        return () => {};
      },
      set: (target, prop, value) => { target[prop] = value; return true; },
    });
    tower.draw(g, deg, kp, PLATEAU, tau);
    /** Opacitatea stilului în punctul de ecran `p`: culoare plină sau gradient liniar între opriri. */
    const alphaAt = (style, p) => {
      if (typeof style === 'string') return 1;
      const [x0, y0, x1, y1] = style.ends;
      const at = ((p[0] - x0) * (x1 - x0) + (p[1] - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2);
      const stops = style.stops.map(([o, color]) => [o, color.length > 7 ? parseInt(color.slice(7), 16) / 255 : 1]).sort((a, b) => a[0] - b[0]);
      if (at <= stops[0][0]) return stops[0][1];
      const i = stops.findIndex(([o]) => o >= at);
      if (i < 0) return stops.at(-1)[1];
      const [[a, va], [b, vb]] = [stops[i - 1], stops[i]];
      return va + ((vb - va) * (at - a)) / (b - a);
    };
    let partial = 0;
    for (const { path: drawn, style } of fills) {
      const face = faces.find(({ pts }) => pts.length === drawn.length && pts.every((p, i) => screen(p).every((v, k) => Math.abs(v - drawn[i][k]) < 1e-6)));
      if (!face) continue; // umbra
      const T = face.pts.map((p) => growAt(face.s, p));
      if (Math.max(...T) - Math.min(...T) < 1e-6) continue; // același moment pe toată fața
      const middle = face.pts.reduce((c, p) => c.map((v, k) => v + p[k] / face.pts.length), [0, 0, 0]);
      for (const p of [middle, ...face.pts.map((q) => q.map((v, k) => (v + middle[k]) / 2))]) {
        const want = Math.max(0, Math.min(1, (tau - growAt(face.s, p)) / BAND));
        if (want > 0 && want < 1) partial++;
        assert.ok(Math.abs(alphaAt(style, screen(p)) - want) < 0.01, `${face.s.tag}, ${deg}°, tau ${tau}: ${alphaAt(style, screen(p)).toFixed(3)} în loc de ${want.toFixed(3)}`);
      }
    }
    assert.ok(partial > 5, `tau ${tau}: ${partial} puncte pe front`);
  }
});

test('canvas: umbra de teren sare peste amprentele pereților cât clădirea e neterminată', () => {
  const tower = createTower(() => '#abcdef');
  const walls = tower.solids.filter((s) => !s.zb).length;
  for (const [tau, holes] of [[0.6, walls], [Infinity, 0]]) {
    let paths = 0;
    let first = null;
    const g = new Proxy({}, {
      get: (target, prop) => {
        if (prop in target) return target[prop];
        if (prop === 'createLinearGradient') return () => ({ addColorStop() {} });
        if (prop === 'beginPath') return () => { paths = 0; };
        if (prop === 'closePath') return () => { paths++; };
        if (prop === 'clip') return (rule) => { first ??= [rule, paths]; };
        return () => {};
      },
      set: (target, prop, value) => { target[prop] = value; return true; },
    });
    tower.draw(g, 0, 1, PLATEAU, tau);
    assert.deepEqual(first, ['evenodd', 1 + holes], `tau ${tau}`);
  }
});

test('umbra de teren a unui perete neterminat e strict mai mică decât cea finală', () => {
  const area = (s, tau) => {
    let sum = 0;
    paint([s], [], camera(0), PLATEAU, tau, { solid() {}, face() {}, lines() {}, shade(polys, clip) {
      if (clip !== PLATEAU) return;
      for (const P of polys) sum += Math.abs(P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    } });
    return sum;
  };
  for (const s of SOLIDS.filter((q) => q.mat === 'glass' && !q.zb)) {
    const [half, full] = [area(s, BAND / 2 + (s.t0 + s.t1) / 2), area(s, Infinity)];
    assert.ok(half > 0 && half < full - 1, `${s.tag}: ${half.toFixed(0)} din ${full.toFixed(0)}`);
  }
});

test('capătul aripii de pe consolă: cât crește, peretele se oprește sub placa de sub consolă', () => {
  const wall = SOLIDS.find((s) => s.tag === 'g-w4');
  const top = SOLIDS.find((s) => s.tag === 'r-w4').zt;
  const underSoffit = (tau) => {
    let body = null;
    let found = 0;
    paint(SOLIDS, REL, camera(200), PLATEAU, tau, { solid(s) { body = s; }, shade() {}, lines() {}, face(pts) {
      if (body === wall && pts.filter((p) => Math.abs(p[2] - (pl(top, p[0], p[1]) - BUILDING.soffit[0])) < 1e-6).length >= 2) found++;
    } });
    return found;
  };
  assert.ok(wall.young.low);
  assert.equal(underSoffit(0.9), 1);
  assert.equal(underSoffit(Infinity), 0);
});

test('volumul: acoperișul nu apare înaintea peretelui de sub el, iar pereții din spate se văd până se închide', () => {
  const by = (tag) => SOLIDS.find((s) => s.tag === tag);
  for (const g of SOLIDS.filter((s) => s.tag.startsWith('g-'))) {
    const roof = by(g.tag.replace('g-', 'r-'));
    for (const p of g.poly) assert.ok(growAt(roof, [...p, 0]) >= growAt(g, [...p, pl(g.zt, ...p)]) - 0.01, `${roof.tag} înaintea ${g.tag}`);
  }
  for (const deg of [0, 90, 200]) {
    const cam = camera(deg);
    const run = (tau) => {
      const seen = { back: 0, done: [] };
      paint(SOLIDS, REL, cam, PLATEAU, tau, {
        solid() {}, shade() {}, lines() {},
        face(pts, cls, line, band) { // normala din vârfuri, spre cameră sau nu
          if (band) return;
          const [a, b, , d] = pts;
          const [u, w] = [b, d].map((q) => q.map((v, k) => v - a[k]));
          const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
          if (cls === 'fr1' && n[0] * cam.v[0] + n[1] * cam.v[1] + n[2] * cam.v[2] < 0) seen.back++;
        },
        done(i, inside) { seen.done.push(`${i}${inside ? 'i' : ''}`); },
      });
      return seen;
    };
    const glass = SOLIDS.flatMap((s, i) => (s.mat === 'glass' ? [i] : []));
    const start = run(-1); // punctele cad pe toți pereții înainte să existe vreo suprafață
    assert.equal(start.back, 0);
    for (const i of glass) assert.ok(start.done.includes(`${i}i`) && start.done.indexOf(`${i}i`) < start.done.indexOf(`${i}`), `${i}`);
    assert.ok(run(0.7).back >= 6, `${deg}°`);
    const end = run(Infinity);
    assert.ok(end.back === 0 && !end.done.some((d) => d.endsWith('i')), `${deg}°: clădirea întreagă nu desenează interiorul`);
  }
});

test('orice clasă trimisă la sink.face există în BUILDING_PAINT: naștere, repaus, dizolvare, mai multe unghiuri', () => {
  const phases = [Infinity, ...Array.from({ length: 24 }, (_, i) => i * 0.05)];
  for (let deg = 0; deg < 360; deg += 15) {
    for (const tau of phases) {
      paint(SOLIDS, REL, camera(deg), PLATEAU, tau, {
        solid() {},
        shade() {},
        lines() {},
        face(pts, cls, stroke) {
          assert.ok(cls in BUILDING_PAINT && stroke in BUILDING_PAINT, `${deg}°: ${cls} / ${stroke}`);
        },
      });
    }
  }
});

test('SVG-ul are aceleași linii ca pe canvas la 0° (montanții nu se pierd sub benzile de planșeu)', () => {
  const cam = camera(0);
  const faces = [];
  const lines = [];
  paint(SOLIDS, REL, cam, PLATEAU, undefined, {
    solid() {},
    shade() {},
    lines(list) { for (const [a, b] of list) lines.push({ q: [project(cam, a), project(cam, b)], after: faces.length }); },
    face(pts) { faces.push(pts.map((p) => project(cam, p))); },
  });
  const svg = new Set(paintList().flatMap((o) => o.strokes ?? []).map((l) => JSON.stringify(l.pts)));
  const hit = ([x, y], Q) => Q.reduce((h, [ax, ay], i) => {
    const [bx, by] = Q.at(i - 1);
    return (ay > y) !== (by > y) && x < ax + ((y - ay) / (by - ay)) * (bx - ax) ? !h : h;
  }, false);
  // vizibilă = măcar un punct din interiorul liniei neacoperit de fețele desenate după ea
  const visible = ({ q: [a, b], after }) => [0.1, 0.3, 0.5, 0.7, 0.9].some((t) => {
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    return !faces.slice(after).some((f) => hit(p, f));
  });
  const missing = lines.filter((l) => visible(l) && !svg.has(JSON.stringify(l.q)));
  assert.ok(lines.length > 50);
  assert.equal(missing.length, 0, `${missing.length} linii de pe canvas lipsesc din SVG`);
});

test('umbrele pe acoperișuri: se calculează doar perechile care desenează ceva, și nu se pierde niciuna', () => {
  const size = (Q) => Math.abs(Q.reduce((s, a, i) => { const b = Q[(i + 1) % Q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  const drawn = (h, poly) => {
    let I = poly;
    h.forEach((a, k) => { if (I.length > 2) I = clipPoly(I, leftOf(a, h[(k + 1) % h.length])); });
    return I.length > 2 && size(I) > 0.1;
  };
  const probe = shadowProbe();
  for (const solids of [building(), probe]) {
    for (const s of solids.filter((x) => x.recv)) {
      const low = Math.min(...s.poly.map((p) => pl(s.zt, ...p)));
      const expected = solids.filter((t) => t !== s && t.cast && Math.max(...t.poly.map((p) => pl(t.zt, ...p))) > low + 0.5
        && shadowOn([t], s.zt).some((h) => drawn(h, s.poly)));
      assert.deepEqual(shadowCasters(solids, s).map((t) => t.tag), expected.map((t) => t.tag), s.tag);
    }
  }
  assert.deepEqual(shadowCasters(probe, probe[0]).map((t) => t.tag), ['sus']);
  // fiecare apel de umbră pe un acoperiș atinge decupajul lui. Pe clădirea actuală nu există niciun apel pe
  // acoperișuri (doar cel de pe platou, primul), deci regula se verifică efectiv pe proba de două cutii.
  let onRoofs = 0;
  for (const solids of [SOLIDS, probe]) {
    const rel = solids === SOLIDS ? REL : relations(solids);
    for (const deg of [0, 90, 200]) {
      const calls = [];
      paint(solids, rel, camera(deg), PLATEAU, undefined, { solid() {}, shade(polys, clip) { calls.push({ polys, clip }); }, lines() {}, face() {} });
      for (const { polys, clip } of calls.slice(1)) assert.ok(polys.some((h) => drawn(h, clip)), `${deg}°: umbră care nu desenează nimic`);
      if (solids === probe) onRoofs += calls.length - 1;
    }
  }
  assert.ok(onRoofs > 0, 'proba are cel puțin un apel de umbră pe un acoperiș');
});

test('aripile se leagă: corpurile vecine din lanț au capetele pe aceleași puncte, la aceeași cotă', () => {
  const chain = ['w1', 'c2', 'w2', 'c3', 'w3', 'c4', 'w4', 'w5'];
  const byTag = Object.fromEntries(SOLIDS.map((s) => [s.tag, s]));
  const edges = (s) => s.poly.map((p, i) => [p, s.poly[(i + 1) % s.poly.length]]);
  /** Lungimea porțiunii comune a laturilor [a, b] și [c, d] (0 dacă nu sunt pe aceeași dreaptă). */
  const overlap = ([a, b], [c, d]) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const off = (p) => Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]);
    if (off(c) > 1e-6 || off(d) > 1e-6) return 0;
    const at = (p) => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1];
    return Math.max(0, Math.min(l, Math.max(at(c), at(d))) - Math.max(0, Math.min(at(c), at(d))));
  };
  for (let i = 1; i < chain.length; i++) {
    const [a, b] = [byTag[`r-${chain[i - 1]}`], byTag[`r-${chain[i]}`]];
    const shared = a.poly.filter((p) => b.poly.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6));
    assert.equal(shared.length, 2, `${a.tag} și ${b.tag}: latura comună`);
    for (const p of shared) assert.ok(Math.abs(pl(a.zt, ...p) - pl(b.zt, ...p)) < 1e-6, `${a.tag} și ${b.tag}: cota`);
    // sticla e retrasă sub streașină (colțurile sunt mai late decât aripile): latura scurtă e cuprinsă în cea lungă
    const [ga, gb] = [byTag[`g-${chain[i - 1]}`], byTag[`g-${chain[i]}`]];
    const covered = edges(ga).some((e) => edges(gb).some((f) => {
      const short = Math.min(...[e, f].map(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1])));
      return overlap(e, f) > short - 1e-6;
    }));
    assert.ok(covered, `${ga.tag} și ${gb.tag}: capetele nu se ating`);
  }
});

test('pe canvas, umbrele unui apel se umplu o singură dată (nu se cumulează), cu opacitatea lor', () => {
  const log = [];
  const g = new Proxy({}, {
    get: (t, prop) => (prop in t ? t[prop] : prop === 'createLinearGradient' ? () => ({ addColorStop() {} }) : (...args) => log.push([prop, args[0], t.globalAlpha, t.fillStyle])),
  });
  const tower = createTower((token) => token);
  const shades = (tau) => {
    log.length = 0;
    tower.draw(g, 0, 1, PLATEAU, tau);
    return log.filter(([op, , , fill]) => op === 'fill' && fill === 'fg').map(([, , a]) => a);
  };
  assert.deepEqual(shades(Infinity), [0.11]);
  assert.deepEqual(shades(0.3), [0.11]);
});

test('scenă mică: conturul are cel puțin 1 px de canvas și hașura acoperișului lipsește; altfel desenul e neschimbat', () => {
  const draw = (kp, small) => {
    const strokes = [];
    const state = {};
    const g = new Proxy(state, { get: (t, prop) => (prop in t ? t[prop] : () => { if (prop === 'stroke') strokes.push([t.strokeStyle, t.lineWidth]); }) });
    createTower((token) => token).draw(g, 0, kp, PLATEAU, undefined, small);
    return { outline: strokes.filter(([c]) => c === 'fg').map(([, w]) => w), hatch: strokes.filter(([c]) => c === 'accent').length };
  };
  const full = draw(0.3, false);
  assert.ok(full.outline.length > 20 && full.outline.every((w) => Math.abs(w - 0.27) < 1e-9));
  assert.ok(full.hatch > 0);
  const small = draw(0.3, true);
  assert.ok(small.outline.length > 20 && small.outline.every((w) => w === 1));
  assert.equal(small.hatch, 0);
  const css = readFileSync(new URL('../src/styles/macheta.css', import.meta.url), 'utf8');
  // pe SVG, aceleași două reguli, în blocul cu același prag (node:test nu are motor CSS: se citesc declarațiile)
  const head = `@container (max-width: ${SMALL_SCENE - 0.02}px) {`;
  assert.ok(css.includes(head), 'același prag în CSS');
  const block = css.slice(css.indexOf(head) + head.length).split(/\n\}/)[0];
  const rules = [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
    sel: sel.trim(),
    props: Object.fromEntries(body.split(';').map((d) => d.split(':').map((x) => x.trim())).filter((d) => d.length === 2)),
  }));
  const ruleFor = (part) => rules.find((r) => r.sel.includes(part))?.props ?? {};
  assert.equal(ruleFor('.bld path.ol')['vector-effect'], 'non-scaling-stroke', 'conturul nu se scalează cu scena');
  assert.equal(ruleFor('.bld path.ol')['stroke-width'], '0.6px');
  assert.equal(ruleFor('.bld .ac').display, 'none', 'hașura e ascunsă');
});

/** Căile pline ale clădirii dintr-un SVG (fără umbre și fără linii), ca poligoane cu culoarea / clasa lor. */
function polygons(svg) {
  const out = [];
  for (const [tag] of svg.matchAll(/<path\b[^>]*>/g)) {
    if (/fill="none"|fill-opacity=|<path id=/.test(tag)) continue;
    const value = /\sfill="([^" ]+)/.exec(tag)?.[1];
    const d = /\sd="([^"]+)"/.exec(tag)[1];
    for (const sub of d.match(/M[^M]+/g)) {
      const [head, tail] = sub.slice(1).replace(/z$/, '').split('l');
      const nums = (s) => s.match(/-?(?:\d+(?:\.\d+)?|\.\d+)/g).map(Number);
      const q = [nums(head)];
      const v = nums(tail);
      for (let i = 0; i < v.length; i += 2) q.push([q.at(-1)[0] + v[i], q.at(-1)[1] + v[i + 1]]);
      out.push({ q, value });
    }
  }
  return out;
}

test('posterul arată clădirea de pe canvas la 0°: în fiecare punct eșantionat, aceeași culoare de deasupra', () => {
  const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  const tokens = new Map([...css.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2].toUpperCase()]));
  const hex = (token) => tokens.get(token);
  const paintOf = (cls) => {
    const token = { gl0: 'fg', gl1: 'glass-1', gl2: 'glass-2', gl3: 'glass-3', gl4: 'glass-4', fr0: 'tint-5', fr1: 'tint-3', fr2: 'tint-1', fr3: 'surface', t0: 'tint-5', t1: 'tint-4', t2: 'tint-3', t3: 'tint-2', t4: 'tint-1', t5: 'surface' }[cls];
    return hex(token);
  };
  const cam = camera(0);
  const canvas = [];
  paint(SOLIDS, REL, cam, SHEETS.at(-1).map(([x, y]) => [x, y, 0]), undefined, {
    solid() {},
    shade() {},
    lines() {},
    face(pts, cls) { canvas.push({ q: pts.map((p) => project(cam, p)), value: paintOf(cls) }); },
  });
  const poster = polygons(readFileSync(new URL('../public/img/macheta.v3.svg', import.meta.url), 'utf8'));
  /** Fața de deasupra în punct; `undefined` = pe o latură (nedecis). */
  const top = (list, x, y) => {
    for (let i = list.length - 1; i >= 0; i--) {
      const at = where(x, y, list[i].q);
      if (at < 0) return undefined;
      if (at) return list[i];
    }
    return null;
  };
  let samples = 0;
  const wrong = [];
  for (let y = 201.3; y < 700; y += 2.9) {
    for (let x = 151.7; x < 850; x += 2.9) {
      const a = top(canvas, x, y);
      if (!a) continue;
      const b = top(poster, x, y);
      if (b === undefined) continue;
      samples++;
      // rotunjirea la 0,1 mută laturile cu cel mult 0,05: punctele din afara laturilor nu au voie să difere
      if (!b || b.value.toUpperCase() !== a.value) wrong.push([Math.round(x), Math.round(y)]);
    }
  }
  assert.ok(samples > 4000, `${samples} eșantioane`);
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} din ${samples} puncte diferă`);
});

test('fețele poartă normala și se calculează o singură dată; montanții sticlei sunt la ~8 unități', () => {
  for (const s of SOLIDS) {
    const faces = facesOf(s);
    assert.equal(facesOf(s), faces);
    for (const f of faces) assert.ok(Math.abs(Math.hypot(...f.n) - 1) < 1e-9);
  }
  const lines = SOLIDS.filter((s) => s.mat === 'glass').flatMap(facesOf).flatMap((f) => (f.roof ? [] : f.lines));
  assert.ok(lines.length > 50, `${lines.length} montanți`);
});

test('`buildingSvg()`: fără ID-uri, culori literale, stil sau script; același rezultat la fiecare apel', () => {
  const svg = buildingSvg();
  assert.equal(svg, buildingSvg());
  assert.doesNotMatch(svg, /\bid=|url\(|<script|style=|<image|#[0-9A-Fa-f]{3,8}\b/);
});
