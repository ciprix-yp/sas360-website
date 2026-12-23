// Clădirea „Bucla” și terenul ei: invariantele geometrice, pe tot turul camerei (0–359°, pas de 1°). Neieșirea din teren se
// măsoară PE ECRAN (colțurile ridicate trec peste linia platoului doar acolo), iar ordinea de desen se verifică
// independent, prin adâncime.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildingSvg, paintList } from '../src/lib/macheta-building.js';
import { BUILDING, BUILDING_LEVEL, EDGE, FL, LIFT, PHI_DEG, building, camera, pl, project } from '../src/lib/macheta-geometry.js';
import { BUILDING_PAINT, clipPoly, facesOf, hull, leftOf, order, paint, relations, shadowCasters, shadowOn } from '../src/lib/macheta-paint.js';
import { CYC, CYC0, DISS, DPRE, DSOLID, DSTEP, END, FS, NFL, PTS_END, SOLID, SOLID_D, T_B0 } from '../src/lib/macheta-timeline.js';
import { SMALL_SCENE, createTower } from '../src/scripts/macheta-tower.js';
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

/** O probă cu umbră pe acoperiș: un corp jos (treapta 0) și, spre lumină, unul înalt (treapta 10). Clădirea de azi n-are
    nicio pereche de acest fel (vezi testul perechilor), deci regula opacității se verifică pe proba asta. */
function shadowProbe() {
  const box = (tag, x0, x1, top, fl) => ({
    tag, fl, poly: [[x0, 0], [x1, 0], [x1, 100], [x0, 100]], zb: 0, zt: top, mat: 'frame', skip: [], lines: [], bands: [], recv: true, cast: true,
  });
  return [box('jos', 0, 100, 10, 0), box('sus', -40, -5, 100, 10)];
}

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
  for (const { levels, receiver: a } of roofs) for (const [v] of levels) assert.ok(v <= a, `umbra (${v}) peste suprafața care o primește (${a})`);
  // pe acoperiș: umbra ia minimul dintre opacitatea corpului care o aruncă și a suprafeței care o primește
  const probe = shadowProbe();
  for (const [low, high, expected] of [[1, 0.25, 0.25], [0.25, 1, 0.25], [1, 1, 1]]) {
    const onRoof = [];
    let a = 1;
    paint(probe, relations(probe), camera(0), SHEETS.at(-1).map(([x, y]) => [x, y, 0]), (fl) => (fl ? high : low), {
      alpha(v) { a = v; },
      shade(levels, clip) { if (clip[0][2] === 10) onRoof.push({ levels: levels.map(([v]) => v), a }); },
      lines() {},
      face() {},
    });
    assert.deepEqual(onRoof, [{ levels: [expected], a: low }]);
  }
});

const PLATEAU = SHEETS.at(-1).map(([x, y]) => [x, y, 0]);
const smooth = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));

test('orice clasă trimisă la sink.face există în BUILDING_PAINT: naștere, repaus, dizolvare, mai multe unghiuri', () => {
  const phases = [null];
  for (let bt = T_B0; bt <= PTS_END; bt += 100) phases.push((f) => smooth((bt - FS[f] - SOLID) / SOLID_D));
  for (let u = 0; u <= DISS; u += 100) phases.push((f) => 1 - smooth((u - DPRE - (NFL - 1 - f) * DSTEP) / DSOLID));
  for (let deg = 0; deg < 360; deg += 15) {
    for (const alpha of phases) {
      paint(SOLIDS, REL, camera(deg), PLATEAU, alpha, {
        alpha() {},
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
  paint(SOLIDS, REL, cam, PLATEAU, null, {
    alpha() {},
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
      paint(solids, rel, camera(deg), PLATEAU, null, { alpha() {}, shade(levels, clip) { calls.push({ levels, clip }); }, lines() {}, face() {} });
      for (const { levels, clip } of calls.slice(1)) assert.ok(levels.some(([, polys]) => polys.some((h) => drawn(h, clip))), `${deg}°: umbră care nu desenează nimic`);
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

test('scenă mică: conturul are cel puțin 1 px de canvas și hașura acoperișului lipsește; altfel desenul e neschimbat', () => {
  const draw = (kp, small) => {
    const strokes = [];
    const state = {};
    const g = new Proxy(state, { get: (t, prop) => (prop in t ? t[prop] : () => { if (prop === 'stroke') strokes.push([t.strokeStyle, t.lineWidth]); }) });
    createTower((token) => token).draw(g, 0, kp, PLATEAU, null, small);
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
