/* Clădirea „Bucla” desenată live pe canvas, la orice unghi al camerei (ADR-0021, camera „dronă”). Lista de desen e a
   SVG-ului `.bld` și a posterului (`paint()` din src/lib/macheta-paint.js): aceeași ordine a corpurilor, aceleași umbre
   și clase; aici doar ținta de desen. Lumina rămâne fixă în lume (soarele nu se rotește cu drona), deci clasa de culoare
   a fiecărei fețe se calculează o singură dată. Culorile vin doar din tokeni (clasele BUILDING_PAINT). */
import { BAND, building, camera, growAt, project } from '../lib/macheta-geometry.js';
import { BUILDING_PAINT, paint, relations } from '../lib/macheta-paint.js';

/** Clasa liniei după token. */
const LINE = { line: 'ln', accent: 'ac', fg: 'ol' };
/** Lățimea scenei (px CSS) sub care desenul trece în varianta pentru scenă mică; același prag ca în macheta.css. */
export const SMALL_SCENE = 360;

/**
 * Pregătește clădirea pentru randare live. `colorOf(token)` întoarce culoarea CSS a tokenului `--color-<token>` (sau null:
 * atunci aruncă, iar apelantul trece în plasa statică).
 */
export function createTower(colorOf) {
  const color = {};
  for (const [cls, [, token]] of Object.entries(BUILDING_PAINT)) {
    color[cls] = colorOf(token);
    if (!color[cls]) throw new Error(`token ${token}`);
  }
  const solids = building();
  const rel = relations(solids);

  /** Desenează la `deg` (față de unghiul de hero), cu `kp` px pe unitate; `plateau` = conturul foii de sus [x, y, 0];
      `tau` = momentul creșterii (GROW), `done(index, inside)` = apelat după fiecare corp (și după fețele lui interioare), în ordinea de desen. `small` = scenă mică (sub SMALL_SCENE px CSS): conturul are cel
      puțin 1 px de canvas (altfel se rupe), iar hașura acoperișului (accent) se ascunde (altfel devine zgomot). */
  function draw(g, deg, kp, plateau, tau = Infinity, small = false, done = undefined) {
    const edge = (w) => (small ? Math.max(1, w * kp) : w * kp);
    const cam = camera(deg);
    let body = null; // corpul curent
    let ramp = null; // pe fața curentă: null = plină; altfel capetele frontului pe ecran [x1, y1, x0, y0]
    let seen = true;
    /** Frontul pe o față: T e liniar pe plan și proiecția e afină, deci opacitatea locală e exact un gradient liniar. */
    const front = (pts) => {
      const T = pts.map((p) => growAt(body, p));
      ramp = null;
      seen = Math.min(...T) < tau;
      if (!seen || Math.max(...T) <= tau - BAND) return;
      const [o, a, b] = pts.map((p) => project(cam, p).map((v) => v * kp));
      const [ax, ay, bx, by] = [a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1]];
      const d = ax * by - bx * ay;
      if (Math.abs(d) < 1e-3) { seen = false; return; } // văzută din cant: fără suprafață pe ecran
      const [ta, tb] = [T[1] - T[0], T[2] - T[0]];
      const gx = (ta * by - tb * ay) / d;
      const gy = (tb * ax - ta * bx) / d;
      const q = gx * gx + gy * gy;
      if (q < 1e-12) { seen = T[0] < tau - BAND / 2; return; } // același moment pe toată fața
      ramp = [tau - BAND - T[0], tau - T[0]].flatMap((t) => [o[0] + (t * gx) / q, o[1] + (t * gy) / q]);
    };
    const ink = (cls) => {
      if (!ramp) return color[cls];
      const grad = g.createLinearGradient(...ramp);
      grad.addColorStop(0, color[cls]);
      grad.addColorStop(1, `${color[cls].slice(0, 7)}00`);
      return grad;
    };
    const trace = (pts, close) => {
      pts.forEach((p, i) => {
        const q = project(cam, p);
        if (i) g.lineTo(q[0] * kp, q[1] * kp);
        else g.moveTo(q[0] * kp, q[1] * kp);
      });
      if (close) g.closePath();
    };
    g.lineJoin = 'round';
    paint(solids, rel, cam, plateau, tau, {
      done,
      solid(s) { body = s; },
      shade(polys, clip, holes = []) {
        if (!seen) return;
        g.save();
        g.beginPath();
        for (const p of [clip, ...holes]) trace(p, true);
        g.clip('evenodd');
        g.fillStyle = ink('sh');
        g.globalAlpha = 0.11;
        g.beginPath();
        for (const p of polys) trace(p, true);
        g.fill();
        g.restore();
      },
      face(pts, cls, stroke, band) {
        if (!band) front(pts); // benzile, liniile și umbrele moștenesc frontul feței: același plan
        if (!seen) return;
        g.globalAlpha = 1;
        g.fillStyle = ink(cls);
        g.strokeStyle = ink(stroke);
        g.lineWidth = edge(0.9);
        g.beginPath();
        trace(pts, true);
        g.fill();
        g.stroke();
      },
      lines(list) {
        if (!seen) return;
        // liniile de același fel într-o singură cale: opacitatea nu se cumulează la încrucișări
        const byStyle = new Map();
        for (const l of list) {
          const key = `${l[2]} ${l[3]} ${l[4]}`;
          if (!byStyle.has(key)) byStyle.set(key, []);
          byStyle.get(key).push(l);
        }
        for (const same of byStyle.values()) {
          const [, , token, w, op] = same[0];
          if (small && token === 'accent') continue;
          g.globalAlpha = op;
          g.strokeStyle = ink(LINE[token]);
          g.lineWidth = token === 'fg' ? edge(w) : w * kp;
          g.beginPath();
          for (const [p, q] of same) trace([p, q], false);
          g.stroke();
        }
      },
    });
    g.globalAlpha = 1;
  }
  return { draw, solids, rel };
}
