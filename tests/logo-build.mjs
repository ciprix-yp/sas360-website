// Sigla în antet și în subsol, pe dist-ul real: linkul spre Acasă are numele accesibil „SAS 360” (text ascuns vizual), SVG-ul e
// decorativ (aria-hidden, fără <title> care ar dubla numele), culoarea vine din `currentColor` (fără negru fix), iar dimensiunile
// sunt fixe (înălțime + aspect-ratio în CSS), deci fără salt de aspect.
// NU are sufixul .test.mjs: e importat din capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openBuild, textFiles } from './legal-build.mjs';

const SR_NAME = /<span class="sr-only"[^>]*>SAS 360<\/span>/;
const home = () => readFileSync(join(openBuild(), 'index.html'), 'utf8');
const between = (html, open, close) => {
  const start = html.indexOf(open);
  assert.ok(start >= 0, `lipsește ${open}`);
  const end = html.indexOf(close, start);
  assert.ok(end >= 0, `lipsește ${close} după ${open}`);
  return html.slice(start, end);
};

test('antet: linkul spre Acasă are numele „SAS 360”, simbolul și sigla întreagă ca SVG decorativ, în currentColor', { timeout: 300_000 }, () => {
  const html = home();
  const link = between(html, '<a href="/" class="nav-home', '</a>');
  assert.match(link, SR_NAME, 'numele accesibil');
  assert.ok(!/\sid=/.test(link), 'fără id-uri din fișierul de brand (ar fi duplicate)');
  const svgs = [...link.matchAll(/<svg\b[^>]*>/g)].map((m) => m[0]);
  assert.equal(svgs.length, 2, 'simbolul (sub 40rem) și sigla întreagă');
  for (const tag of svgs) {
    assert.match(tag, /aria-hidden="true"/);
    assert.match(tag, /focusable="false"/);
    assert.ok(!/\sroles?=|\swidth=|\sheight=/.test(tag), 'dimensiunile le dă CSS-ul');
  }
  assert.match(svgs[0], /class="logo-symbol"/);
  assert.match(svgs[1], /class="logo-full"/);
  assert.ok(!link.includes('<title'), 'fără <title> în SVG inline');
  assert.ok(!/#000|fill="(?!currentColor)/i.test(link), 'fără culori fixe');
  assert.ok(/fill="currentColor"/.test(link));
});

test('antet: CSS-ul fixează înălțimea și aspect-ratio-ul siglei (fără CLS) și schimbă simbolul cu sigla întreagă de la 40rem', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const sheets = textFiles(dir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(f, 'utf8')).join('\n');
  // CSS-ul din dist e minificat (spații scoase, `649.5463` rotunjit la `649.546`): tiparele țin cont de asta.
  assert.match(sheets, /\.logo-full\{[^}]*aspect-ratio:649\.5\d*\/129\.0\d*/, 'sigla întreagă: aspect-ratio din viewBox');
  assert.match(sheets, /\.logo-symbol\{aspect-ratio:243\/162\}/, 'simbolul: aspect-ratio din viewBox');
  assert.match(sheets, /\.logo-symbol[^{]*\{[^}]*height:2\.5rem/, 'înălțime fixă');
  assert.match(sheets, /@media \(width>=40rem\)\{[^@]*\.logo-symbol\{display:none\}/, 'de la 40rem simbolul se ascunde');
});

test('subsol: sigla în currentColor = text-fg-inverse, cu numele „SAS 360”', { timeout: 300_000 }, () => {
  const footer = between(home(), '<footer', '</footer>');
  const link = between(footer, '<a href="/" class="logo-link', '</a>');
  assert.match(link, /text-fg-inverse/);
  assert.match(link, SR_NAME);
  assert.match(link, /<svg\b[^>]*aria-hidden="true"[^>]*class="logo-full"/);
  assert.ok(/fill="currentColor"/.test(link));
});
