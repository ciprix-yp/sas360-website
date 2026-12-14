// Contrast WCAG AA pe tokenii din @theme (docs/design/implementare-B.md §2), calculat din valorile din global.css:
// dacă cineva schimbă o culoare, perechile se recalculează. Pragurile: 4,5:1 text normal, 3:1 text mare, componente
// și grafice (WCAG 1.4.3, 1.4.11). Stările butoanelor (hover, apăsat, focus) sunt perechi explicite; starea
// „dezactivat” e exceptată de WCAG, dar rămâne lizibilă (opacitate 0,5, vezi mai jos).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const CSS = readFileSync(join(ROOT, 'src/styles/global.css'), 'utf8');

const COLORS = Object.fromEntries(
  [...CSS.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]),
);

function luminance(hex) {
  const channel = (i) => {
    const v = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}
/** Raportul de contrast WCAG între două tokeni (nume fără `--color-`). */
export function ratio(a, b) {
  const [hi, lo] = [luminance(COLORS[a]), luminance(COLORS[b])].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('contrast: toți tokenii de culoare s-au citit din global.css', () => {
  assert.equal(Object.keys(COLORS).length, 19);
  assert.equal(COLORS.surface, '#F5F7FA');
  assert.equal(COLORS['surface-inverse'], '#101820');
});

// [text, fundal, prag, unde]
const TEXT_PAIRS = [
  ['fg', 'surface', 4.5, 'titluri, text, etichete de câmp'],
  ['fg', 'surface-alt', 4.5, 'text pe benzi și panouri'],
  ['fg-muted', 'surface', 4.5, 'lead, note, indicii, linkuri din meniu'],
  ['fg-muted', 'surface-alt', 4.5, 'text secundar pe benzi'],
  ['accent', 'surface', 4.5, 'eyebrow, etichete mono, linkuri subliniate'],
  ['accent', 'surface-alt', 4.5, 'numerotarea riglei (nuanța 1)'],
  ['accent', 'tint-2', 4.5, 'text cyan închis pe nuanța 2'],
  ['fg', 'tint-1', 4.5, 'Graphite pe nuanța 1'],
  ['fg', 'tint-5', 4.5, 'Graphite pe cea mai închisă nuanță'],
  ['fg-muted', 'tint-5', 4.5, 'Steel pe cea mai închisă nuanță'],
  ['danger', 'surface', 4.5, 'mesajul de eroare de sub câmp'],
  ['danger', 'surface-alt', 4.5, 'eroare într-un panou'],
  ['fg-inverse', 'surface-inverse', 4.5, 'subsol, butonul principal, butonul de pauză'],
  ['fg-inverse-muted', 'surface-inverse', 4.5, 'text secundar în subsol'],
  ['accent-inverse', 'surface-inverse', 4.5, 'eticheta de finanțare, linkul la hover în subsol'],
  // stările butonului principal: textul deschis pe stratul Steel de la hover
  ['fg-inverse', 'line-strong', 4.5, '.btn-primary:hover (strat Steel)'],
  // butonul conturat: text Graphite pe fundalul paginii (și pe benzi)
  ['fg', 'surface', 4.5, '.btn-outline'],
  ['fg', 'surface-alt', 4.5, '.btn-outline pe bandă'],
  // linkul: text Graphite; în subsol text deschis
  ['fg-inverse', 'surface-inverse', 4.5, '.link în subsol'],
];

for (const [fg, bg, min, where] of TEXT_PAIRS) {
  test(`contrast text: ${fg} pe ${bg} ≥ ${min}:1 (${where})`, () => {
    const r = ratio(fg, bg);
    assert.ok(r >= min, `${fg} pe ${bg}: ${r.toFixed(2)}:1 < ${min}:1`);
  });
}

// [element, fundal, prag, unde]: componente și grafice (1.4.11), inclusiv inelul de focus și chenarele
const NON_TEXT_PAIRS = [
  ['line-strong', 'surface', 3, 'chenarul câmpurilor, opțiunilor, căsuței, butonului conturat'],
  ['line-strong', 'surface-alt', 3, 'chenarul pe bandă'],
  ['accent', 'surface', 3, 'inelul de focus pe pagina deschisă; chenarul la hover (.btn-outline)'],
  ['accent', 'surface-alt', 3, 'inelul de focus pe bandă'],
  ['accent-inverse', 'surface-inverse', 3, 'inelul de focus în subsol; chenarul butonului de pauză la hover'],
  ['line', 'surface-inverse', 3, 'chenarul butonului de pauză (Titanium pe Graphite)'],
  ['accent', 'tint-5', 3, 'conturul foilor pe cea mai închisă nuanță'],
  ['surface-inverse', 'surface', 3, 'butonul principal față de pagină'],
  ['surface', 'accent', 3, 'bifa albă pe căsuța bifată (fundal accent)'],
  ['danger', 'surface', 3, 'chenarul câmpului în eroare'],
];

for (const [fg, bg, min, where] of NON_TEXT_PAIRS) {
  test(`contrast componentă: ${fg} pe ${bg} ≥ ${min}:1 (${where})`, () => {
    const r = ratio(fg, bg);
    assert.ok(r >= min, `${fg} pe ${bg}: ${r.toFixed(2)}:1 < ${min}:1`);
  });
}

test('regula din §2: cyanul închis NU trece la text normal pe nuanțele 3–5, deci nu apare ca text pe ele', () => {
  for (const tint of ['tint-3', 'tint-4', 'tint-5']) {
    assert.ok(ratio('accent', tint) < 4.5, `${tint}: dacă trece, regula din §2 se poate relaxa`);
  }
  // Niciun element cu text `accent` nu stă pe `bg-tint-3/4/5` în același tag.
  const bad = [];
  for (const file of walkSrc(join(ROOT, 'src'))) {
    const text = readFileSync(file, 'utf8');
    for (const tag of text.match(/<[a-zA-Z][^<>]*>/g) ?? []) {
      const classes = tag.split(/[\s"'=]+/);
      const onTint = classes.some((c) => ['bg-tint-3', 'bg-tint-4', 'bg-tint-5'].includes(c));
      const accentText = classes.some((c) => c === 'text-accent' || c.endsWith(':text-accent') || c === 'eyebrow');
      if (onTint && accentText) bad.push(`${file.slice(ROOT.length)}: ${tag}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('regula din §1.1: cyanul electric apare doar pe grafit (niciodată ca text pe fundal deschis)', () => {
  assert.ok(ratio('accent-inverse', 'surface') < 3, 'pe White ar fi ilizibil (1,69:1)');
  const bad = [];
  for (const file of walkSrc(join(ROOT, 'src'))) {
    if (file.endsWith('global.css')) continue; // tokenul însuși; folosirile din CSS sunt scoped la [data-surface="inverse"]
    const text = readFileSync(file, 'utf8');
    if (!text.includes('accent-inverse')) continue;
    // fișierul care îl folosește trebuie să pună și fundalul grafit (în markup sau în stil)
    if (!text.includes('surface-inverse')) bad.push(file.slice(ROOT.length));
  }
  assert.deepEqual(bad, [], 'accent-inverse fără surface-inverse în același fișier');
  // În global.css: orice regulă care folosește accent-inverse e pe [data-surface="inverse"] sau lângă fundalul grafit.
  const uses = [...CSS.matchAll(/([^{}]+)\{[^{}]*var\(--color-accent-inverse\)[^{}]*\}/g)].map((m) => m[1].trim());
  assert.ok(uses.length >= 2);
  for (const selector of uses) {
    assert.ok(selector.includes('data-surface="inverse"'), `accent-inverse în afara zonei grafit: ${selector}`);
  }
});

test('ținte tactile: butoanele 48 / 44 px, linkul 44 px; peste minimul de 24 px din WCAG 2.5.8', () => {
  const rule = (selector) => {
    // fără RegExp din date: căutăm `selector {` cu includes/indexOf
    const start = CSS.indexOf(`${selector} {`);
    assert.notEqual(start, -1, `lipsește regula ${selector}`);
    const open = CSS.indexOf('{', start);
    return CSS.slice(open + 1, CSS.indexOf('}', open));
  };
  const minHeight = (selector) => Number(rule(selector).match(/min-height:\s*(\d+)px/)?.[1]);
  assert.ok(minHeight('.btn') >= 44, '.btn');
  assert.ok(minHeight('.btn-small') >= 44, '.btn-small');
  const link = rule('.link');
  assert.match(link, /padding-block:\s*11px/);
  assert.match(link, /display:\s*inline-block/);
  // 11 + 11 + o linie de text (≥ 16 px × 1,5) ≥ 46 px
  const toggle = readFileSync(join(ROOT, 'src/components/MotionToggle.astro'), 'utf8');
  assert.match(toggle, /min-h-\[44px\]/);
  assert.match(toggle, /min-w-\[44px\]/);
});

test('stări: hover, apăsat, focus-visible, dezactivat există pe .btn; focus-visible global; fără hover care schimbă textul', () => {
  assert.match(CSS, /\.btn:active\s*\{[^}]*scale\(0\.98\)/);
  assert.match(CSS, /\.btn\[aria-disabled="true"\],\s*\.btn:disabled\s*\{[^}]*opacity:\s*0\.5[^}]*cursor:\s*not-allowed/);
  assert.match(CSS, /:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--color-accent\)[^}]*outline-offset:\s*3px/);
  assert.match(CSS, /\[data-surface="inverse"\] :focus-visible\s*\{[^}]*--color-accent-inverse/);
  assert.match(CSS, /\.btn-primary\s*\{[^}]*surface-inverse[^}]*fg-inverse/);
  assert.match(CSS, /\.btn-primary::before\s*\{[^}]*line-strong/);
  assert.match(CSS, /\.btn-outline\s*\{[^}]*line-strong/);
  assert.match(CSS, /\.btn-outline:not\(\[aria-disabled="true"\]\):not\(:disabled\):hover\s*\{[^}]*border-color:\s*var\(--color-accent\)/);
  assert.match(CSS, /\.link::after\s*\{[^}]*var\(--color-accent\)/);
});

function walkSrc(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkSrc(p));
    else if (/\.(astro|css|ts|js)$/.test(entry.name)) out.push(p);
  }
  return out;
}
