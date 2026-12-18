// Proiecția izometrică a ilustrațiilor tehnice de pe /tehnologii/ (georadar, robot): aceeași axonometrie ca macheta de
// pe Acasă (fără perspectivă; axele X și Y coboară la 30° de orizontală, Z urcă vertical). Pure, ca să se testeze fără Astro.
// Coordonatele lumii sunt în unități de desen; ecranul e viewBox-ul ilustrației (`ILLUSTRATION_VIEWBOX`, raport 4:3).

/** Un punct 3D: X spre dreapta-jos, Y spre stânga-jos, Z în sus. */
export type P3 = readonly [x: number, y: number, z: number];
/** Un punct pe ecran, în unitățile viewBox-ului. */
export type P2 = readonly [x: number, y: number];

/** Raportul 4:3 al fotografiilor: ilustrația ocupă aceeași cutie, deci nu produce salt de pagină. */
export const ILLUSTRATION_VIEWBOX = { width: 480, height: 360 } as const;

const COS30 = Math.cos(Math.PI / 6);
const round = (n: number): number => Math.round(n * 10) / 10;

/** Proiectează un punct al lumii pe ecran, cu originea lumii în `origin` (puncte de ecran) și scara `scale` a desenului. */
export function project(p: P3, origin: P2, scale = 1): P2 {
  const [x, y, z] = p;
  return [round(origin[0] + (x - y) * COS30 * scale), round(origin[1] + ((x + y) * 0.5 - z) * scale)];
}

/** Atributul `points` al unui poligon sau al unei linii frânte. */
export function pointsAttr(points: readonly P2[]): string {
  return points.map(([x, y]) => `${x},${y}`).join(' ');
}

/** Calea (`d`) unei linii frânte, deschisă sau închisă. */
export function polyPath(points: readonly P2[], closed = false): string {
  return points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join('') + (closed ? 'Z' : '');
}

/** Un cerc din planul `plane` al lumii (perpendicular pe axa respectivă), eșantionat în `steps` segmente, ca poligon pe ecran. */
export function circle3(center: P3, radius: number, plane: 'x' | 'y' | 'z', origin: P2, steps = 28, scale = 1): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < steps; i += 1) {
    const a = (2 * Math.PI * i) / steps;
    const u = radius * Math.cos(a);
    const v = radius * Math.sin(a);
    const [cx, cy, cz] = center;
    const onPlane: Record<typeof plane, P3> = { y: [cx + u, cy, cz + v], x: [cx, cy + u, cz + v], z: [cx + u, cy + v, cz] };
    out.push(project(onPlane[plane], origin, scale));
  }
  return out;
}

/** O membră de grosime `width`: dreptunghiul din jurul segmentului de ecran dintre două puncte (pentru picioarele robotului). */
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

/** Parametrii hiperbolei de reflexie: vârful în `xc` la adâncimea `depth`, deschiderea (`spread`) și abruptul (`steepness`). */
export interface HyperbolaSpec {
  readonly xc: number;
  readonly depth: number;
  readonly spread: number;
  readonly steepness: number;
}

/**
 * Hiperbola de reflexie a unui obiect îngropat, pe fața verticală `Y = faceY`, pentru X în `range`: ramurile se
 * deschid în jos și se opresc la `floor`. Returnează punctele de pe ecran.
 */
export function hyperbola(spec: HyperbolaSpec, faceY: number, range: readonly [number, number], floor: number, origin: P2, scale = 1): P2[] {
  const out: P2[] = [];
  for (let x = range[0]; x <= range[1]; x += 2) {
    const z = -(spec.depth + (Math.sqrt(1 + ((x - spec.xc) / spec.spread) ** 2) - 1) * spec.steepness);
    if (z >= floor) out.push(project([x, faceY, z], origin, scale));
  }
  return out;
}
