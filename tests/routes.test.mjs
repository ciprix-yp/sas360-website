import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTES, ROUTE_KEYS, pathFor, pathForIn, alternatesFor, keyForPath, liveRoutes, isLive } from '../src/i18n/routes.ts';

const SAMPLE_SLUG = 'conferinta-2026';
const params = (key) => (ROUTES[key].ro.path.includes('{slug}') ? { slug: SAMPLE_SLUG } : undefined);

// Snapshot: cheie, RO, EN, stare RO, stare EN. Setul minim din M0; rutele finale vin într-un task următor.
// EN e `planned` peste tot (ADR-0010).
const SNAPSHOT = [
  ['home', '/', '/en/', 'live', 'planned'],
  ['privacy', '/legal/confidentialitate/', '/en/legal/privacy/', 'live', 'planned'],
  ['cookies', '/legal/cookies/', '/en/legal/cookies/', 'live', 'planned'],
  ['404', '/404', '/en/404', 'live', 'planned'],
  // D9 (ADR-0012): rutele noi sunt `planned` până apar paginile.
  ['about', '/despre/', '/en/about/', 'planned', 'planned'],
  ['services', '/servicii/', '/en/services/', 'live', 'planned'],
  ['service', '/servicii/{slug}/', '/en/services/{slug}/', 'live', 'planned'],
  ['technologies', '/tehnologii/', '/en/technologies/', 'live', 'planned'],
  ['projects', '/proiecte/', '/en/projects/', 'planned', 'planned'],
  ['project', '/proiecte/{slug}/', '/en/projects/{slug}/', 'planned', 'planned'],
  // Lotul 1 workshopuri: `education` devine pagina Workshopuri (live); `socialImpact` își schimbă adresa (nepublicată).
  // Lotul 3a: pagina Implicare socială există, deci `socialImpact` (RO) trece pe live.
  ['socialImpact', '/implicare-sociala/', '/en/social-involvement/', 'live', 'planned'],
  ['education', '/workshopuri/', '/en/workshops/', 'live', 'planned'],
  ['contact', '/contact/', '/en/contact/', 'live', 'planned'],
  ['funding', '/finantare/', '/en/funding/', 'planned', 'planned'],
];

test('adresele sunt înghețate (snapshot al întregului tabel)', () => {
  assert.deepEqual([...ROUTE_KEYS].sort(), SNAPSHOT.map(([k]) => k).sort(), 'Setul de chei s-a schimbat: actualizează snapshot-ul doar cu aprobare.');
  const actual = SNAPSHOT.map(([k]) => [k, ROUTES[k].ro.path, ROUTES[k].en.path, ROUTES[k].ro.status, ROUTES[k].en.status]);
  assert.deepEqual(
    actual,
    SNAPSHOT,
    'Adresele site-ului sunt înghețate odată publicate: orice schimbare de slug cere redirect 301 și aprobare explicită. ' +
      'Abia după aceea actualizează SNAPSHOT-ul din acest test (o schimbare de stare live/planned e permisă când pagina chiar apare).',
  );
});

test('14 chei: 4 din M0 și 10 din D9', () => {
  assert.equal(ROUTE_KEYS.length, 14);
});

test('slug-uri unice: RO, EN și global', () => {
  const ro = ROUTE_KEYS.map((k) => ROUTES[k].ro.path);
  const en = ROUTE_KEYS.map((k) => ROUTES[k].en.path);
  assert.equal(new Set(ro).size, ro.length, 'duplicate în RO');
  assert.equal(new Set(en).size, en.length, 'duplicate în EN');
  assert.equal(new Set([...ro, ...en]).size, ro.length + en.length, 'duplicate între RO și EN');
});

test('format: litere mici, cifre, cratimă, slash final (excepție /404)', () => {
  for (const key of ROUTE_KEYS) {
    for (const lang of ['ro', 'en']) {
      const { path } = ROUTES[key][lang];
      assert.match(path, /^\/[a-z0-9{}/-]*$/, `${key}/${lang}: caractere nepermise în ${path}`);
      assert.ok(!path.includes('//'), `${key}/${lang}: // în ${path}`);
      if (key === '404') assert.ok(!path.endsWith('/') || path === '/', `${key}/${lang}: /404 nu are slash final`);
      else assert.ok(path.endsWith('/'), `${key}/${lang}: lipsește slash-ul final în ${path}`);
      for (const seg of path.split('/').filter(Boolean)) {
        assert.match(seg, /^(?:\{slug\}|[a-z0-9]+(?:-[a-z0-9]+)*)$/, `${key}/${lang}: segment invalid "${seg}"`);
      }
    }
  }
});

test('perechi RO/EN: EN începe cu /en/, RO nu; același număr de segmente dinamice', () => {
  for (const key of ROUTE_KEYS) {
    const { ro, en } = ROUTES[key];
    assert.ok(en.path === '/en' || en.path.startsWith('/en/'), `${key}: EN trebuie să înceapă cu /en/`);
    assert.ok(!(ro.path === '/en' || ro.path.startsWith('/en/')), `${key}: RO nu are voie să înceapă cu /en/`);
    assert.equal(ro.path.includes('{slug}'), en.path.includes('{slug}'), `${key}: {slug} trebuie în ambele limbi`);
  }
});

test('stări: doar RO e live; nicio rută EN live (ADR-0010)', () => {
  const live = liveRoutes().map((r) => `${r.key}:${r.lang}`).sort();
  assert.deepEqual(live, ['404:ro', 'contact:ro', 'cookies:ro', 'education:ro', 'home:ro', 'privacy:ro', 'service:ro', 'services:ro', 'socialImpact:ro', 'technologies:ro']);
  assert.equal(isLive('privacy', 'ro'), true);
  assert.equal(isLive('privacy', 'en'), false);
});

test('pathFor: rute statice; dinamice doar cu slug valid (pe o hartă sintetică, fiindcă M0 nu are rute dinamice)', () => {
  assert.equal(pathFor('home', 'en'), '/en/');
  assert.equal(pathFor('privacy', 'ro'), '/legal/confidentialitate/');
  const variant = (path) => ({ path, status: 'planned' });
  const fake = { item: { ro: variant('/proiecte/{slug}/'), en: variant('/en/projects/{slug}/') } };
  assert.equal(pathForIn(fake, 'item', 'ro', { slug: 'x' }), '/proiecte/x/');
  assert.equal(pathForIn(fake, 'item', 'en', { slug: 'x' }), '/en/projects/x/');
  assert.throws(() => pathForIn(fake, 'item', 'ro'));
  assert.throws(() => pathForIn(fake, 'item', 'ro', { slug: 'Ab/c' }));
});

test('keyForPath e inversa lui pathFor, pe toate cheile și limbile', () => {
  for (const key of ROUTE_KEYS) {
    for (const lang of ['ro', 'en']) {
      const p = params(key);
      const path = pathFor(key, lang, p);
      const got = keyForPath(path);
      assert.deepEqual(got, { key, lang, ...(p ? { slug: p.slug } : {}) }, `${key}/${lang}: ${path}`);
    }
  }
});

test('keyForPath: tolerant la slash final, respinge necunoscutele', () => {
  assert.deepEqual(keyForPath('/legal/cookies'), { key: 'cookies', lang: 'ro' });
  assert.deepEqual(keyForPath('/en/legal/privacy'), { key: 'privacy', lang: 'en' });
  assert.deepEqual(keyForPath('/404/'), { key: '404', lang: 'ro' });
  assert.deepEqual(keyForPath('/en'), { key: 'home', lang: 'en' });
  assert.equal(keyForPath('/nu-exista/'), null);
  assert.equal(keyForPath('/legal/cookies/a/'), null);
  assert.equal(keyForPath('/exemplu/'), null, 'rutele vechi din versiunea sursă nu mai există');
});

test('alternatesFor: fără EN live, doar RO și x-default spre RO (fără hreflang EN)', () => {
  assert.deepEqual(alternatesFor('home'), { ro: '/', 'x-default': '/' });
  assert.deepEqual(alternatesFor('privacy'), { ro: '/legal/confidentialitate/', 'x-default': '/legal/confidentialitate/' });
});

test('pathForIn: pe o hartă sintetică, slug-ul care coliziona cu o rută statică de sub același prefix e respins', () => {
  const variant = (path) => ({ path, status: 'planned' });
  const fake = {
    list: { ro: variant('/x/{slug}/'), en: variant('/en/x/{slug}/') },
    archive: { ro: variant('/x/arhiva/'), en: variant('/en/x/archive/') },
  };
  assert.throws(() => pathForIn(fake, 'list', 'ro', { slug: 'arhiva' }), /coliziona/);
  assert.throws(() => pathForIn(fake, 'list', 'en', { slug: 'archive' }), /coliziona/);
  assert.equal(pathForIn(fake, 'list', 'ro', { slug: 'altceva' }), '/x/altceva/');
  // Coliziunea e pe limbă: „arhiva” nu e rută statică în EN.
  assert.equal(pathForIn(fake, 'list', 'en', { slug: 'arhiva' }), '/en/x/arhiva/');
  assert.equal(pathForIn(fake, 'archive', 'ro'), '/x/arhiva/');
});

test('nu există pagini EN în sursă cât timp nicio rută EN nu e live', async () => {
  const { existsSync } = await import('node:fs');
  assert.ok(!existsSync(new URL('../src/pages/en', import.meta.url)), 'src/pages/en nu există');
  assert.equal(liveRoutes().filter((r) => r.lang === 'en').length, 0);
});
