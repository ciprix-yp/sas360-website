// Clădirea „Bucla” din scena „Macheta” ca SVG, la unghiul de hero: UNICA sursă pentru stratul `.bld` din
// MachetaScene.astro și pentru posterul static (scripts/macheta-poster.mjs). Modul doar pentru build (nu intră în
// bundle-ul norului). Lista de desen e cea a canvasului (`paint()` din src/lib/macheta-paint.js); aici doar codarea
// compactă: coordonate relative la 0,1, fețele complet acoperite omise, umbrele reunite într-o singură cale.
//
// Fără culori literale: fiecare cale poartă clase (BUILDING_PAINT). Pagina le leagă de tokeni în src/styles/macheta.css;
// posterul (un <img> nu citește variabilele CSS ale paginii) le înlocuiește cu valorile fixe ale acelorași tokeni.
import { building, camera, project } from './macheta-geometry.js';
import { clipPoly, leftOf, paint, relations } from './macheta-paint.js';
import { SHEETS } from './macheta-terrain.js';

const LINE_CLASS = { line: 'ln', accent: 'ac', fg: 'ol' };
/** Pasul eșantionării pentru „complet acoperit” (unități de machetă). */
const SAMPLE = 0.4;

const inside = ([x, y], Q) => {
  let hit = false;
  for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) {
    const [ax, ay] = Q[i];
    const [bx, by] = Q[j];
    if ((ay > y) !== (by > y) && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) hit = !hit;
  }
  return hit;
};

/** Poligonul `Q` (pe ecran) e acoperit complet de poligoanele `over`, desenate după el. */
function covered(Q, over) {
  const xs = Q.map((p) => p[0]);
  const ys = Q.map((p) => p[1]);
  for (let y = Math.min(...ys) + SAMPLE / 2; y < Math.max(...ys); y += SAMPLE) {
    for (let x = Math.min(...xs) + SAMPLE / 2; x < Math.max(...xs); x += SAMPLE) {
      if (inside([x, y], Q) && !over.some((o) => inside([x, y], o))) return false;
    }
  }
  return true;
}

const area = (Q) => Q.reduce((s, a, i) => { const b = Q[(i + 1) % Q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

/** Numerele unei căi, în zecimi: fără zerouri de umplutură și fără separator unde sintaxa SVG nu-l cere. */
function joinNumbers(tenths) {
  let out = '';
  let dotted = false;
  for (const v of tenths) {
    const s = String(v / 10).replace(/^(-?)0\./, '$1.');
    out += out && !s.startsWith('-') && !(s.startsWith('.') && dotted) && !/[a-z]$/.test(out) ? ` ${s}` : s;
    dotted = s.includes('.');
  }
  return out;
}
/** `M` absolut, apoi perechi relative; rotunjirea se face pe punctele absolute, deci fără derivă. */
function path(Q, closed) {
  const q = Q.map((p) => p.map((v) => Math.round(v * 10)));
  const deltas = q.slice(1).flatMap((p, i) => [p[0] - q[i][0], p[1] - q[i][1]]);
  return `M${joinNumbers(q[0])}l${joinNumbers(deltas)}${closed ? 'z' : ''}`;
}

/** Fețele desenate, umbrele și liniile la camera de hero, pe ecran, în ordinea de desen. */
export function paintList(solids = building(), deg = 0) {
  const cam = camera(deg);
  const P = (pts) => pts.map((p) => project(cam, p));
  const ops = [];
  let face = null;
  paint(solids, relations(solids), cam, SHEETS.at(-1).map((p) => [p[0], p[1], 0]), null, {
    alpha() {},
    shade(levels, clip) {
      const polys = levels.flatMap(([, p]) => p); // la hero toate corpurile au opacitatea 1: o singură treaptă
      // decupajul geometric: intersecția cu fiecare umbră (convexă), orientate la fel ca umplerea să nu se cumuleze
      const out = [];
      for (const h of polys) {
        let I = clip;
        h.forEach((a, i) => { if (I.length > 2) I = clipPoly(I, leftOf(a, h[(i + 1) % h.length])); });
        if (I.length < 3) continue;
        const z = (x, y) => { // cota planului decupajului în (x, y), din trei vârfuri
          const [o, a, b] = clip;
          const d = (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
          if (!o[2] && !a[2] && !b[2]) return 0;
          const bx = ((a[2] - o[2]) * (b[1] - o[1]) - (b[2] - o[2]) * (a[1] - o[1])) / d;
          const by = ((b[2] - o[2]) * (a[0] - o[0]) - (a[2] - o[2]) * (b[0] - o[0])) / d;
          return o[2] + bx * (x - o[0]) + by * (y - o[1]);
        };
        const s = P(I.map((p) => [p[0], p[1], z(p[0], p[1])]));
        if (Math.abs(area(s)) < 1) continue;
        out.push(area(s) < 0 ? [...s].reverse() : s);
      }
      if (out.length) ops.push({ shade: out, on: face });
    },
    face(pts, cls, stroke) {
      face = { pts: P(pts), cls, stroke };
      ops.push(face);
      return face;
    },
    // ca pe canvas: liniile se desenează acum (peste benzi), dar sunt ale feței `owner`
    lines(list, owner) {
      ops.push({ strokes: list.map(([a, b, color, w, op]) => ({ pts: P([a, b]), color, w, op })), on: owner });
    },
  });
  // fețele complet acoperite (cu liniile și umbrele lor) nu se scriu; la fel umbrele fără nicio porțiune vizibilă
  const faces = ops.filter((o) => o.pts);
  const later = (i) => faces.slice(i + 1).map((f) => f.pts);
  const hidden = new Set(faces.filter((f, i) => covered(f.pts, later(i))));
  return ops.filter((o, at) => {
    if (o.pts) return !hidden.has(o);
    // liniile rămân dacă fața lor se mai vede după ce s-au desenat (benzile de dinaintea lor nu le acoperă)
    if (o.strokes) return !hidden.has(o.on) || !covered(o.on.pts, ops.slice(at + 1).filter((x) => x.pts).map((x) => x.pts));
    if (!o.on) return true; // umbra de pe platou
    const i = faces.indexOf(o.on);
    o.shade = o.shade.filter((s) => !covered(s, later(i)));
    return !hidden.has(o.on) && o.shade.length > 0;
  });
}

/**
 * Conținutul SVG al clădirii (fără elementul <svg>), în viewBox-ul machetei `0 0 1000 900`.
 */
export function buildingSvg() {
  const body = [];
  let run = null; // fețe consecutive cu aceleași clase, care nu se suprapun, într-o singură cale
  const flush = () => {
    if (run) body.push(`<path class="${run.cls}" d="${run.d}"/>`);
    run = null;
  };
  const boxOf = (Q) => [Math.min(...Q.map((p) => p[0])), Math.max(...Q.map((p) => p[0])), Math.min(...Q.map((p) => p[1])), Math.max(...Q.map((p) => p[1]))];
  const apart = (a, b) => a[1] + 1 < b[0] || b[1] + 1 < a[0] || a[3] + 1 < b[2] || b[3] + 1 < a[2];
  const strokes = (list) => {
    const styles = new Map();
    for (const l of list) {
      const key = `${l.color} ${l.w} ${l.op}`;
      if (!styles.has(key)) styles.set(key, { ...l, d: '' });
      styles.get(key).d += path(l.pts, false);
    }
    for (const { color, w, op, d } of styles.values()) {
      const width = w === 0.9 ? '' : ` stroke-width="${String(w).replace(/^0/, '')}"`;
      const opacity = op === 1 ? '' : ` stroke-opacity="${String(op).replace(/^0/, '')}"`;
      body.push(`<path fill="none" class="${LINE_CLASS[color]}"${width}${opacity} d="${d}"/>`);
    }
  };
  for (const o of paintList()) {
    if (o.shade) {
      flush();
      body.push(`<path class="sh" fill-opacity=".11" stroke="none" d="${o.shade.map((s) => path(s, true)).join('')}"/>`);
      continue;
    }
    if (o.strokes) {
      flush();
      strokes(o.strokes);
      continue;
    }
    const cls = o.stroke === 'ol' ? o.cls : `${o.cls} ${o.stroke}`;
    const box = boxOf(o.pts);
    if (run && run.cls === cls && run.boxes.every((b) => apart(b, box))) {
      run.d += path(o.pts, true);
      run.boxes.push(box);
    } else {
      flush();
      run = { cls, d: path(o.pts, true), boxes: [box] };
    }
  }
  flush();
  return `<g class="ol" stroke-width=".9" stroke-linejoin="round">${body.join('')}</g>`;
}
