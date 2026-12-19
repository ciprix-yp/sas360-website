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
import { t } from '../src/lib/i18n.ts';
import { CAPTIONS, PHOTO_SIZES, PHOTO_SLOTS, activePhoto, srcsetOf } from '../src/lib/technologies.ts';

/** Dimensiunile din antetul unui WebP (VP8 / VP8L / VP8X), ca `width`/`height` din HTML să fie cele reale. */
function webpSize(buf) {
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 }; }
  throw new Error('nu e WebP');
}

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

test('tehnologii: câte o imagine pe slot activ (numărul, tipul, alt-ul, dimensiunile și legenda vin din slot): fotografii și imagini AI cu srcset, fără JS', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const main = mainOf(read(dir, 'tehnologii/index.html'));
  // Imaginile active în ordinea secțiunilor din pagină (nu a cheilor din PHOTO_SLOTS).
  const sectionIds = [...main.matchAll(/<section\b[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
  const visuals = sectionIds.map((id) => activePhoto(id)).filter((v) => v !== null);
  assert.equal(visuals.length, Object.keys(PHOTO_SLOTS).map((id) => activePhoto(id)).filter((v) => v !== null).length, 'toate sloturile active au secțiune');
  assert.equal(visuals.length, 4);
  assert.deepEqual(visuals.map((v) => v.kind), ['foto', 'foto', 'ai', 'ai']);
  assert.equal((main.match(/<figure\b/g) ?? []).length, visuals.length);
  assert.ok(!/<svg\b/i.test(main), 'fără SVG inline: ilustrațiile au fost înlocuite');

  // Fotografiile generice din /img/foto/ (tripticul) au testele lor, în tests/foto-build.mjs.
  const imgs = (main.match(/<img\b[^>]*>/g) ?? []).filter((img) => !img.includes('/img/foto/'));
  assert.equal(imgs.length, visuals.length);
  imgs.forEach((img, i) => {
    const { photo, alt } = visuals[i];
    assert.ok(img.includes(`srcset="${srcsetOf(photo)}"`), img);
    assert.ok(img.includes(`sizes="${PHOTO_SIZES}"`), img);
    assert.ok(img.includes(`width="${photo.width}"`) && img.includes(`height="${photo.height}"`), img);
    // `width`/`height` din HTML = antetul WebP al fișierului cel mare, și raportul fișierului se păstrează la 640.
    const real = webpSize(readFileSync(join(dir, photo.src.replace(/^\//, ''))));
    assert.deepEqual(real, { width: photo.width, height: photo.height }, `${photo.src}: antet WebP`);
    const alt0 = decodeEntities(img.match(/\salt="([^"]*)"/)?.[1] ?? '');
    assert.equal(alt0, alt);
    assert.ok(alt0.trim().length > 20, 'alt descriptiv, nevid');
    assert.ok(img.includes('decoding="async"'), img);
  });
  // Prima imagine de echipament a paginii nu e lazy; următoarele sunt.
  imgs.forEach((img, i) => assert.ok(img.includes(`loading="${i === 0 ? 'eager' : 'lazy'}"`), img));

  // Legenda exactă sub fiecare imagine, în același <figure>: „Imagine generată cu AI” sub cele două imagini AI.
  const figures = main.match(/<figure\b[\s\S]*?<\/figure\b[^>]*>/gi) ?? [];
  assert.equal(figures.length, visuals.length);
  figures.forEach((fig, i) => {
    assert.ok(/<img\b/.test(fig), 'imaginea e în figură');
    assert.equal(fig.match(/<figcaption\b[^>]*>([^<]*)<\/figcaption\b[^>]*>/i)?.[1], CAPTIONS[visuals[i].kind], `legenda figurii ${i}`);
    assert.ok(!/<script\b|\son\w+=|href=/i.test(fig), 'figura nu are script, on* sau href');
  });
  for (const id of ['robot-go2', 'georadar']) {
    const section = main.slice(main.indexOf(`id="${id}"`));
    const fig = section.slice(0, section.indexOf('</figure'));
    assert.ok(fig.includes('>Imagine generată cu AI</figcaption'), `${id}: legenda „Imagine generată cu AI”`);
  }
  assert.equal((main.match(/>Imagine generată cu AI<\/figcaption/g) ?? []).length, 2);
  assert.ok(!main.includes('Ilustrație: SAS 360'), 'niciun „Ilustrație: SAS 360” rămas pe pagină');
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

test('tehnologii: fără resturile ilustrațiilor SVG în CSS-ul construit (desenarea liniilor a dispărut)', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const html = read(dir, 'tehnologii/index.html');
  const hrefs = [...html.matchAll(/<link\b[^>]*\bhref="([^"]+\.css)"/g)].map((m) => m[1]);
  assert.ok(hrefs.length > 0);
  for (const h of hrefs) assert.doesNotMatch(read(dir, h.replace(/^\//, '')), /ill-draw|ill-show|tech-figure-ill/, h);
});
