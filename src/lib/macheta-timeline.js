/* Cronologia scenei „Macheta” în buclă și camera de dronă (ADR-0021, care schimbă ADR-0020 și ADR-0014): SURSA UNICĂ a
   tuturor duratelor. O citesc motorul (src/scripts/macheta-nor.js) și testele (tests/macheta-timeline.test.mjs,
   tests/macheta-nor.test.mjs, tests/nor-build.mjs). Singurele valori care mai apar și în CSS (src/styles/macheta.css) sunt
   `END` (durata lui `macheta-hold`) și `SHEET_FILL` (întârzierile foilor pline); testele verifică potrivirea cu CSS-ul.
   Funcții pure, fără DOM, ca să se poată testa direct.

   Un ciclu = nașterea (nor → turn), starea finală (HOLD), dizolvarea (de sus în jos) și o pauză scurtă (BREATH).
   Ciclul 1 pornește cu scanarea terenului (ms de la `is-playing`, sincron cu animațiile CSS); ciclurile 2+ sar peste ea
   (terenul rămâne plin) și încep de la REB, deci renașterea e cu REB mai scurtă. */
import { TOWER, TOWER_TOP } from './macheta-geometry.js';

// Nașterea (ms „de naștere”). Turnul: NFL trepte (podium, etaje, coroană), pași STEP0 → STEP1; fiecare treaptă devine
// suprafață la FS + SOLID (în SOLID_D), iar punctele ei se sting la FS + GONE (în GONE_D).
export const T_SCAN0 = 60;
export const T_SCAN = 950;
export const T_B0 = 950;
export const STEP0 = 180;
export const STEP1 = 120;
export const T_BEAM1 = 3800;
/** Durata nașterii din ciclul 1 pe ceasul CSS = durata lui `macheta-hold` (poarta scoate apoi `nor-on`). ADR-0014: ≤ 4800. */
export const END = 4800;
export const SOLID = 420;
export const SOLID_D = 380;
export const GONE = 620;
export const GONE_D = 380;
export const FALL = 300;
export const FRESH = 120;
export const ECHO = 100;
export const SETTLE = 180;
export const DENS = 200;

export const NFL = TOWER.floors + 2;
/** Momentul în care începe fiecare treaptă (0 podium, 1…floors etajele, floors + 1 coroana). */
export const FS = [];
/** Cota de sus a fiecărei trepte (unități de plan). */
export const TOPZ = [TOWER.podium.height];
{
  let t = T_B0;
  for (let k = 0; k < NFL; k++) { FS.push(t); t += STEP0 - ((STEP0 - STEP1) * k) / (NFL - 2); }
  for (let k = 1; k <= TOWER.floors; k++) TOPZ.push(TOWER.podium.height + k * TOWER.floorHeight);
  TOPZ.push(TOWER_TOP);
}

// Bucla
export const REB = 800;
/** După acest moment (ms de naștere) nașterea nu mai are puncte. */
export const PTS_END = Math.round(FS[NFL - 1]) + GONE + GONE_D; // FS[NFL − 1] = 3650 (rotunjit: aritmetica în virgulă mobilă)
/** Starea finală: turnul se citește întreg, iar camera îl arată din unghiuri care se schimbă. */
export const HOLD = 3000;
/** Dizolvarea: treptele de sus în jos la câte DSTEP ms; fiecare: suprafața se stinge în DSOLID, punctele apar în DPRE + DIN, apoi urcă în DRISE. */
export const DSTEP = 65;
export const DSOLID = 250;
export const DPRE = 100;
export const DIN = 150;
export const DRISE = 500;
/** Pauza de la sfârșitul ciclului (platou gol, fără rază): bătaia care marchează granița. Raza apare abia de la `bt = REB` în ciclul următor. */
export const BREATH = 100;
export const DISS = DPRE + (NFL - 1) * DSTEP + DIN + DRISE;
/** Începutul dizolvării în ciclul 1 / în ciclurile următoare. */
export const DZ0 = PTS_END + HOLD;
export const DZ = PTS_END - REB + HOLD;
/** Durata ciclului 1 / a ciclurilor următoare (9670 / 8870 ms). */
export const CYC0 = DZ0 + DISS + BREATH;
export const CYC = DZ + DISS + BREATH;

/**
 * Foile (terenul) devin pline din CSS: întârzierea foii `k` = `start + k × (step − k × curve)` ms (macheta.css); punctele
 * terenului de pe foaia `k` se sting după `SHEET_FADE` ms.
 */
export const SHEET_FILL = { start: 650, step: 80, curve: 6 };
export const SHEET_FADE = 250;
export const sheetT = (lv) => SHEET_FILL.start + lv * (SHEET_FILL.step - lv * SHEET_FILL.curve);

/** Ciclul și momentul din ciclu pentru ceasul buclei `t` (ms): [0, t] în ciclul 1, apoi [n, t în ciclul n]. */
export function phase(t) {
  if (t < CYC0) return [0, t];
  const r = t - CYC0;
  const n = Math.floor(r / CYC);
  return [n + 1, r - n * CYC];
}

/**
 * Camera dronei, față de THETA_DEG: `drift` °/s, constant și în același sens (deci fără salt între cicluri), egal cu 0 la
 * `heroAt` (mijlocul primei stări finale = unghiul de hero); `orbit` = decalajul maxim adus de scroll (40°, întins pe
 * toată ieșirea hero-ului); `maxRate` = viteza unghiulară maximă a decalajului (°/s). Fără altă netezire: cu Lenis activ,
 * `scrollY` e deja netezit; cu derulare nativă (atingere), plafonul de viteză ține locul netezirii.
 */
export const CAMERA = { drift: 4, heroAt: 6150, orbit: 40, maxRate: 90 };

/** Decalajul de unghi (°) dat de scroll-ul `y`, cu `r` = scroll-ul la care hero-ul iese de sub meniu. Cu clamp 0…1. */
export function scrollOrbit(y, r) {
  return r > 0 ? CAMERA.orbit * Math.min(1, Math.max(0, y / r)) : 0;
}

/** Un pas: `orb` urmărește `target`, dar nu mai repede de `CAMERA.maxRate` °/s (dt plafonat la 100 ms). Fără depășire. */
export function slewOrbit(orb, target, dt) {
  const step = (CAMERA.maxRate * Math.min(dt, 100)) / 1000;
  return Math.abs(target - orb) <= step ? target : orb + Math.sign(target - orb) * step;
}

/** Derivă: unghiul (°, față de THETA_DEG) adus de timpul buclei `lt` (ms). */
export function driftDeg(lt) {
  return (CAMERA.drift * (lt - CAMERA.heroAt)) / 1000;
}

/** Unghiul camerei (°, față de THETA_DEG) = derivă + decalajul amortizat al scroll-ului. Continuu în `lt` (nu depinde de ciclu). */
export function cameraDeg(lt, orb) {
  return driftDeg(lt) + orb;
}
