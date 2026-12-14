// Teste fără build pentru garda de pagini și linkuri (src/lib/link-check.js, assertDistLinks din dist-guard.js), pe un
// dist sintetic. Testele pe build-ul real sunt în tests/links-build.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { assertDistLinks, distGuardIntegration } from '../src/lib/dist-guard.js';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LEAD_PATH } from '../server/lead.js';
import {
  ACTION_ALLOWED_PATHS,
  distProblems,
  extractRefs,
  listFiles,
  livePagePatterns,
  pageExists,
  pageUrlOf,
  resolveFile,
} from '../src/lib/link-check.js';

function withDist(files, run) {
  const dist = mkdtempSync(join(tmpdir(), 'site-links-'));
  try {
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dist, rel)), { recursive: true });
      writeFileSync(join(dist, rel), text);
    }
    return run(dist);
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
}

const SITE = 'https://sas360.ro';
const LIVE = ['/', '/legal/cookies/', '/404'];
const page = (...hrefs) => `<html><body>${hrefs.map((h) => `<a href="${h}">x</a>`).join('')}</body></html>`;
const BASE = { 'index.html': page('/'), '404.html': page('/'), 'legal/cookies/index.html': page('/'), 'x.css': 'a{}', '_astro/a.js': '1' };
const problemsOf = (files, options = {}) => withDist(files, (dist) => distProblems(dist, { livePaths: LIVE, site: SITE, ...options }));

test('linkuri: toate adresele existente trec (pagină, slash final lipsă, fișier static, ancoră, relativ, extern)', () => {
  const files = {
    ...BASE,
    'index.html': page('/legal/cookies/', '/legal/cookies', '/x.css', '/#contact', '#sus', '/legal/cookies/#sectiune', '/404', 'legal/cookies/', '/_astro/a.js?v=1',
      'https://exemplu.ro/', 'http://exemplu.ro/', '//cdn.exemplu.ro/x', 'mailto:a@b.ro', 'tel:+40700000000', 'mailto:{{EMAIL_PUBLIC}}', 'data:,', '', '?q=1'),
  };
  assert.deepEqual(problemsOf(files), []);
});

test('linkuri: ruta planned (/despre/) pică, cu pagina și linkul numite', () => {
  const problems = problemsOf({ ...BASE, 'index.html': page('/despre/') });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^\/: href \/despre\/ /);
});

test('linkuri: ancora e permisă doar pe o pagină existentă', () => {
  const problems = problemsOf({ ...BASE, 'legal/cookies/index.html': page('/despre/#echipa', '/#ok') });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^\/legal\/cookies\/: href \/despre\/#echipa .*ancora #echipa/);
});

test('linkuri: schemă necunoscută, ieșire din dist/ și fișiere lipsă sunt probleme', () => {
  const problems = problemsOf({ ...BASE, 'index.html': page('javascript:void(0)', '/../secret', '/%2e%2e/secret', '/lipsa.css') });
  assert.equal(problems.length, 4, problems.join('\n'));
  assert.match(problems[0], /schemă necunoscută/);
  assert.match(problems[3], /lipsa\.css/);
  withDist(BASE, (dist) => {
    const set = listFiles(dist);
    assert.equal(resolveFile(set, '/../index.html'), null);
    assert.equal(resolveFile(set, '/%2e%2e/index.html'), null);
    assert.equal(resolveFile(set, '/%E0%A4%A'), null, 'percent-encoding invalid');
  });
});

test('linkuri: linkurile absolute spre propriul domeniu sunt interne (canonical, og:url, hreflang), spre alt domeniu nu', () => {
  const head = (url) => `<head><link rel="canonical" href="${url}"><meta property="og:url" content="${url}"><link rel="alternate" hreflang="ro" href="${url}"></head>`;
  assert.deepEqual(problemsOf({ ...BASE, 'index.html': `<html>${head('https://sas360.ro/legal/cookies/')}</html>` }), []);
  const bad = problemsOf({ ...BASE, 'index.html': `<html>${head('https://sas360.ro/despre/')}</html>` });
  assert.equal(bad.length, 3, bad.join('\n'));
  assert.ok(bad.some((p) => /href https:\/\/sas360\.ro\/despre\//.test(p)));
  assert.ok(bad.some((p) => /^\/: og:url https:\/\/sas360\.ro\/despre\//.test(p)), 'og:url verificat');
  assert.deepEqual(problemsOf({ ...BASE, 'index.html': `<html>${head('https://altsite.ro/despre/')}</html>` }), [], 'alt domeniu: ignorat');
  assert.equal(problemsOf({ ...BASE, 'index.html': page('//sas360.ro/despre/') }).length, 1, 'protocol-relative spre propriul domeniu');
  assert.deepEqual(problemsOf({ ...BASE, 'index.html': page('https://sas360.ro/despre/') }, { site: undefined }), [], 'fără site, totul absolut e extern');
});

test('linkuri: src, srcset, poster și action sunt verificate; action spre /api/ e permis', () => {
  const html = (inner) => `<html>${inner}</html>`;
  assert.deepEqual(problemsOf({ ...BASE, 'index.html': html('<img src="/x.css" srcset="/x.css 1x, /x.css 2x"><script src="/_astro/a.js"></script><form action="/api/lead"></form>') }), []);
  const bad = problemsOf({
    ...BASE,
    'index.html': html('<img src="/lipsa.png"><img src="/x.css" srcset="/x.css 1x, /lipsa2.png 2x"><video poster="/lipsa3.jpg"></video><form action="/despre/"></form><form action="/lipsa-api/"></form>'),
  });
  assert.equal(bad.length, 5, bad.join('\n'));
  assert.ok(bad[0].includes('src /lipsa.png'));
  assert.ok(bad.some((p) => p.includes('srcset /lipsa2.png')));
  assert.ok(bad.some((p) => p.includes('poster /lipsa3.jpg')));
  assert.ok(bad.some((p) => p.includes('action /despre/')));
  assert.deepEqual(problemsOf({ ...BASE, 'index.html': html('<form action="/api/lead"></form>') }, { actionAllowed: [] }).length, 1, 'fără excepții, /api/ nu există în dist');
});

test('linkuri: action e permis doar pe calea exactă a formularului (LEAD_PATH), nu pe orice prefix /api/', () => {
  const html = (action) => `<html><form action="${action}"></form></html>`;
  assert.deepEqual(ACTION_ALLOWED_PATHS, [LEAD_PATH]);
  assert.deepEqual(problemsOf({ ...BASE, 'index.html': html(LEAD_PATH) }), []);
  assert.deepEqual(problemsOf({ ...BASE, 'index.html': html('https://sas360.ro/api/lead') }), [], 'absolut spre propriul domeniu, calea exactă');
  for (const action of ['/api/leed', '/api/lead/', '/api/', '/api/lead/x', '/api/lead.json']) {
    const problems = problemsOf({ ...BASE, 'index.html': html(action) });
    assert.equal(problems.length, 1, `${action}: ${problems.join('; ')}`);
    assert.match(problems[0], new RegExp(`action ${action.replace(/[./]/g, '\\$&')} `));
  }
});

test('linkuri: %2F și %5C codificate într-un segment sunt respinse; segmentele se decodează separat', () => {
  const set = new Set(['index.html', 'legal/cookies/index.html', 'a b/index.html', 'ț/x.css']);
  assert.equal(resolveFile(set, '/legal%2Fcookies/'), null, '%2F nu devine separator');
  assert.equal(resolveFile(set, '/legal%2fcookies/'), null);
  assert.equal(resolveFile(set, '/legal%5Ccookies/'), null);
  assert.equal(resolveFile(set, '/legal/cookies%2F'), null);
  assert.equal(resolveFile(set, '/a%20b/'), 'a b/index.html', 'spațiul codificat se decodează');
  assert.equal(resolveFile(set, '/%C8%9B/x.css'), 'ț/x.css', 'diacritice codificate');
  assert.equal(resolveFile(set, '/legal/cookies/'), 'legal/cookies/index.html');
  const problems = problemsOf({ ...BASE, 'index.html': page('/legal%2Fcookies/') });
  assert.equal(problems.length, 1, problems.join('; '));
});

test('linkuri: parserul acceptă ghilimele simple, valori fără ghilimele, nume cu majuscule, atribute pe mai multe rânduri', () => {
  const refs = extractRefs("<A HREF='/a/'>x</A><a href=/b/ class=x>y</a><a\n  class=\"c\"\n  Href=\"/c/\">z</a><a href = \"/d/\">w</a><a disabled href=/e/>v</a>");
  assert.deepEqual(refs.map((r) => r.value), ['/a/', '/b/', '/c/', '/d/', '/e/']);
  assert.deepEqual(extractRefs('<a href="/a&amp;b/">x</a>').map((r) => r.value), ['/a&b/'], 'entități decodate');
  for (const [html, expected] of [["<a href='/lipsa/'>", '/lipsa/'], ['<a href=/lipsa/>', '/lipsa/'], ['<A HREF="/lipsa/">', '/lipsa/']]) {
    const problems = problemsOf({ ...BASE, 'index.html': html });
    assert.equal(problems.length, 1, html);
    assert.ok(problems[0].includes(expected), html);
  }
});

test('linkuri: hrefurile din script, stil, textarea și comentarii nu se numără; meta cu alte proprietăți nu contează', () => {
  const html =
    '<script>var a = \'<a href="/nu-exista/">\';</script><SCRIPT type="x">x</SCRIPT ><style>/* <a href="/nu-exista/"> */</style><textarea><a href="/nu-exista/"></textarea>' +
    '<!-- <a href="/nu-exista/"> --><meta name="description" content="/nu-exista/"><meta property="og:title" content="/nu-exista/"><a href="/">ok</a>';
  assert.deepEqual(extractRefs(html).map((r) => r.value), ['/']);
  assert.deepEqual(extractRefs('<meta property="og:image" content="/img.png">').map((r) => [r.attr, r.value]), [['og:image', '/img.png']]);
  assert.deepEqual(extractRefs('<a href="/x/"'), [{ tag: 'a', attr: 'href', value: '/x/' }], 'etichetă neînchisă: nu aruncă');
  assert.deepEqual(extractRefs('a < b <3 <a href="/y/">'), [{ tag: 'a', attr: 'href', value: '/y/' }]);
});

test('linkuri: comparația căilor e sensibilă la majuscule (nu depinde de sistemul de fișiere)', () => {
  // Un singur nume per fișier (APFS e insensibil la majuscule și nu poate ține `Img/` și `img/` separat).
  const { 'legal/cookies/index.html': _drop, ...rest } = BASE;
  const files = { ...rest, 'Legal/Cookies/index.html': page('/'), 'Img/Logo.png': 'x', 'index.html': page('/img/logo.png', '/Img/Logo.png', '/legal/cookies/', '/Legal/Cookies/') };
  const problems = problemsOf(files, { livePaths: [...LIVE] });
  assert.equal(problems.length, 3, problems.join('\n'));
  assert.ok(problems.some((p) => p.includes('href /img/logo.png')));
  assert.ok(problems.some((p) => p.includes('href /legal/cookies/ ')), 'minuscule: pagina nu există cu acest nume');
  assert.ok(problems.some((p) => p.startsWith('/Legal/Cookies/: pagina nu corespunde')), 'pagina cu majuscule nu e ruta live /legal/cookies/');
  withDist(files, (dist) => {
    const set = listFiles(dist);
    assert.equal(resolveFile(set, '/Img/Logo.png'), 'Img/Logo.png');
    assert.equal(resolveFile(set, '/img/logo.png'), null);
    assert.equal(pageExists(set, '/Legal/Cookies/'), true);
    assert.equal(pageExists(set, '/legal/cookies/'), false);
  });
});

test('pagini: fiecare pagină din dist/ trebuie să fie o rută live (în afară de /404)', () => {
  const problems = problemsOf({ ...BASE, 'despre/index.html': page('/') });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^\/despre\/: pagina nu corespunde niciunei rute live/);
  assert.deepEqual(problemsOf({ ...BASE, '404.html': page('/') }), [], '/404 e excepție chiar fără rută');
  assert.deepEqual(problemsOf(BASE, { livePaths: ['/', '/legal/cookies/'] }), [], '/404 ok și fără să fie în lista live');
  // fără slash final în adresa paginii (fișier .html direct) nu e o rută live
  assert.match(problemsOf({ ...BASE, 'legal/cookies.html': page('/') })[0], /^\/legal\/cookies: pagina nu corespunde/);
});

test('pagini: rutele dinamice se potrivesc pe tipar ({slug} = kebab-case)', () => {
  const live = ['/', '/proiecte/{slug}/', '/404'];
  const files = { ...BASE, 'proiecte/hala-industriala/index.html': page('/'), 'proiecte/Hala/index.html': page('/'), 'proiecte/a/b/index.html': page('/') };
  const problems = problemsOf(files, { livePaths: live });
  const pages = problems.map((p) => p.split(':')[0]).sort((a, b) => a.localeCompare(b));
  assert.deepEqual(pages, ['/legal/cookies/', '/proiecte/Hala/', '/proiecte/a/b/'].sort((a, b) => a.localeCompare(b)));
  const matches = livePagePatterns(['/proiecte/{slug}/'])[0];
  assert.ok(matches('/proiecte/x-1/') && !matches('/proiecte/x--1/') && !matches('/proiecte//') && !matches('/proiecte/x/y/') && !matches('/proiecte/'));
  assert.ok(livePagePatterns(['/a.b/'])[0]('/a.b/') && !livePagePatterns(['/a.b/'])[0]('/axb/'), 'punctul e literal');
});

test('pageUrlOf, resolveFile, pageExists', () => {
  assert.equal(pageUrlOf('index.html'), '/');
  assert.equal(pageUrlOf('legal/cookies/index.html'), '/legal/cookies/');
  assert.equal(pageUrlOf('404.html'), '/404');
  withDist(BASE, (dist) => {
    const set = listFiles(dist);
    assert.equal(resolveFile(set, '/legal/cookies/'), 'legal/cookies/index.html');
    assert.equal(resolveFile(set, '/legal/cookies'), 'legal/cookies/index.html');
    assert.equal(resolveFile(set, '/'), 'index.html');
    assert.equal(resolveFile(set, '/404'), '404.html');
    assert.equal(pageExists(set, '/404'), true);
    assert.equal(pageExists(set, '/x.css'), false, 'un fișier static nu e pagină');
    assert.equal(pageExists(set, '/despre/'), false);
  });
});

// Fără comentarii bloc și fără linii `//`, ca o integrare comentată să nu treacă testul.
function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('//'))
    .join('\n');
}

test('stripComments: o integrare comentată (bloc sau linie) nu păcălește testul de legare', () => {
  const wrapped = (inner) => `integrations: [\n${inner}\n],\nvite: {}`;
  const matches = (text) => /\bdistGuardIntegration\(\{\s*site:\s*SITE\s*\}\)/.test(stripComments(text));
  assert.equal(matches(wrapped('/* distGuardIntegration({ site: SITE }) */')), false, 'bloc pe o linie');
  assert.equal(matches(wrapped('/*\n  distGuardIntegration({ site: SITE }),\n*/')), false, 'bloc pe mai multe linii');
  assert.equal(matches(wrapped('// distGuardIntegration({ site: SITE }),')), false, 'linie comentată');
  assert.equal(matches(wrapped('/* x */ distGuardIntegration({ site: SITE }),')), true, 'integrarea reală rămâne');
});

test('astro.config.mjs: distGuardIntegration({ site: SITE }) e în integrations (fără ea, garda de linkuri nu rulează în build)', () => {
  const source = stripComments(readFileSync(fileURLToPath(new URL('../astro.config.mjs', import.meta.url)), 'utf8'));
  assert.match(source, /import \{ distGuardIntegration \} from '\.\/src\/lib\/dist-guard\.js';/);
  assert.match(source, /const SITE = 'https:\/\/sas360\.ro';/);
  const start = source.indexOf('integrations: [');
  assert.ok(start !== -1, 'defineConfig are integrations');
  const end = source.indexOf('vite:', start);
  const integrations = source.slice(start, end === -1 ? undefined : end);
  assert.match(integrations, /\bdistGuardIntegration\(\{\s*site:\s*SITE\s*\}\)/);
});

test('assertDistLinks (hook-ul din build): aruncă cu toate problemele, trece pe un dist valid', () => {
  const routes = LIVE.map((path) => ({ path }));
  withDist(BASE, (dist) => assert.doesNotThrow(() => assertDistLinks(dist, { site: SITE, routes })));
  withDist({ ...BASE, 'index.html': page('/despre/'), 'despre/index.html': page('/') }, (dist) => {
    assert.throws(() => assertDistLinks(dist, { site: SITE, routes }), (error) => /^link-check: build oprit/.test(error.message) && error.message.includes('/despre/'));
  });
});

test('distGuardIntegration: hook-ul astro:build:done folosește harta reală de rute și oprește build-ul, pe orice țintă', () => {
  const integration = distGuardIntegration({ site: SITE });
  assert.equal(integration.name, 'dist-guard');
  const hook = integration.hooks['astro:build:done'];
  // harta reală: /, paginile legale, 404 sunt live; /despre/ e planned
  const real = { 'index.html': page('/'), '404.html': page('/'), 'legal/cookies/index.html': page('/'), 'legal/confidentialitate/index.html': page('/') };
  withDist(real, (dist) => assert.doesNotThrow(() => hook({ dir: pathToFileURL(`${dist}/`) })));
  withDist({ ...real, 'despre/index.html': page('/') }, (dist) => assert.throws(() => hook({ dir: pathToFileURL(`${dist}/`) }), /\/despre\/: pagina nu corespunde/));
});
