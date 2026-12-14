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

test('dist: CSS-ul final are tokenii și cele cinci @font-face, fără Barlow și fără paleta veche', () => {
  const dir = openBuild();
  const cssDir = join(dir, '_astro');
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n');
  assert.ok(!css.includes('Barlow'));
  for (const name of ['--color-surface:', '--color-fg:', '--color-accent:', '--nav-h:', '--font-sans:']) assert.ok(css.includes(name), name);
  assert.equal((css.match(/@font-face\s*\{[^}]*url\(/g) ?? []).length, 5);
  for (const old of ['--color-ink', '--color-charcoal', '--color-sand', '--color-cream']) assert.ok(!css.includes(old), old);
});

test('dist: exact cinci fișiere de font, ≤ 110 KB în total, fără Barlow; preload și theme-color pe toate paginile', () => {
  const dir = openBuild();
  const fonts = readdirSync(join(dir, 'fonts')).filter((f) => f.endsWith('.woff2'));
  assert.equal(fonts.length, 5, fonts.join(', '));
  assert.ok(!fonts.some((f) => f.includes('barlow')));
  const total = fonts.reduce((sum, f) => sum + statSync(join(dir, 'fonts', f)).size, 0);
  assert.ok(total <= 110 * 1024, `${total} octeți`);
  for (const page of PAGES) {
    const html = read(dir, page);
    assert.ok(html.includes('<meta name="theme-color" content="#F5F7FA"'), `${page}: theme-color`);
    assert.ok(html.includes('href="/fonts/inter-400.woff2"') && html.includes('href="/fonts/space-grotesk-700.woff2"'), `${page}: preload`);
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
