// Fotografiile generice pe dist-ul real: câte `<img>` are fiecare pagină și cu ce atribute, fără slotul renunțat, fără
// mențiuni de credit, cu CSS-ul de reduced-motion corect. NU are sufixul .test.mjs: e importat din capture-form.test.mjs,
// ca build-urile `astro build` să ruleze în serie. Harta (pagină → fotografii) vine din src/lib/foto.ts, nu se scrie aici.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { openBuild } from './legal-build.mjs';
import { htmlText } from './html-helpers.mjs';
import { declsForSelectors, mediaBodies } from './motion-guard-helpers.mjs';
import { EAGER_FOTO, HOME_COVERS, PLACEMENTS, TRIPTIC, TRIPTIC_EAGER, fotoFiles } from '../src/lib/foto.ts';
import { srcsetOf } from '../src/lib/technologies.ts';

const read = (rel) => readFileSync(join(openBuild(), rel), 'utf8');
const names = (list) => [...list].sort((a, b) => a.localeCompare(b));

/** Pagina din dist → fotografiile așteptate, în ordinea din hartă. */
const PAGES = {
  'index.html': Object.values(HOME_COVERS),
  'servicii/index.html': Object.values(PLACEMENTS.servicii).flat().map((p) => p.foto),
  'servicii/arhitectura/index.html': Object.values(PLACEMENTS.arhitectura).flat().map((p) => p.foto),
  'servicii/topografie/index.html': Object.values(PLACEMENTS.topografie).flat().map((p) => p.foto),
  'tehnologii/index.html': [...TRIPTIC],
};

/** Fotografiile care trebuie să fie eager (primul ecran), din hartă. */
const EAGER = EAGER_FOTO;

const fotoImgs = (html) => (html.match(/<img\b[^>]*>/gi) ?? []).filter((img) => img.includes('/img/foto/'));
const nameOf = (img) => img.match(/\ssrc="\/img\/foto\/([a-z-]+)\.v1\.\d+\.webp"/)?.[1];

test('foto dist: fiecare pagină are fotografiile din hartă, cu width/height, alt vid, srcset, sizes și decoding', { timeout: 300_000 }, () => {
  for (const [file, expected] of Object.entries(PAGES)) {
    const imgs = fotoImgs(read(file));
    assert.deepEqual(names(imgs.map(nameOf)), names(expected), file);
    for (const img of imgs) {
      const name = nameOf(img);
      const files = fotoFiles(name);
      assert.ok(img.includes(` width="${files.width}"`) && img.includes(` height="${files.height}"`), `${file} ${name}: width/height`);
      assert.match(img, /\salt=""/, `${file} ${name}: alt vid`);
      assert.ok(img.includes(` srcset="${srcsetOf(files)}"`), `${file} ${name}: srcset`);
      assert.match(img, /\ssizes="[^"]+"/, `${file} ${name}: sizes`);
      assert.match(img, /\sdecoding="async"/, `${file} ${name}: decoding`);
      // Pe Acasă hero-ul ocupă primul ecran: coperțile (aceleași fișiere ca pe /servicii/) rămân lazy.
      const eager = file !== 'index.html' && EAGER.has(name);
      assert.match(img, eager ? /\sloading="eager"/ : /\sloading="lazy"/, `${file} ${name}: loading`);
      assert.equal(/\sfetchpriority="high"/.test(img), eager, `${file} ${name}: fetchpriority`);
    }
  }
});

test('foto dist: decorative, deci în <div class="photo …">, nu în <figure>; cortina și linia sunt aria-hidden; fără figcaption nou', { timeout: 300_000 }, () => {
  for (const file of Object.keys(PAGES)) {
    const html = read(file);
    const frames = html.match(/<div\b[^>]*\bclass="(?:[^"]*\s)?photo(?:\s[^"]*)?"[^>]*>/gi) ?? [];
    assert.equal(frames.length, PAGES[file].length, `${file}: un înveliș div.photo pe fotografie`);
    for (const m of html.matchAll(/<span\b[^>]*\bclass="photo-(?:curtain|scan)"[^>]*>/gi)) assert.match(m[0], /aria-hidden="true"/, `${file}: ${m[0]}`);
    // Nicio <figure> nu înfășoară o fotografie generică.
    for (const m of html.matchAll(/<figure\b[^>]*>([\s\S]*?)<\/figure\b[^>]*>/gi)) assert.ok(!m[1].includes('/img/foto/'), `${file}: figure cu fotografie generică`);
  }
});

test('foto dist: tripticul are data-reveal-media-group și linia de scanare doar pe ultimul panou; celelalte au data-reveal-media (nu cardurile de pe Acasă)', { timeout: 300_000 }, () => {
  const teh = read('tehnologii/index.html');
  // Tripticul eager (în primul ecran, măsurat) apare direct în starea finală: fără atribut de grup, fără cortine.
  const animated = TRIPTIC_EAGER ? 0 : 1;
  assert.equal((teh.match(/data-reveal-media-group/g) ?? []).length, animated);
  assert.equal((teh.match(/class="photo-scan"/g) ?? []).length, animated);
  assert.equal((teh.match(/class="photo-curtain"/g) ?? []).length, 3 * animated);
  assert.equal((teh.match(/data-reveal-media(?![-\w])/g) ?? []).length, 0, 'panourile nu au tween propriu');
  const home = read('index.html');
  assert.equal((home.match(/data-reveal-media/g) ?? []).length, 0, 'coperțile de pe Acasă intră cu cardul');
  assert.equal((home.match(/class="photo-(?:curtain|scan)"/g) ?? []).length, 0);
  for (const file of ['servicii/index.html', 'servicii/arhitectura/index.html', 'servicii/topografie/index.html']) {
    const html = read(file);
    const lazy = PAGES[file].filter((n) => !EAGER.has(n)).length;
    assert.equal((html.match(/data-reveal-media(?![-\w])/g) ?? []).length, lazy, `${file}: câte un baleiaj pe fotografie care nu e în primul ecran`);
  }
});

test('foto dist: slotul renunțat (acasa-proces) nu există în public/ sau dist/, iar copia din dist are exact fișierele din hartă', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const all = readdirSync(dir, { recursive: true }).map(String);
  assert.deepEqual(all.filter((f) => f.includes('acasa-proces')), []);
  assert.deepEqual(readdirSync(new URL('../public/img/foto', import.meta.url)).filter((f) => f.includes('acasa-proces')), []);
  const built = all.filter((f) => f.startsWith(join('img', 'foto') + '/')).map((f) => f.split('/').at(-1)).sort();
  const expected = Object.keys(PAGES).length > 0 ? readdirSync(new URL('../public/img/foto', import.meta.url)).sort() : [];
  assert.deepEqual(built, expected);
  for (const html of Object.keys(PAGES)) assert.ok(!read(html).includes('acasa-proces'), html);
});

test('foto dist: nicio mențiune de credit, sursă sau fotograf pe paginile cu fotografii', { timeout: 300_000 }, () => {
  for (const file of Object.keys(PAGES)) {
    const html = read(file);
    const lower = html.toLowerCase();
    // Cuvinte generice de credit (numele serviciilor sau al autorilor nu apar nicăieri în repo, nici aici).
    for (const word of ['photo by', 'photo:', 'photographer', 'foto credit', 'sursa foto', 'fotograf:']) assert.ok(!lower.includes(word), `${file}: „${word}”`);
    // Legenda existentă „Foto: SAS 360” aparține fotografiilor echipamentelor, nu celor generice: la /tehnologii/ rămân 2.
    const captions = (htmlText(html, ' ').match(/\bFoto:/g) ?? []).length;
    assert.equal(captions, file === 'tehnologii/index.html' ? 2 : 0, `${file}: legende`);
  }
});

test('foto dist: CSS-ul din build — cortina și linia sunt implicit scaleY(0) / opacity 0; acoperirea (scaleY(1)) doar sub html.js-motion, în no-preference', { timeout: 300_000 }, () => {
  const cssDir = join(openBuild(), '_astro');
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n');
  // Regula de bază (fără @media): regula cu ambii selectori; corpul se caută după selectori, nu ca șir fix.
  const baseRule = declsForSelectors(css.replace(/@media[^{]*\{/g, ''), ['.photo-curtain', '.photo-scan']);
  assert.ok(baseRule !== null, 'regula .photo-curtain, .photo-scan lipsește din CSS-ul din build');
  const base = baseRule.replace(/\s+/g, '');
  assert.ok(base.includes('transform:scaleY(0)') && base.includes('opacity:0'), `valori implicite: ${base}`);
  // Starea de pornire: doar în blocul no-preference, sub html.js-motion.
  const startSel = ['html.js-motion [data-reveal-media]:not(.is-revealed) .photo-curtain', 'html.js-motion [data-reveal-media-group]:not(.is-revealed) .photo-curtain'];
  const starts = mediaBodies(css, /prefers-reduced-motion:\s*no-preference/).map((b) => declsForSelectors(b, startSel)).filter((d) => d !== null);
  assert.equal(starts.length, 1, 'regula de pornire într-un bloc no-preference');
  assert.ok(starts[0].replace(/\s+/g, '').includes('transform:scaleY(1)'));
  assert.equal(mediaBodies(css, /prefers-reduced-motion:\s*reduce/).filter((b) => b.includes('data-reveal-media')).length, 0, 'reduced-motion nu ascunde fotografii');
  assert.ok((css.match(/data-reveal-media/g) ?? []).length >= 2);
});
