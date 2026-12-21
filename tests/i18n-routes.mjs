// Teste de build pentru rute și limbă: doar RO e `live` (EN e `planned`, ADR-0010), deci în dist nu există /en/,
// hreflang, comutator de limbă, iar sitemap-ul are doar paginile românești. NU are sufixul .test.mjs: e importat din
// capture-form.test.mjs, ca toate build-urile `astro build` să ruleze în serie (două build-uri paralele în același
// cache dau eșecuri aleatorii).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, openBuild, textFiles } from './legal-build.mjs';
import { attrValues, decodeEntities, htmlText } from './html-helpers.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const RO = JSON.parse(readFileSync(join(ROOT, 'src/i18n/ro.json'), 'utf8'));

let flagged;
after(() => {
  if (flagged) rmSync(flagged, { recursive: true, force: true });
});
/** Build cu PUBLIC_EN_ENABLED=1: fără nicio rută EN `live`, steagul nu are ce să deschidă. */
function flaggedBuild() {
  if (!flagged) {
    const r = build({ extraEnv: { PUBLIC_EN_ENABLED: '1' } });
    flagged = r.dir;
    assert.equal(r.status, 0, r.output);
  }
  return flagged;
}

const decode = decodeEntities; // o singură trecere: fără dublă decodare (&amp;lt; rămâne &lt;)
const attr = (tag, name) => {
  for (const m of tag.matchAll(/\s([\w:-]+)="([^"]*)"/g)) if (m[1] === name) return decode(m[2]);
  return undefined;
};
const tags = (html, re) => [...html.matchAll(re)].map((m) => m[0]);
const meta = (html, prop) =>
  tags(html, /<meta [^>]*>/g)
    .filter((x) => attr(x, 'property') === prop || attr(x, 'name') === prop)
    .map((x) => attr(x, 'content'));
const anchors = (html) => tags(html, /<a\s[^>]*>/g);

test('RO: lang="ro", canonical cu slash final, og:locale ro_RO, fără hreflang și fără alternate', () => {
  const html = read(openBuild(), 'index.html');
  assert.match(html, /<html lang="ro">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/sas360\.ro\/"/);
  assert.deepEqual(meta(html, 'og:url'), ['https://sas360.ro/']);
  assert.deepEqual(meta(html, 'og:locale'), ['ro_RO']);
  assert.deepEqual(meta(html, 'og:locale:alternate'), []);
  assert.ok(!html.includes('rel="alternate"'), 'fără hreflang cât EN e planned');
});

test('EN planned: niciun fișier în dist/en, nici cu PUBLIC_EN_ENABLED=1; niciun comutator de limbă', () => {
  for (const dir of [openBuild(), flaggedBuild()]) {
    assert.ok(!existsSync(join(dir, 'en')), 'nu există dist/en');
    for (const file of textFiles(dir).filter((p) => p.endsWith('.html'))) {
      const html = readFileSync(file, 'utf8');
      assert.ok(!html.includes('hreflang="en"') && !html.includes('lang="en"'), `${file}: nicio urmă de EN`);
      assert.ok(!/Select language|Selectează limba/.test(html), `${file}: fără comutator de limbă`);
    }
  }
});

test('PUBLIC_EN_ENABLED=1 nu schimbă HTML-ul: fără rută EN live, steagul e inert', () => {
  for (const page of ['index.html', 'legal/confidentialitate/index.html', 'legal/cookies/index.html', '404.html']) {
    assert.equal(read(flaggedBuild(), page), read(openBuild(), page), page);
  }
});

test('sitemap: doar paginile RO live, fără 404, fără /en/ și fără alternate xhtml', () => {
  const dir = openBuild();
  const index = read(dir, 'sitemap-index.xml');
  assert.ok(index.includes('https://sas360.ro/sitemap-0.xml'));
  const sitemap = read(dir, 'sitemap-0.xml');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs.sort(), [
    'https://sas360.ro/', 'https://sas360.ro/contact/', 'https://sas360.ro/implicare-sociala/', 'https://sas360.ro/legal/confidentialitate/', 'https://sas360.ro/legal/cookies/',
    'https://sas360.ro/servicii/', 'https://sas360.ro/servicii/arhitectura/', 'https://sas360.ro/servicii/topografie/', 'https://sas360.ro/tehnologii/',
    'https://sas360.ro/workshopuri/',
  ]);
  assert.ok(!/xhtml:link|\/en\/|404/.test(sitemap));
});

test('pagina 404: lang ro, noindex, fără hreflang, buton spre pagina principală', () => {
  const html = read(openBuild(), '404.html');
  assert.match(html, /<html lang="ro">/);
  assert.match(html, /<meta name="robots" content="noindex"/);
  assert.ok(!html.includes('rel="alternate"'));
  assert.equal(decode(html.match(/<title>([^<]*)<\/title>/)[1]), RO['notFound.metaTitle']);
  assert.match(html, /<a href="\/" class="btn btn-primary[^"]*">/);
});

test('antetul (NavBar) e pe 404 și pe paginile legale, ca pe restul: o ancoră „Sari la conținut” spre <main id>, CTA, niciun link activ', () => {
  const dir = openBuild();
  for (const page of ['404.html', 'legal/confidentialitate/index.html', 'legal/cookies/index.html']) {
    const html = read(dir, page);
    const count = (re) => (html.match(re) ?? []).length;
    assert.equal(count(/<header id="navbar"/g), 1, `${page}: un singur antet`);
    assert.equal(count(/<a href="#main-content" class="skip-link"/g), 1, `${page}: o singură ancoră „Sari la conținut”`);
    assert.equal(count(/<main id="main-content"/g), 1, `${page}: ținta ancorei există o singură dată`);
    assert.ok(/<a href="\/" class="nav-home /.test(html), `${page}: sigla duce la pagina principală`);
    assert.equal(count(/class="nav-cta btn btn-primary btn-small"/g), 1, `${page}: un singur CTA în antet`);
    const text = htmlText(html);
    assert.ok(text.includes(RO['nav.skipLink']), `${page}: textul ancorei`);
    assert.ok(text.includes(RO['cta.discuss']), `${page}: textul CTA`);
    const headerStart = html.indexOf('<header id="navbar"');
    const header = html.slice(headerStart, html.indexOf('</header>', headerStart));
    assert.ok(header !== '' && !header.includes('aria-current'), `${page}: niciun link activ în antet`);
    assert.ok(attrValues(html, 'src').some((s) => /^\/_astro\/NavBar\.astro_[^/]+\.js$/.test(s)), `${page}: scriptul antetului (NavBar) e inclus`);
    assert.ok(!/<script type="module">/.test(html), `${page}: niciun script inline (CSP script-src 'self')`);
    assert.ok(/<main id="main-content" tabindex="-1"/.test(html), `${page}: <main> are tabindex="-1" (focusul ajunge pe conținut)`);
  }
});

test('QA antet: pe TOATE paginile din dist e un singur antet, o singură ancoră „Sari la conținut”, iar ținta ei există o singură dată', () => {
  const dir = openBuild();
  const pages = textFiles(dir).filter((p) => p.endsWith('.html'));
  assert.ok(pages.length >= 8, `cel puțin 8 pagini HTML în dist (găsite: ${pages.length})`);
  for (const page of pages) {
    const html = readFileSync(page, 'utf8');
    const count = (re) => (html.match(re) ?? []).length;
    assert.equal(count(/<header id="navbar"/g), 1, `${page}: un singur antet`);
    assert.equal(count(/class="skip-link"/g), 1, `${page}: o singură ancoră „Sari la conținut”`);
    assert.equal(count(/<a href="#main-content" class="skip-link"/g), 1, `${page}: ancora duce la #main-content`);
    assert.equal(count(/<main id="main-content"/g), 1, `${page}: #main-content există o singură dată`);
    assert.equal(count(/<main id="main-content" tabindex="-1"/g), 1, `${page}: <main id="main-content"> are tabindex="-1" (ținta ancorei primește focus)`);
    assert.equal(count(/class="nav-cta btn btn-primary btn-small"/g), 1, `${page}: un singur CTA „Discută cu noi” în antet`);
  }
});

test('niciun link intern nu duce la o pagină existentă fără slash final (fără 308)', () => {
  const dir = openBuild();
  const pages = textFiles(dir).filter((p) => p.endsWith('.html'));
  assert.ok(pages.length >= 4, 'paginile din dist');
  for (const file of pages) {
    for (const a of anchors(readFileSync(file, 'utf8'))) {
      const href = attr(a, 'href');
      if (href === undefined || !href.startsWith('/') || href.startsWith('//')) continue;
      const path = href.split(/[?#]/)[0];
      if (path === '' || path.endsWith('/')) continue;
      assert.ok(!existsSync(join(dir, path.slice(1), 'index.html')), `${file}: ${href} trebuie să aibă slash final`);
    }
  }
  // Linkurile legale din footer există și au slash (nu trec cu vederea din cauza filtrului de mai sus).
  const hrefs = anchors(read(dir, 'index.html')).map((a) => attr(a, 'href'));
  for (const path of ['/legal/confidentialitate/', '/legal/cookies/']) assert.ok(hrefs.includes(path), path);
});

test('bifa GDPR trimite la /legal/confidentialitate/, în tab nou, fără hreflang', () => {
  const html = read(openBuild(), 'index.html');
  const a = anchors(html).filter((t) => attr(t, 'href') === '/legal/confidentialitate/' && attr(t, 'target') === '_blank');
  assert.equal(a.length, 1);
  assert.equal(attr(a[0], 'hreflang'), undefined);
  assert.match(a[0], /rel="noopener"/);
});

test('formular: pagina trimite lang "ro" și textele din ro.json; eroarea tehnică e în limba paginii', () => {
  const html = read(openBuild(), 'index.html');
  const texts = JSON.parse(decode(html.match(/<script type="application\/json" id="form-texts">([\s\S]*?)<\/script>/)[1]));
  assert.equal(texts.lang, 'ro');
  assert.equal(texts.errorTechnical, RO['form.errorTechnical']);
  // `invalid` nu are cod de câmp propriu: cade pe eroarea tehnică, în limba paginii (vezi lead-form.js).
  assert.ok(!readFileSync(join(ROOT, 'src/lib/lead-form.js'), 'utf8').match(/FIELD_CODES = \[[^\]]*'invalid'/));
  assert.match(readFileSync(join(ROOT, 'src/components/CaptureFormScript.astro'), 'utf8'), /lang: TEXT\.lang,/);
});

test('noindex: robots noindex apare în dist exact pe paginile cu `noindex: true` în src/content/pages (404.ro.md e singura sursă)', () => {
  const dir = openBuild();
  const pageFiles = { 'index.html': 'home', 'legal/confidentialitate/index.html': 'privacy', 'legal/cookies/index.html': 'cookies', '404.html': '404' };
  for (const [page, key] of Object.entries(pageFiles)) {
    const flagged = /^noindex: true$/m.test(readFileSync(join(ROOT, `src/content/pages/${key}.ro.md`), 'utf8'));
    const robots = meta(read(dir, page), 'robots');
    assert.deepEqual(robots, flagged ? ['noindex'] : [], `${page}: robots`);
  }
  assert.match(readFileSync(join(ROOT, 'src/content/pages/404.ro.md'), 'utf8'), /^noindex: true$/m);
  // componenta 404 nu mai are `noindex` scris în cod: valoarea vine din pageMeta
  assert.doesNotMatch(readFileSync(join(ROOT, 'src/components/NotFoundPage.astro'), 'utf8'), /^\s*noindex\s*$/m);
});

test('og:/twitter: title și description sunt ale paginii pe legal și 404, nu ale homepage-ului', () => {
  const dir = openBuild();
  const homeHtml = read(dir, 'index.html');
  const homeOgTitle = decode(homeHtml.match(/<title>([^<]*)<\/title>/)[1]);
  for (const page of ['legal/cookies/index.html', 'legal/confidentialitate/index.html', '404.html']) {
    const html = read(dir, page);
    const title = decode(html.match(/<title>([^<]*)<\/title>/)[1]);
    const description = meta(html, 'description');
    assert.equal(description.length, 1, page);
    assert.deepEqual(meta(html, 'og:title'), [title], `${page}: og:title`);
    assert.deepEqual(meta(html, 'twitter:title'), [title], `${page}: twitter:title`);
    assert.deepEqual(meta(html, 'og:description'), description, `${page}: og:description`);
    assert.deepEqual(meta(html, 'twitter:description'), description, `${page}: twitter:description`);
    assert.notEqual(meta(html, 'og:title')[0], homeOgTitle, `${page}: nu titlul homepage-ului`);
  }
  // homepage-ul: titlul și descrierea vin din src/content/pages/home.ro.md (și în og:/twitter:), nu din rezerva meta.*
  const home = read(dir, 'index.html');
  const homeTitle = decode(home.match(/<title>([^<]*)<\/title>/)[1]);
  const homeFile = readFileSync(join(ROOT, 'src/content/pages/home.ro.md'), 'utf8');
  assert.equal(homeTitle, homeFile.match(/^title: "(.*)"$/m)[1]);
  assert.deepEqual(meta(home, 'og:title'), [homeTitle]);
  assert.deepEqual(meta(home, 'description'), [homeFile.match(/^description: "(.*)"$/m)[1]]);
  assert.deepEqual(meta(home, 'og:description'), meta(home, 'description'));
});

test('JSON-LD: un singur limbaj (ro), cu @id-ul afacerii și fără EN, în pagina principală', () => {
  const html = read(openBuild(), 'index.html');
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script\b[^>]*>/i)[1]);
  assert.equal(ld.knowsLanguage, 'ro');
  assert.equal(ld['@id'], 'https://sas360.ro/#business');
});
