// md-lite (T14a): cazurile-limită pe care testele din servicii.test.mjs nu le acopereau. Fiecare test a fost scris
// împotriva unei mutații care supraviețuia (QA T14a, mutații pe o copie a repo-ului): schema de href, titlurile `###`,
// lista lipită de paragraf, listele alăturate de tipuri diferite, un singur h1, introducerea față de secțiuni, textul de
// după ultimul token și `**` nedorit-lacom.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseBlocks, parseInline, parsePage, RESERVED_IDS } from '../src/lib/md-lite.js';

test('md-lite: linkurile permise sunt doar căile interne; scheme (http, ftp, mailto) și caracterele ciudate aruncă', () => {
  assert.throws(() => parseInline('[x](http://a.ro/)'), /href nepermis/);
  assert.throws(() => parseInline('[x](ftp://a.ro/)'), /href nepermis/);
  assert.throws(() => parseInline('[x](/a(b)'), /href nepermis/);
  assert.throws(() => parseInline('[x](mailto:a@b.ro)'), /href nepermis/);
  assert.deepEqual(parseInline('[x](/servicii/)'), [{ type: 'link', text: 'x', href: '/servicii/' }]);
});

// Schimbat intenționat în runda 2: `###` nu mai rămâne paragraf în tăcere, oprește build-ul (vezi servicii.test.mjs).
test('md-lite: `###` e respins, iar rândurile unui paragraf se unesc cu un spațiu', () => {
  assert.throws(() => parseBlocks('### Nu e titlu'), /nesuportat/);
  assert.deepEqual(parseBlocks('a\nb\n\nc'), [
    { type: 'p', inline: [{ type: 'text', text: 'a b' }] },
    { type: 'p', inline: [{ type: 'text', text: 'c' }] },
  ]);
});

test('md-lite: lista lipită de paragraf îl încheie pe acesta; liste de tipuri diferite alăturate sunt blocuri separate', () => {
  assert.deepEqual(parseBlocks('intro\n- a\n- b').map((b) => b.type), ['p', 'ul']);
  assert.deepEqual(parseBlocks('- a\n1. b\n2. c\n- d').map((b) => b.type), ['ul', 'ol', 'ul']);
  const [ul] = parseBlocks('- a\n- b');
  assert.equal(ul.type === 'ul' && ul.items.length, 2);
});

test('md-lite: parsePage cere exact un h1; introducerea e separată de secțiuni; titlul secțiunii dă ancora', () => {
  assert.throws(() => parsePage('# A\n\n# B'), /exact un/);
  const page = parsePage('# T\n\nintro\n\n## Prima secțiune\n\ncorp\n\n## A doua\n\n- x');
  assert.equal(page.h1, 'T');
  assert.equal(page.intro.length, 1);
  assert.deepEqual(page.sections.map((s) => [s.id, s.title, s.blocks.length]), [['prima-sectiune', 'Prima secțiune', 1], ['a-doua', 'A doua', 1]]);
});

test('md-lite: textul de după ultimul token se păstrează, iar două îngroșate pe un rând rămân separate', () => {
  const out = parseInline('**a** coadă');
  assert.deepEqual(out, [{ type: 'strong', text: 'a' }, { type: 'text', text: ' coadă' }]);
  assert.deepEqual(parseInline('**a** și **b**'), [
    { type: 'strong', text: 'a' }, { type: 'text', text: ' și ' }, { type: 'strong', text: 'b' },
  ]);
  assert.deepEqual(parseInline('doar text'), [{ type: 'text', text: 'doar text' }]);
});

// QA T14a ciclul 2: mutațiile pe sintaxa nesuportată și pe normalizarea href-ului care supraviețuiau rundelor 1-2.
test('md-lite: href-ul se întoarce normalizat (`..` rezolvat), nu așa cum e scris', () => {
  assert.deepEqual(parseInline('[x](/servicii/../x/)'), [{ type: 'link', text: 'x', href: '/x/' }]);
});

test('md-lite: rândul de antet al unui tabel, backslash-ul și marcajul din titluri opresc build-ul (nu rămân text)', () => {
  assert.throws(() => parseBlocks('| a | b |'), /tabel/);
  assert.throws(() => parseBlocks('a \\* b'), /marcaj Markdown/);
  assert.throws(() => parseBlocks('a \\q b'), /marcaj Markdown/);
  assert.throws(() => parseBlocks('## Titlu *x*'), /marcaj Markdown/);
  assert.throws(() => parseBlocks('# Titlu _x_'), /marcaj Markdown/);
  assert.deepEqual(parseBlocks('## Titlu {#id-ul}'), [{ type: 'h2', text: 'Titlu', id: 'id-ul' }]);
});

// T14 runda 3: căile codate și id-urile din layout.
test('md-lite: căile codate %2F, %5C și %2E sunt respinse, indiferent de majuscule', () => {
  for (const enc of ['%2F', '%2f', '%5C', '%5c', '%2E', '%2e']) {
    assert.throws(() => parseInline(`[x](/a${enc}b/)`), /href nepermis/, enc);
  }
  assert.deepEqual(parseInline('[x](/a%20b/)')[0]?.type, 'link');
});

test('md-lite: căile care se normalizează la „//gazdă” (protocol-relativ) sunt respinse; linkul intern normal rămâne', () => {
  for (const href of ['/.//evil.ro', '/..//evil.ro', '/a/..//evil.ro']) {
    assert.throws(() => parseInline(`[x](${href})`), /href nepermis/, href);
  }
  assert.deepEqual(parseInline('[x](/servicii/arhitectura/#cerere)')[0], { type: 'link', text: 'x', href: '/servicii/arhitectura/#cerere' });
  assert.equal(parseInline('[x](/a/./b/)')[0]?.href, '/a/b/');
});

test('md-lite: RESERVED_IDS cuprinde fiecare id static din NavBar, Footer și BaseLayout', () => {
  for (const file of ['components/NavBar.astro', 'components/Footer.astro', 'layouts/BaseLayout.astro']) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    for (const [, id] of source.matchAll(/\sid="([a-z0-9-]+)"/g)) {
      assert.ok(RESERVED_IDS.includes(id) || id.endsWith('-title'), `${file}: id-ul „${id}” lipsește din RESERVED_IDS`);
    }
  }
  assert.throws(() => parsePage('# T\n\n## Footer {#f-legal}\n\ntext'), /id rezervat/);
});
