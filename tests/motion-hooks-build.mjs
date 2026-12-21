// Pe dist-ul real: fiecare bloc de text din `main`, fără hero, are un hook de mișcare (el sau un strămoș), deci nimic
// nu rămâne static lângă ceva care se mișcă (audit MAJOR-1, regula de coregrafie 4). NU are sufixul .test.mjs: e importat din
// capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { openBuild } from './legal-build.mjs';

// Paginile se derivă din dist (toate `*.html`), cu excluderi explicite: legale, 404 și /contact/ (static intenționat: formularul
// se folosește imediat, vezi testul din dist-styles-build.mjs). O pagină nouă intră singură în gardă.
const EXCLUDED = /^(?:404\.html|legal\/|contact\/)/;
/** @param {string[]} relPaths căi relative la dist, cu `/` */
export const selectPages = (relPaths) => relPaths.filter((p) => p.endsWith('.html') && !EXCLUDED.test(p)).sort();

// `div` cu un `a.btn` / `.link` copil direct (un rând de acțiuni) e un bloc ca `p`: se verifică la închidere.
// `figure` la fel: cadrul „Panoul” (poziționat, `sticky`) nu se mișcă el, ci poza (`data-reveal-media`) și legenda din el;
// de aceea și `figcaption` e bloc, iar o `figure` fără niciun hook înăuntru sau deasupra pică.
const BLOCKS = new Set(['p', 'ul', 'ol', 'h2', 'h3', 'figcaption', 'blockquote']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'use', 'stop']);
const HOOK = /\sdata-reveal(?:-item|-stagger|-media|-media-group)?(?=[\s=>/]|$)/;
const CLASS_ATTR = /\sclass\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const classes = (attrs) => (CLASS_ATTR.exec(attrs)?.slice(1).find((v) => v !== undefined) ?? '').split(/\s+/);

/**
 * Blocurile de text fără hook din `main`, în afara hero-ului. Hero = secțiunea cu clasa `svc-hero` sau cu un H1 (nu poziția).
 * Intră și blocurile din `main` din afara secțiunilor. Parser minimal pentru HTML-ul Astro (bine format).
 * @param {string} html
 * @returns {string[]}
 */
export function unhookedBlocks(html) {
  const start = html.indexOf('<main');
  const main = html.slice(start, html.indexOf('</main', start));
  const stack = [];
  let sectionIndex = -1;
  const heroSections = new Set();
  const found = [];
  const report = (entry, raw) => {
    if (!entry.hooked) found.push({ section: entry.sectionIndex, text: `${entry.tag}: ${raw.slice(0, 100)}` });
  };
  for (const m of main.matchAll(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    const [raw, closing, name, attrs] = m;
    if (!name) continue;
    const tag = name.toLowerCase();
    if (closing) {
      const at = stack.findLastIndex((e) => e.tag === tag);
      if (at === -1) continue;
      const closed = stack[at];
      if ((tag === 'div' && closed.hasAction) || (tag === 'figure' && !closed.hookedMedia)) report(closed, closed.raw);
      stack.length = at;
      continue;
    }
    const cls = classes(attrs);
    const parent = stack.at(-1);
    // Formularul de înscriere (învelișul `#inscriere`) e static ca pe /contact/: se folosește imediat, nu se animă.
    const staticForm = tag === 'div' && /\sid="inscriere"/.test(attrs);
    const entry = { tag, raw, hooked: staticForm || HOOK.test(` ${attrs}`) || stack.some((e) => e.hooked), hasAction: false };
    if (tag === 'section') sectionIndex += 1;
    entry.sectionIndex = tag === 'section' ? sectionIndex : (stack.findLast((e) => e.tag === 'section')?.sectionIndex ?? -1);
    if (tag === 'h1' || cls.includes('svc-hero')) heroSections.add(entry.sectionIndex);
    if (parent?.tag === 'div' && ((tag === 'a' && cls.includes('btn')) || cls.includes('link'))) parent.hasAction = true;
    // Doar poza contează pentru `figure`: o legendă animată lângă o poză statică tot pică.
    if (/\sdata-reveal-media(?=[\s=>/]|$)/.test(` ${attrs}`)) for (const e of stack) if (e.tag === 'figure') e.hookedMedia = true;
    if (BLOCKS.has(tag)) report(entry, raw);
    if (!VOID.has(tag) && !raw.endsWith('/>')) stack.push(entry);
  }
  return found.filter((f) => !heroSections.has(f.section)).map((f) => f.text);
}

test('mișcare: fiecare bloc de text din main (fără hero) are hook de mișcare, pe dist', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const pages = selectPages(readdirSync(dir, { recursive: true }).map((p) => String(p).split('\\').join('/')));
  assert.ok(pages.includes('index.html') && pages.length >= 5, pages.join());
  for (const page of pages) {
    const html = readFileSync(join(dir, page), 'utf8');
    assert.deepEqual(unhookedBlocks(html), [], `${page}: blocuri fără hook de mișcare`);
  }
});

test('mișcare: selectPages ia toate paginile *.html și exclude legalele, 404 și /contact/', () => {
  const all = ['index.html', '404.html', 'contact/index.html', 'legal/cookies/index.html', 'servicii/index.html', 'tehnologii/index.html', 'sitemap.xml', 'x/y.js'];
  assert.deepEqual(selectPages(all), ['index.html', 'servicii/index.html', 'tehnologii/index.html']);
  assert.ok(selectPages([...all, 'workshopuri/index.html']).includes('workshopuri/index.html'));
  assert.ok(selectPages([...all, 'pagina-noua/index.html']).includes('pagina-noua/index.html'));
});

test('mișcare: unhookedBlocks prinde un paragraf fără hook și lasă blocurile cu strămoș cu hook', () => {
  const html =
    '<main><section><h1>hero</h1><p>hero</p></section><section><h2 data-reveal>t</h2><p>gol</p><div data-reveal><p>ok</p></div>' +
    '<ul data-reveal-stagger><li><p>rând</p></li></ul><br><p data-reveal-y="1">fără hook</p></section></main>';
  assert.equal(unhookedBlocks(html).length, 2);
});

test('mișcare: o figure trece dacă poza din ea are hook, iar legenda își are hook-ul ei; altfel pică', () => {
  const wrap = (inner) => `<main><section><h1>t</h1></section><section>${inner}</section></main>`;
  assert.equal(unhookedBlocks(wrap('<figure><div class="photo" data-reveal-media><img src="a"></div><figcaption data-reveal>f</figcaption></figure>')).length, 0);
  assert.equal(unhookedBlocks(wrap('<figure data-reveal><img src="a"><figcaption>f</figcaption></figure>')).length, 0);
  assert.equal(unhookedBlocks(wrap('<figure><div data-reveal-media><img src="a"></div><figcaption>f</figcaption></figure>')).length, 1, 'legenda');
  assert.equal(unhookedBlocks(wrap('<figure><img src="a"><figcaption data-reveal>f</figcaption></figure>')).length, 1, 'poza');
  assert.equal(unhookedBlocks(wrap('<figure><img src="a"></figure>')).length, 1);
});

test('mișcare (MINOR 3): hero-ul se recunoaște după svc-hero sau H1, nu după poziție', () => {
  assert.equal(unhookedBlocks('<main><section class="svc-hero"><p>a</p></section><section><p>b</p></section></main>').length, 1);
  assert.equal(unhookedBlocks('<main><section class="x svc-hero y"><p>a</p></section></main>').length, 0);
  assert.equal(unhookedBlocks('<main><section><h1>t</h1><p>a</p></section><section><p>b</p></section></main>').length, 1);
  // prima secțiune fără H1 și fără svc-hero NU mai e scutită
  assert.equal(unhookedBlocks('<main><section><p>a</p></section></main>').length, 1);
  // un H1 într-o a doua secțiune scutește acea secțiune, nu pe prima
  assert.equal(unhookedBlocks('<main><section><p>a</p></section><section><h1>t</h1><p>b</p></section></main>').length, 1);
});

test('mișcare (MINOR 3): intră și blocurile din main din afara secțiunilor', () => {
  assert.equal(unhookedBlocks('<main><p>x</p><section><h1>t</h1></section></main>').length, 1);
  assert.equal(unhookedBlocks('<main><p data-reveal>x</p><section><h1>t</h1></section></main>').length, 0);
});

test('mișcare (MINOR 3): un div cu a.btn sau .link copil direct e bloc; cu hook (propriu sau de strămoș) nu', () => {
  const wrap = (inner) => `<main><section><h1>t</h1></section><section>${inner}</section></main>`;
  assert.equal(unhookedBlocks(wrap('<div class="row"><a class="btn" href="/">Du-te</a></div>')).length, 1);
  assert.equal(unhookedBlocks(wrap('<div><a class="x link" href="/">Mai mult</a></div>')).length, 1);
  assert.equal(unhookedBlocks(wrap('<div data-reveal><a class="btn" href="/">Du-te</a></div>')).length, 0);
  assert.equal(unhookedBlocks(wrap('<div data-reveal><div><a class="btn" href="/">Du-te</a></div></div>')).length, 0);
  assert.equal(unhookedBlocks(wrap('<div class="row"><a href="/">simplu</a></div>')).length, 0);
});

test('mișcare: fiecare pagină (în afară de prima) are cel puțin un hook de secțiune (nu e un test gol)', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const pages = selectPages(readdirSync(dir, { recursive: true }).map((p) => String(p).split('\\').join('/'))).filter((p) => p !== 'index.html');
  assert.ok(pages.length >= 4, pages.join());
  for (const page of pages) assert.match(readFileSync(join(dir, page), 'utf8'), /data-reveal/, page);
});
