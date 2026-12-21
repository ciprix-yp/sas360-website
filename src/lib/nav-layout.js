// Regulile de layout ale antetului (docs/design/implementare-B.md §3.1), într-un modul pur, ca să se testeze fără browser.
// CSS-ul din NavBar.astro repetă aceleași praguri (în rem, pentru media query); tests/dist-styles-build.mjs verifică potrivirea pe CSS-ul din dist.
//
// Meniul are între 0 și 7 elemente (`menuItems()`):
//   0        nici meniu, nici buton „Meniu”;
//   1        în rând la orice lățime, fără buton;
//   2        în rând de la 480 px (xs); sub 480 px în panoul „Meniu”;
//   3 – 7    în rând de la 1120 px (xl); sub 1120 px în panoul „Meniu”.
// Butonul „Discută cu noi” nu face parte din meniu: e vizibil doar peste prag (când meniul stă în rând sau nu există
// butonul „Meniu”). Sub prag pleacă din antet și rămâne în hero (ADR-0024).
// Nota: pragurile de 480 și 1120 px au fost măsurate cu eticheta „Contact”, mai scurtă cu 45 px decât „Discută cu noi”.
// Re-măsurat la 21.12 (ADR-0026), în Chrome, cu „Discută cu noi” și sigla completă: cu 3 elemente (Servicii, Tehnologii,
// Workshopuri) și cu 4 simulate (+ „Implicare socială”), la 1120, 1280 și 1440 px: fără depășire orizontală, fără rupere de rând,
// butonul în interiorul containerului; liber între siglă și meniu cu 4 elemente: 227 px la 1120, 371 px la 1280, 499 px la 1440
// (cu 3: 372 / 516 / 644). Pragul rămâne 1120 px. Planșa Cortina (1119, 768, 390 px) se deschide și se închide cu 3 și cu 4 elemente.
// Încă nemăsurat cu eticheta lungă: rândul de la 480 px, cu 2 linkuri și „Discută cu noi” (sub 480 px CTA-ul nu mai e în
// antet, deci rândul de ≤ 360 px nu mai are nevoie de re-măsurare).
// `flex: none` pe `.nav-home` e acum în regula de bază (la orice lățime).
// Cu sigla „Master Candidate v1.1” (18.12; simbol + cuvânt de la 640 px, 221 px lățime), măsurat la review: cu 6 elemente de meniu
// la 1120 px rămân ~81 px liberi; cu 7 elemente butonul „Discută cu noi” trece cu ~11 px peste padding-ul containerului. Lățimea
// se re-măsoară când devine live a 7-a rută (sau se schimbă pragul de 1120 px / se scurtează sigla).

/** Numărul maxim de elemente de meniu: cele 6 din `MENU_KEYS` plus Finanțare, dacă ghidul o cere în meniu. */
export const NAV_MAX_ITEMS = 7;
/** Pragul `xs`, în px (30rem). */
export const BREAKPOINT_XS = 480;
/** Pragul `xl`, în px (70rem). */
export const BREAKPOINT_XL = 1120;

/**
 * Lățimea minimă (px) de la care meniul stă în rând; `0` = la orice lățime; `null` = nu există meniu (0 elemente).
 * @param {number} count
 * @returns {number | null}
 */
export function inlineFromWidth(count) {
  if (!Number.isInteger(count) || count < 0 || count > NAV_MAX_ITEMS) throw new RangeError(`nav: ${String(count)} elemente de meniu (0–${NAV_MAX_ITEMS})`);
  if (count === 0) return null;
  if (count === 1) return 0;
  return count === 2 ? BREAKPOINT_XS : BREAKPOINT_XL;
}

/**
 * Stă meniul în rând la lățimea dată?
 * @param {number} count
 * @param {number} width
 */
export function isMenuInline(count, width) {
  const from = inlineFromWidth(count);
  return from !== null && width >= from;
}

/** De la câți px de scroll se poate ascunde antetul (la scroll în jos). */
export const HIDE_AFTER_PX = 80;

/** Variațiile de scroll mai mici de atât (px) se ignoră: sunt coada easing-ului Lenis, nu o intenție a cititorului. */
export const HEADER_NOISE_PX = 4;
/** Cât (px, cumulat) trebuie să meargă cititorul într-o direcție ca antetul să-și schimbe starea. */
export const HEADER_TRAVEL_PX = 8;

/** Starea inițială a antetului, pentru `nextHeaderState`. @returns {{ hidden: boolean, ref: number, travel: number }} */
export const initialHeaderState = (/** @type {number} */ scrollY = 0) => ({ hidden: false, ref: scrollY, travel: 0 });

/**
 * Starea antetului cu histerezis: variațiile `|diff| < 4 px` nu schimbă starea și nu mută referința (se adună față de
 * ea până trec pragul); antetul se ascunde după ≥ 8 px cumulați în jos (peste 80 px de la început) și reapare după
 * ≥ 8 px cumulați în sus, sau oricând sub 80 px. O inversare de direcție reia cumulul de la zero.
 * @param {{ hidden: boolean, ref: number, travel: number }} state
 * @param {number} scrollY
 */
export function nextHeaderState(state, scrollY) {
  const diff = scrollY - state.ref;
  // Zgomotul nu schimbă referința și cumulul, dar sub pragul de 80 px antetul nu poate rămâne ascuns.
  if (Math.abs(diff) < HEADER_NOISE_PX) return state.hidden && scrollY <= HIDE_AFTER_PX ? { ...state, hidden: false } : state;
  const travel = Math.sign(diff) === Math.sign(state.travel) ? state.travel + diff : diff;
  let hidden = state.hidden;
  if (scrollY <= HIDE_AFTER_PX || travel <= -HEADER_TRAVEL_PX) hidden = false;
  else if (travel >= HEADER_TRAVEL_PX) hidden = true;
  return { hidden, ref: scrollY, travel };
}

/** Există butonul „Meniu” în pagină? Doar cu cel puțin 2 elemente (cu 1 element meniul stă mereu în rând). */
export const hasMenuButton = (/** @type {number} */ count) => inlineFromWidth(count) !== null && count >= 2;

/**
 * Butonul „Meniu” se vede la lățimea dată (meniul e în panou, nu în rând)?
 * @param {number} count
 * @param {number} width
 */
export const isMenuButtonVisible = (count, width) => hasMenuButton(count) && !isMenuInline(count, width);
