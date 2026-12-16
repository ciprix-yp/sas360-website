// Teste unitare pentru `visibleText` și `normalizeForMatch` (src/lib/build-guards.js), folosite de garda adresei.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeForMatch, pagesWithoutSeat, POLICY_PAGE, POLICY_PAGES, visibleText } from '../src/lib/build-guards.js';

const words = (s) => s.split(/\s+/).filter(Boolean).join(' ');

test('visibleText: scoate script/style, inclusiv cu majuscule, și păstrează textul din jur', () => {
  assert.equal(words(visibleText('<p>a</p><SCRIPT type="x">var s = "ascuns";</SCRIPT><p>b</p>')), 'a b');
  assert.equal(words(visibleText('<Style>.x{}</Style>text')), 'text');
  assert.equal(words(visibleText('<script>x</script >y')), 'y');
});

test('visibleText: script neînchis se taie până la capăt; comentariile dispar', () => {
  assert.equal(words(visibleText('vizibil <script>ascuns <p>nu</p>')), 'vizibil');
  assert.equal(words(visibleText('a<!-- ascuns -->b')), 'ab');
  assert.ok(!visibleText('<!-- x --><p>y</p>').includes('x'));
});

test('visibleText: granița numelui de etichetă (<scripts> nu e <script>) și entitățile rămân nedecodate', () => {
  assert.equal(words(visibleText('<scripts>vizibil</scripts>')), 'vizibil');
  assert.equal(words(visibleText('<styles>vizibil</styles> alt')), 'vizibil alt');
  assert.equal(words(visibleText('<p>a &amp; b</p>')), 'a &amp; b');
});

test('visibleText: title, noscript și template contează ca text vizibil', () => {
  const text = words(visibleText('<title>T</title><noscript>N</noscript><template>M</template>'));
  assert.equal(text, 'T N M');
});

test('normalizeForMatch: litere mici, fără diacritice și sedilă, spații și NBSP strânse', () => {
  assert.equal(normalizeForMatch('Str.  ȚĂRII Româneşti'), 'str. tarii romanesti');
  assert.equal(normalizeForMatch('Ţării'), normalizeForMatch('Țării'));
  assert.equal(normalizeForMatch('Țării'.normalize('NFD')), 'tarii');
});

test('normalizeForMatch: entități (nume, zecimale, hex) și escape-uri \\uXXXX', () => {
  assert.equal(normalizeForMatch('a&nbsp;b'), 'a b');
  assert.equal(normalizeForMatch('&#538;&#259;rii'), 'tarii');
  assert.equal(normalizeForMatch('&#x21A;&#x103;rii'), 'tarii');
  assert.equal(normalizeForMatch('\\u021a\\u0103rii'), 'tarii');
  assert.equal(normalizeForMatch('&amp;nbsp;'), '&nbsp;', 'o singură decodare');
  assert.equal(normalizeForMatch('&necunoscut; &#0;'), '&necunoscut; &#0;', 'entitățile necunoscute rămân');
});

test('normalizeForMatch: entități românești, caractere invizibile, fără moștenire din prototip', () => {
  assert.equal(normalizeForMatch('Laz&abreve;r de Purc&abreve;re&tcedil;i'), 'lazar de purcareti');
  assert.equal(normalizeForMatch('&Abreve;&ICIRC;&Scedil;'), 'ais', 'căutarea ignoră majusculele');
  assert.equal(normalizeForMatch('Pur­că​re‍ți'), 'purcareti');
  assert.equal(normalizeForMatch('&constructor; &__proto__; &toString;'), '&constructor; &__proto__; &tostring;');
});

test('pagesWithoutSeat: politica e exclusă, celelalte pagini rămân', () => {
  assert.ok(POLICY_PAGES.has(POLICY_PAGE));
  const pages = ['index.html', POLICY_PAGE, 'contact/index.html', 'en/legal/privacy/index.html', '404.html'];
  assert.deepEqual(pagesWithoutSeat(pages), ['index.html', 'contact/index.html', '404.html']);
  assert.deepEqual(pagesWithoutSeat([]), []);
});
