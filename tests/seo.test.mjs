import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as seo from '../src/lib/seo.ts';
import {
  localBusiness,
  breadcrumbList,
  pageBreadcrumbs,
  absoluteUrl,
  service,
  webSite,
  serializeJsonLd,
  BUSINESS_ID,
  SITE_ORIGIN,
} from '../src/lib/seo.ts';
import { CONTACT_TELEPHONE, CONTACT_TELEPHONE_INTL, CONTACT_EMAIL } from '../src/lib/contact.ts';
import { parsePhone } from '../src/lib/phone.js';
import { firm, FIRMA_STRADA } from '../src/lib/firm.js';

const read = (p) => readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)), 'utf8');

test('@id stabili', () => {
  assert.equal(SITE_ORIGIN, 'https://sas360.ro');
  assert.equal(BUSINESS_ID, 'https://sas360.ro/#business');
  // Un singur @id al afacerii; `organization()` și `ORGANIZATION_ID` au dispărut (ADR-0017).
  assert.ok(!('organization' in seo) && !('ORGANIZATION_ID' in seo));
  for (const enEnabled of [true, false]) {
    assert.equal(localBusiness('ro', { enEnabled })['@id'], BUSINESS_ID, `ro, EN ${enEnabled}`);
    assert.equal(localBusiness('en', { enEnabled })['@id'], BUSINESS_ID, `en, EN ${enEnabled}`);
  }
});

test('JSON-LD: fără CUI, Reg. Com., TVA sau stradă (ADR-0016, ADR-0017)', () => {
  const all = JSON.stringify([
    localBusiness('ro', { enEnabled: false }),
    localBusiness('en', { enEnabled: true }),
    webSite('ro'),
    service({ name: 'Serviciu', description: 'Descriere', url: 'https://sas360.ro/servicii/x/' }),
  ]);
  for (const key of ['vatID', 'taxID', 'streetAddress', 'postalCode']) assert.ok(!all.includes(`"${key}"`), `cheia ${key}`);
  for (const secret of [firm('FIRMA_CUI'), firm('FIRMA_RC')]) assert.ok(!all.includes(secret), 'valoare de identificare legală în JSON-LD');
});

test('JSON-LD: nicio adresă stradală; LocalBusiness păstrează doar localitatea, județul și țara', () => {
  for (const lang of ['ro', 'en']) {
    const b = localBusiness(lang, { enEnabled: true });
    assert.ok(!('streetAddress' in b.address), `${lang}: fără streetAddress`);
    assert.deepEqual(Object.keys(b.address).sort(), ['@type', 'addressCountry', 'addressLocality', 'addressRegion']);
    assert.ok(!JSON.stringify(b).includes(FIRMA_STRADA), `${lang}: fără strada în JSON-LD`);
  }
});

test('contact: forma afișată a telefonului și cea internațională sunt același număr', () => {
  assert.deepEqual(parsePhone(CONTACT_TELEPHONE), { ok: true, value: CONTACT_TELEPHONE_INTL });
});

test('localBusiness: descrierea e textul de sine stătător din ro.json (meta.schemaDescription), fără marcaj {{…}}', () => {
  const ro = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));
  const { description } = localBusiness('ro', { enEnabled: false });
  assert.equal(description, ro['meta.schemaDescription']);
  // Diferență voită: schema descrie entitatea, descrierea Google de pe Acasă (home.ro.md) are CTA și text propriu.
  assert.ok(description.trim() !== '', 'descrierea entității e nevidă');
  assert.ok(description.includes('SAS 360') && description.includes('Satu Mare'), 'numește entitatea și localitatea');
  // `\b` fără flagul `u` nu vede granița după „ă”: lookaround Unicode.
  const CTA = /(?<!\p{L})(?:Discută|Contactează|Scrie|Solicită|Cere)(?!\p{L})/u;
  assert.match('Discută cu noi', CTA, 'control: prinde „Discută cu noi”');
  assert.match('Solicită o ofertă', CTA, 'control: prinde „Solicită o ofertă”');
  assert.match('Contactează-ne', CTA, 'control: prinde „Contactează”');
  assert.doesNotMatch('Scriere și descriere', CTA, 'control: nu prinde cuvinte care doar încep la fel');
  assert.doesNotMatch(description, CTA, 'nu e un CTA');
  assert.match(description, /^SAS 360 oferă servicii de arhitectură și topografie în Satu Mare/);
  assert.notEqual(description, ro['home.intro'], 'home.intro e textul comercial din hero, nu descrierea entității');
  assert.doesNotMatch(description, /\{\{/);
  assert.doesNotMatch(description, /[{}]/);
});

test('localBusiness: telefon și email din config, parentOrganization, @id și cu EN închis', () => {
  const ro = localBusiness('ro', { enEnabled: false });
  assert.equal(ro['@type'], 'LocalBusiness');
  assert.equal(ro['@id'], BUSINESS_ID);
  assert.equal(ro.knowsLanguage, 'ro');
  assert.equal(ro.name, 'SAS 360', 'numele comercial (marca), nu denumirea juridică');
  assert.equal(ro.parentOrganization.name, firm('FIRMA_DENUMIRE'));
  assert.equal(ro.telephone, CONTACT_TELEPHONE_INTL);
  assert.equal(ro.telephone, '+40744523220');
  assert.equal(ro.email, CONTACT_EMAIL);
  assert.deepEqual(ro.parentOrganization, { '@type': 'Organization', name: firm('FIRMA_DENUMIRE') });
  assert.equal(ro.url, 'https://sas360.ro/');
  const en = localBusiness('en', { enEnabled: true });
  assert.equal(en.url, 'https://sas360.ro/en/');
  assert.deepEqual(en.knowsLanguage, ['ro', 'en']);
  assert.deepEqual(Object.keys(en), Object.keys(localBusiness('ro', { enEnabled: true })));
});

test('localBusiness: logo = URL absolut spre PNG-ul pătrat 512 x 512 care există în public/ (ADR-0018)', () => {
  for (const lang of ['ro', 'en']) {
    const { logo } = localBusiness(lang, { enEnabled: true });
    assert.equal(logo, seo.LOGO_URL);
    const url = new URL(logo);
    assert.equal(url.origin, 'https://sas360.ro');
    const bytes = readFileSync(new URL(`../public${url.pathname}`, import.meta.url));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'PNG');
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [512, 512]);
  }
});

test('localBusiness: fără câmpuri neconfirmate (premii, imagine, alte nume, domenii de expertiză)', () => {
  const ld = localBusiness('ro', { enEnabled: true });
  for (const forbidden of ['award', 'image', 'alternateName', 'knowsAbout', 'areaServed', 'sameAs', 'geo', 'openingHours', 'makesOffer']) {
    assert.ok(!(forbidden in ld), `${forbidden} nu e confirmat`);
  }
});

test('layout-ul nu scrie telefonul și emailul de mână', () => {
  const layout = read('src/layouts/BaseLayout.astro');
  assert.ok(!/\+40\s?\d/.test(layout), 'telefon scris în layout');
  assert.ok(!/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(layout), 'email scris în layout');
  assert.ok(layout.includes('localBusiness('), 'layout-ul folosește seo.ts');
});

test('breadcrumbList: poziții de la 1, respinge lista goală', () => {
  const b = breadcrumbList([
    { name: 'Acasă', url: 'https://sas360.ro/' },
    { name: 'Pagină', url: 'https://sas360.ro/pagina/' },
  ]);
  assert.equal(b['@type'], 'BreadcrumbList');
  assert.deepEqual(b.itemListElement.map((i) => i.position), [1, 2]);
  assert.equal(b.itemListElement[1].item, 'https://sas360.ro/pagina/');
  assert.throws(() => breadcrumbList([]), /goală/);
  assert.throws(() => breadcrumbList([{ name: '', url: 'https://sas360.ro/' }]), /gol/);
});

test('pageBreadcrumbs: Acasă + pagina, cu adresa din harta de rute', () => {
  const b = pageBreadcrumbs('ro', 'privacy', 'Confidențialitate');
  assert.deepEqual(b.itemListElement.map((i) => i.item), ['https://sas360.ro/', 'https://sas360.ro/legal/confidentialitate/']);
});

test('absoluteUrl și pageBreadcrumbs cu părinte: Acasă → Servicii → pagina, adrese absolute din harta de rute', () => {
  assert.equal(absoluteUrl('home', 'ro'), 'https://sas360.ro/');
  assert.equal(absoluteUrl('service', 'ro', { slug: 'arhitectura' }), 'https://sas360.ro/servicii/arhitectura/');
  const b = pageBreadcrumbs('ro', 'service', 'Arhitectură', { params: { slug: 'arhitectura' }, parent: { key: 'services', name: 'Servicii' } });
  assert.deepEqual(b.itemListElement.map((i) => [i.position, i.name, i.item]), [
    [1, 'Acasă', 'https://sas360.ro/'],
    [2, 'Servicii', 'https://sas360.ro/servicii/'],
    [3, 'Arhitectură', 'https://sas360.ro/servicii/arhitectura/'],
  ]);
});

test('service: furnizor prin @id-ul afacerii, url opțional; fără oferte sau prețuri (nu sunt confirmate)', () => {
  const s = service({ name: 'Serviciu de exemplu', description: 'Descriere' });
  assert.equal(s['@type'], 'Service');
  assert.deepEqual(s.provider, { '@id': BUSINESS_ID });
  assert.ok(!('url' in s));
  const withUrl = service({ name: 'Serviciu de exemplu', description: 'Descriere', url: 'https://sas360.ro/servicii/x/' });
  assert.equal(withUrl.url, 'https://sas360.ro/servicii/x/');
  assert.equal(withUrl.name, 'Serviciu de exemplu');
  assert.equal(withUrl.description, 'Descriere');
  for (const forbidden of ['areaServed', 'sameAs', 'logo', 'image', 'review', 'openingHours']) assert.ok(!(forbidden in withUrl), forbidden);
  assert.ok(!('offers' in s));
  assert.throws(() => service({ name: ' ', description: 'x' }), /name/);
});

test('webSite: limba paginii, editor prin @id', () => {
  const ro = webSite('ro');
  const en = webSite('en');
  assert.equal(ro['@type'], 'WebSite');
  assert.equal(ro.url, 'https://sas360.ro/');
  assert.equal(en.url, 'https://sas360.ro/en/');
  assert.equal(en.inLanguage, 'en');
  assert.notEqual(ro['@id'], en['@id']);
  assert.deepEqual(ro.publisher, { '@id': BUSINESS_ID });
  assert.ok(!('vatID' in ro) && !('taxID' in ro));
});

test('serializeJsonLd: escape „<”, JSON valid la round-trip', () => {
  const out = serializeJsonLd({ a: '</script><b>' });
  assert.ok(!out.includes('<'));
  assert.ok(out.includes('\\u003c/script>'));
  assert.deepEqual(JSON.parse(out), { a: '</script><b>' });
});
