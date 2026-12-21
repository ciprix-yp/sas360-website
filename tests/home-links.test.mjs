// Ancorele și linkurile din Acasă: funcțiile pure din src/lib/home-links.js și marcajul din index.astro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { interestHref, servicesLink } from '../src/lib/home-links.js';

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

test('Acasă: reveal-urile urmează storyboard-ul (titlurile, rigla, formularul ca bloc; rândurile cu stagger)', () => {
  // Lista echipamentelor a dispărut (lotul copywriterului T23): rămân rândurile de servicii și cardurile din Impact.
  // serviciile, rigla „Cum lucrăm” (tratată ca listă) și cardurile din Impact
  assert.equal((INDEX.match(/data-reveal-stagger/g) ?? []).length, 3);
  assert.equal((INDEX.match(/data-reveal-item/g) ?? []).length, 4);
  assert.ok((INDEX.match(/ data-reveal(?![-\w])/g) ?? []).length >= 5);
  const hero = INDEX.slice(INDEX.indexOf('aria-labelledby="home-title"'), INDEX.indexOf('id="servicii"'));
  assert.doesNotMatch(hero, /data-reveal/, 'hero-ul, deja în ecran, nu se animă');
});

test('Acasă: notele interne ale machetei (text de lucru, loc rezervat, slot foto) nu ajung în pagină', () => {
  const ro = readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8');
  assert.doesNotMatch(ro, /text de lucru|de completat|Loc rezervat|Fotografie:/i);
  assert.doesNotMatch(INDEX, /photo-slot|reserved/);
  // fără locul rezervat pentru fotografia Academy: nu rămâne cod mort (revine cu fotografia și acordul persoanelor);
  // `<img>` în general nu e interzis (ex. o imagine nouă cu alt text, la nevoie)
  assert.doesNotMatch(INDEX, /academyPhoto|academy-photo/);
  assert.doesNotMatch(readFileSync(new URL('../src/styles/home.css', import.meta.url), 'utf8'), /academy-photo/);
});

test('Acasă: titlurile h3 din Impact au clasele tipografice din markup, ca la Servicii (nu regulă în home.css)', () => {
  const impact = INDEX.slice(INDEX.indexOf('id="impact"'), INDEX.indexOf('<CaptureForm'));
  assert.equal((impact.match(/<h3 [^>]*class="font-display text-h3 text-fg"/g) ?? []).length, 2);
  assert.doesNotMatch(readFileSync(new URL('../src/styles/home.css', import.meta.url), 'utf8'), /\.(academy|impact) h3/);
});

test('Acasă: textele vin din ciornă (cu limitele ei) și nu leagă rute planned (servicii/…, tehnologii, impact-social)', () => {
  const ro = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));
  assert.equal(ro['home.title'], 'Dincolo de vizibil.');
  assert.match(ro['services.architecture.body'], /colaborăm cu un arhitect cu drept de semnătură/);
  assert.match(ro['services.topography.body'], /colaborăm cu un specialist autorizat ANCPI/);
  for (const link of ['/servicii/', '/tehnologii/', '/implicare-sociala/', '/proiecte']) assert.ok(!INDEX.includes(`href="${link}`), link);
  assert.doesNotMatch(JSON.stringify(ro), /\[(?:manual|Ciprian|ANAF|anunț)[^\]]*\]/);
});

// Lotul copywriterului T23: întâi explicația comercială, apoi fraza de brand; lista echipamentelor nu mai există.
test('Acasă: în prima secțiune `home.intro` (explicația comercială) vine înaintea `home.body` (fraza de brand)', () => {
  const ro = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));
  assert.match(ro['home.intro'], /^Pregătești o renovare, o construcție sau o intervenție pe teren\?/);
  assert.equal(ro['home.body'], 'Transformăm realitatea fizică în informații utile proiectelor tale și tehnologia în oportunități pentru oameni.');
  const first = INDEX.indexOf("t(lang, 'home.intro')");
  assert.ok(first > 0 && first < INDEX.indexOf("t(lang, 'home.body')"));
});

test('Acasă: fără lista „Tehnologii din dotarea noastră” (marcaj, chei, CSS); „Tehnologie cu sens” are două paragrafe', () => {
  const ro = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(ro).filter((k) => /^about\.(eq|equipment)/.test(k)), []);
  assert.doesNotMatch(INDEX, /equipment|about\.eq/);
  assert.doesNotMatch(readFileSync(new URL('../src/styles/home.css', import.meta.url), 'utf8'), /\.equipment|\.tech-label/);
  assert.ok(INDEX.includes("t(lang, 'about.techBody')") && INDEX.includes("t(lang, 'about.techBody2')"));
  assert.deepEqual([ro['about.step1'], ro['about.step5']], ['Înțelegem proiectul.', 'Livrăm și explicăm.']);
});

// Maparea CTA „Discută cu noi” → destinație: valorile interne (interes, serviciu) nu se schimbă odată cu eticheta.
test('CTA „Discută cu noi”: o singură etichetă, destinațiile păstrate (oferta, oferta+serviciu, educatie)', () => {
  const ro = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));
  const where = { contactPath: '/contact/', homePath: '/' };
  assert.equal(ro['cta.discuss'], 'Discută cu noi');
  const destinations = new Map([
    ['Acasă', interestHref('oferta', where)],
    ['Servicii (nu știu)', interestHref('oferta', where, 'nu-stiu')],
    ['Arhitectură', interestHref('oferta', where, 'arhitectura')],
    ['Topografie', interestHref('oferta', where, 'topografie')],
    ['Activități educaționale', interestHref('educatie', where)],
  ]);
  assert.deepEqual([...destinations.values()], [
    '/contact/?interes=oferta',
    '/contact/?interes=oferta&serviciu=nu-stiu',
    '/contact/?interes=oferta&serviciu=arhitectura',
    '/contact/?interes=oferta&serviciu=topografie',
    '/contact/?interes=educatie',
  ]);
  assert.equal(ro['impact.educationCta'], 'Discută cu noi despre activitățile educaționale');
  // Numele accesibile ale secțiunilor finale (anexa 11).
  assert.equal(ro['servicesPage.ctaAria'], 'Discută cu noi');
  assert.equal(ro['servicesPage.ctaAriaArchitecture'], 'Discută cu noi despre proiectul de arhitectură');
  assert.equal(ro['servicesPage.ctaAriaTopography'], 'Discută cu noi despre proiectul de topografie');
  // Textele vechi ale CTA nu mai există nicăieri în dicționar.
  assert.ok(!Object.values(ro).some((value) => value.includes('Solicită o ofertă')));
});
