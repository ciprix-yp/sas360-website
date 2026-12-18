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
import { CAPTIONS, PHOTO_SLOTS, activePhoto } from '../src/lib/technologies.ts';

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
  assert.ok(!hero.includes('data-reveal'), 'hero static');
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

test('tehnologii: patru imagini, câte una pe echipament: două fotografii cu srcset și două ilustrații SVG cu role="img", fără JS', { timeout: 300_000 }, () => {
  const main = mainOf(read(openBuild(), 'tehnologii/index.html'));
  const active = Object.keys(PHOTO_SLOTS).map((id) => activePhoto(id));
  assert.ok(active.every((v) => v !== null) && active.length === 4);
  assert.equal((main.match(/<figure\b/g) ?? []).length, 4);
  const imgs = main.match(/<img\b[^>]*>/g) ?? [];
  assert.equal(imgs.length, 2);
  for (const img of imgs) {
    assert.match(img, /srcset="[^"]*\.640\.webp 640w, [^"]*\.1280\.webp 1280w"/, img);
    assert.ok(img.includes('sizes="(min-width: 48em) 40em, 100vw"') && img.includes('width="1280"') && img.includes('height="960"'), img);
    assert.ok(img.includes('decoding="async"'), img);
  }
  // Prima imagine a paginii ajunge pe primul ecran la 768–1440 px (măsurat), deci nu e lazy; următoarele sunt.
  assert.ok(imgs[0].includes('loading="eager"') && !imgs[0].includes('lazy'), imgs[0]);
  assert.ok(imgs[1].includes('loading="lazy"'), imgs[1]);
  const svgs = main.match(/<svg\b[^>]*>/g) ?? [];
  assert.equal(svgs.length, 2);
  for (const svg of svgs) assert.ok(svg.includes('role="img"') && svg.includes('aria-label="Ilustrație tehnică') && svg.includes('viewBox="0 0 480 360"'), svg);
  assert.equal((main.match(/<figcaption>Foto: SAS 360<\/figcaption>/g) ?? []).length, 2);
  assert.equal((main.match(/<figcaption>Ilustrație: SAS 360<\/figcaption>/g) ?? []).length, 2);
  for (const fig of main.match(/<figure\b[\s\S]*?<\/figure>/g) ?? []) assert.ok(!/<script\b|<foreignObject\b|\son\w+=|href=/i.test(fig), 'figura nu are script, foreignObject, on* sau href');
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
