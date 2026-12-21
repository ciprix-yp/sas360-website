// Textul din paginile legale = textul avizat v1.2, varianta fără Google Analytics (tests/fixtures/legal-v1.2-fara-ga.md).
// NU are sufixul .test.mjs: e importat din capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie.
// Se compară textul vizibil al paginilor, bloc cu bloc (titlu, paragraf, element de listă, celulă de tabel), cu spațiile
// strânse la unul singur, plus structura (numărul de <p>, <li>, <tr> pe secțiune). Datele firmei din fixture (valorile
// din src/lib/firm.js) se înlocuiesc cu cele ale build-ului de test (FILLED).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FILLED, LEGAL_PAGES, filledBuild, read } from './legal-build.mjs';
import { decodeEntities } from './html-helpers.mjs';
import { visibleText } from '../src/lib/build-guards.js';
import { FIRMA_STRADA_NUME, firmFileValues } from '../src/lib/firm.js';

const FIXTURE = readFileSync(fileURLToPath(new URL('./fixtures/legal-v1.2-fara-ga.md', import.meta.url)), 'utf8');
const FORBIDDEN = ['Google', 'Analytics', 'Setări cookies', 'banner'];
const BODY_START = '<div class="font-sans text-fg-muted text-body space-y-8"';
const BODY_END = '<div class="mt-14';
// Maparea pagină -> parte din fixture e explicită; paginile legale vin din build (LEGAL_PAGES), iar o pagină nouă o strică.
const FIXTURE_PART = { 'legal/confidentialitate/index.html': 'privacy', 'legal/cookies/index.html': 'cookies' };
// Etichetele care încep un bloc de text; cele inline (strong, a) nu pun separator.
const BLOCK_TAGS = new Set(['h2', 'p', 'li', 'th', 'td']);

const squeeze = (s) => s.replace(/\s+/g, ' ').trim();

/** Fixture-ul fără comentariul de început, împărțit pe cele două titluri `## `. */
function fixtureParts() {
  const body = FIXTURE.slice(FIXTURE.indexOf('-->') + 3);
  const [, privacy, cookies] = body.split(/^## .*$/m);
  return { privacy, cookies };
}

/** Valorile reale ale firmei din fixture, înlocuite cu cele de test din build. */
function withTestFirm(text) {
  const real = firmFileValues();
  return Object.keys(FILLED).reduce((out, name) => out.replaceAll(real[name], FILLED[name]), text);
}

/** Fără formatare markdown: `**`, linkuri. */
const unformat = (s) => s.replaceAll('**', '').replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1');

/**
 * Markdown-ul fixture-ului ca blocuri de text și structură pe secțiune (secțiunile încep la `### `; fără titluri,
 * toată partea e o secțiune). Rândurile de tabel dau câte un bloc pe celulă.
 * @returns {{ blocks: string[], sections: { p: number, li: number, tr: number }[] }}
 */
function expectedFrom(markdown) {
  const blocks = [];
  const sections = [];
  for (const line of markdown.split('\n')) {
    if (line.trim() === '' || /^\|[\s|-]+\|$/.test(line)) continue;
    const heading = line.match(/^### (.*)$/);
    if (heading || sections.length === 0) sections.push({ p: 0, li: 0, tr: 0 });
    const section = sections.at(-1);
    if (heading) blocks.push(squeeze(unformat(heading[1])));
    else if (line.startsWith('|')) {
      section.tr += 1;
      for (const cell of line.split('|').slice(1, -1)) blocks.push(squeeze(unformat(cell)));
    } else if (line.startsWith('- ')) {
      section.li += 1;
      blocks.push(squeeze(unformat(line.slice(2))));
    } else {
      section.p += 1;
      blocks.push(squeeze(unformat(line)));
    }
  }
  return { blocks: blocks.map((b) => withTestFirm(b)), sections };
}

/** Corpul paginii legale (între data publicării și linkul de întoarcere). */
function pageBodyHtml(html) {
  const start = html.indexOf(BODY_START);
  const end = html.indexOf(BODY_END);
  assert.ok(start !== -1 && end > start, 'corpul paginii legale nu a fost găsit');
  return html.slice(start, end);
}

/** Blocurile de text ale paginii: fiecare etichetă de bloc deschisă pune un separator, cele inline nu. */
function pageBlocks(bodyHtml) {
  const pieces = visibleTextPieces(bodyHtml);
  return pieces.map((p) => squeeze(decodeEntities(p))).filter((p) => p !== '');
}

function visibleTextPieces(bodyHtml) {
  const out = [];
  let current = '';
  const parts = bodyHtml.split('<');
  current += parts[0];
  for (const part of parts.slice(1)) {
    const name = part.match(/^\/?([a-z0-9]+)/i)?.[1]?.toLowerCase() ?? '';
    if (BLOCK_TAGS.has(name)) {
      out.push(current);
      current = '';
    }
    current += part.slice(part.indexOf('>') + 1);
  }
  out.push(current);
  return out;
}

/** Numărul de etichete deschise cu numele dat, într-un fragment de HTML. */
function countTags(html, name) {
  return html.split('<').slice(1).filter((part) => (part.match(/^([a-z0-9]+)/i)?.[1] ?? '').toLowerCase() === name).length;
}

test('paginile legale iterate din build au fiecare partea lor din fixture', { timeout: 300_000 }, () => {
  assert.deepEqual([...LEGAL_PAGES].sort(), Object.keys(FIXTURE_PART).sort());
});

test('textul din paginile legale = ciorna avizată v1.2, varianta fără Google Analytics (bloc cu bloc)', { timeout: 300_000 }, () => {
  const dir = filledBuild();
  const parts = fixtureParts();
  for (const page of LEGAL_PAGES) {
    const expected = expectedFrom(parts[FIXTURE_PART[page]]);
    assert.ok(expected.blocks.length >= 3, `${page}: fixture-ul s-a citit`);
    assert.deepEqual(pageBlocks(pageBodyHtml(read(dir, page))), expected.blocks, `${page}: textul vizibil diferă de textul avizat`);
  }
});

test('structura paginilor legale = a fixture-ului: <p>, <li>, <tr> pe secțiune', { timeout: 300_000 }, () => {
  const dir = filledBuild();
  const parts = fixtureParts();
  for (const page of LEGAL_PAGES) {
    const expected = expectedFrom(parts[FIXTURE_PART[page]]);
    const sections = pageBodyHtml(read(dir, page)).split('<section').slice(1);
    assert.equal(sections.length, expected.sections.length, `${page}: numărul de secțiuni`);
    const actual = sections.map((s) => ({ p: countTags(s, 'p'), li: countTags(s, 'li'), tr: countTags(s, 'tr') }));
    assert.deepEqual(actual, expected.sections, `${page}: structura pe secțiune`);
  }
});

test('îngroșarea din pagini = îngroșarea din ciornă (aceleași fragmente, în aceeași ordine)', { timeout: 300_000 }, () => {
  const dir = filledBuild();
  const parts = fixtureParts();
  const boldIn = (md) => [...md.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => squeeze(withTestFirm(m[1])));
  const strongIn = (html) => {
    const out = [];
    for (const part of pageBodyHtml(html).split('<strong').slice(1)) out.push(squeeze(decodeEntities(part.slice(part.indexOf('>') + 1, part.indexOf('</strong')))));
    return out;
  };
  assert.ok(boldIn(parts.privacy).length >= 10, 'fixture-ul are fragmentele îngroșate');
  for (const page of LEGAL_PAGES) {
    assert.deepEqual(strongIn(read(dir, page)), boldIn(parts[FIXTURE_PART[page]]), page);
  }
});

test('paginile legale: fără Google, Analytics, „Setări cookies”, banner; fără banner de cookies în pagină', { timeout: 300_000 }, () => {
  const dir = filledBuild();
  for (const page of LEGAL_PAGES) {
    const body = decodeEntities(visibleText(read(dir, page)));
    for (const word of FORBIDDEN) assert.ok(!body.toLowerCase().includes(word.toLowerCase()), `${page} conține „${word}”`);
  }
  for (const word of FORBIDDEN) assert.ok(!FIXTURE.slice(FIXTURE.indexOf('-->')).toLowerCase().includes(word.toLowerCase()), `fixture-ul conține „${word}”`);
});

test('identificarea firmei (Legea 365/2002): strada sediului apare doar în politica de confidențialitate, secțiunea 1', { timeout: 300_000 }, () => {
  const dir = filledBuild();
  const policy = squeeze(decodeEntities(visibleText(read(dir, 'legal/confidentialitate/index.html'))));
  const section1 = policy.slice(policy.indexOf('1. Cine suntem'), policy.indexOf('2. Ce date folosim'));
  for (const name of ['FIRMA_DENUMIRE', 'FIRMA_SEDIU', 'FIRMA_RC', 'FIRMA_CUI']) {
    assert.ok(section1.includes(FILLED[name]), `secțiunea 1 are ${name}`);
  }
  // strada reală (din fixture) apare o singură dată în text, în secțiunea 1; în pagini stă valoarea de test
  assert.ok(FIXTURE.includes(FIRMA_STRADA_NUME), 'fixture-ul are strada din ciornă (secțiunea 1)');
  assert.equal(FIXTURE.split(FIRMA_STRADA_NUME).length - 1, 1, 'strada apare o singură dată în text');
});
