// Textul din paginile legale = textul avizat v1.2, varianta fără Google Analytics (tests/fixtures/legal-v1.2-fara-ga.md).
// NU are sufixul .test.mjs: e importat din capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie.
// Se compară textul vizibil al celor două pagini (fără formatare și fără spații) cu fixture-ul; datele firmei din
// fixture (valorile din src/lib/firm.js) se înlocuiesc cu cele ale build-ului de test (FILLED).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FILLED, filledBuild, read } from './legal-build.mjs';
import { decodeEntities } from './html-helpers.mjs';
import { visibleText } from '../src/lib/build-guards.js';
import { FIRMA_STRADA_NUME, firmFileValues } from '../src/lib/firm.js';

const FIXTURE = readFileSync(fileURLToPath(new URL('./fixtures/legal-v1.2-fara-ga.md', import.meta.url)), 'utf8');
const FORBIDDEN = ['Google', 'Analytics', 'Setări cookies', 'banner'];
const NO_SPACE = /\s+/g;

/** Fixture-ul fără comentariul de început, împărțit pe cele două titluri `## `. */
function fixtureParts() {
  const body = FIXTURE.slice(FIXTURE.indexOf('-->') + 3);
  const [, privacy, cookies] = body.split(/^## .*$/m);
  return { privacy, cookies };
}

/** Markdown-ul ciornei fără formatare: rămâne doar textul, în ordinea din pagină. */
function plain(markdown) {
  return markdown
    .split('\n')
    .filter((line) => !/^\|[\s|-]+\|$/.test(line)) // rândul de separare al tabelului
    .map((line) =>
      line
        .replace(/^#{1,6} /, '')
        .replace(/^- /, '')
        .replaceAll('|', ' ')
        .replaceAll('**', '')
        .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1'),
    )
    .join(' ')
    .replace(NO_SPACE, '');
}

/** Textul vizibil al corpului paginii legale, între data publicării și linkul de întoarcere. */
function pageBody(html) {
  const start = html.indexOf('<div class="font-sans text-fg-muted text-body space-y-8"');
  const end = html.indexOf('<div class="mt-14');
  assert.ok(start !== -1 && end > start, 'corpul paginii legale nu a fost găsit');
  return decodeEntities(visibleText(html.slice(start, end))).replace(NO_SPACE, '');
}

/** Valorile reale ale firmei din fixture, înlocuite cu cele de test din build. */
function withTestFirm(text) {
  const real = firmFileValues();
  return Object.keys(FILLED).reduce((out, name) => out.replaceAll(real[name].replace(NO_SPACE, ''), FILLED[name].replace(NO_SPACE, '')), text);
}

test('textul din paginile legale = ciorna avizată v1.2, varianta fără Google Analytics', { timeout: 300_000 }, () => {
  const dir = filledBuild();
  const { privacy, cookies } = fixtureParts();
  const expected = {
    'legal/confidentialitate/index.html': withTestFirm(plain(privacy)),
    'legal/cookies/index.html': plain(cookies),
  };
  for (const [page, text] of Object.entries(expected)) {
    assert.ok(text.length > 300, `${page}: fixture-ul s-a citit`);
    assert.equal(pageBody(read(dir, page)), text, `${page}: textul vizibil diferă de textul avizat`);
  }
});

test('îngroșarea din pagini = îngroșarea din ciornă (aceleași fragmente, în aceeași ordine)', { timeout: 300_000 }, () => {
  const dir = filledBuild();
  const { privacy, cookies } = fixtureParts();
  const boldIn = (md) => [...md.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => withTestFirm(m[1]).replace(NO_SPACE, ''));
  const strongIn = (html) => {
    const body = html.slice(html.indexOf('<div class="font-sans text-fg-muted text-body space-y-8"'), html.indexOf('<div class="mt-14'));
    const out = [];
    for (const part of body.split('<strong').slice(1)) out.push(decodeEntities(part.slice(part.indexOf('>') + 1, part.indexOf('</strong'))).replace(NO_SPACE, ''));
    return out;
  };
  assert.ok(boldIn(privacy).length >= 10, 'fixture-ul are fragmentele îngroșate');
  assert.deepEqual(strongIn(read(dir, 'legal/confidentialitate/index.html')), boldIn(privacy));
  assert.deepEqual(strongIn(read(dir, 'legal/cookies/index.html')), boldIn(cookies));
});

test('paginile legale: fără Google, Analytics, „Setări cookies”, banner; fără banner de cookies în pagină', { timeout: 300_000 }, () => {
  const dir = filledBuild();
  for (const page of ['legal/confidentialitate/index.html', 'legal/cookies/index.html']) {
    const body = decodeEntities(visibleText(read(dir, page)));
    for (const word of FORBIDDEN) assert.ok(!body.toLowerCase().includes(word.toLowerCase()), `${page} conține „${word}”`);
  }
  for (const word of FORBIDDEN) assert.ok(!FIXTURE.slice(FIXTURE.indexOf('-->')).toLowerCase().includes(word.toLowerCase()), `fixture-ul conține „${word}”`);
});

test('identificarea firmei (Legea 365/2002): strada sediului apare doar în politica de confidențialitate, secțiunea 1', { timeout: 300_000 }, () => {
  const dir = filledBuild();
  const policy = decodeEntities(visibleText(read(dir, 'legal/confidentialitate/index.html'))).replace(NO_SPACE, ' ');
  const section1 = policy.slice(policy.indexOf('1. Cine suntem'), policy.indexOf('2. Ce date folosim'));
  for (const name of ['FIRMA_DENUMIRE', 'FIRMA_SEDIU', 'FIRMA_RC', 'FIRMA_CUI']) {
    assert.ok(section1.includes(FILLED[name]), `secțiunea 1 are ${name}`);
  }
  // strada reală (din fixture) nu apare în build-ul de test: în pagini stă valoarea de test, iar cea reală nu are loc
  assert.ok(FIXTURE.includes(FIRMA_STRADA_NUME), 'fixture-ul are strada din ciornă (secțiunea 1)');
  assert.equal(FIXTURE.split(FIRMA_STRADA_NUME).length - 1, 1, 'strada apare o singură dată în text');
});
