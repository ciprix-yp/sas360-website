// ANPC în subsol (Ordinele 270/2026 și 505/2026), pe dist/: pictograma SAL cu link spre reclamatiisal.anpc.ro și linkul
// spre www.anpc.ro, pe fiecare pagină generată. NU are sufixul .test.mjs: e importat din capture-form.test.mjs, ca
// build-urile `astro build` să ruleze în serie; refolosește build-ul din legal-build.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { relative } from 'node:path';
import { openBuild, read, textFiles } from './legal-build.mjs';
import { attrValues, decodeEntities } from './html-helpers.mjs';

const SAL_IMG = '/img/anpc/sal-pictograma.v1.png';
const SAL_ALT = 'ANPC – Soluționarea Alternativă a Litigiilor (SAL)';
const ANPC_TEXT = 'ANPC – Autoritatea Națională pentru Protecția Consumatorilor';

/** Pagina `<a …>…</a>` care conține `needle` (primul `<a` înaintea lui); șirul de la `<a` la `</a>`. */
function anchors(footer) {
  const out = [];
  for (const m of footer.matchAll(/<a\b[^>]*>[\s\S]*?<\/a\b[^>]*>/gi)) out.push(m[0]);
  return out;
}

test('subsolul fiecărei pagini generate: pictograma SAL cu link spre reclamatiisal.anpc.ro și link spre www.anpc.ro', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const pages = textFiles(dir).filter((p) => p.endsWith('.html')).map((p) => relative(dir, p));
  assert.ok(pages.length >= 5, 'paginile se derivă din build');
  for (const page of pages) {
    const html = read(dir, page);
    const start = html.indexOf('<footer');
    assert.ok(start !== -1, `${page}: are subsol`);
    const footer = html.slice(start, html.indexOf('</footer', start));
    const links = anchors(footer).map((tag) => ({ tag, href: attrValues(tag.slice(0, tag.indexOf('>') + 1), 'href')[0] }));
    const hostOf = (href) => {
      try { return new URL(href).host; } catch { return null; }
    };
    const sal = links.filter((l) => hostOf(l.href) === 'reclamatiisal.anpc.ro');
    assert.equal(sal.length, 1, `${page}: un singur link SAL`);
    assert.equal(new URL(sal[0].href).href, 'https://reclamatiisal.anpc.ro/', `${page}: URL-ul SAL`);
    const img = sal[0].tag.slice(sal[0].tag.indexOf('<img'));
    const imgTag = img.slice(0, img.indexOf('>') + 1);
    assert.deepEqual(attrValues(imgTag, 'src'), [SAL_IMG], `${page}: src`);
    assert.deepEqual(attrValues(imgTag, 'alt'), [SAL_ALT], `${page}: alt`);
    assert.deepEqual(attrValues(imgTag, 'width'), ['201'], `${page}: width`);
    assert.deepEqual(attrValues(imgTag, 'height'), ['50'], `${page}: height`);
    const anpc = links.filter((l) => hostOf(l.href) === 'www.anpc.ro');
    assert.equal(anpc.length, 1, `${page}: un singur link spre www.anpc.ro`);
    assert.equal(new URL(anpc[0].href).href, 'https://www.anpc.ro/', `${page}: URL-ul ANPC`);
    assert.equal(decodeEntities(anpc[0].tag.replace(/<[^>]*>/g, '')).trim(), ANPC_TEXT, `${page}: ancora`);
  }
});
