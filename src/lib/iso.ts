// Proiecția izometrică a ilustrațiilor tehnice de pe /tehnologii/ (georadar, robot): aceeași axonometrie ca macheta de
// pe Acasă (fără perspectivă; axele X și Y coboară la 30° de orizontală, Z urcă vertical). Pure, ca să se testeze fără Astro.
// Coordonatele lumii sunt în unități de desen; ecranul e viewBox-ul ilustrației (`ILLUSTRATION_VIEWBOX`, raport 4:3).
// Un obiect se poate roti pe masă (`rotateZ`) înainte de proiecție; proiecția rămâne aceeași.

/** Un punct 3D: X spre dreapta-jos, Y spre stânga-jos, Z în sus. */
export type P3 = readonly [x: number, y: number, z: number];
/** Un punct pe ecran, în unitățile viewBox-ului. */
export type P2 = readonly [x: number, y: number];

/** Raportul 4:3 al fotografiilor: ilustrația ocupă aceeași cutie, deci nu produce salt de pagină. */
export const ILLUSTRATION_VIEWBOX = { width: 480, height: 360 } as const;

const COS30 = Math.cos(Math.PI / 6);
const round = (n: number): number => Math.round(n * 10) / 10;

/**
 * Raza pe ecran a unei sfere de rază 1 (la scara 1). Desenul izometric e proiecția ortogonală pe direcția (1, 1, 1),
 * mărită uniform cu √1,5; conturul unei sfere e deci un cerc de rază r·√1,5.
 */
export const SPHERE_SCREEN_RADIUS = Math.sqrt(1.5);

/** Proiectează un punct al lumii pe ecran, cu originea lumii în `origin` (puncte de ecran) și scara `scale` a desenului. */
export function project(p: P3, origin: P2, scale = 1): P2 {
  const [x, y, z] = p;
  return [round(origin[0] + (x - y) * COS30 * scale), round(origin[1] + ((x + y) * 0.5 - z) * scale)];
}

/** Rotește un punct în jurul axei Z (prin originea lumii) cu `deg` grade; un unghi negativ întoarce +X spre dreapta ecranului. */
export function rotateZ(p: P3, deg: number): P3 {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
}

/** Atributul `points` al unui poligon sau al unei linii frânte. */
export function pointsAttr(points: readonly P2[]): string {
  return points.map(([x, y]) => `${x},${y}`).join(' ');
}

/** Calea (`d`) unei linii frânte, deschisă sau închisă. */
export function polyPath(points: readonly P2[], closed = false): string {
  return points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join('') + (closed ? 'Z' : '');
}

/** Un cerc al lumii, în planul perpendicular pe axa `plane`, eșantionat în `steps` puncte (încă neproiectate). */
export function ring3(center: P3, radius: number, plane: 'x' | 'y' | 'z', steps = 28): P3[] {
  const out: P3[] = [];
  const [cx, cy, cz] = center;
  for (let i = 0; i < steps; i += 1) {
    const a = (2 * Math.PI * i) / steps;
    const u = radius * Math.cos(a);
    const v = radius * Math.sin(a);
    const onPlane: Record<typeof plane, P3> = { y: [cx + u, cy, cz + v], x: [cx, cy + u, cz + v], z: [cx + u, cy + v, cz] };
    out.push(onPlane[plane]);
  }
  return out;
}

/** Un cerc din planul `plane` al lumii (perpendicular pe axa respectivă), eșantionat în `steps` segmente, ca poligon pe ecran. */
export function circle3(center: P3, radius: number, plane: 'x' | 'y' | 'z', origin: P2, steps = 28, scale = 1): P2[] {
  return ring3(center, radius, plane, steps).map((p) => project(p, origin, scale));
}

/** O membră de grosime `width`: dreptunghiul din jurul segmentului de ecran dintre două puncte. */
export function limb(a: P2, b: P2, width: number): P2[] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (width / 2);
  const ny = (dx / len) * (width / 2);
  return [
    [round(a[0] + nx), round(a[1] + ny)],
    [round(b[0] + nx), round(b[1] + ny)],
    [round(b[0] - nx), round(b[1] - ny)],
    [round(a[0] - nx), round(a[1] - ny)],
  ];
}

/**
 * Înfășurătoarea convexă a unor puncte de ecran (lanțul monoton al lui Andrew), fără puncte coliniare. Conturul unui
 * corp convex e înfășurătoarea proiecțiilor fețelor lui: o roată = cele două cercuri ale anvelopei, o coapsă = cercul
 * de la șold și cel de la genunchi.
 */
export function hull(points: readonly P2[]): P2[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: P2, a: P2, b: P2): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: P2[]): P2[] => {
    const out: P2[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out.at(-2) as P2, out.at(-1) as P2, p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(pts), ...half([...pts].reverse())];
}

/**
 * Scara și originea care pun desenul (punctele lui proiectate la scara 1, cu originea în 0,0) în centrul cutiei,
 * cât mai mare, cu cel puțin `margin` pe fiecare latură: marginile opuse sunt egale.
 */
export function fitView(points: readonly P2[], box: { readonly width: number; readonly height: number }, margin: number): { scale: number; origin: P2 } {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((box.width - 2 * margin) / (x1 - x0 || 1), (box.height - 2 * margin) / (y1 - y0 || 1));
  return { scale, origin: [round(box.width / 2 - scale * ((x0 + x1) / 2)), round(box.height / 2 - scale * ((y0 + y1) / 2))] };
}

/** O față plană a unui corp, cu normala spre exterior (în coordonatele în care e dată). */
export interface Face {
  readonly pts: P3[];
  readonly normal: P3;
}

const dot3 = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit3 = (v: P3): P3 => {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
};

/** Normala unui poligon (metoda lui Newell: merge și pentru patrulatere ușor strâmbe). */
function newell(pts: readonly P3[]): P3 {
  let [nx, ny, nz] = [0, 0, 0];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  });
  return [nx, ny, nz];
}

/**
 * Fețele unui corp convex „țesut” între secțiuni: patrulaterele dintre două secțiuni vecine (cu același număr de
 * vârfuri, în aceeași ordine) și cele două capete. Normalele sunt întoarse spre exterior, după centrul corpului;
 * fețele degenerate (arie zero) lipsesc. La un corp convex, fețele vizibile nu se acoperă între ele.
 */
export function loft(stations: readonly (readonly P3[])[]): Face[] {
  const mean = (pts: readonly P3[]): P3 => [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length) as [number, number, number];
  const center = mean(stations.flat());
  const faces: Face[] = [];
  const add = (pts: P3[]): void => {
    const n = newell(pts);
    if (Math.hypot(n[0], n[1], n[2]) < 1e-9) return;
    const mid = mean(pts);
    const out = dot3(n, [mid[0] - center[0], mid[1] - center[1], mid[2] - center[2]]) >= 0;
    faces.push({ pts, normal: out ? n : [-n[0], -n[1], -n[2]] });
  };
  for (let s = 0; s + 1 < stations.length; s += 1) {
    const [a, b] = [stations[s], stations[s + 1]];
    a.forEach((p, i) => add([p, a[(i + 1) % a.length], b[(i + 1) % b.length], b[i]]));
  }
  add([...stations[0]]);
  add([...(stations.at(-1) ?? [])]);
  return faces;
}

/** Direcția spre privitor (proiecția se face de-a lungul ei): o față cu normala spre ea se vede. */
export const VIEW_DIR: P3 = [1, 1, 1];
/** Lumina comună a ilustrațiilor: aproape de sus, ușor din stânga-față; fața de sus iese cea mai deschisă. */
export const LIGHT_DIR: P3 = unit3([0.05, 0.25, 1]);

/** Dacă o față cu normala `normal` (în coordonatele lumii, după rotire) e întoarsă spre privitor. */
export function facing(normal: P3): boolean {
  return dot3(normal, VIEW_DIR) > 1e-9;
}

/**
 * Umplutura unei fețe după orientarea ei (normala în coordonatele lumii, după rotire): sus `f1`, teșiturile `f2`,
 * flancul spre privitor `f3`, fața din dreapta `f4`, ce e întors de la lumină `f5`. `darker` o închide cu trepte
 * (pentru un material mai închis, ex. tava radarului), până la `f5`.
 */
export function shade(normal: P3, darker = 0): 'f1' | 'f2' | 'f3' | 'f4' | 'f5' {
  const b = dot3(unit3(normal), LIGHT_DIR);
  const step = [0.93, 0.6, 0.2, -0.1].findIndex((t) => b >= t);
  const i = Math.min(5, (step === -1 ? 5 : step + 1) + darker);
  return `f${i}` as 'f1' | 'f2' | 'f3' | 'f4' | 'f5';
}

/** Parametrii hiperbolei de reflexie: vârful în `xc` la adâncimea `depth`, deschiderea (`spread`) și abruptul (`steepness`). */
export interface HyperbolaSpec {
  readonly xc: number;
  readonly depth: number;
  readonly spread: number;
  readonly steepness: number;
}

/**
 * Hiperbola de reflexie a unui obiect îngropat, ca perechi (u, z) în planul unei fețe verticale: în formă de ∩,
 * simetrică față de `xc`, cu vârful la z = −depth. Ramurile coboară până la `floor` (z, negativ) sau până la marginea
 * [`umin`, `umax`] cea mai apropiată, la fel de lungi de o parte și de alta, deci nu ies din față.
 */
export function hyperbola(spec: HyperbolaSpec, umin: number, umax: number, floor: number, steps = 24): Array<[number, number]> {
  const { xc, depth, spread, steepness } = spec;
  if (-floor < depth || xc < umin || xc > umax) return [];
  const fall = (-floor - depth) / steepness;
  const reach = Math.max(0, Math.min(spread * Math.sqrt((1 + fall) ** 2 - 1), xc - umin, umax - xc));
  const tMax = Math.asinh(reach / spread);
  const out: Array<[number, number]> = [];
  for (let i = -steps; i <= steps; i += 1) {
    const t = (tMax * i) / steps;
    out.push([xc + spread * Math.sinh(t), -(depth + (Math.cosh(t) - 1) * steepness)]);
  }
  return out;
}
