// Clădirea „Bucla” și terenul ei: invariantele geometrice, pe tot turul camerei (0–359°, pas de 1°). Neieșirea din teren se
// măsoară PE ECRAN (colțurile ridicate trec peste linia platoului doar acolo), iar ordinea de desen se verifică
// independent, prin adâncime.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildingSvg, paintList } from '../src/lib/macheta-building.js';
import { BUILDING, BUILDING_LEVEL, EDGE, FL, LIFT, PHI_DEG, building, camera, pl, project } from '../src/lib/macheta-geometry.js';
import { facesOf, hull, order, paint, relations } from '../src/lib/macheta-paint.js';
import { CYC, CYC0, END, NFL } from '../src/lib/macheta-timeline.js';
import { createTower } from '../src/scripts/macheta-tower.js';
import { SHEETS } from '../src/lib/macheta-terrain.js';

const SOLIDS = building();
const REL = relations(SOLIDS); // aruncă la corpuri întrepătrunse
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

/** Fețele desenate de `paint()` la unghiul `deg`, pe ecran, cu adâncimea (spre cameră) ca funcție afină de (X, Y). */
function drawn(deg) {
  const cam = camera(deg);
  const out = [];
  paint(SOLIDS, REL, cam, SHEETS.at(-1).map(([x, y]) => [x, y, 0]), null, {
    alpha() {},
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

test('nașterea: perechile apar pe aceeași treaptă, acoperișul la sticlă + 1, maximum 18 (NFL − 1)', () => {
  assert.equal(FL.w2, FL.w3);
  assert.equal(FL.c2, FL.c4);
  assert.equal(FL.w1, FL.w4);
  const byTag = Object.fromEntries(SOLIDS.map((s) => [s.tag, s.fl]));
  for (const k of Object.keys(FL)) {
    assert.equal(byTag[`g-${k}`], FL[k], `sticla ${k}`);
    assert.equal(byTag[`r-${k}`], Math.min(18, FL[k] + 1), `acoperișul ${k}`);
  }
  assert.ok(Math.max(...SOLIDS.map((s) => s.fl)) <= 18);
  assert.equal(NFL, 19);
});

test('cronologia rămâne: END 4800, CYC0 9670, CYC 8870', () => {
  assert.deepEqual([END, CYC0, CYC], [4800, 9670, 8870]);
});

test('`paintList()` (SVG-ul) conține doar fețe desenate și de canvas la 0°, în aceeași ordine și cu aceleași clase', () => {
  const canvas = [];
  const cam = camera(0);
  paint(building(), relations(building()), cam, SHEETS.at(-1).map(([x, y]) => [x, y, 0]), null, {
    alpha() {},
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

test('umbra unui corp are opacitatea suprafeței lui (dizolvare și naștere)', () => {
  const alpha = (fl) => (fl > 9 ? 0.25 : 1);
  const calls = [];
  let receiver = 1;
  paint(SOLIDS, REL, camera(0), SHEETS.at(-1).map(([x, y]) => [x, y, 0]), alpha, {
    alpha(v) { receiver = v; },
    shade(levels) { calls.push({ levels, receiver }); },
    lines() {},
    face() {},
  });
  const [ground, ...roofs] = calls;
  const casters = SOLIDS.filter((s) => alpha(s.fl) === 0.25).length;
  assert.ok(casters > 0 && casters < SOLIDS.length, 'proba are corpuri în ambele trepte');
  // de la cea mai tare la cea mai slabă, fiecare treaptă cu umbrele corpurilor ei
  assert.deepEqual(ground.levels.map(([v, polys]) => [v, polys.length]), [[1, SOLIDS.length - casters], [0.25, casters]]);
  assert.ok(roofs.length > 0);
  for (const { levels, receiver: a } of roofs) for (const [v] of levels) assert.ok(v <= a, `umbra (${v}) peste suprafața care o primește (${a})`);
});

test('pe canvas, o umbră slabă nu se cumulează peste una mai tare: zona deja umbrită se decupează', () => {
  const log = [];
  const state = {};
  const g = new Proxy(state, {
    get: (t, prop) => (prop in t ? t[prop] : (...args) => log.push([prop, args[0], t.globalAlpha, t.fillStyle])),
  });
  const tower = createTower((token) => token);
  const shades = () => log.filter(([op, , , fill]) => op === 'fill' && fill === 'fg').map(([, , a]) => a);
  const excluded = () => log.filter(([op, rule]) => op === 'clip' && rule === 'evenodd').length;
  const plateau = SHEETS.at(-1).map(([x, y]) => [x, y, 0]);
  tower.draw(g, 0, 1, plateau);
  assert.equal(excluded(), 0, 'o singură treaptă: fără decupaje în plus');
  log.length = 0;
  tower.draw(g, 0, 1, plateau, (fl) => (fl > 9 ? 0.25 : 1));
  assert.ok(excluded() > 0);
  assert.ok(shades().some((a) => Math.abs(a - 0.11 * 0.25) < 1e-9), 'treapta slabă se umple cu opacitatea ei');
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
  paint(SOLIDS, REL, cam, SHEETS.at(-1).map(([x, y]) => [x, y, 0]), null, {
    alpha() {},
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
