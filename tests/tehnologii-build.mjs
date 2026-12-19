// Pagina /tehnologii/ pe dist-ul real: textul vizibil = corpul fișierului de conținut, fără marcaje; SEO, CTA, mișcare,
// legăturile din meniu și de pe Acasă. NU are sufixul .test.mjs: e importat din capture-form.test.mjs, ca build-urile
// `astro build` să ruleze în serie. Starea paginii se citește din frontmatter, nu se scrie aici.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFrontmatter } from 'astro/markdown';
import { openBuild, textFiles } from './legal-build.mjs';
import { decodeEntities, htmlText } from './html-helpers.mjs';
import { drawProblems } from './ill-draw-helpers.mjs';
import { t } from '../src/lib/i18n.ts';
import { CAPTIONS, PHOTO_SIZES, PHOTO_SLOTS, activePhoto, srcsetOf } from '../src/lib/technologies.ts';
import { ILLUSTRATION_VIEWBOX } from '../src/lib/iso.ts';

/** Elementele permise într-o ilustrație (aceeași listă ca în testul sursei, tests/tehnologii.test.mjs). */
const SVG_ALLOWED = new Set(['svg', 'g', 'path', 'polygon', 'polyline', 'line', 'circle', 'ellipse', 'rect']);

const read = (dir, rel) => readFileSync(join(dir, rel), 'utf8');
const collapse = (s) => s.replace(/\s+/g, ' ').trim();
const { frontmatter, content } = parseFrontmatter(readFileSync(new URL('../src/content/pages/technologies.ro.md', import.meta.url), 'utf8'));
const mainOf = (html) => {
  const start = html.indexOf('<main');
  return html.slice(start, html.indexOf('</main', start));
};
/** Textul corpului din fișier: fără `#`, `{#id}` și `**`. */
const bodyText = () => collapse(content.split('\n').map((l) => l.replace(/^#{1,2} /, '').replace(/ \{#[a-z0-9-]+\}$/, '').replaceAll('**', '')).join(' '));

test('tehnologii: textul vizibil din <main> = corpul fișierului + eyebrow, linkurile și butonul din șablon', { timeout: 300_000 }, () => {
  const html = read(openBuild(), 'tehnologii/index.html');
  let text = collapse(htmlText(mainOf(html), ' '));
  const eyebrow = t('ro', 'nav.menu.technologies');
  assert.ok(text.startsWith(`${eyebrow} `), 'începe cu eyebrow');
  text = text.slice(eyebrow.length + 1);
  // Legendele imaginilor (microtexte din șablon, derivate din tipul imaginii) nu fac parte din corpul aprobat.
  for (const caption of new Set(Object.values(CAPTIONS))) text = collapse(text.split(caption).join(' '));
  const labels = ['services.seeArchitecture', 'services.seeTopography', 'impact.educationCta', 'cta.discuss', 'home.ctaServices'].map((k) => t('ro', k));
  for (const label of labels) {
    assert.ok(text.includes(label), `link lipsă: ${label}`);
    text = collapse(text.split(label).join(' '));
  }
  assert.equal(text, bodyText());
});

test('dist, toate paginile: niciun marcaj de ciornă (paranteze de sursă, DE CONFIRMAT, Supratitlu)', { timeout: 300_000 }, () => {
  const dir = openBuild();
  for (const file of textFiles(dir).filter((p) => p.endsWith('.html'))) {
    const text = htmlText(readFileSync(file, 'utf8'), ' ', ['title', 'style', 'script']);
    assert.ok(!text.includes('['), `${file}: [`);
    assert.doesNotMatch(text, /DE CONFIRMAT|Supratitlu:/i, file);
  }
});

test('tehnologii: BreadcrumbList Acasă → Tehnologii, titlul și descrierea din fișier, un singur H1 fără data-reveal', { timeout: 300_000 }, () => {
  const html = read(openBuild(), 'tehnologii/index.html');
  const blocks = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => JSON.parse(m[1]));
  const crumbs = blocks.flatMap((b) => (Array.isArray(b['@graph']) ? b['@graph'] : [b])).filter((n) => n['@type'] === 'BreadcrumbList');
  assert.equal(crumbs.length, 1);
  assert.deepEqual(crumbs[0].itemListElement.map((i) => [i.position, i.name, new URL(i.item).pathname]), [[1, 'Acasă', '/'], [2, 'Tehnologii', '/tehnologii/']]);
  assert.equal(decodeEntities(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? ''), frontmatter.title, 'titlul');
  assert.equal(decodeEntities(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? ''), frontmatter.description, 'descrierea');
  const h1s = html.match(/<h1\b[^>]*>/g) ?? [];
  assert.equal(h1s.length, 1);
  assert.ok(!h1s[0].includes('data-reveal'), 'H1 static');
  const hero = html.slice(html.indexOf('class="svc-hero"'), html.indexOf('</section', html.indexOf('class="svc-hero"')));
  // Textul din hero rămâne static; singura excepție e tripticul foto (`data-reveal-media-group`, tiparul C), animat cu cortine.
  assert.ok(!/data-reveal(?!-media-group)/.test(hero), 'hero static');
});

test('tehnologii: fiecare H2 are data-reveal, fiecare echipament are un grup stagger (y=16) cu trei blocuri', { timeout: 300_000 }, () => {
  const html = read(openBuild(), 'tehnologii/index.html');
  const h2s = mainOf(html).match(/<h2\b[^>]*>/g) ?? [];
  assert.equal(h2s.length, 5);
  for (const h2 of h2s) assert.ok(h2.includes('data-reveal'), h2);
  const groups = html.match(/<div class="tech-facts"[^>]*>/g) ?? [];
  assert.equal(groups.length, 4);
  for (const g of groups) assert.ok(g.includes('data-reveal-stagger') && g.includes('data-reveal-y="16"'), g);
  assert.equal((html.match(/class="tech-fact"/g) ?? []).length, 12);
});

test('tehnologii: atributele CTA și linkurile din ciornă, fără poze și fără locuri goale cât timp imaginile lipsesc', { timeout: 300_000 }, () => {
  const html = read(openBuild(), 'tehnologii/index.html');
  const main = mainOf(html);
  const tag = (label) => [...main.matchAll(/<a\b[^>]*>([^<]*)<\/a\b[^>]*>/gi)].find((m) => m[1] === label)?.[0] ?? '';
  const offer = tag(t('ro', 'cta.discuss'));
  assert.ok(offer.includes('data-cta-id="solicita_oferta"') && offer.includes('data-cta-loc="final"'), offer);
  assert.ok(offer.includes('/contact/?interes=oferta') && offer.includes('serviciu=nu-stiu'), offer);
  const edu = tag(t('ro', 'impact.educationCta'));
  assert.ok(edu.includes('data-cta-id="participa_educatie"') && edu.includes('data-cta-loc="impact"') && edu.includes('/contact/?interes=educatie'), edu);
  assert.ok(tag(t('ro', 'services.seeArchitecture')).includes('href="/servicii/arhitectura/"'));
  assert.ok(tag(t('ro', 'home.ctaServices')).includes('href="/servicii/"'));
  assert.equal((main.match(/href="\/servicii\/topografie\/"/g) ?? []).length, 2);
});

test('tehnologii: câte o imagine pe slot activ (numărul, tipul, alt-ul, dimensiunile și legenda vin din slot): fotografii cu srcset, ilustrații SVG cu role="img", fără JS', { timeout: 300_000 }, () => {
  const main = mainOf(read(openBuild(), 'tehnologii/index.html'));
  // Imaginile active în ordinea secțiunilor din pagină (nu a cheilor din PHOTO_SLOTS).
  const sectionIds = [...main.matchAll(/<section\b[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
  const visuals = sectionIds.map((id) => activePhoto(id)).filter((v) => v !== null);
  assert.equal(visuals.length, Object.keys(PHOTO_SLOTS).map((id) => activePhoto(id)).filter((v) => v !== null).length, 'toate sloturile active au secțiune');
  const photos = visuals.filter((v) => v.kind === 'foto');
  const drawings = visuals.filter((v) => v.kind === 'ilustratie');
  assert.equal((main.match(/<figure\b/g) ?? []).length, visuals.length);

  // Fotografiile generice din /img/foto/ (tripticul) au testele lor, în tests/foto-build.mjs.
  const imgs = (main.match(/<img\b[^>]*>/g) ?? []).filter((img) => !img.includes('/img/foto/'));
  assert.equal(imgs.length, photos.length);
  imgs.forEach((img, i) => {
    const { photo, alt } = photos[i];
    assert.ok(img.includes(`srcset="${srcsetOf(photo)}"`), img);
    assert.ok(img.includes(`sizes="${PHOTO_SIZES}"`), img);
    assert.ok(img.includes(`width="${photo.width}"`) && img.includes(`height="${photo.height}"`), img);
    assert.equal(decodeEntities(img.match(/\salt="([^"]*)"/)?.[1] ?? ''), alt);
    assert.ok(img.includes('decoding="async"'), img);
  });
  // Prima fotografie a paginii ajunge pe primul ecran la 768–1440 px (măsurat), deci nu e lazy; următoarele sunt.
  imgs.forEach((img, i) => assert.ok(img.includes(`loading="${i === 0 ? 'eager' : 'lazy'}"`), img));

  const svgs = main.match(/<svg\b[^>]*>/g) ?? [];
  assert.equal(svgs.length, drawings.length);
  svgs.forEach((svg, i) => {
    assert.ok(svg.includes('role="img"') && svg.includes(`viewBox="0 0 ${ILLUSTRATION_VIEWBOX.width} ${ILLUSTRATION_VIEWBOX.height}"`), svg);
    assert.equal(decodeEntities(svg.match(/\saria-label="([^"]*)"/)?.[1] ?? ''), drawings[i].alt);
  });

  for (const kind of Object.keys(CAPTIONS)) {
    const expected = visuals.filter((v) => v.kind === kind).length;
    const captions = [...main.matchAll(/<figcaption\b[^>]*>([^<]*)<\/figcaption\b[^>]*>/gi)].filter((m) => m[1] === CAPTIONS[kind]);
    assert.equal(captions.length, expected, kind);
  }
  const figures = main.match(/<figure\b[\s\S]*?<\/figure\b[^>]*>/gi) ?? [];
  assert.equal(figures.length, visuals.length);
  for (const fig of figures) assert.ok(!/<script\b|<foreignObject\b|\son\w+=|href=/i.test(fig), 'figura nu are script, foreignObject, on* sau href');
  // Aceeași listă de elemente permise ca pe sursă, aplicată pe SVG-ul construit.
  for (const svg of main.match(/<svg\b[\s\S]*?<\/svg\b[^>]*>/gi) ?? []) {
    const tags = new Set([...svg.matchAll(/<\/?([A-Za-z][\w:-]*)/g)].map((m) => m[1]));
    assert.deepEqual([...tags].filter((tag) => !SVG_ALLOWED.has(tag)), [], 'elemente SVG în afara listei permise');
  }
  // Hiperbolele (georadar) și cupola LiDAR (robot) apar ultimele: fiecare ilustrație are elemente `.late`.
  for (const svg of main.match(/<svg\b[\s\S]*?<\/svg\b[^>]*>/gi) ?? []) assert.match(svg, /class="[^"]*\blate\b/, 'ilustrația are elemente .late');
});

test('tehnologii: meniul și Acasă duc la pagină; Acasă are linkul la finalul blocului #tehnologii', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const home = read(dir, 'index.html');
  const label = t('ro', 'about.techLink');
  const link = [...home.matchAll(/<a\b[^>]*>([^<]*)<\/a\b[^>]*>/gi)].find((m) => m[1] === label)?.[0] ?? '';
  assert.ok(link.includes('class="link"') && link.includes('href="/tehnologii/"'), link);
  const block = home.slice(home.indexOf('id="tehnologii"'));
  assert.ok(block.indexOf(t('ro', 'about.techBody2')) < block.indexOf(label), 'după about.techBody2');
  for (const page of ['index.html', 'tehnologii/index.html']) {
    const nav = read(dir, page);
    const menu = [...nav.matchAll(/<a\b[^>]*href="\/tehnologii\/"[^>]*>([\s\S]*?)<\/a\b[^>]*>/gi)].map((m) => collapse(htmlText(m[1], ' ')));
    assert.ok(menu.includes(t('ro', 'nav.menu.technologies')), `${page}: Tehnologii în meniu`);
  }
});

test('tehnologii: pagina din sitemap; în llms.txt doar dacă fișierul e aprobat', { timeout: 300_000 }, () => {
  const dir = openBuild();
  assert.ok(read(dir, 'sitemap-0.xml').includes('/tehnologii/'));
  const listed = read(dir, 'llms.txt').split('\n').some((l) => l.includes('/tehnologii/'));
  assert.equal(listed, frontmatter.stare === 'aprobat');
});

test('tehnologii: desenarea liniilor, în CSS-ul construit: proprietăți separate (nu `animation:`), sub no-preference și @supports, o singură dată', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const html = read(dir, 'tehnologii/index.html');
  const hrefs = [...html.matchAll(/<link\b[^>]*\bhref="([^"]+\.css)"/g)].map((m) => m[1]);
  const css = hrefs.map((h) => read(dir, h.replace(/^\//, ''))).filter((c) => c.includes('ill-draw'));
  assert.equal(css.length, 1, 'un singur fișier CSS cu ill-draw, legat din pagina Tehnologii');
  assert.deepEqual(drawProblems(css[0]), []);
});
