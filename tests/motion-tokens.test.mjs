import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOTION } from '../src/lib/motion-system.ts';

// Paritate CSS <-> TS pentru tokenii de mișcare v2 (ADR-0009, modelul parității END din macheta-timeline.test.mjs):
// `@theme` din global.css e sursa pentru CSS, `MOTION` din motion-system.ts pentru GSAP (secunde). Se citesc ambele și se compară.
const CSS = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
const THEME = /@theme\b[^{]*\{([\s\S]*?)\n\}/.exec(CSS)?.[1] ?? '';

// Toate declarațiile `--nume: valoare;` din @theme, fără comentarii, într-o hartă (fără RegExp construit din șiruri).
const TOKENS = new Map(
  [...THEME.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
);
const token = (name) => {
  const value = TOKENS.get(name);
  assert.ok(value, `${name} lipsește din @theme`);
  return value;
};
const ms = (name) => {
  const m = /^(\d+(?:\.\d+)?)ms$/.exec(token(name));
  assert.ok(m, `${name} nu e în ms: ${token(name)}`);
  return Number(m[1]);
};
const px = (name) => {
  const m = /^(\d+(?:\.\d+)?)px$/.exec(token(name));
  assert.ok(m, `${name} nu e în px: ${token(name)}`);
  return Number(m[1]);
};

// Tabelul cheie MOTION -> token(i) CSS. Paritatea e structurală: o cheie nouă în MOTION fără rând aici (sau invers) pică testul.
const PARITY = {
  enter: { unit: 'ms', tokens: ['--t-enter'] },
  media: { unit: 'ms', tokens: ['--t-media'] },
  beat: { unit: 'ms', tokens: ['--beat'] },
  beatList: { unit: 'ms', tokens: ['--beat-list-1', '--beat-list-2', '--beat-list-3'] },
  riseLead: { unit: 'px', tokens: ['--rise-lead'] },
  riseSupport: { unit: 'px', tokens: ['--rise-support'] },
};

test('paritate CSS <-> TS: cheile MOTION (fără ease) = cheile tabelului de paritate', () => {
  assert.deepEqual(Object.keys(MOTION).filter((k) => k !== 'ease').sort(), Object.keys(PARITY).sort());
});

test('paritate CSS <-> TS: duratele (ms în CSS = secunde × 1000 în MOTION) și distanțele (px)', () => {
  for (const [key, { unit, tokens }] of Object.entries(PARITY)) {
    const values = [MOTION[key]].flat();
    assert.equal(values.length, tokens.length, `${key}: ${values.length} valori în MOTION, ${tokens.length} tokeni`);
    tokens.forEach((name, i) => {
      const css = unit === 'ms' ? ms(name) : px(name);
      const ts = unit === 'ms' ? Math.round(values[i] * 1000) : Math.round(values[i] * 1000) / 1000;
      assert.equal(css, unit === 'ms' ? ts : values[i], `${key} <-> ${name}`);
    });
  }
});

test('paritate CSS <-> TS: curba de intrare --ease-signature = power4.out', () => {
  // cubic-bezier(0.22, 1, 0.36, 1) e curba quint-out, echivalentul CSS al lui GSAP power4.out
  assert.equal(token('--ease-signature').replace(/\s+/g, ''), 'cubic-bezier(0.22,1,0.36,1)');
  assert.equal(MOTION.ease, 'power4.out');
});

test('numele existente rămân și au valorile vechi (fără redenumiri)', () => {
  assert.equal(token('--ease-exit').replace(/\s+/g, ''), 'cubic-bezier(0.4,0,1,1)');
  assert.equal(ms('--t-fast'), 180);
  assert.equal(ms('--t-base'), 240);
});

test('meniul Cortina își păstrează duratele aprobate: deschidere 380 ms, închidere 200 ms', () => {
  assert.equal(ms('--t-sheet-open'), 380);
  assert.equal(ms('--t-sheet-close'), 200);
});
