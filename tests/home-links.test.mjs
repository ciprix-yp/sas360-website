// Ancorele și linkurile din Acasă: funcțiile pure din src/lib/home-links.js și marcajul din index.astro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { interestHref, servicesLink } from '../src/lib/home-links.js';
import { CTA_IDS, CTA_LOCS } from '../src/lib/cta-track.js';

const INDEX = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');

test('interestHref: fără pagină de contact live, ancora formularului din Acasă; cu ea, pagina de contact', () => {
  assert.equal(interestHref('oferta', { contactPath: '', homePath: '/' }), '/?interes=oferta#contact');
  assert.equal(interestHref('educatie', { contactPath: '', homePath: '/' }), '/?interes=educatie#contact');
  assert.equal(interestHref('oferta', { contactPath: '/contact/', homePath: '/' }), '/contact/?interes=oferta');
});

test('interestHref: un interes din afara listei aruncă (nu ajunge în URL)', () => {
  assert.throws(() => interestHref('x&y=1', { contactPath: '', homePath: '/' }));
});

test('servicesLink: ruta live sau ancora #servicii', () => {
  assert.equal(servicesLink('/servicii/'), '/servicii/');
  assert.equal(servicesLink(null), '#servicii');
});

test('Acasă: ancorele servicii, despre, impact, contact (în ordine) și fără secțiunea Proiecte', () => {
  const ids = [...INDEX.matchAll(/<section[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['servicii', 'despre', 'impact']);
  assert.ok(INDEX.indexOf('id="servicii"') < INDEX.indexOf('id="despre"'));
  assert.ok(INDEX.indexOf('id="despre"') < INDEX.indexOf('id="impact"'));
  assert.ok(INDEX.indexOf('id="impact"') < INDEX.indexOf('<CaptureForm'));
  assert.doesNotMatch(INDEX, /id="proiecte"/);
  assert.match(readFileSync(new URL('../src/components/CaptureForm.astro', import.meta.url), 'utf8'), /<section id="contact"/);
});

test('Acasă: butoanele CTA poartă data-cta-id/data-cta-loc din listele măsurării (ADR-0013)', () => {
  const pairs = [...INDEX.matchAll(/data-cta-id="([^"]+)" data-cta-loc="([^"]+)"/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(pairs, [['solicita_oferta', 'hero'], ['participa_educatie', 'impact']]);
  for (const [id, loc] of pairs) assert.ok(CTA_IDS.includes(id) && CTA_LOCS.includes(loc));
});

test('Acasă: reveal-urile urmează storyboard-ul (titlurile, rigla, formularul ca bloc; rândurile și echipamentele cu stagger)', () => {
  assert.equal((INDEX.match(/data-reveal-stagger/g) ?? []).length, 3);
  assert.ok((INDEX.match(/data-reveal-item/g) ?? []).length >= 5);
  assert.ok((INDEX.match(/ data-reveal(?![-\w])/g) ?? []).length >= 5);
  const hero = INDEX.slice(INDEX.indexOf('aria-labelledby="home-title"'), INDEX.indexOf('id="servicii"'));
  assert.doesNotMatch(hero, /data-reveal/, 'hero-ul, deja în ecran, nu se animă');
});

test('Acasă: textele de lucru din macheta B nu ajung în pagină', () => {
  const ro = readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8');
  assert.doesNotMatch(ro, /text de lucru|de completat/i);
});
