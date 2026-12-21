/* Turnul „Spirala” desenat live pe canvas, la orice unghi al camerei (ADR-0021, camera „dronă”). Aceeași scenă ca SVG-ul
   `.bld` și posterul (`towerScene()` din src/lib/macheta-building.js), dar cu TOATE fețele laterale, filtrate pe cadru după
   direcția camerei. Ordinea de desen e cea din SVG (pictor pe straturi: umbra pe platou, podiumul, umbra pe podium,
   capacele, sticla, cantul plăcilor, montanții, coroana), valabilă la orice azimut cât camera privește de sus (PHI = 56°):
   sticla fiecărui etaj e retrasă cu 10% față de placa de dedesubt, deci straturile nu se suprapun greșit. Lumina rămâne
   fixă în lume (soarele nu se rotește cu drona), deci clasa de culoare a fiecărei fețe se calculează o singură dată.
   Proiecția: rotirea planului cu `theta` în jurul axei turnului (TOWER.center), apoi aceeași axonometrie ca macheta; la
   theta = THETA_DEG coincide cu proiecția SVG-ului. Culorile vin doar din tokeni (clasele BUILDING_PAINT). */
import { BUILDING_PAINT, shadow, towerScene } from '../lib/macheta-building.js';
import {
  BUILDING_LEVEL, MODEL_RATIO, PHI_DEG, SHEET_BOX, SHEET_VIEWBOX, THETA_DEG, TOWER, plateOutline, podiumOutline,
} from '../lib/macheta-geometry.js';

const RAD = Math.PI / 180;
export const SP = Math.sin(PHI_DEG * RAD);
export const CP = Math.cos(PHI_DEG * RAD);
const CT0 = Math.cos(THETA_DEG * RAD);
const ST0 = Math.sin(THETA_DEG * RAD);
const SIZE = SHEET_BOX.size * 1000;
const CX = (SHEET_BOX.left + SHEET_BOX.size / 2) * 1000;
const CY = SHEET_BOX.top * 1000 * MODEL_RATIO + SIZE / 2;
export const UNIT = SIZE / SHEET_VIEWBOX.size;
export const SHIFT = -SHEET_VIEWBOX.min * UNIT - SIZE / 2;
export const C0 = TOWER.center;
/** Proiecția axei turnului (unități de poster): punctul fix al orbitei. */
export const OX = CX + CT0 * C0[0] - ST0 * C0[1];
export const OY = CY + CP * (ST0 * C0[0] + CT0 * C0[1]);

/** Camera la unghiul `deg` (față de THETA_DEG), cu `kp` px pe unitate de poster și ridicarea unui nivel `lift`. */
export function camera(deg, kp, lift) {
  const th = (THETA_DEG + deg) * RAD;
  const c = Math.cos(th);
  const s = Math.sin(th);
  return { deg, c, s, kp, lift, vx: s * SP, vy: c * SP, vz: CP };
}

/** Matricea canvas pentru coordonatele SVG ale unei foi (viewBox-ul foilor) la nivelul `lv`. */
export function sheetMatrix(cam, lv) {
  const { c, s, kp } = cam;
  const dx = SHIFT - C0[0];
  const dy = SHIFT - C0[1];
  return [
    kp * c * UNIT, kp * CP * s * UNIT, -kp * s * UNIT, kp * CP * c * UNIT,
    kp * (OX + c * dx - s * dy), kp * (OY - lv * cam.lift + CP * (s * dx + c * dy)),
  ];
}

/** Treapta construcției unei fețe a turnului (1–17 etajele), din cota centrului ei. */
function floorOf(pts) {
  let z = 0;
  for (const p of pts) z += p[2] / pts.length;
  return Math.max(1, Math.min(TOWER.floors, 1 + Math.floor((z - TOWER.podium.height - 0.5) / TOWER.floorHeight)));
}

/** Grosimea, opacitatea și clasa liniilor de detaliu (aceleași valori ca LINE_STYLE din SVG). */
const LINES = { ml: [0.55, 0.5], lv: [0.6, 0.7], pp: [0.7, 1] };

/**
 * Pregătește turnul pentru randare live. `colorOf(token)` întoarce culoarea CSS a tokenului `--color-<token>` (sau null:
 * atunci aruncă, iar apelantul trece în plasa statică).
 */
export function createTower(colorOf) {
  const paint = {};
  for (const [cls, [, token]] of Object.entries(BUILDING_PAINT)) {
    paint[cls] = colorOf(token);
    if (!paint[cls]) throw new Error(`token ${token}`);
  }
  const items = towerScene(null);
  // straturile se recunosc după `role` (podium, tops, top, glass, frame, mullions, crown), nu după poziție; umbrele n-au rol
  const layers = items.filter((itm) => !itm.shadow).map((itm) => {
    const fl = itm.role === 'podium' ? 0 : itm.role === 'crown' ? TOWER.floors + 1 : -1;
    const tag = (pts) => (fl >= 0 ? fl : floorOf(pts));
    return {
      role: itm.role,
      noStroke: !!itm.noStroke,
      faces: itm.faces.map((f) => ({ pts: f.pts, cls: f.cls, n: f.n, fl: tag(f.pts) })),
      lines: itm.lines.map((l) => ({ a: l.a, b: l.b, cls: l.cls, n: l.n, fl: tag([l.a, l.b]) })),
    };
  });
  const podiumLayer = layers.find((l) => l.role === 'podium');
  const upperLayers = layers.filter((l) => l.role !== 'podium');
  if (!podiumLayer) throw new Error('strat podium');
  // Umbrele, după câte etaje sunt deja construite (k = 0…17): cresc odată cu turnul
  const { podium, floors, floorHeight: fh } = TOWER;
  const base = podium.height;
  const pod = podiumOutline();
  const casters = Array.from({ length: floors }, (_, i) => [plateOutline(i), base + i * fh, base + (i + 1) * fh]);
  const shPlateau = [];
  const shPodium = [];
  for (let k = 0; k <= floors; k++) {
    shPlateau.push(shadow(casters.slice(0, k).concat([[pod, 0, base]]), 0, 'plateau').shadow);
    shPodium.push(shadow(casters.slice(0, k), base, pod).shadow);
  }
  const podTop = pod.map(([x, y]) => [x, y, base]);

  /** Desenează turnul cu camera `cam`; `alpha(fl)` (opțional) dă opacitatea treptei fl; `plateau` = Path2D al foii de sus. */
  function draw(g, cam, plateau, alpha) {
    const { c, s, kp, vx, vy, vz } = cam;
    const oy = OY - BUILDING_LEVEL * cam.lift;
    const px = (p) => kp * (OX + c * (p[0] - C0[0]) - s * (p[1] - C0[1]));
    const py = (p) => kp * (oy - p[2] * SP + CP * (s * (p[0] - C0[0]) + c * (p[1] - C0[1])));
    const poly = (pts) => {
      g.moveTo(px(pts[0]), py(pts[0]));
      for (let i = 1; i < pts.length; i++) g.lineTo(px(pts[i]), py(pts[i]));
      g.closePath();
    };
    const vis = (n) => n[0] * vx + n[1] * vy + n[2] * vz > 1e-6;
    const al = alpha || (() => 1);
    let built = 0;
    if (alpha) while (built < floors && al(built + 1) > 0) built++;
    else built = floors;
    const shA = al(0);
    g.lineJoin = 'round';
    g.strokeStyle = paint.ol;
    g.lineWidth = 0.9 * kp;
    const shadowOn = (polys, clip) => {
      if (shA <= 0) return;
      g.save();
      clip();
      g.globalAlpha = 0.11 * shA;
      g.fillStyle = paint.sh;
      g.beginPath();
      for (const p of polys) poly(p);
      g.fill();
      g.restore();
    };
    const facesOf = (layer) => {
      // fețele consecutive cu aceeași clasă, într-o singură cale (ca în SVG); treptele în tranziție se desenează separat
      let run = null;
      let soft = [];
      const flush = () => {
        if (!run) return;
        g.globalAlpha = 1;
        g.fillStyle = paint[run];
        g.fill();
        if (!layer.noStroke) g.stroke();
        for (const [f, a] of soft) {
          g.globalAlpha = a;
          g.fillStyle = paint[f.cls];
          g.beginPath();
          poly(f.pts);
          g.fill();
          if (!layer.noStroke) g.stroke();
        }
        run = null;
        soft = [];
      };
      for (const f of layer.faces) {
        if (!vis(f.n)) continue;
        const a = al(f.fl);
        if (a <= 0) continue;
        if (run !== f.cls) { flush(); run = f.cls; g.beginPath(); }
        if (a >= 1) poly(f.pts);
        else soft.push([f, a]);
      }
      flush();
      const byCls = {};
      for (const l of layer.lines) {
        if (!vis(l.n)) continue;
        const a = al(l.fl);
        if (a <= 0) continue;
        (byCls[l.cls] ||= []).push([l, a]);
      }
      for (const cls in byCls) {
        const [lw, op] = LINES[cls];
        g.strokeStyle = paint[cls];
        g.lineWidth = lw * kp;
        // ca în SVG: liniile unei clase sunt o singură cale (opacitatea nu se cumulează la încrucișări)
        g.globalAlpha = op;
        g.beginPath();
        for (const [l, a] of byCls[cls]) if (a >= 1) { g.moveTo(px(l.a), py(l.a)); g.lineTo(px(l.b), py(l.b)); }
        g.stroke();
        for (const [l, a] of byCls[cls]) {
          if (a >= 1) continue;
          g.globalAlpha = op * a;
          g.beginPath();
          g.moveTo(px(l.a), py(l.a));
          g.lineTo(px(l.b), py(l.b));
          g.stroke();
        }
        g.strokeStyle = paint.ol;
        g.lineWidth = 0.9 * kp;
      }
      g.globalAlpha = 1;
    };
    shadowOn(shPlateau[built], () => {
      g.setTransform(...sheetMatrix(cam, BUILDING_LEVEL));
      g.clip(plateau);
      g.setTransform(1, 0, 0, 1, 0, 0);
    });
    facesOf(podiumLayer);
    shadowOn(shPodium[built], () => {
      g.beginPath();
      poly(podTop);
      g.clip();
    });
    for (const layer of upperLayers) facesOf(layer);
  }
  return { draw };
}
