// Ajutoare pentru tests/contrast.test.mjs: tokenii de culoare citiți din global.css și raportul de contrast WCAG.
// NU are sufixul .test.mjs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const CSS = readFileSync(join(ROOT, 'src/styles/global.css'), 'utf8');

/** Tokenii `--color-<nume>: #RRGGBB` din global.css, ca { nume: '#RRGGBB' }. */
export const COLORS = Object.fromEntries(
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
