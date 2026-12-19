// Pe dist-ul real: fiecare bloc de text din `main section`, fără hero, are un hook de mișcare (el sau un strămoș), deci nimic
// nu rămâne static lângă ceva care se mișcă (audit MAJOR-1, regula de coregrafie 4). NU are sufixul .test.mjs: e importat din
// capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openBuild } from './legal-build.mjs';

const PAGES = ['index.html', 'servicii/index.html', 'servicii/arhitectura/index.html', 'servicii/topografie/index.html', 'tehnologii/index.html'];
// /contact/ lipsește intenționat: rămâne complet static (formularul se folosește imediat), vezi testul din dist-styles-build.mjs.
const BLOCKS = new Set(['p', 'ul', 'ol', 'h2', 'h3', 'figure', 'blockquote']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'use', 'stop']);
const HOOK = /\sdata-reveal(?:-item|-stagger|-media|-media-group)?(?=[\s=>/]|$)/;

/** Blocurile de text fără hook din secțiunile lui <main>, în afară de prima (hero). Parser minimal pentru HTML-ul Astro (bine format). */
export function unhookedBlocks(html) {
  const start = html.indexOf('<main');
  const main = html.slice(start, html.indexOf('</main', start));
  const stack = [];
  let sectionIndex = -1;
  const out = [];
  for (const m of main.matchAll(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    const [raw, closing, name, attrs] = m;
    if (!name) continue;
    const tag = name.toLowerCase();
    if (closing) {
      const at = stack.findLastIndex((e) => e.tag === tag);
      if (at !== -1) stack.length = at;
      continue;
    }
    const entry = { tag, hooked: HOOK.test(` ${attrs}`) || stack.some((e) => e.hooked), inSection: false };
    if (tag === 'section') sectionIndex += 1;
    entry.sectionIndex = tag === 'section' ? sectionIndex : (stack.findLast((e) => e.tag === 'section')?.sectionIndex ?? -1);
    if (BLOCKS.has(tag) && entry.sectionIndex > 0 && !entry.hooked) out.push(`${tag}: ${raw.slice(0, 100)}`);
    if (!VOID.has(tag) && !raw.endsWith('/>')) stack.push(entry);
  }
  return out;
}

test('mișcare: fiecare bloc de text din main section (fără hero) are hook de mișcare, pe dist', { timeout: 300_000 }, () => {
  const dir = openBuild();
  for (const page of PAGES) {
    const html = readFileSync(join(dir, page), 'utf8');
    assert.deepEqual(unhookedBlocks(html), [], `${page}: blocuri fără hook de mișcare`);
  }
});

test('mișcare: unhookedBlocks prinde un paragraf fără hook și lasă hero-ul și blocurile cu strămoș cu hook', () => {
  const html =
    '<main><section><p>hero</p></section><section><h2 data-reveal>t</h2><p>gol</p><div data-reveal><p>ok</p></div>' +
    '<ul data-reveal-stagger><li><p>rând</p></li></ul><br><p data-reveal-y="1">fără hook</p></section></main>';
  assert.equal(unhookedBlocks(html).length, 2);
});

test('mișcare: fiecare pagină are cel puțin un hook de secțiune (nu e un test gol)', { timeout: 300_000 }, () => {
  const dir = openBuild();
  for (const page of PAGES.slice(1, 5)) assert.match(readFileSync(join(dir, page), 'utf8'), /data-reveal/, page);
});
