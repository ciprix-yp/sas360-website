/* Clădirea „Bucla” desenată live pe canvas, la orice unghi al camerei (ADR-0021, camera „dronă”). Lista de desen e a
   SVG-ului `.bld` și a posterului (`paint()` din src/lib/macheta-paint.js): aceeași ordine a corpurilor, aceleași umbre
   și clase; aici doar ținta de desen. Lumina rămâne fixă în lume (soarele nu se rotește cu drona), deci clasa de culoare
   a fiecărei fețe se calculează o singură dată. Culorile vin doar din tokeni (clasele BUILDING_PAINT). */
import { building, camera, project } from '../lib/macheta-geometry.js';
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
      `alpha(treaptă)` (opțional) dă opacitatea corpurilor. `small` = scenă mică (sub SMALL_SCENE px CSS): conturul are cel
      puțin 1 px de canvas (altfel se rupe), iar hașura acoperișului (accent) se ascunde (altfel devine zgomot). */
  function draw(g, deg, kp, plateau, alpha, small) {
    const edge = (w) => (small ? Math.max(1, w * kp) : w * kp);
    const cam = camera(deg);
    let a = 1;
    const trace = (pts, close) => {
      pts.forEach((p, i) => {
        const q = project(cam, p);
        if (i) g.lineTo(q[0] * kp, q[1] * kp);
        else g.moveTo(q[0] * kp, q[1] * kp);
      });
      if (close) g.closePath();
    };
    g.lineJoin = 'round';
    paint(solids, rel, cam, plateau, alpha, {
      alpha(v) { a = v; },
      shade(levels, clip) {
        g.save();
        g.beginPath();
        trace(clip, true);
        g.clip();
        g.fillStyle = color.sh;
        levels.forEach(([v, polys], i) => {
          g.globalAlpha = 0.11 * v;
          g.beginPath();
          for (const p of polys) trace(p, true);
          g.fill();
          if (i === levels.length - 1) return;
          // scoate din decupaj ce s-a umbrit deja, poligon cu poligon (reuniunea), ca treptele să nu se cumuleze
          for (const p of polys) {
            g.beginPath();
            g.rect(-1e5, -1e5, 2e5, 2e5);
            trace(p, true);
            g.clip('evenodd');
          }
        });
        g.restore();
      },
      face(pts, cls, stroke) {
        g.globalAlpha = a;
        g.fillStyle = color[cls];
        g.strokeStyle = color[stroke];
        g.lineWidth = edge(0.9);
        g.beginPath();
        trace(pts, true);
        g.fill();
        g.stroke();
      },
      lines(list) {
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
          g.globalAlpha = op * a;
          g.strokeStyle = color[LINE[token]];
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
