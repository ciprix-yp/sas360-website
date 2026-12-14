import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONSENT_VERSION } from '../server/lead.js';
import * as firm from '../src/lib/firm.js';
import { DATA_PUBLICARII } from '../src/lib/firm.js';
import { findPlaceholders } from '../src/lib/build-guards.js';

const read = (rel) => readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8');

test('CONSENT_VERSION e în pas cu DATA_PUBLICARII din src/lib/firm.js', () => {
  assert.equal(CONSENT_VERSION, `confidentialitate-${DATA_PUBLICARII}`);
});

/**
 * Constantele DATA_PUBLICARII* sunt ori toate marcaje, ori toate completate (o completare pe jumătate ar publica
 * o dată într-o limbă și marcajul în cealaltă). Întoarce numele constantelor și dacă sunt amestecate.
 * @param {Record<string, unknown>} exports
 */
function mixedPublicationDates(exports) {
  const names = Object.keys(exports).filter((name) => name.startsWith('DATA_PUBLICARII')).sort();
  const marked = names.filter((name) => findPlaceholders(String(exports[name])).length > 0);
  return { names, mixed: marked.length > 0 && marked.length < names.length };
}

test('DATA_PUBLICARII, DATA_PUBLICARII_RO și DATA_PUBLICARII_EN: ori toate marcaje, ori toate completate', () => {
  const { names, mixed } = mixedPublicationDates(firm);
  assert.deepEqual(names, ['DATA_PUBLICARII', 'DATA_PUBLICARII_EN', 'DATA_PUBLICARII_RO']);
  assert.equal(mixed, false, 'completează toate constantele DATA_PUBLICARII* din src/lib/firm.js deodată');
});

test('plasa DATA_PUBLICARII*: detectează o completare pe jumătate (autotest)', () => {
  const M = '{{DATA_PUBLICARII}}';
  assert.equal(mixedPublicationDates({ DATA_PUBLICARII: M, DATA_PUBLICARII_RO: M, DATA_PUBLICARII_EN: M }).mixed, false);
  assert.equal(mixedPublicationDates({ DATA_PUBLICARII: '2026-01-15', DATA_PUBLICARII_RO: '15 ianuarie 2026', DATA_PUBLICARII_EN: '15 January 2026' }).mixed, false);
  assert.equal(mixedPublicationDates({ DATA_PUBLICARII: '2026-01-15', DATA_PUBLICARII_RO: '15 ianuarie 2026', DATA_PUBLICARII_EN: M }).mixed, true);
  assert.equal(mixedPublicationDates({ DATA_PUBLICARII: M, DATA_PUBLICARII_RO: '15 ianuarie 2026', DATA_PUBLICARII_EN: M }).mixed, true);
});

// Plasa shift-left: serverul nu are voie să scrie date personale în log (Cloudflare păstrează logurile).
// Se verifică textul fiecărui apel console.*: din argumente se scot literalele de text (rămân expresiile
// din ${...} și variabilele) și se caută identificatori de date personale.
const PERSONAL = /(?<![.\w])(name|email|ip|company|phone|body|payload)\b|\b(lead|data|body)\.\w+/;
// Excepții explicite (linie exactă a apelului, fără indentare): `name` de aici e numele erorii Resend, nu al persoanei.
const ALLOWED = new Set([
  "console.error(['lead: Resend', kind, 'a raspuns', response.status, name].filter(Boolean).join(' '));",
]);

function consoleCalls(src) {
  const calls = [];
  const lines = src.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/\bconsole\.(log|info|warn|error|debug)\(/.test(lines[i])) continue;
    // apelul poate continua pe mai multe linii: până la prima linie care se termină cu ');'
    let text = lines[i].trim();
    let j = i;
    while (!/\);\s*$/.test(text) && j < lines.length - 1) text += ' ' + lines[++j].trim();
    calls.push({ line: i + 1, text });
  }
  return calls;
}

function expressionsOnly(call) {
  const inner = call.slice(call.indexOf('(') + 1);
  const exprs = [];
  // conținutul ${...} din template-uri
  for (const m of inner.matchAll(/\$\{([^}]*)\}/g)) exprs.push(m[1]);
  // restul: fără template-uri și fără literale '...'
  const rest = inner
    .replace(/`(?:\\.|[^`\\])*`/g, ' ')
    .replace(/'(?:\\.|[^'\\])*'/g, ' ')
    .replace(/"(?:\\.|[^"\\])*"/g, ' ');
  exprs.push(rest);
  return exprs.join(' ');
}

for (const file of ['server/lead.js', 'server/confirm-email.js']) {
  test(`${file}: niciun console.* cu variabile de date personale`, () => {
    const calls = consoleCalls(read(file));
    for (const c of calls) {
      if (ALLOWED.has(c.text)) continue;
      assert.ok(!PERSONAL.test(expressionsOnly(c.text)), `${file}:${c.line} loghează posibile date personale: ${c.text}`);
    }
  });
}

test('plasa de log: detectează un apel cu date personale (autotest)', () => {
  const bad = consoleCalls("console.log(`lead ${lead.email}`);\nconsole.warn('x', ip);\n");
  assert.equal(bad.length, 2);
  assert.ok(bad.every((c) => PERSONAL.test(expressionsOnly(c.text))));
  const ok = consoleCalls("console.error('lead: Resend a esuat pentru email', err);\n");
  assert.ok(!PERSONAL.test(expressionsOnly(ok[0].text)));
});

// Fara baza de date: serverul nu are binding, interogari SQL si nu pastreaza date personale (politica juridica vine in M2).
test('server/lead.js nu foloseste baza de date (D1/SQL) si nu stocheaza cererea', () => {
  const src = read('server/lead.js');
  assert.ok(!/\bLEADS_DB\b|\.prepare\(|\bINSERT\b|\bSELECT\b|d1_databases/i.test(src), 'nicio urma de baza de date in server/lead.js');
});
