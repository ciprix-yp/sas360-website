// Serviciile live (T14a): poarta D9 pe harta reală, subsetul Markdown al paginilor și href-ul CTA cu `serviciu`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFrontmatter } from 'astro/markdown';
import { gateProblems, selectContent } from '../src/lib/content-gate.ts';
import { ROUTES, isLive, pathFor } from '../src/i18n/routes.ts';
import { parseBlocks, parseInline, parsePage, slugify } from '../src/lib/md-lite.js';
import { interestHref } from '../src/lib/home-links.js';
import { GRUPE_SERVICII } from '../src/lib/content-schemas.ts';
import { serviceLabels } from '../src/lib/service-labels.ts';

const e = (collection, key, stare) => ({ collection, key, lang: 'ro', stare });
const where = { contactPath: '', homePath: '/' };

test('rutele services și service sunt live în RO și planned în EN', () => {
  assert.ok(isLive('services', 'ro') && isLive('service', 'ro'));
  assert.ok(!isLive('services', 'en') && !isLive('service', 'en'));
  assert.equal(pathFor('service', 'ro', { slug: 'arhitectura' }), '/servicii/arhitectura/');
});

test('poarta, harta reală: în producție ciornele de servicii opresc build-ul; aprobate trec; preview nu blochează', () => {
  const pages = [e('pages', 'home', 'aprobat'), e('pages', 'privacy', 'aprobat'), e('pages', 'cookies', 'aprobat'), e('pages', '404', 'aprobat'), e('pages', 'services', 'aprobat')];
  const draft = [...pages, e('services', 'arhitectura', 'de-validat'), e('services', 'topografie', 'de-validat')];
  assert.match(gateProblems(draft, 'production', ROUTES).join('\n'), /colecția „services”/);
  assert.deepEqual(gateProblems(draft, 'preview', ROUTES), []);
  const approved = [...pages, e('services', 'arhitectura', 'aprobat'), e('services', 'topografie', 'de-validat')];
  assert.deepEqual(gateProblems(approved, 'production', ROUTES), []);
  assert.deepEqual(selectContent(approved, 'services', 'ro', 'production', ROUTES).map((x) => x.key), ['arhitectura']);
  assert.equal(selectContent(approved, 'services', 'ro', 'preview', ROUTES).length, 2);
  const noHub = approved.filter((x) => x.key !== 'services');
  assert.match(gateProblems(noHub, 'production', ROUTES).join('\n'), /pages\/services\.ro\.md lipsește/);
});

test('CTA cu serviciu: valori permise, URL-ul rămâne bine format; valoare nepermisă sau interes greșit aruncă', () => {
  assert.equal(interestHref('oferta', where, 'arhitectura'), '/?interes=oferta&serviciu=arhitectura#contact');
  assert.equal(interestHref('oferta', { contactPath: '/contact/', homePath: '/' }, 'nu-stiu'), '/contact/?interes=oferta&serviciu=nu-stiu');
  assert.throws(() => interestHref('oferta', where, 'x&y=1'), /serviciu necunoscut/);
  assert.throws(() => interestHref('educatie', where, 'topografie'), /doar cu interes=oferta/);
  assert.equal(interestHref('oferta', where), '/?interes=oferta#contact');
});

test('md-lite: blocuri, liste, îngroșat și linkuri interne; `<` rămâne text', () => {
  const blocks = parseBlocks('# T\n\nUn **bold** și [link](/servicii/x/) <b>.\n\n- a\n- b\n\n1. unu\n2. doi\n\n## S\ntext\nîn două rânduri');
  assert.deepEqual(blocks.map((b) => b.type), ['h1', 'p', 'ul', 'ol', 'h2', 'p']);
  assert.deepEqual(parseInline('x **b** [l](/servicii/?a=1#z)'), [
    { type: 'text', text: 'x ' }, { type: 'strong', text: 'b' }, { type: 'text', text: ' ' }, { type: 'link', text: 'l', href: '/servicii/?a=1#z' },
  ]);
  assert.equal(slugify('Ce să ne scrii ca să primești o ofertă'), 'ce-sa-ne-scrii-ca-sa-primesti-o-oferta');
  assert.throws(() => parsePage('fără titlu'), /exact un/);
});

test('md-lite, securitate: căile care ies din origine (backslash, //, userinfo, scheme) și linkurile externe se resping', () => {
  for (const href of ['/\\evil.example', '/\\/evil.example', '\\\\evil', '//evil.example', 'https://sas360.ro@evil.example', 'https://evil.example/',
    'https://sas360.ro/servicii/', 'javascript:alert(1)', '/a\u0000b', '/a\u007fb']) {
    assert.throws(() => parseInline(`[x](${href})`), /href nepermis/, JSON.stringify(href));
  }
  assert.deepEqual(parseInline('[x](/servicii/arhitectura/)'), [{ type: 'link', text: 'x', href: '/servicii/arhitectura/' }]);
});

test('md-lite, id-uri de secțiune: `{#id}` explicit; id gol, duplicat, rezervat sau invalid aruncă', () => {
  const page = parsePage('# T\n\n## Arhitectură {#arhitectura}\n\ntext\n\n## Alt titlu');
  assert.deepEqual(page.sections.map((s) => [s.id, s.title]), [['arhitectura', 'Arhitectură'], ['alt-titlu', 'Alt titlu']]);
  assert.throws(() => parsePage('# T\n\n## Titlu {#}'), /id invalid sau gol/);
  assert.throws(() => parsePage('# T\n\n## !!!'), /id invalid sau gol/);
  assert.throws(() => parsePage('# T\n\n## A {#x}\n\n## B {#x}'), /id duplicat/);
  assert.throws(() => parsePage('# T\n\n## A\n\n## a'), /id duplicat/);
  for (const id of ['main-content', 'contact', 'ce-primesti', 'svc-title', 'ceva-title']) {
    assert.throws(() => parsePage(`# T\n\n## A {#${id}}`), /id rezervat/, id);
  }
  assert.throws(() => parsePage('# T\n\n## Contact'), /id rezervat/);
  assert.throws(() => parsePage('# T\n\n## A {#Mare}'), /id invalid/);
});

test('etichetele pe grupă: o singură hartă, cu toate grupele din schemă', () => {
  const labels = serviceLabels('ro');
  assert.deepEqual(Object.keys(labels), [...GRUPE_SERVICII]);
  assert.equal(labels.arhitectura.offer, 'Solicită o ofertă pentru arhitectură');
  assert.equal(labels.topografie.see, 'Vezi serviciile de topografie');
});

test('conținutul real: etichetele [...] ale aprobatorului nu rămân în fișiere, iar corpul se parsează cu un singur h1', () => {
  for (const f of ['pages/services', 'services/arhitectura', 'services/topografie']) {
    const raw = readFileSync(new URL(`../src/content/${f}.ro.md`, import.meta.url), 'utf8');
    const { frontmatter } = parseFrontmatter(raw);
    assert.ok(frontmatter.title, f);
    assert.doesNotMatch(raw, /\[(manual|Ciprian|decizia|producător|sursă|anunț|ANAF)[^\]]*\]/, f);
    const body = raw.replace(/^---\n[\s\S]*?\n---\n/, '');
    const page = parsePage(body);
    assert.ok(page.h1 && page.sections.length >= 3, f);
    assert.ok(!page.sections.some((s) => s.id === 'ce-primesti'), `${f}: „Ce primești” vine din șablon, nu din corp`);
    assert.doesNotMatch(body, /\/contact\/|\/tehnologii\//, `${f}: fără linkuri spre rute planned`);
  }
});
