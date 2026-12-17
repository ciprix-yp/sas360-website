// Garda pentru public/_headers: blocul `/*` (paginile publice) ramane neschimbat, iar /_astro/* ramane cache imutabil.
// Blocurile editorului CMS nu exista in M0; se readauga in M4, cu editorul si review de securitate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const TEXT = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');

/** Blocuri: { path, rules: [[nume, valoare]] }, in ordinea din fisier; `! Nume` => [nume, null] (detasare). */
function parse(text) {
  const blocks = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    if (!line.startsWith(' ')) {
      blocks.push({ path: line.trim(), rules: [] });
      continue;
    }
    const rule = line.trim();
    if (rule.startsWith('!')) blocks.at(-1).rules.push([rule.slice(1).trim(), null]);
    else blocks.at(-1).rules.push([rule.slice(0, rule.indexOf(':')), rule.slice(rule.indexOf(':') + 1).trim()]);
  }
  return blocks;
}
const blocks = parse(TEXT);
const block = (path) => blocks.find((b) => b.path === path);

// Valoarea blocului public, hardcodata ca garda de regresie.
const PUBLIC_RULES = [
  ['X-Frame-Options', 'DENY'],
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Permissions-Policy', 'camera=(), microphone=(), geolocation=()'],
  ['Strict-Transport-Security', 'max-age=31536000; includeSubDomains'],
  ['Cross-Origin-Opener-Policy', 'same-origin'],
  [
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://static.cloudflareinsights.com; frame-src https://challenges.cloudflare.com; connect-src 'self' https://challenges.cloudflare.com https://cloudflareinsights.com; img-src 'self' data:; font-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; base-uri 'self'; form-action 'self'; object-src 'none'; frame-ancestors 'none'; upgrade-insecure-requests",
  ],
];

test('blocul /* ramane exact cel de pana acum', () => {
  assert.deepEqual(block('/*').rules, PUBLIC_RULES);
});

test('/_astro/* ramane cache imutabil', () => {
  assert.deepEqual(block('/_astro/*').rules, [['Cache-Control', 'public, max-age=31536000, immutable']]);
});

test('/fonts/* are cache imutabil (fisierele au versiune in nume: .v1.woff2)', () => {
  assert.deepEqual(block('/fonts/*').rules, [['Cache-Control', 'public, max-age=31536000, immutable']]);
});

test('/img/og/* are cache imutabil (imaginea are versiune in nume: .v1.png)', () => {
  assert.deepEqual(block('/img/og/*').rules, [['Cache-Control', 'public, max-age=31536000, immutable']]);
});

test('doar blocurile cunoscute, in ordine (fara blocuri de CMS pana in M4)', () => {
  assert.deepEqual(blocks.map((b) => b.path), ['/*', '/_astro/*', '/fonts/*', '/img/og/*']);
});
