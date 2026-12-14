// Teste de build pe dist/ pentru stiluri și fonturi (docs/design/implementare-B.md §4.6, §1.3). NU are sufixul
// .test.mjs: e importat din capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie.
//
// CSP-ul din public/_headers are `style-src 'self'`: un element <style> în pagină e blocat în producție, fără nicio
// eroare de build. Cu `build.inlineStylesheets: 'never'` toate stilurile ies în fișiere; testul pică dacă vreo pagină
// HTML conține un element <style>. Atributele `style=` NU se testează: `style-src-attr 'unsafe-inline'` le permite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { openBuild, PAGES, textFiles, read } from './legal-build.mjs';
import { stripHtmlComments } from './html-helpers.mjs';

/** Există un element <style> (început de tag, nu text) într-un HTML, fără comentarii? */
export function hasStyleElement(html) {
  const text = stripHtmlComments(html).toLowerCase();
  for (let i = text.indexOf('<style'); i !== -1; i = text.indexOf('<style', i + 1)) {
    const next = text[i + 6];
    if (next === undefined || next === '>' || next === '/' || /\s/.test(next)) return true;
  }
  return false;
}

/**
 * Elementele <script> fără `src` care NU sunt permise: orice script executabil inline e blocat de CSP (`script-src 'self'`).
 * Permise: `type="application/ld+json"` (date, nu cod) și `type="application/json"` cu id-ul `form-texts` (textele formularului).
 * @param {string} html
 * @returns {string[]} etichetele de deschidere nepermise
 */
export function disallowedInlineScripts(html) {
  const text = stripHtmlComments(html);
  const out = [];
  for (const m of text.matchAll(/<script\b([^>]*)>/gi)) {
    const attrs = m[1];
    // `(?:^|\s)`, nu `\b`: `data-src=` și `data-type=` nu sunt `src=` și `type=`.
    if (/(?:^|\s)src\s*=/i.test(attrs)) continue;
    const type = /(?:^|\s)type\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1]?.toLowerCase();
    const id = /(?:^|\s)id\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1];
    if (type === 'application/ld+json') continue;
    if (type === 'application/json' && id === 'form-texts') continue;
    out.push(m[0]);
  }
  return out;
}

test('dist: niciun <script> fără src în pagini, în afara JSON-LD și a #form-texts (CSP script-src \'self\')', () => {
  const dir = openBuild();
  const pages = textFiles(dir).filter((p) => p.endsWith('.html'));
  assert.ok(pages.length >= 4, `doar ${pages.length} pagini în dist`);
  const bad = pages.flatMap((p) => disallowedInlineScripts(readFileSync(p, 'utf8')).map((tag) => `${p}: ${tag}`));
  assert.deepEqual(bad, [], `script inline nepermis:\n${bad.join('\n')}`);
});

test('ajutor: disallowedInlineScripts permite src, JSON-LD și #form-texts; prinde is:inline, module inline și alt JSON', () => {
  assert.deepEqual(disallowedInlineScripts('<script type="module" src="/_astro/a.js"></script><script src="/x.js" defer></script>'), []);
  assert.deepEqual(disallowedInlineScripts('<script type="application/ld+json">{}</script><script type="application/json" id="form-texts">{}</script>'), []);
  assert.deepEqual(disallowedInlineScripts('<script>alert(1)</script>'), ['<script>']);
  assert.deepEqual(disallowedInlineScripts('<SCRIPT type="module">x</SCRIPT>'), ['<SCRIPT type="module">']);
  assert.deepEqual(disallowedInlineScripts('<script is:inline>x</script>'), ['<script is:inline>']);
  assert.deepEqual(disallowedInlineScripts('<script type="application/json" id="altceva">{}</script>'), ['<script type="application/json" id="altceva">']);
  assert.deepEqual(disallowedInlineScripts('<script type="text/javascript">x</script>'), ['<script type="text/javascript">']);
  assert.deepEqual(disallowedInlineScripts('<script data-src="/x.js">x</script>'), ['<script data-src="/x.js">'], 'data-src nu e src');
  assert.deepEqual(disallowedInlineScripts('<script data-type="application/ld+json">x</script>'), ['<script data-type="application/ld+json">'], 'data-type nu e type');
  assert.deepEqual(disallowedInlineScripts('<!-- <script>x</script> --><p>script</p>'), [], 'comentariile se ignoră');
});

test('dist: niciun element <style> în nicio pagină HTML (CSP style-src \'self\')', () => {
  const dir = openBuild();
  const pages = textFiles(dir).filter((p) => p.endsWith('.html'));
  assert.ok(pages.length >= 4, `doar ${pages.length} pagini în dist`);
  const bad = pages.filter((p) => hasStyleElement(readFileSync(p, 'utf8')));
  assert.deepEqual(bad, [], `<style> în: ${bad.join(', ')}`);
});

test('dist: aceleași patru pagini, fiecare cu foaia de stil ca fișier din /_astro/', () => {
  const dir = openBuild();
  for (const page of PAGES) {
    assert.ok(existsSync(join(dir, page)), page);
    const html = read(dir, page);
    const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(sheets.length >= 1, `${page}: nicio foaie de stil legată`);
    for (const href of sheets) {
      assert.ok(href.startsWith('/_astro/') && href.endsWith('.css'), `${page}: ${href}`);
      assert.ok(existsSync(join(dir, href)), `${page}: lipsește ${href}`);
    }
  }
});

test('dist: CSS-ul final are tokenii și cele șase @font-face, fără Barlow și fără paleta veche', () => {
  const dir = openBuild();
  const cssDir = join(dir, '_astro');
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n');
  assert.ok(!css.includes('Barlow'));
  for (const name of ['--color-surface:', '--color-fg:', '--color-accent:', '--nav-h:', '--font-sans:']) assert.ok(css.includes(name), name);
  assert.equal((css.match(/@font-face\s*\{[^}]*url\(/g) ?? []).length, 6);
  for (const old of ['--color-ink', '--color-charcoal', '--color-sand', '--color-cream']) assert.ok(!css.includes(old), old);
});

test('dist: exact șase fișiere de font (4 subseturi + Plex latin și latin-ext), ≤ 110 KB, fără Barlow; preload și theme-color', () => {
  const dir = openBuild();
  const fonts = readdirSync(join(dir, 'fonts')).filter((f) => f.endsWith('.woff2'));
  assert.equal(fonts.length, 6, fonts.join(', '));
  assert.ok(fonts.every((f) => f.includes('.v1.')), 'nume cu versiune (servite immutable)');
  assert.ok(!fonts.some((f) => f.includes('barlow')));
  const total = fonts.reduce((sum, f) => sum + statSync(join(dir, 'fonts', f)).size, 0);
  assert.ok(total <= 110 * 1024, `${total} octeți`);
  for (const page of PAGES) {
    const html = read(dir, page);
    assert.ok(html.includes('<meta name="theme-color" content="#F5F7FA"'), `${page}: theme-color`);
    assert.ok(html.includes('href="/fonts/inter-400.v1.woff2"') && html.includes('href="/fonts/space-grotesk-700.v1.woff2"'), `${page}: preload`);
    assert.equal((html.match(/rel="preload"/g) ?? []).length, 2, `${page}: exact două preload-uri`);
  }
});

test('ajutor: hasStyleElement vede <style>, <STYLE media>, <style/>, ignoră comentarii și cuvântul „style” din text', () => {
  assert.ok(hasStyleElement('<head><style>a{}</style></head>'));
  assert.ok(hasStyleElement('<STYLE media="print">a{}</STYLE>'));
  assert.ok(hasStyleElement('<style\n>a{}</style>'));
  assert.ok(!hasStyleElement('<!-- <style>a{}</style> --><p style="color:red">stylesheet style</p>'));
  assert.ok(!hasStyleElement('<link rel="stylesheet" href="/_astro/a.css"><styles-x>'));
});
