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
import { EAGER_FOTO, HOME_COVERS, PLACEMENTS, SIZES, TRIPTIC, fotoFiles, panelSizes } from '../src/lib/foto.ts';
import { PHOTO_SLOTS, activePhoto, srcsetOf } from '../src/lib/technologies.ts';

const RO = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));
const read = (rel) => readFileSync(join(openBuild(), rel), 'utf8');
const names = (list) => [...list].sort((a, b) => a.localeCompare(b));

/** Pagina din dist → fotografiile așteptate, în ordinea din hartă. */
const PAGES = {
  'index.html': Object.values(HOME_COVERS),
  'servicii/index.html': Object.values(PLACEMENTS.servicii).map((p) => p.foto),
  'servicii/arhitectura/index.html': Object.values(PLACEMENTS.arhitectura).map((p) => p.foto),
  'servicii/topografie/index.html': Object.values(PLACEMENTS.topografie).map((p) => p.foto),
  'tehnologii/index.html': [...TRIPTIC],
  'workshopuri/index.html': Object.values(PLACEMENTS.workshopuri).flat().map((p) => p.foto),
  'implicare-sociala/index.html': Object.values(PLACEMENTS.implicare).flat().map((p) => p.foto),
};

/** Câte imagini de echipament are /tehnologii/ (același cadru „Panoul”, alte fișiere). */
const EQUIPMENT = Object.keys(PHOTO_SLOTS).filter((id) => activePhoto(id) !== null).length;

/** Fotografiile care trebuie să fie eager (primul ecran), din hartă. */
const EAGER = EAGER_FOTO;

const fotoImgs = (html) => (html.match(/<img\b[^>]*>/gi) ?? []).filter((img) => img.includes('/img/foto/'));
const nameOf = (img) => img.match(/\ssrc="\/img\/foto\/([a-z-]+)\.v\d+\.\d+\.webp"/)?.[1];

test('foto dist: fiecare pagină are fotografiile din hartă, cu width/height, alt vid, srcset, sizes și decoding', { timeout: 300_000 }, () => {
  for (const [file, expected] of Object.entries(PAGES)) {
    const imgs = fotoImgs(read(file));
    assert.deepEqual(names(imgs.map(nameOf)), names(expected), file);
    for (const img of imgs) {
      const name = nameOf(img);
      const files = fotoFiles(name);
      assert.ok(img.includes(` width="${files.width}"`) && img.includes(` height="${files.height}"`), `${file} ${name}: width/height`);
      // Doar ilustrația școlii are text alternativ (cel din ro.json); toate celelalte rămân decorative.
      if (name === 'soc-scoala') assert.ok(img.includes(` alt="${RO['foto.alt.socScoala']}"`), `${file} ${name}: alt descriptiv`);
      else assert.match(img, /\salt=""/, `${file} ${name}: alt vid`);
      assert.ok(img.includes(` src="${files.src}"`), `${file} ${name}: src`);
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

test('foto dist: lista albă eager — coperta /servicii/ #arhitectura și tripticul; coperțile de pe Acasă și restul rămân lazy', { timeout: 300_000 }, () => {
  assert.deepEqual(names(EAGER_FOTO), names(['acasa-arh', 'arh-planuri', 'top-teren', 'soc-macheta', 'teh-cladire', 'teh-teren', 'teh-subsol']));
  const eagerIn = (file) => names(fotoImgs(read(file)).filter((i) => /\sloading="eager"/.test(i)).map(nameOf));
  assert.deepEqual(eagerIn('index.html'), []);
  assert.deepEqual(eagerIn('servicii/index.html'), ['acasa-arh']);
  assert.deepEqual(eagerIn('servicii/arhitectura/index.html'), ['arh-planuri']);
  assert.deepEqual(eagerIn('servicii/topografie/index.html'), ['top-teren']);
  assert.deepEqual(eagerIn('workshopuri/index.html'), []);
  assert.deepEqual(eagerIn('implicare-sociala/index.html'), ['soc-macheta']);
  assert.deepEqual(eagerIn('tehnologii/index.html'), names(TRIPTIC));
});

/** Secțiunile cu cadrul „Panoul” dintr-o pagină: id, clase și etichetele copiilor direcți ai containerului, în ordine. */
const panelsOf = (html) => [...html.matchAll(/<section\b([^>]*\bphoto-panel\b[^>]*)>([\s\S]*?)<\/section\b[^>]*>/gi)].map((m) => ({
  id: m[1].match(/\sid="([^"]+)"/)?.[1],
  classes: (m[1].match(/\sclass="([^"]*)"/)?.[1] ?? '').split(' '),
  body: m[2],
}));

test('foto dist: „Panoul” — fiecare poză din hartă stă în secțiunea ei, după titlu și înaintea textului (nu între paragrafe), cu partea alternată', { timeout: 300_000 }, () => {
  const FILES = { servicii: 'servicii/index.html', workshopuri: 'workshopuri/index.html', implicare: 'implicare-sociala/index.html' };
  for (const key of ['servicii', 'arhitectura', 'topografie', 'workshopuri', 'implicare']) {
    const file = FILES[key] ?? `servicii/${key}/index.html`;
    const panels = panelsOf(read(file));
    assert.deepEqual(names(panels.map((p) => p.id)), names(Object.keys(PLACEMENTS[key])), file);
    panels.forEach((p, i) => {
      assert.equal(p.classes.includes('photo-panel--end'), i % 2 === 1, `${file} #${p.id}: partea`);
      const at = ['<h2', 'photo-panel-media', 'class="svc-body"'].map((s) => p.body.indexOf(s));
      assert.ok(at[0] !== -1 && at[0] < at[1] && at[1] < at[2], `${file} #${p.id}: titlu, poză, text (${at})`);
      const imgs = fotoImgs(p.body);
      assert.deepEqual(imgs.map(nameOf), [PLACEMENTS[key][p.id].foto], `${file} #${p.id}: poza din hartă`);
      const { width, height } = fotoFiles(nameOf(imgs[0]));
      assert.ok(imgs[0].includes(` sizes="${panelSizes(width / height)}"`), `${file} #${p.id}: sizes`);
      assert.ok(!p.body.slice(at[2]).includes('<img'), `${file} #${p.id}: nicio poză în corpul textului`);
    });
  }
});

test('foto dist: Acasă — perechea de carduri are poza prima, apoi panoul (numărul și pictograma), titlul și textul; `sizes` al cardului', { timeout: 300_000 }, () => {
  const rows = [...read('index.html').matchAll(/<li\b[^>]*\bclass="service-row"[^>]*>([\s\S]*?)<\/li\b[^>]*>/gi)].map((m) => m[1]);
  assert.equal(rows.length, 2);
  rows.forEach((row, i) => {
    const at = ['<img', 'class="service-top"', '<h3', '<p>'].map((s) => row.indexOf(s));
    assert.ok(at[0] !== -1 && at.every((n, k) => k === 0 || n > at[k - 1]), `cardul ${i + 1}: poză, panou, titlu, text (${at})`);
    const [img] = fotoImgs(row);
    assert.equal(nameOf(img), Object.values(HOME_COVERS)[i]);
    assert.ok(img.includes(` sizes="${SIZES.home}"`), img);
  });
});

test('foto dist: decorative, deci în <div class="photo …">, nu în <figure>; cortina și linia sunt aria-hidden; fără figcaption nou', { timeout: 300_000 }, () => {
  for (const file of Object.keys(PAGES)) {
    const html = read(file);
    const frames = html.match(/<div\b[^>]*\bclass="(?:[^"]*\s)?photo(?:\s[^"]*)?"[^>]*>/gi) ?? [];
    assert.equal(frames.filter((f) => /\sdata-foto="/.test(f)).length, PAGES[file].length, `${file}: un înveliș div.photo pe fotografie`);
    // Restul cadrelor .photo sunt doar imaginile echipamentelor de pe /tehnologii/ (au alt; testate în tehnologii-build.mjs).
    assert.equal(frames.length - PAGES[file].length, file === 'tehnologii/index.html' ? EQUIPMENT : 0, `${file}: cadre în plus`);
    for (const m of html.matchAll(/<span\b[^>]*\bclass="photo-(?:curtain|scan)"[^>]*>/gi)) assert.match(m[0], /aria-hidden="true"/, `${file}: ${m[0]}`);
    // Cel puțin o cortină/linie există pe pagină (altfel verificarea aria-hidden ar trece goală).
    assert.ok(/class="photo-curtain"/.test(html) || file === 'index.html', `${file}: cortine`);
    // Fără figcaption în jurul sau în interiorul fotografiilor; singurele legende sunt cele 2 vechi de pe /tehnologii/.
    // (Acasă are legende proprii, anterioare; pe ea contează doar interiorul fotografiilor, verificat mai jos.)
    if (file !== 'index.html') assert.equal((html.match(/<figcaption\b/gi) ?? []).length, (html.match(/<figure\b/gi) ?? []).length, `${file}: câte o figcaption pe figure veche, niciuna în plus`);
    for (const m of html.matchAll(/<div\b[^>]*\bclass="(?:[^"]*\s)?photo(?:\s[^"]*)?"[^>]*>([\s\S]*?)<\/div\b[^>]*>/gi)) assert.ok(!/<figcaption\b/i.test(m[1]), `${file}: figcaption în fotografie`);
    // Nicio <figure> nu înfășoară o fotografie generică.
    for (const m of html.matchAll(/<figure\b[^>]*>([\s\S]*?)<\/figure\b[^>]*>/gi)) assert.ok(!m[1].includes('/img/foto/'), `${file}: figure cu fotografie generică`);
  }
});

test('foto dist: tripticul are data-reveal-media-group și linia de scanare doar pe ultimul panou; celelalte au data-reveal-media (nu cardurile de pe Acasă)', { timeout: 300_000 }, () => {
  const teh = read('tehnologii/index.html');
  // Tripticul e eager (loading), dar hook-ul și cortinele rămân: „deja în ecran” îl pune la rulare direct în starea finală.
  assert.equal((teh.match(/data-reveal-media-group/g) ?? []).length, 1);
  const triptych = teh.slice(teh.indexOf('class="photo-triptych"'), teh.indexOf('</section', teh.indexOf('class="photo-triptych"')));
  assert.equal((triptych.match(/class="photo-scan"/g) ?? []).length, 1);
  assert.equal((triptych.match(/class="photo-curtain"/g) ?? []).length, 3);
  assert.equal((triptych.match(/data-reveal-media(?![-\w])/g) ?? []).length, 0, 'panourile nu au tween propriu');
  // Echipamentele intră ca pozele din celelalte panouri: câte o cortină, o linie și un baleiaj fiecare.
  assert.equal((teh.match(/data-reveal-media(?![-\w])/g) ?? []).length, EQUIPMENT);
  assert.equal((teh.match(/class="photo-scan"/g) ?? []).length, 1 + EQUIPMENT);
  assert.equal((teh.match(/class="photo-curtain"/g) ?? []).length, 3 + EQUIPMENT);
  assert.ok(triptych.includes(` sizes="${SIZES.triptic}"`), 'sizes al tripticului');
  const home = read('index.html');
  assert.equal((home.match(/data-reveal-media/g) ?? []).length, 0, 'coperțile de pe Acasă intră cu cardul');
  assert.equal((home.match(/class="photo-(?:curtain|scan)"/g) ?? []).length, 0);
  for (const file of ['servicii/index.html', 'servicii/arhitectura/index.html', 'servicii/topografie/index.html', 'workshopuri/index.html', 'implicare-sociala/index.html']) {
    const html = read(file);
    // Hook-ul există pe fiecare fotografie (și pe cea eager: „deja în ecran” o pune direct în starea finală).
    assert.equal((html.match(/data-reveal-media(?![-\w])/g) ?? []).length, PAGES[file].length, `${file}: câte un baleiaj pe fotografie`);
  }
});

test('foto dist: slotul renunțat (acasa-proces) nu există în public/ sau dist/, iar copia din dist are exact fișierele din hartă', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const all = readdirSync(dir, { recursive: true }).map(String);
  assert.deepEqual(all.filter((f) => f.includes('acasa-proces')), []);
  assert.deepEqual(readdirSync(new URL('../public/img/foto', import.meta.url)).filter((f) => f.includes('acasa-proces')), []);
  const built = all.filter((f) => f.startsWith(join('img', 'foto') + '/')).map((f) => f.split('/').at(-1)).sort();
  const expected = readdirSync(new URL('../public/img/foto', import.meta.url)).sort();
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
  // Regulile de bază (fără @media) care conțin selectorul în listă; corpurile se caută după selector, nu ca șir fix.
  const flat = css.replace(/@media[^{]*\{/g, '');
  const bodyOf = (sel) => flat.split('}').filter((r) => r.includes('{') && r.slice(0, r.indexOf('{')).split(',').map((s) => s.trim()).includes(sel)).map((r) => r.slice(r.indexOf('{') + 1)).join(';').replace(/\s+/g, '');
  const curtain = bodyOf('.photo-curtain');
  const scan = bodyOf('.photo-scan');
  assert.ok(curtain.includes('transform:scaleY(0)') && curtain.includes('opacity:0'), `cortina: ${curtain}`);
  // Linia își animă doar `y` și opacitatea: cu scaleY(0) implicit înălțimea ei de 1 px ar rămâne 0 și nu s-ar vedea niciodată.
  assert.ok(scan.includes('opacity:0'), `linia: ${scan}`);
  assert.ok(!scan.includes('scaleY') && !scan.includes('transform'), `linia n-are voie să aibă scaleY(0): ${scan}`);
  // Starea de pornire: doar în blocul no-preference, sub html.js-motion.
  const startSel = ['html.js-motion [data-reveal-media]:not(.is-revealed) .photo-curtain', 'html.js-motion [data-reveal-media-group]:not(.is-revealed) .photo-curtain'];
  const starts = mediaBodies(css, /prefers-reduced-motion:\s*no-preference/).map((b) => declsForSelectors(b, startSel)).filter((d) => d !== null);
  assert.equal(starts.length, 1, 'regula de pornire într-un bloc no-preference');
  assert.ok(starts[0].replace(/\s+/g, '').includes('transform:scaleY(1)'));
  assert.equal(mediaBodies(css, /prefers-reduced-motion:\s*reduce/).filter((b) => b.includes('data-reveal-media')).length, 0, 'reduced-motion nu ascunde fotografii');
  assert.ok((css.match(/data-reveal-media/g) ?? []).length >= 2);
});

test('foto dist: plasa de siguranță a tripticului — cortina acoperă de la primul cadru sub html.motion-ok, doar fără js-motion, și se retrage singură (animație CSS)', { timeout: 300_000 }, () => {
  const cssDir = join(openBuild(), '_astro');
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n');
  const sel = ['html.motion-ok:not(.js-motion) [data-reveal-hero]:not(.is-revealed) .photo-curtain'];
  const rules = mediaBodies(css, /prefers-reduced-motion:\s*no-preference/).map((b) => declsForSelectors(b, sel)).filter((d) => d !== null);
  assert.equal(rules.length, 1, 'regula de siguranță, într-un bloc no-preference');
  const d = rules[0].replace(/\s+/g, '');
  assert.ok(d.includes('transform:scaleY(1)') && d.includes('opacity:1'), `acoperă: ${d}`);
  assert.ok(d.includes('animation:curtain-failsafe'), `animație: ${d}`);
  // durata = --t-base (240 ms), întârzierea = --t-media (900 ms): cortina e retrasă la ~1,14 s, deci imaginile se văd la ≤ 1,3 s fără modul
  for (const tok of ['var(--t-base)', 'var(--t-media)', 'forwards']) assert.ok(d.includes(tok), `animația: ${tok} în ${d}`);
  const root = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  const base = Number(/--t-base:\s*(\d+)ms/.exec(root)?.[1]);
  const media = Number(/--t-media:\s*(\d+)ms/.exec(root)?.[1]);
  assert.ok(base + media <= 1300, `retragere la ${base + media} ms`);
  assert.match(css, /@keyframes curtain-failsafe\s*\{\s*to\s*\{\s*opacity:\s*0/, 'keyframes: opacitate 0');
  assert.ok(!/prefers-reduced-motion:\s*reduce[^{]*\{[^}]*curtain-failsafe/.test(css), 'reduced-motion nu are cortină');
});
