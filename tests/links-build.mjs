// Gărzile de pagini, linkuri și adrese publicate pe build-ul real de preview. NU are sufixul .test.mjs: e importat din
// capture-form.test.mjs, ca toate build-urile `astro build` să ruleze în serie (refolosește `openBuild`).
// Garda de linkuri rulează și în build (hook-ul `astro:build:done`, vezi dist-guard.js): aici verificăm că dist-ul real
// trece, că o a doua trecere pe el e curată și că registrul adreselor publicate se potrivește cu dist-ul.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBuild } from './legal-build.mjs';
import { distProblems, extractRefs, listFiles, pageExists, resolveFile } from '../src/lib/link-check.js';
import { liveRoutes } from '../src/i18n/routes.ts';
import { PUBLISHED_URLS, registryShapeProblems, unservedPublishedUrls } from '../src/lib/published-urls.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const REDIRECTS = join(ROOT, 'public', '_redirects');
const redirectsText = () => (existsSync(REDIRECTS) ? readFileSync(REDIRECTS, 'utf8') : '');
const options = { livePaths: liveRoutes().map((r) => r.path), site: 'https://sas360.ro' };
/** Originea unui URL absolut (parsat, nu prefix de șir), sau `null` dacă valoarea nu e un URL absolut. */
const originOf = (value) => {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

test('linkuri: dist-ul real are doar rute live și fiecare referință internă duce la o pagină sau la un fișier existent', { timeout: 300_000 }, () => {
  const dist = openBuild();
  const files = listFiles(dist);
  const pages = [...files].filter((f) => f.endsWith('.html'));
  assert.ok(pages.length >= 4, 'dist/ are paginile (index, legal x2, 404)');
  const refs = pages.flatMap((f) => extractRefs(readFileSync(join(dist, f), 'utf8')));
  assert.ok(refs.some((r) => r.attr === 'href') && refs.some((r) => r.attr === 'src'), 'garda vede linkuri (nu trece pe gol)');
  assert.ok(refs.some((r) => originOf(r.value) === options.site), 'canonical-ul absolut e verificat ca intern');
  const problems = distProblems(dist, options);
  assert.deepEqual(problems, [], `pagini sau linkuri invalide:\n- ${problems.join('\n- ')}`);
});

test('linkuri, mutații pe dist-ul real: link spre /despre/ și pagină fără rută live fac garda să pice', { timeout: 300_000 }, () => {
  const copy = mkdtempSync(join(tmpdir(), 'site-links-mut-'));
  try {
    cpSync(openBuild(), copy, { recursive: true });
    const index = join(copy, 'index.html');
    const original = readFileSync(index, 'utf8');
    writeFileSync(index, original.replace('</body>', '<a href="/despre/">Despre</a><a href="https://sas360.ro/despre/">Despre</a></body>'));
    const links = distProblems(copy, options);
    assert.equal(links.length, 2, links.join('\n'));
    assert.match(links[0], /^\/: href \/despre\//);
    writeFileSync(index, original);
    mkdirSync(join(copy, 'despre'));
    writeFileSync(join(copy, 'despre', 'index.html'), '<html><body>x</body></html>');
    const pages = distProblems(copy, options);
    assert.equal(pages.length, 1, pages.join('\n'));
    assert.match(pages[0], /^\/despre\/: pagina nu corespunde niciunei rute live/);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

test('cache: fiecare /img/ referit în dist/ (HTML și CSS) are regulă de o oră în _headers, o singură dată', { timeout: 300_000 }, () => {
  const dist = openBuild();
  // Cale de regulă fără `*` = potrivire exactă; `*` = orice rest (ca în Cloudflare).
  const rules = readFileSync(join(ROOT, 'public', '_headers'), 'utf8')
    .split(/\n(?=\/)/)
    .filter((block) => /^\s+Cache-Control: public, max-age=3600$/m.test(block))
    .map((block) => block.split('\n')[0].trim());
  const matches = (rule, path) => (rule.endsWith('*') ? path.startsWith(rule.slice(0, -1)) : path === rule);
  const refs = new Set(
    [...listFiles(dist)]
      .filter((f) => f.endsWith('.html') || f.endsWith('.css'))
      .flatMap((f) => readFileSync(join(dist, f), 'utf8').match(/\/img\/[A-Za-z0-9._/-]+\.(?:webp|png|svg|jpe?g|avif)/g) ?? []),
  );
  assert.ok([...refs].some((r) => r.startsWith('/img/foto/')), 'testul vede pozele (nu trece pe gol)');
  for (const ref of refs) assert.equal(rules.filter((rule) => matches(rule, ref)).length, 1, ref);
});

/** Regulile din _redirects, fără comentarii și linii goale, ca liste de câmpuri. */
const redirectRules = () =>
  redirectsText()
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('#'))
    .map((l) => l.split(/\s+/));

/** Cale cu un singur `/` la început. */
const ROOT_PATH = /^\/(?!\/)/;

/**
 * O țintă e sigură: `https://gazdă…` sau cale internă (un singur `/`), fără `\`. O țintă de pe site (relativă sau
 * absolută) trebuie, după normalizare, să fie o pagină din dist/ și să nu devină `//…`.
 */
const isSafeTarget = (to, files) => {
  if (to.includes('\\') || !(ROOT_PATH.test(to) || /^https:\/\/[^/]/.test(to)) || !URL.canParse(to, options.site)) return false;
  const { origin, pathname } = new URL(to, options.site);
  return origin !== options.site || (!pathname.startsWith('//') && pageExists(files, pathname));
};

// Adresa fără slash final răspunde 308 (nu 307-ul implicit) doar dacă are regulă statică în public/_redirects.
test('_redirects: regulile 308 sunt exact paginile din dist/ (fără `/`)', { timeout: 300_000 }, () => {
  const pages = [...listFiles(openBuild())]
    .filter((f) => f.endsWith('/index.html'))
    .map((f) => `/${f.slice(0, -'index.html'.length)}`);
  const rules = redirectRules().filter((parts) => parts[2] === '308');
  const expected = pages.map((url) => `${url.slice(0, -1)} ${url} 308`).sort();
  assert.deepEqual(rules.map((parts) => parts.join(' ')).sort(), expected);
});

test('_redirects: în afară de 308 doar 301 explicit, nu peste ceva servit din dist/; surse simple și ținte sigure', { timeout: 300_000 }, () => {
  const files = listFiles(openBuild());
  for (const parts of redirectRules()) {
    const rule = parts.join(' ');
    const [from, to, status] = parts;
    assert.equal(parts.length, 3, `${rule}: forma e „sursă țintă cod”`);
    // `?` și `#`: Cloudflare taie query-ul și ancora, deci regula ar prinde calea de dinaintea lor.
    assert.ok(ROOT_PATH.test(from) && !/[*:?#]/.test(from), `${rule}: sursă nepermisă`);
    assert.ok(isSafeTarget(to, files), `${rule}: țintă nesigură`);
    if (status === '308') continue; // sursele și țintele 308 sunt verificate exact în testul de mai sus
    assert.equal(status, '301', `${rule}: doar 308 sau 301`);
    assert.equal(resolveFile(files, from), null, `${rule}: sursa e servită din dist/`);
  }
});

test('registrul adreselor publicate: fiecare adresă e pagină generată în dist/ sau are redirect 301', { timeout: 300_000 }, () => {
  assert.deepEqual(registryShapeProblems(PUBLISHED_URLS), []);
  const files = listFiles(openBuild());
  const problems = unservedPublishedUrls(PUBLISHED_URLS, (url) => pageExists(files, url), redirectsText());
  assert.deepEqual(problems, [], `adrese publicate fără pagină și fără redirect:\n- ${problems.join('\n- ')}`);
});

test('registrul, mutație: o adresă falsă în registru pică, ștearsă trece', { timeout: 300_000 }, () => {
  const files = listFiles(openBuild());
  const exists = (url) => pageExists(files, url);
  const problems = unservedPublishedUrls([...PUBLISHED_URLS, '/adresa-falsa/'], exists, redirectsText());
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^\/adresa-falsa\//);
  assert.deepEqual(unservedPublishedUrls(PUBLISHED_URLS, exists, redirectsText()), []);
  // O pagină care chiar există (`/`) trece, deci garda nu respinge totul.
  assert.deepEqual(unservedPublishedUrls(['/', '/legal/cookies/'], exists, ''), []);
});
