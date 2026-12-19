import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HIDE_AFTER_PX, HEADER_NOISE_PX, HEADER_TRAVEL_PX, initialHeaderState, nextHeaderState, BREAKPOINT_XL, BREAKPOINT_XS, NAV_MAX_ITEMS, hasMenuButton, inlineFromWidth, isMenuButtonVisible, isMenuInline } from '../src/lib/nav-layout.js';
import { PANEL_CLOSED, panelNext } from '../src/lib/nav-panel.js';
import { MENU_KEYS } from '../src/i18n/menu.ts';

const NAVBAR = readFileSync(new URL('../src/components/NavBar.astro', import.meta.url), 'utf8');
const FOOTER = readFileSync(new URL('../src/components/Footer.astro', import.meta.url), 'utf8');

test('pragurile meniului: 0 → fără meniu, 1 → mereu în rând, 2 → de la 480 px, 3–7 → de la 1120 px', () => {
  assert.equal(NAV_MAX_ITEMS, MENU_KEYS.length + 1, 'MENU_KEYS (6) + Finanțare = 7');
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(inlineFromWidth), [null, 0, 480, 1120, 1120, 1120, 1120, 1120]);
  assert.equal(BREAKPOINT_XS, 480);
  assert.equal(BREAKPOINT_XL, 1120);
});

test('inlineFromWidth: numărul de elemente în afara 0–7 aruncă', () => {
  for (const bad of [-1, 8, 1.5, NaN, '2']) assert.throws(() => inlineFromWidth(bad), RangeError);
});

test('isMenuInline la lățimile verificate (320, 375, 480, 768, 1119, 1120, 1280)', () => {
  const widths = [320, 375, 480, 768, 1119, 1120, 1280];
  assert.deepEqual(widths.map((w) => isMenuInline(0, w)), widths.map(() => false), '0 elemente: nimic în rând');
  assert.deepEqual(widths.map((w) => isMenuInline(1, w)), widths.map(() => true));
  assert.deepEqual(widths.map((w) => isMenuInline(2, w)), [false, false, true, true, true, true, true]);
  for (const n of [3, 6, 7]) assert.deepEqual(widths.map((w) => isMenuInline(n, w)), [false, false, false, false, false, true, true], `${n} elemente`);
});

test('butonul „Meniu”: nu există la 0 și 1 elemente; la 2+ se vede doar sub prag', () => {
  assert.deepEqual([0, 1, 2, 3, 7].map(hasMenuButton), [false, false, true, true, true]);
  assert.equal(isMenuButtonVisible(0, 320), false);
  assert.equal(isMenuButtonVisible(1, 320), false);
  assert.equal(isMenuButtonVisible(2, 375), true);
  assert.equal(isMenuButtonVisible(2, 480), false);
  assert.equal(isMenuButtonVisible(6, 1119), true);
  assert.equal(isMenuButtonVisible(6, 1120), false);
});

test('pragurile din CSS-ul antetului (rem) sunt cele din nav-layout.js', () => {
  assert.ok(NAVBAR.includes(`@media (min-width: ${BREAKPOINT_XS / 16}rem)`));
  assert.ok(NAVBAR.includes(`@media (min-width: ${BREAKPOINT_XL / 16}rem)`));
  assert.ok(NAVBAR.includes('[data-nav-count="1"] .menu-button'));
  assert.ok(NAVBAR.includes('[data-nav-count="2"] .menu-button'));
  assert.ok(NAVBAR.includes('data-nav-count={items.length}'));
});

/** Rulează o secvență de poziții și întoarce, pe rând, starea `hidden`. */
function run(ys, from = 0) {
  let state = initialHeaderState(from);
  return ys.map((y) => (state = nextHeaderState(state, y)).hidden);
}
const toggles = (seq, start = false) => seq.reduce((n, h, i) => n + (h !== (i === 0 ? start : seq[i - 1]) ? 1 : 0), 0);

test('antet: coada easing-ului (același y repetat) nu comută nimic, nici arătat -> ascuns', () => {
  const seq = run([100, 140, 190, 230, 260, 280, 290, 294, 296, 297, 297, 297, 297, 297]);
  assert.equal(toggles(seq), 1, 'o singură comutare (ascundere), fără tresărire la sfârșit');
  assert.equal(seq.at(-1), true);
  assert.equal(toggles(run([500, 500, 500, 500], 500)), 0, 'același y de la început: fără comutări');
  assert.equal(toggles(run([300, 400, 400, 400, 400, 401, 400, 401])), 1, 'cu 1 px de tremur la coadă, tot o singură comutare');
});

test('antet: pragurile de 8 px, în ambele direcții, și zgomotul de < 4 px', () => {
  assert.equal(HEADER_NOISE_PX, 4);
  assert.equal(HEADER_TRAVEL_PX, 8);
  assert.deepEqual(run([103, 106, 109, 112], 100), [false, false, false, true], '3 px/cadru se adună față de referință, până trec 8 px');
  assert.deepEqual(run([200, 204, 208], 196), [false, true, true], '4 + 4 = 8 px în jos ascunde');
  assert.equal(run([207], 200)[0], false, '7 px nu ajung');
  assert.equal(run([208], 200)[0], true, '8 px ajung');
  // ascuns la 300; 7 px în sus nu arată antetul, 8 px îl arată
  assert.equal(run([208, 201], 200).at(-1), true);
  assert.equal(run([208, 200], 200).at(-1), false);
  assert.equal(run([300, 400, 393], 0).at(-1), true, '7 px în sus: rămâne ascuns');
  assert.equal(run([300, 400, 392], 0).at(-1), false, '8 px în sus: reapare');
});

test('antet: o inversare reia cumulul; sub 80 px nu se ascunde; la revenirea sub 80 px apare', () => {
  assert.equal(run([106, 101, 107], 100).at(-1), false, 'jos 6, sus 5, jos 6: nu se strâng 8 px în aceeași direcție');
  assert.deepEqual(run([40, 79, 80], 0), [false, false, false], 'nu se ascunde până la 80 px inclusiv');
  assert.equal(run([81], 70)[0], true, 'peste 80 px, cu 11 px în jos, se ascunde');
  assert.equal(run([200, 300, 60], 0).at(-1), false);
  assert.equal(HIDE_AFTER_PX, 80);
});

test('antet: la scrollY <= 80 nu rămâne ascuns, nici când ultima variație e zgomot (< 4 px)', () => {
  assert.equal(run([75, 83, 80], 70).at(-1), false, '75 → 83 → 80');
  for (const y of [78, 79, 80]) assert.equal(run([90, y], 82).at(-1), false, `de la o referință de 90 la ${y}`);
  assert.equal(run([83, 82], 81).at(-1), false);
});

test('panoul: toggle deschide cu focus în panou, apoi închide cu focus pe buton', () => {
  const opened = panelNext(PANEL_CLOSED, 'toggle');
  assert.deepEqual(opened, { open: true, focus: 'panel' });
  assert.deepEqual(panelNext(opened, 'toggle'), { open: false, focus: 'button' });
});

test('panoul: Escape închide și duce focusul pe buton; închis, Escape nu face nimic', () => {
  assert.deepEqual(panelNext({ open: true }, 'escape'), { open: false, focus: 'button' });
  assert.deepEqual(panelNext(PANEL_CLOSED, 'escape'), { open: false, focus: null });
});

test('panoul: link, clic în afară, trecerea peste prag și ascunderea antetului îl închid fără a muta focusul', () => {
  for (const event of ['link', 'outside', 'inline', 'hide']) {
    assert.deepEqual(panelNext({ open: true }, event), { open: false, focus: null }, event);
    assert.deepEqual(panelNext(PANEL_CLOSED, event), { open: false, focus: null }, `${event} închis`);
  }
  assert.throws(() => panelNext(PANEL_CLOSED, 'altceva'), RangeError);
});

test('antetul: fără aria-label pe sigla, fără stil inline pe linie, butonul Meniu cu aria-expanded și aria-controls', () => {
  const home = NAVBAR.match(/<a href=\{homePath\(lang\)\}[^>]*>/)[0];
  assert.ok(!home.includes('aria-label'), 'sigla: numele accesibil e textul vizibil');
  assert.ok(!NAVBAR.includes('style.opacity') && !NAVBAR.includes('style="'), 'linia se comandă prin clasă');
  assert.ok(NAVBAR.includes('#navbar.is-scrolled #nav-line'));
  assert.ok(NAVBAR.includes('aria-expanded="false"') && NAVBAR.includes('aria-controls="nav-principal"') && NAVBAR.includes('id="nav-principal"'));
  assert.ok(NAVBAR.includes('{hasMenuButton(items.length) && ('), 'cu 0 elemente butonul nu există');
  assert.ok(NAVBAR.includes('class="nav-cta btn btn-primary btn-small"'), 'butonul „Discută cu noi” e mereu în rând (nu depinde de meniu)');
});

test('antetul: panoul are data-lenis-prevent, antetul cu focus înăuntru nu se ascunde, linia de accent doar pe meniul în rând', () => {
  assert.ok(NAVBAR.includes('data-nav-panel data-lenis-prevent'));
  assert.ok(NAVBAR.includes('#navbar.is-hidden:has(:focus-visible)') && !NAVBAR.includes(':focus-within'), 'doar focus-visible, nu focus-within');
  // `:not(.is-sheet)` (înainte `:not(.is-open)`): sub prag panoul rămâne în pagină și la închidere, iar linia de accent
  // a meniului în rând n-are voie să pornească pe linkul curent în cele 200 ms ale ieșirii.
  assert.match(NAVBAR, /prefers-reduced-motion: reduce\) \{[^]*\.nav-panel:not\(\.is-sheet\) a::after \{\s*transition: none;/, 'reduced-motion cu aceeași specificitate ca regula liniei');
  assert.ok(NAVBAR.includes('.nav-panel:not(.is-sheet) a::after'));
  assert.match(NAVBAR, /\.nav-panel\.is-sheet a \{[^}]*min-height: 52px;/, 'rândurile panoului au cel puțin 52 px');
  assert.match(NAVBAR, /\.nav-panel a \{[^}]*min-height: 44px;/, 'linkurile din rând au 44 px');
  assert.ok(NAVBAR.includes("import { initNavPanel } from '../lib/nav-panel-init.js'"));
});

/** Stilurile antetului, fără comentarii. */
const NAV_CSS = NAVBAR.split('<style>')[1].split('</style>')[0].replace(/\/\*[^]*?\*\//g, '');

test('mobil: „Discută cu noi” iese din antet exact sub pragul butonului „Meniu” (2 elemente: 30rem; 3–7: 70rem)', () => {
  const flat = NAV_CSS.replace(/\s+/g, ' ');
  const many = [3, 4, 5, 6, 7].map((n) => `[data-nav-count="${n}"]`).join(', ');
  assert.ok(flat.includes(`@media (width < ${BREAKPOINT_XL / 16}rem) { :is(${many}) .nav-cta { display: none; } }`), '3–7 elemente: sub 70rem');
  assert.ok(flat.includes(`@media (width < ${BREAKPOINT_XS / 16}rem) { [data-nav-count="2"] .nav-cta { display: none; } }`), '2 elemente: sub 30rem');
  assert.ok(!/\[data-nav-count="1"\][^{]*\.nav-cta/.test(NAV_CSS), 'cu 1 element (fără buton „Meniu”) CTA-ul rămâne');
});

test('panoul „Meniu”: tranzițiile animă doar transform și opacity (visibility comută discret)', () => {
  const props = [...NAV_CSS.matchAll(/transition: ([^;]+);/g)]
    .flatMap((m) => m[1].split(/,(?![^(]*\))/))
    .map((part) => part.trim().split(/\s+/)[0])
    .filter((p) => p !== 'none');
  const allowed = new Set(['transform', 'opacity', 'visibility', 'background-color']);
  assert.deepEqual([...new Set(props.filter((p) => !allowed.has(p)))], [], 'proprietăți animate în afara listei');
  // background-color doar pe antet (existent), niciodată pe panou
  assert.ok(!/\.is-sheet[^{]*\{[^}]*transition:[^;]*background-color/.test(NAV_CSS));
  assert.ok(!NAV_CSS.includes('transition: all'));
});

test('panoul „Meniu”: închis e ascuns cu visibility (fără focus), deschiderea ≤ 450 ms, închiderea mai scurtă', () => {
  assert.match(NAV_CSS, /\.nav-panel\.is-sheet \{[^}]*visibility: hidden;[^}]*transition: visibility 0s linear var\(--menu-out\);/);
  assert.match(NAV_CSS, /\.nav-panel\.is-sheet\.is-open \{[^}]*visibility: visible;/);
  const timings = [...NAV_CSS.matchAll(/(--menu-in|--menu-out|--lead|--step): (\d+)ms;/g)];
  const ms = (name) => timings.filter((m) => m[1] === name).map((m) => Number(m[2]));
  const ins = ms('--menu-in');
  const outs = ms('--menu-out');
  assert.equal(ins.length, 1, 'o singură cronologie (Cortina)');
  assert.ok(ins.every((v) => v <= 450), `deschideri: ${ins}`);
  assert.ok(Math.max(...outs) < Math.min(...ins), `închiderile (${outs}) mai scurte decât deschiderile (${ins})`);
  // ultimul link (al 6-lea sau al 7-lea: decalajul `--lead + --step × 2.9`) termină în 260 ms, tot în cele 450 ms
  const leads = ms('--lead');
  const steps = ms('--step');
  assert.equal(leads.length, 1);
  leads.forEach((lead, i) => assert.ok(lead + steps[i] * 2.9 + 260 <= 450, `ultimul link la ${lead + steps[i] * 2.9 + 260} ms`));
});

test('panoul „Meniu”: mișcarea redusă îl face să apară doar din opacitate, fără deplasări', () => {
  const reduced = NAV_CSS.split('@media (prefers-reduced-motion: reduce)')[1];
  assert.match(reduced, /\.nav-panel\.is-sheet \{\s*opacity: 0;\s*transition: opacity 120ms linear, visibility 0s linear 120ms;/);
  assert.match(reduced, /\.is-sheet li \{\s*transform: none !important;\s*transition: none !important;/);
});

test('fără urme din variantele respinse (B, C): nici comutare, nici sessionStorage, nici scrim', () => {
  for (const trace of ['data-menu-variant', 'menuVariant', 'sessionStorage', 'data-nav-scrim', '--grow-from', 'meniu=']) {
    assert.ok(!NAVBAR.includes(trace), `a rămas „${trace}”`);
  }
});

test('subsolul: linkurile au ținta de 44 px, celula de finanțare e condiționată, culorile vin din tokeni', () => {
  assert.ok(FOOTER.includes('fundingForFooter()') && FOOTER.includes('{funding && ('));
  assert.ok(FOOTER.includes('data-surface="inverse"'));
  assert.ok(!FOOTER.includes('firm-details') && !FOOTER.includes('funding-logos'), 'fără rândul firmei și fără sigle (ADR-0016)');
  assert.ok(!/<a [^>]*href=[^>]*>/.test(FOOTER.replace(/class="[^"]*tap-link[^"]*"/g, 'OK').replace(/<a [^>]*OK[^>]*>/g, '')), 'fiecare <a> are tap-link');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(FOOTER.split('<style>')[1]), 'fără culori literale în stiluri');
});
