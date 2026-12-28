// Garda pentru public/_headers: blocul `/*` (paginile publice) ramane neschimbat, iar prefixele de resurse au cache scurt (fara immutable).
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

// Regulile se aplica si raspunsului 404 pentru o cale inexistenta din prefix; `immutable` / un an ar fi memorat un 404 un an.
const SHORT_CACHE = [['Cache-Control', 'public, max-age=3600']];

const CACHED = ['/_astro/*', '/fonts/*', '/img/og/*', '/img/foto/*', '/img/tehnologii/*', '/img/brand/*', '/img/anpc/*', '/img/macheta.*'];

for (const path of CACHED) {
  test(`${path}: cache scurt, fara immutable (un 404 nu se pastreaza un an)`, () => {
    assert.deepEqual(block(path).rules, SHORT_CACHE);
    assert.ok(!/immutable/i.test(block(path).rules[0][1]));
  });
}

test('/llms.txt are Content-Type cu charset utf-8 (fisierul are diacritice)', () => {
  assert.deepEqual(block('/llms.txt').rules, [['Content-Type', 'text/plain; charset=utf-8']]);
});

test('doar blocurile cunoscute, in ordine (fara blocuri de CMS pana in M4)', () => {
  assert.deepEqual(blocks.map((b) => b.path), ['/*', ...CACHED, '/llms.txt']);
});
