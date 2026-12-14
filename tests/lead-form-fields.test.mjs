// ADR-0013 (T12b), partea de formular: câmpurile noi în markup, preselecția din URL și măsurarea `generate_lead`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INTERESTS, SERVICES, charCount, preselectionFromSearch, leadEventParams, trackLead } from '../src/lib/lead-form.js';

const MARKUP = readFileSync(new URL('../src/components/CaptureForm.astro', import.meta.url), 'utf8');
const SCRIPT = readFileSync(new URL('../src/components/CaptureFormScript.astro', import.meta.url), 'utf8');
const RO = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));

test('markup: interest cu 4 radio (ADR-0013) în fieldset/legend; 2 × 2 sub 480 px, 4 pe rând de la 480 px', () => {
  for (const value of INTERESTS) assert.ok(MARKUP.includes(`value: '${value}', label: t(lang, 'form.interest`), value);
  assert.match(MARKUP, /<legend id="interest-legend"/);
  assert.match(MARKUP, /class="choices choices-4" role="radiogroup" aria-labelledby="interest-legend"/);
  assert.match(MARKUP, /\.choices\s*\{[^}]*grid-template-columns: repeat\(2,/);
  assert.match(MARKUP, /@media \(min-width: 480px\)\s*\{\s*\.choices-4\s*\{\s*grid-template-columns: repeat\(4,/);
  assert.match(MARKUP, /\.choice span\s*\{[^}]*min-height: 48px/);
  assert.match(MARKUP, /\.choice input:checked \+ span\s*\{[^}]*background: var\(--color-surface-inverse\);[^}]*color: var\(--color-fg-inverse\)/);
  assert.match(MARKUP, /\.choice input:checked \+ span::before\s*\{[^}]*width: 8px;[^}]*height: 8px;[^}]*var\(--color-accent-inverse\)/);
  assert.match(MARKUP, /\.choice input:focus-visible \+ span\s*\{[^}]*outline: 2px solid var\(--color-accent\)/);
  assert.match(MARKUP, /\.choice input:checked:focus-visible \+ span\s*\{[^}]*var\(--color-accent-inverse\)/);
});

test('markup: grupul „Serviciul (opțional)” cu 3 radio, 3 coloane, ascuns și dezactivat din start', () => {
  assert.match(MARKUP, /<fieldset class="form-field" id="service-group" hidden disabled>/);
  for (const value of SERVICES) assert.ok(MARKUP.includes(`value: '${value}', label: t(lang, 'form.service`), value);
  assert.match(MARKUP, /class="choices choices-3" role="radiogroup" aria-labelledby="service-legend"/);
  assert.match(MARKUP, /\.choices-3\s*\{\s*grid-template-columns: repeat\(3,/);
  assert.match(MARKUP, /\.form-field\[hidden\]\s*\{\s*display: none/);
  assert.equal(RO['form.serviceLabel'], 'Serviciul');
  assert.equal(RO['form.serviceNuStiu'], 'Nu știu încă');
  // Fără animație de înălțime: apariția e instantanee.
  assert.ok(!/transition:[^;]*height/.test(MARKUP));
  // Scriptul: hidden + disabled la alt interes; valoarea se golește.
  assert.match(SCRIPT, /serviceGroup\.hidden = !offer;\s*serviceGroup\.disabled = !offer;/);
  assert.match(SCRIPT, /if \(!offer\) serviceRadios\.forEach\(\(radio\) => \(radio\.checked = false\)\)/);
  // Payload: service doar dacă e bifat (un fieldset dezactivat nu intră în FormData).
  assert.match(SCRIPT, /\.\.\.\(service \? \{ service \} : \{\}\)/);
});

test('markup: message = textarea cu 5 rânduri, maxlength 2000, obligatoriu, indiciul exact legat prin aria-describedby', () => {
  const area = MARKUP.match(/<textarea[\s\S]*?><\/textarea>/)[0];
  assert.match(area, /rows="5"/);
  assert.match(area, /maxlength="2000"/);
  assert.match(area, /\brequired\b/);
  assert.match(area, /aria-describedby="message-help"/);
  assert.match(MARKUP, /<p id="message-help" class="form-hint">/);
  assert.equal(
    RO['form.messageHelp'],
    'Pentru o ofertă: clădirea sau terenul, localitatea și ce decizie pregătești. Nu scrie date despre copii. Cel mult 2000 de caractere.',
  );
  assert.match(MARKUP, /<p id="error-message" class="field-error" hidden><\/p>/);
  assert.match(SCRIPT, /helpId \? `\$\{helpId\} \$\{slot\.id\}` : slot\.id/);
});

test('markup: page vine de la build din Astro.url.pathname, nu din location pe client', () => {
  assert.match(MARKUP, /<input type="hidden" name="page" value=\{Astro\.url\.pathname\} \/>/);
  const code = SCRIPT.replace(/\/\/.*$/gm, '');
  assert.ok(!/location\.(pathname|href)/.test(code), 'scriptul nu citește pathname/href din location');
  assert.match(code, /data\.get\('page'\)/);
});

test('charCount: code points, ca serverul', () => {
  assert.equal(charCount('abc'), 3);
  assert.equal(charCount('😀😀'), 2);
  assert.equal(charCount('ăș'), 2);
});

test('preselecție: valori exacte din liste bifează; serviciul doar împreună cu interes=oferta', () => {
  assert.deepEqual(preselectionFromSearch('?interes=oferta&serviciu=topografie'), { interest: 'oferta', service: 'topografie' });
  assert.deepEqual(preselectionFromSearch('?interes=educatie'), { interest: 'educatie', service: null });
  assert.deepEqual(preselectionFromSearch('?interes=colaborare&serviciu=topografie'), { interest: 'colaborare', service: null });
  assert.deepEqual(preselectionFromSearch('?serviciu=topografie'), { interest: null, service: null });
  assert.deepEqual(preselectionFromSearch(''), { interest: null, service: null });
  assert.deepEqual(preselectionFromSearch('?interes=oferta&serviciu=nu-stiu'), { interest: 'oferta', service: 'nu-stiu' });
});

test('preselecție ostilă: <img onerror>, valori necunoscute, majuscule, spații, duplicate => nimic bifat, nimic în rezultat', () => {
  const hostile = [
    '?interes=<img src=x onerror=alert(1)>',
    '?interes=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E',
    '?interes=oferta"><script>alert(1)</script>',
    '?interes=Oferta',
    '?interes=oferta%20',
    '?interes=arhitectura',
    '?interes=',
    '?interes[]=oferta',
    '?interes=oferta%00',
    '?interes=javascript:alert(1)',
    '?interes=__proto__',
    '?interes=constructor',
  ];
  for (const search of hostile) {
    assert.deepEqual(preselectionFromSearch(search), { interest: null, service: null }, search);
  }
  // Serviciu ostil la un interes valid: interesul se bifează, serviciul nu.
  for (const service of ['<img src=x onerror=alert(1)>', 'Topografie', 'topografie ', 'altceva', '__proto__']) {
    const got = preselectionFromSearch(`?interes=oferta&serviciu=${encodeURIComponent(service)}`);
    assert.deepEqual(got, { interest: 'oferta', service: null }, service);
  }
  // Rezultatul conține doar valori din liste (niciodată textul din URL).
  const got = preselectionFromSearch('?interes=oferta&serviciu=<b>x</b>');
  assert.ok(got.interest === null || INTERESTS.includes(got.interest));
  assert.ok(got.service === null || SERVICES.includes(got.service));
});

test('preselecție în script: parametrul nu se scrie în DOM (fără innerHTML, textContent, setAttribute cu valoarea din URL)', () => {
  const code = SCRIPT.replace(/\/\/.*$/gm, '');
  assert.match(code, /preselectionFromSearch\(window\.location\.search\)/);
  assert.match(code, /radio\.value === value\) radio\.checked = true/);
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write/.test(code));
  // `preselected` se citește doar în pickRadio (comparație cu radio.value).
  const uses = code.match(/preselected\.\w+/g) ?? [];
  assert.deepEqual(uses.sort(), ['preselected.interest', 'preselected.service']);
});

test('generate_lead: doar interes, serviciu și pagina sursă; niciun câmp personal', () => {
  const win = { dataLayer: undefined };
  trackLead(win, { interest: 'oferta', service: 'topografie', page: '/contact/', name: 'Ion', email: 'ion@firmata.ro', phone: '0722', message: 'secret', company: 'X' });
  assert.deepEqual(win.dataLayer, [{ event: 'generate_lead', interes: 'oferta', serviciu: 'topografie', pagina_sursa: '/contact/' }]);
  const json = JSON.stringify(win.dataLayer);
  for (const pii of ['Ion', 'firmata', '0722', 'secret', 'company']) assert.ok(!json.includes(pii), pii);
  // Fără serviciu, cu valori necunoscute: valori neutre, nu textul primit.
  assert.deepEqual(leadEventParams({ interest: '<x>', service: '<y>', page: 'https://evil.example' }), { interes: 'necunoscut', serviciu: 'nespecificat', pagina_sursa: '/' });
  assert.deepEqual(leadEventParams({ interest: 'educatie' }), { interes: 'educatie', serviciu: 'nespecificat', pagina_sursa: '/' });
  // Coada existentă se păstrează.
  const existing = { dataLayer: [{ event: 'x' }] };
  trackLead(existing, { interest: 'altceva' });
  assert.equal(existing.dataLayer.length, 2);
});

test('generate_lead: se declanșează doar la succes, o singură dată; cta_click nu există încă (T13)', () => {
  const code = SCRIPT.replace(/\/\/.*$/gm, '');
  assert.equal(code.split('trackLead(window').length - 1, 1);
  assert.match(code, /case 'success':[\s\S]{0,400}trackLead\(window as unknown as \{ dataLayer\?: unknown\[\] \}, \{ interest, service, page \}\);[\s\S]{0,40}break;/);
  assert.ok(!/cta_click/.test(`${MARKUP}${SCRIPT}`));
  // Nu încarcă nicio bibliotecă de măsurare: nicio referință la gtag/googletagmanager în componente.
  assert.ok(!/gtag|googletagmanager|google-analytics/i.test(`${MARKUP}${SCRIPT}`));
});
