// Pagina /tehnologii/ pe dist-ul real: textul vizibil = corpul fișierului de conținut, fără marcaje; SEO, CTA, mișcare,
// legăturile din meniu și de pe Acasă. NU are sufixul .test.mjs: e importat din capture-form.test.mjs, ca build-urile
// `astro build` să ruleze în serie. Starea paginii se citește din frontmatter, nu se scrie aici.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFrontmatter } from 'astro/markdown';
import { openBuild, textFiles } from './legal-build.mjs';
import { decodeEntities, htmlText, stripElements } from './html-helpers.mjs';
import { disallowedInlineScripts } from './dist-styles-build.mjs';
import { imageSize } from './image-helpers.mjs';
import { t } from '../src/lib/i18n.ts';
import { CAPTIONS, PHOTO_SLOTS, activePhoto, srcsetOf } from '../src/lib/technologies.ts';
import { panelSizes } from '../src/lib/foto.ts';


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
  // Imaginile AI n-au legendă vizibilă (ADR-0023, modificat 19.12): mențiunea e doar în `alt`.
  const visible = collapse(htmlText(stripElements(mainOf(html), ['script', 'style']), ' '));
  assert.ok(!visible.includes('Imagine generată cu AI'), 'nicio mențiune vizibilă „Imagine generată cu AI”');
  // Legendele fotografiilor (microtexte din șablon, derivate din tipul imaginii) nu fac parte din corpul aprobat.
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
  assert.ok(!/data-reveal(?!-media-group|-hero)/.test(hero), 'hero static');
  assert.match(hero, /data-reveal-media-group data-reveal-hero/, 'tripticul rulează la încărcare (media din hero)');
});

test('tehnologii: fiecare H2 are data-reveal, fiecare echipament are un grup stagger (rânduri de 12 px, fără y propriu) cu trei blocuri', { timeout: 300_000 }, () => {
  const html = read(openBuild(), 'tehnologii/index.html');
  const h2s = mainOf(html).match(/<h2\b[^>]*>/g) ?? [];
  assert.equal(h2s.length, 5);
  for (const h2 of h2s) assert.ok(h2.includes('data-reveal'), h2);
  const groups = html.match(/<div class="tech-facts"[^>]*>/g) ?? [];
  assert.equal(groups.length, 4);
  for (const g of groups) assert.ok(g.includes('data-reveal-stagger') && !g.includes('data-reveal-y'), g);
  assert.equal((html.match(/class="tech-fact"/g) ?? []).length, 12);
});

test('tehnologii: atributele CTA și linkurile din ciornă, fără locuri goale', { timeout: 300_000 }, () => {
  const html = read(openBuild(), 'tehnologii/index.html');
  const main = mainOf(html);
  const tag = (label) => [...main.matchAll(/<a\b[^>]*>([^<]*)<\/a\b[^>]*>/gi)].find((m) => m[1] === label)?.[0] ?? '';
  // D1 (audit 21.12): „Discută cu noi” de două ori, ca pe paginile de serviciu: în hero, înaintea tripticului, și la final.
  const offers = [...main.matchAll(/<a\b[^>]*>([^<]*)<\/a\b[^>]*>/gi)].filter((m) => m[1] === t('ro', 'cta.discuss')).map((m) => m[0]);
  assert.equal(offers.length, 2, 'două butoane „Discută cu noi”: hero și final');
  assert.deepEqual(offers.map((o) => o.match(/data-cta-loc="([^"]*)"/)?.[1]), ['hero', 'final']);
  for (const offer of offers) {
    assert.ok(offer.includes('data-cta-id="solicita_oferta"') && offer.includes('class="btn btn-primary"'), offer);
    assert.ok(offer.includes('/contact/?interes=oferta') && offer.includes('serviciu=nu-stiu'), offer);
  }
  assert.ok(main.indexOf('data-cta-loc="hero"') < main.indexOf('photo-triptych'), 'butonul din hero stă înaintea tripticului');
  assert.ok(main.indexOf('data-cta-loc="hero"') > main.indexOf('<h1'), 'butonul din hero stă după titlu');
  const edu = tag(t('ro', 'impact.educationCta'));
  assert.ok(edu.includes('data-cta-id="participa_educatie"') && edu.includes('data-cta-loc="impact"') && edu.includes('/contact/?interes=educatie'), edu);
  assert.ok(tag(t('ro', 'services.seeArchitecture')).includes('href="/servicii/arhitectura/"'));
  assert.ok(tag(t('ro', 'home.ctaServices')).includes('href="/servicii/"'));
  assert.equal((main.match(/href="\/servicii\/topografie\/"/g) ?? []).length, 2);
});

test('tehnologii: câte o imagine pe slot activ (numărul, tipul, alt-ul, dimensiunile și legenda, doar la fotografii, vin din slot): fotografii și imagini AI cu srcset, fără JS', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const main = mainOf(read(dir, 'tehnologii/index.html'));
  // Imaginile active în ordinea secțiunilor din pagină (nu a cheilor din PHOTO_SLOTS).
  const sectionIds = [...main.matchAll(/<section\b[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
  const visuals = sectionIds.map((id) => activePhoto(id)).filter((v) => v !== null);
  assert.equal(visuals.length, Object.keys(PHOTO_SLOTS).map((id) => activePhoto(id)).filter((v) => v !== null).length, 'toate sloturile active au secțiune');
  assert.equal(visuals.length, 4);
  assert.deepEqual(visuals.map((v) => v.kind), ['foto', 'foto', 'ai', 'ai']);
  // `figure` doar la fotografii (au legendă); imaginile AI nu au legendă vizibilă și stau într-un `div`.
  assert.equal((main.match(/<figure\b/g) ?? []).length, 2);
  assert.ok(!/<svg\b/i.test(main), 'fără SVG inline: ilustrațiile au fost înlocuite');

  // Fotografiile generice din /img/foto/ (tripticul) au testele lor, în tests/foto-build.mjs.
  const imgs = (main.match(/<img\b[^>]*>/g) ?? []).filter((img) => !img.includes('/img/foto/'));
  assert.equal(imgs.length, visuals.length);
  imgs.forEach((img, i) => {
    const { photo, alt } = visuals[i];
    assert.ok(img.includes(`srcset="${srcsetOf(photo)}"`), img);
    assert.ok(img.includes(`sizes="${panelSizes(photo.width / photo.height)}"`), img);
    assert.ok(img.includes(`width="${photo.width}"`) && img.includes(`height="${photo.height}"`), img);
    // `width`/`height` din HTML = antetul WebP al fișierului cel mare; fiecare variantă din srcset are antetul egal cu declarația ei.
    const real = imageSize(readFileSync(join(dir, photo.src.replace(/^\//, ''))));
    assert.deepEqual(real, { width: photo.width, height: photo.height }, `${photo.src}: antet WebP`);
    for (const v of photo.variants) {
      assert.deepEqual(imageSize(readFileSync(join(dir, v.src.replace(/^\//, '')))), { width: v.width, height: v.height }, `${v.src}: antet WebP`);
    }
    const alt0 = decodeEntities(img.match(/\salt="([^"]*)"/)?.[1] ?? '');
    assert.equal(alt0, alt);
    assert.ok(alt0.trim().length > 20, 'alt descriptiv, nevid');
    assert.ok(img.includes('decoding="async"'), img);
  });
  // Prima imagine de echipament a paginii nu e lazy; următoarele sunt.
  imgs.forEach((img, i) => assert.ok(img.includes(`loading="${i === 0 ? 'eager' : 'lazy'}"`), img));

  // Cadrul „Panoul” (ADR-0026): fiecare echipament are poza după titlu și înaintea textului, cu partea alternată.
  const panels = [...main.matchAll(/<section\b([^>]*\bphoto-panel\b[^>]*)>([\s\S]*?)<\/section\b[^>]*>/gi)];
  assert.deepEqual(panels.map((p) => p[1].match(/\sid="([^"]+)"/)?.[1]), sectionIds.filter((id) => activePhoto(id) !== null));
  panels.forEach(([, attrs, body], i) => {
    assert.equal(attrs.includes('photo-panel--end'), i % 2 === 1, attrs);
    const at = ['<h2', 'photo-panel-media', '<img', 'class="svc-body"'].map((s) => body.indexOf(s));
    assert.ok(at.every((n, k) => n !== -1 && (k === 0 || n > at[k - 1])), `${attrs}: titlu, poză, text (${at})`);
  });

  // Legenda „Foto: SAS 360” sub fiecare fotografie, în același <figure>; imaginile AI n-au `figcaption`, iar `alt` începe cu mențiunea.
  const figures = main.match(/<figure\b[\s\S]*?<\/figure\b[^>]*>/gi) ?? [];
  assert.equal(figures.length, 2);
  figures.forEach((fig) => {
    assert.ok(/<img\b/.test(fig), 'imaginea e în figură');
    assert.equal(fig.match(/<figcaption\b[^>]*>([^<]*)<\/figcaption\b[^>]*>/i)?.[1], 'Foto: SAS 360');
    assert.ok(!/<script\b|\son\w+=|href=/i.test(fig), 'figura nu are script, on* sau href');
  });
  assert.equal((main.match(/>Foto: SAS 360<\/figcaption/g) ?? []).length, 2);
  assert.equal((main.match(/<figcaption\b/g) ?? []).length, 2, 'doar fotografiile au figcaption');
  const aiAlts = imgs.filter((_img, i) => visuals[i].kind === 'ai').map((img) => decodeEntities(img.match(/\salt="([^"]*)"/)?.[1] ?? ''));
  assert.equal(aiAlts.length, 2);
  for (const a of aiAlts) assert.ok(a.startsWith('Imagine generată cu AI: '), `alt: ${a}`);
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

test('tehnologii: poarta de mișcare e un script extern, sincron, în <head> (fără inline); CSP-ul rămâne script-src \'self\' fără unsafe-inline', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const html = read(dir, 'tehnologii/index.html');
  const head = html.slice(html.indexOf('<head'), html.indexOf('</head'));
  const tags = [...head.matchAll(/<script\b[^>]*>/gi)].map((m) => m[0]).filter((s) => s.includes('/js/macheta.v1.js'));
  assert.equal(tags.length, 1, 'poarta în <head>, o singură dată');
  assert.match(tags[0], /\ssrc="\/js\/macheta\.v1\.js"/);
  assert.doesNotMatch(tags[0], /\s(?:async|defer)\b|type="module"/, 'sincron: rulează înainte de prima desenare');
  assert.deepEqual(disallowedInlineScripts(html), [], 'niciun script inline');
  const csp = read(dir, '_headers').split('\n').find((l) => l.includes('Content-Security-Policy')) ?? '';
  assert.match(csp, /script-src 'self' https:\/\/challenges\.cloudflare\.com https:\/\/static\.cloudflareinsights\.com;/);
  assert.ok(!csp.includes('unsafe-inline') || !/script-src[^;]*unsafe-inline/.test(csp), 'fără unsafe-inline la scripturi');
});
