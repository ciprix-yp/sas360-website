// Cloudflare Web Analytics (src/lib/web-analytics.js): validarea tokenului, forma snippet-ului, CSP-ul.
// Testele de build (dist) sunt în web-analytics-build.mjs, rulate în serie din capture-form.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BEACON_SRC,
  beaconAttribute,
  INVALID_TOKEN_MESSAGE,
  parseWebAnalyticsToken,
  TOKEN_VAR,
  webAnalyticsTokenForBuild,
} from '../src/lib/web-analytics.js';

// Valori evident false; nu există un token real.
const TOKEN = '0123456789abcdef0123456789abcdef'; // gitleaks:allow token fals de test (secvență evidentă), nu un secret

test('token valid: 32 hexa cu litere mici; spațiile din jur se taie', () => {
  assert.deepEqual(parseWebAnalyticsToken(TOKEN), { state: 'valid', token: TOKEN });
  assert.deepEqual(parseWebAnalyticsToken(`  ${TOKEN}\n`), { state: 'valid', token: TOKEN });
});

test('lipsă, null sau gol/spații: absent (fără snippet, fără eroare)', () => {
  for (const value of [undefined, null, '', '   ', '\t\n']) {
    assert.deepEqual(parseWebAnalyticsToken(value), { state: 'absent', token: '' }, JSON.stringify(value));
  }
});

test('invalid: 31 sau 33 de caractere, majuscule, non-hexa, ghilimele, <, >, spații în interior, alt tip', () => {
  const invalid = [
    TOKEN.slice(1),
    `${TOKEN}0`,
    TOKEN.toUpperCase(),
    `A${TOKEN.slice(1)}`,
    `${TOKEN.slice(0, 31)}g`,
    `${TOKEN.slice(0, 30)}"x`,
    `${TOKEN.slice(0, 30)}'x`,
    `${TOKEN.slice(0, 30)}<x`,
    `${TOKEN.slice(0, 30)}>x`,
    `"}'><script>`,
    `${TOKEN.slice(0, 16)} ${TOKEN.slice(16)}`,
    `${TOKEN.slice(0, 16)}\n${TOKEN.slice(16)}`,
    `${TOKEN.slice(0, 31)}é`,
    42,
    {},
    ['a'],
  ];
  for (const value of invalid) {
    assert.deepEqual(parseWebAnalyticsToken(value), { state: 'invalid', token: '' }, JSON.stringify(value));
  }
});

test('webAnalyticsTokenForBuild: token valid doar pe production; preview și local îl ignoră', () => {
  const env = { [TOKEN_VAR]: TOKEN };
  assert.equal(webAnalyticsTokenForBuild('production', env), TOKEN);
  assert.equal(webAnalyticsTokenForBuild('preview', env), '');
  assert.equal(webAnalyticsTokenForBuild('local', env), '');
});

test('webAnalyticsTokenForBuild: lipsă sau goală => gol, pe orice țintă; fără env => gol', () => {
  for (const target of ['production', 'preview', 'local']) {
    assert.equal(webAnalyticsTokenForBuild(target, {}), '');
    assert.equal(webAnalyticsTokenForBuild(target, { [TOKEN_VAR]: '  ' }), '');
    assert.equal(webAnalyticsTokenForBuild(target, null), '');
  }
});

test('webAnalyticsTokenForBuild: invalid aruncă pe orice țintă, iar mesajul nu conține valoarea', () => {
  const bad = 'ZZZ-not-a-token-0123456789abcdef';
  for (const target of ['production', 'preview', 'local']) {
    assert.throws(
      () => webAnalyticsTokenForBuild(target, { [TOKEN_VAR]: bad }),
      (error) => error.message === INVALID_TOKEN_MESSAGE && !error.message.includes(bad) && error.message.includes(TOKEN_VAR),
    );
  }
});

test('beaconAttribute: JSON valid cu un singur câmp, token; nimic în plus', () => {
  assert.deepEqual(JSON.parse(beaconAttribute(TOKEN)), { token: TOKEN });
  assert.equal(beaconAttribute(TOKEN), JSON.stringify({ token: TOKEN }));
});

test('BEACON_SRC e URL-ul oficial, parsat: https, host static.cloudflareinsights.com, calea beacon.min.js', () => {
  const url = new URL(BEACON_SRC);
  assert.equal(url.protocol, 'https:');
  assert.equal(url.host, 'static.cloudflareinsights.com');
  assert.equal(url.pathname, '/beacon.min.js');
});

// CSP: exact cele două host-uri noi și nimic altceva (restul directivelor rămân cele de dinainte).
const HEADERS = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
const CSP_LINE = HEADERS.split('\n').find((line) => line.trim().startsWith('Content-Security-Policy:'));
const CSP = new Map(
  CSP_LINE.slice(CSP_LINE.indexOf(':') + 1)
    .split(';')
    .map((directive) => directive.trim().split(/\s+/))
    .map(([name, ...sources]) => [name, sources]),
);

test('CSP: script-src are static.cloudflareinsights.com, connect-src are cloudflareinsights.com, restul neschimbat', () => {
  assert.deepEqual(CSP.get('script-src'), ['\'self\'', 'https://challenges.cloudflare.com', 'https://static.cloudflareinsights.com']);
  assert.deepEqual(CSP.get('connect-src'), ['\'self\'', 'https://challenges.cloudflare.com', 'https://cloudflareinsights.com']);
  assert.deepEqual(CSP.get('default-src'), ["'self'"]);
  assert.deepEqual(CSP.get('frame-src'), ['https://challenges.cloudflare.com']);
  assert.deepEqual(CSP.get('img-src'), ["'self'", 'data:']);
  assert.deepEqual(CSP.get('style-src'), ["'self'"]);
  assert.deepEqual(CSP.get('style-src-attr'), ["'unsafe-inline'"]);
  assert.deepEqual([...CSP.keys()], [
    'default-src', 'script-src', 'frame-src', 'connect-src', 'img-src', 'font-src', 'style-src', 'style-src-attr',
    'base-uri', 'form-action', 'object-src', 'frame-ancestors', 'upgrade-insecure-requests',
  ]);
});

test('CSP: nu apare unsafe-inline în script-src și host-ul din script-src e cel al snippet-ului', () => {
  const scriptSrc = CSP.get('script-src');
  assert.ok(!new Set(scriptSrc).has("'unsafe-inline'"));
  assert.ok(new Set(scriptSrc.filter((s) => s.startsWith('https:')).map((s) => new URL(s).host)).has(new URL(BEACON_SRC).host));
});
