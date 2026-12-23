/* Cronologia scenei „Macheta” în buclă și camera de dronă (ADR-0021, care schimbă ADR-0020 și ADR-0014): SURSA UNICĂ a
   tuturor duratelor. O citesc motorul (src/scripts/macheta-nor.js) și testele (tests/macheta-timeline.test.mjs,
   tests/macheta-nor.test.mjs, tests/nor-build.mjs). Singurele valori care mai apar și în CSS (src/styles/macheta.css) sunt
   `END` (durata lui `macheta-hold`) și `SHEET_FILL` (întârzierile foilor pline); testele verifică potrivirea cu CSS-ul.
   Funcții pure, fără DOM, ca să se poată testa direct.

   Un ciclu = nașterea (nor → clădire), starea finală (HOLD), dizolvarea (frontul nașterii, întors) și o pauză scurtă (BREATH).
   Ciclul 1 pornește cu scanarea terenului (ms de la `is-playing`, sincron cu animațiile CSS); ciclurile 2+ sar peste ea
   (terenul rămâne plin) și încep de la REB, deci renașterea e cu REB mai scurtă. */

import { BAND } from './macheta-geometry.js';

// Nașterea (ms „de naștere”). Clădirea crește după un câmp continuu T în [0, 1] (GROW în macheta-geometry.js): suprafața
// dintr-un loc trece de la 0 la 1 cât timp `tau` parcurge [T, T + BAND]; punctele locului au aterizat deja.

export const T_SCAN0 = 60;
export const T_SCAN = 950;
/** Raza scanerului a parcurs toată clădirea și s-a stins (în BEAM_D): trepiedul și raza stau în curte și se sting pe măsură
    ce pereții cresc în fața lor. */
export const T_BEAM1 = 2400;
export const BEAM_D = 400;
/** Durata nașterii din ciclul 1 pe ceasul CSS = durata lui `macheta-hold` (poarta scoate apoi `nor-on`). ADR-0014: ≤ 4800. */
export const END = 4800;
/** Creșterea: prima suprafață la GROW0, ultimul loc e plin la GROW1. */
export const GROW0 = 1400;
export const GROW1 = 4350;
/** Un punct aterizează cu cel mult LEAD ms înaintea suprafeței din locul lui și se stinge în GONE_D după ce ea e plină. */
export const LEAD = 260;
export const EARLY = 0.03; // … dar cel puțin cu atât (unități de `tau`)
export const GONE_D = 300;
export const FALL = 300;
export const FRESH = 120;
export const ECHO = 100;
export const SETTLE = 180;

/** Ritmul creșterii: `tau` / (1 + BAND) la noduri egal depărtate în timp, calibrat ca suprafața să crească uniform (media pe
    tot turul camerei); se recalculează dacă se schimbă GROW, BAND sau înălțimile. Între noduri: liniar. */
export const PACE = [0, 0.065, 0.098, 0.122, 0.145, 0.172, 0.203, 0.237, 0.273, 0.312, 0.354, 0.411, 0.479, 0.529, 0.568, 0.598, 0.625, 0.65, 0.673, 0.695, 0.717, 0.738, 0.76, 0.782, 0.806, 0.832, 0.861, 0.9, 1];
const PN = PACE.length - 1;
const pace = (q) => {
  const k = Math.max(0, Math.min(PN - 1, Math.floor(q * PN)));
  return (1 + BAND) * (PACE[k] + (PACE[k + 1] - PACE[k]) * (q * PN - k));
};
const unpace = (tau) => {
  const r = tau / (1 + BAND);
  let k = 0;
  while (k < PN - 1 && PACE[k + 1] < r) k++;
  return (k + (r - PACE[k]) / (PACE[k + 1] - PACE[k])) / PN;
};
/** Momentul creșterii la timpul de naștere `bt`, și inversul: când ajunge `tau` la o valoare. */
export const tauAt = (bt) => pace((bt - GROW0) / (GROW1 - GROW0));
export const growTime = (tau) => GROW0 + unpace(tau) * (GROW1 - GROW0);

// Bucla
export const REB = 800;
/** După acest moment (ms de naștere) nașterea nu mai are puncte. */
export const PTS_END = GROW1 + GONE_D;
/** Starea finală: clădirea se citește întreagă, iar camera îl arată din unghiuri care se schimbă. */
export const HOLD = 3000;
/** Dizolvarea = același câmp, parcurs invers: în DFRONT ms frontul se întoarce de la ultimul loc născut la primul. Punctele
    apar cât suprafața locului se stinge, apoi urcă și se sting în DRISE. */
export const DPRE = 60;
export const DFRONT = 1540;
export const DRISE = 320;
export const tauBack = (u) => pace(1 - (u - DPRE) / DFRONT);
/** Când ajunge frontul de întoarcere la `tau` (ms de la începutul dizolvării). */
export const backTime = (tau) => DPRE + (1 - unpace(tau)) * DFRONT;
/** Pauza de la sfârșitul ciclului (platou gol, fără rază): bătaia care marchează granița. Raza apare abia de la `bt = REB` în ciclul următor. */
export const BREATH = 100;
export const DISS = DPRE + DFRONT + DRISE;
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
