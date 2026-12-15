// ADR-0013 (T12b), partea de formular: câmpurile noi în markup, preselecția din URL și măsurarea `generate_lead`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { preselectionFromSearch, leadEventParams, trackLead, syncServiceGroup, guardSubmit, createSubmitButton, submitLead } from '../src/lib/lead-form.js';
import { INTERESTS, SERVICES, MESSAGE_MAX_CHARS, charCount, parseMessage } from '../src/lib/lead-contract.js';

const MARKUP = readFileSync(new URL('../src/components/CaptureForm.astro', import.meta.url), 'utf8');
const SCRIPT = readFileSync(new URL('../src/components/CaptureFormScript.astro', import.meta.url), 'utf8');
const RO = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));

test('markup: interest cu 4 radio (ADR-0013) în fieldset/legend; 2 × 2 sub 480 px, 4 pe rând de la 480 px', () => {
  // Componenta face `map` peste listele din src/lib/lead-contract.js; fiecare valoare are cheie de text în ro.json.
  assert.match(MARKUP, /import \{ INTERESTS, SERVICES, MESSAGE_MAX_CHARS, NAME_MAX_CHARS, COMPANY_MAX_CHARS \} from '\.\.\/lib\/lead-contract\.js'/);
  assert.match(MARKUP, /\{INTERESTS\.map\(\(value\) => \(/);
  for (const value of INTERESTS) assert.ok(MARKUP.includes(`${value}: t(lang, 'form.interest`) && RO[`form.interest${value[0].toUpperCase()}${value.slice(1)}`], value);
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

test('markup: grupul „Domeniul proiectului (opțional)” cu 3 radio, 3 coloane, ascuns și dezactivat din start', () => {
  assert.match(MARKUP, /<fieldset class="form-field" id="service-group" hidden disabled>/);
  assert.match(MARKUP, /\{SERVICES\.map\(\(value\) => \(/);
  assert.equal(SERVICES.length, 3);
  for (const key of ['form.serviceArhitectura', 'form.serviceTopografie', 'form.serviceNuStiu']) assert.ok(MARKUP.includes(`t(lang, '${key}')`) && RO[key], key);
  assert.match(MARKUP, /class="choices choices-3" role="radiogroup" aria-labelledby="service-legend"/);
  assert.match(MARKUP, /\.choices-3\s*\{\s*grid-template-columns: repeat\(3,/);
  assert.match(MARKUP, /\.form-field\[hidden\]\s*\{\s*display: none/);
  assert.equal(RO['form.serviceLabel'], 'Domeniul proiectului');
  assert.equal(RO['form.serviceNuStiu'], 'Nu știu încă sau am nevoie de mai multe servicii');
  // Fără animație de înălțime: apariția e instantanee.
  assert.ok(!/transition:[^;]*height/.test(MARKUP));
  // Logica e în funcția pură syncServiceGroup (testată mai jos); scriptul doar o apelează. Debifarea la clic a dispărut.
  assert.match(SCRIPT, /syncServiceGroup\(\{ selectedInterest, group: serviceGroup, serviceRadios \}\)/);
  assert.ok(!/lastService/.test(SCRIPT), 'fără debifare la clic (opțiunea „Nu știu încă” acoperă cazul)');
  // Payload: service doar dacă e bifat (un fieldset dezactivat nu intră în FormData).
  assert.match(SCRIPT, /\.\.\.\(service \? \{ service \} : \{\}\)/);
});

test('markup: message = textarea cu 5 rânduri, maxlength 2000, obligatoriu, indiciul exact legat prin aria-describedby', () => {
  const area = MARKUP.match(/<textarea[\s\S]*?><\/textarea>/)[0];
  assert.match(area, /rows="5"/);
  assert.match(area, /maxlength=\{MESSAGE_MAX_CHARS\}/);
  assert.match(area, /\brequired\b/);
  assert.match(area, /aria-describedby="message-help"/);
  assert.match(MARKUP, /<div id="message-help" class="form-hint message-help">/);
  // Textul de ajutor: două paragrafe, ambele vizibile mereu (pentru proiecte și pentru activitățile educaționale).
  assert.match(RO['form.messageHelpProject'], /^Spune-ne pe scurt ce vrei să realizezi sau ce problemă întâmpini\..*Nu este necesar să ai toate detaliile\.$/);
  assert.match(RO['form.messageHelpEducation'], /\{strong\}Nu include nume sau alte date personale ale copiilor\.\{\/strong\}$/);
  assert.ok(MARKUP.includes("t(lang, 'form.messageHelpProject')") && MARKUP.includes('k="form.messageHelpEducation"'));
  assert.equal(RO['form.messageLimit'], '(maximum 2.000 de caractere)');
  assert.match(MARKUP, /<p id="error-message" class="field-error" hidden><\/p>/);
  assert.match(SCRIPT, /helpId \? `\$\{helpId\} \$\{slot\.id\}` : slot\.id/);
});

test('markup: page vine de la build din Astro.url.pathname, nu din location pe client', () => {
  assert.match(MARKUP, /<input type="hidden" name="page" value=\{Astro\.url\.pathname\} \/>/);
  const code = SCRIPT.replace(/\/\/.*$/gm, '');
  assert.ok(!/location\.(pathname|href)/.test(code), 'scriptul nu citește pathname/href din location');
  assert.match(code, /data\.get\('page'\)/);
});

/** DOM fals pentru grupul „Serviciul”: aceleași proprietăți pe care le folosește syncServiceGroup. */
function fakeForm() {
  const group = { hidden: true, disabled: true };
  const radios = SERVICES.map((value) => ({ value, checked: false }));
  const state = { interest: null };
  // ca scriptul: la schimbarea interesului se apelează sincronizarea; la clic, radio-ul se bifează (ca în browser)
  return {
    group,
    radios,
    chooseInterest(value) {
      state.interest = value;
      syncServiceGroup({ selectedInterest: state.interest, group, serviceRadios: radios });
    },
    clickService(value) {
      for (const radio of radios) radio.checked = radio.value === value && !group.disabled;
    },
    checked: () => radios.find((radio) => radio.checked)?.value ?? null,
  };
}

test('syncServiceGroup: apare doar la „Ofertă”; la alt interes hidden + disabled + golit', () => {
  const f = fakeForm();
  f.chooseInterest('oferta');
  assert.deepEqual([f.group.hidden, f.group.disabled], [false, false]);
  f.clickService('topografie');
  assert.equal(f.checked(), 'topografie');
  for (const interest of ['educatie', 'colaborare', 'altceva', null]) {
    f.chooseInterest('oferta');
    f.clickService('nu-stiu');
    f.chooseInterest(interest);
    assert.deepEqual([f.group.hidden, f.group.disabled, f.checked()], [true, true, null], String(interest));
  }
});

test('secvența din review: Ofertă → Topografie → Educație → Ofertă → Topografie: primul clic bifează (și rămâne bifat)', () => {
  const f = fakeForm();
  f.chooseInterest('oferta');
  f.clickService('topografie');
  assert.equal(f.checked(), 'topografie');
  f.chooseInterest('educatie');
  assert.equal(f.checked(), null);
  f.chooseInterest('oferta');
  assert.equal(f.checked(), null, 'valoarea nu reapare la revenire');
  f.clickService('topografie');
  assert.equal(f.checked(), 'topografie', 'primul clic după revenire bifează');
  // alt serviciu înlocuiește, nu se acumulează
  f.clickService('arhitectura');
  assert.equal(f.checked(), 'arhitectura');
});

test('limita de 2000 de caractere la client (funcția pură folosită de script): 2000 trec, 2001 nu; gol nu; code points', () => {
  assert.equal(MESSAGE_MAX_CHARS, 2000);
  assert.equal(parseMessage('a'.repeat(2000)).ok, true);
  assert.deepEqual(parseMessage('a'.repeat(2001)), { ok: false, error: 'message' });
  assert.deepEqual(parseMessage('   '), { ok: false, error: 'message' });
  assert.deepEqual(parseMessage(null), { ok: false, error: 'message' });
  const emoji = String.fromCodePoint(0x1f600);
  assert.equal(parseMessage(emoji.repeat(2000)).ok, true);
  assert.deepEqual(parseMessage(emoji.repeat(2001)), { ok: false, error: 'message' });
  // Regula de caractere, aceeași ca pe server: LRM și soft hyphen se scot, ZWJ rămâne, RLO / tag / surogat pică.
  assert.equal(parseMessage(`a${String.fromCodePoint(0x200e)}b${String.fromCodePoint(0xad)}c`).text, 'abc');
  const dev = `Salut ${String.fromCodePoint(0x1f468, 0x200d, 0x1f4bb)}`;
  assert.equal(parseMessage(dev).text, dev);
  for (const cp of [0x202e, 0xe0041]) assert.deepEqual(parseMessage(`a${String.fromCodePoint(cp)}`), { ok: false, error: 'message_chars' }, cp.toString(16));
  assert.deepEqual(parseMessage('a\ud800'), { ok: false, error: 'message_chars' });
  assert.match(RO['form.errorMessageChars'], /^Mesajul conține caractere invizibile neacceptate\. Încearcă să rescrii textul direct în formular\.$/);
  // Verificarea rulează în script, înainte de Turnstile (validarea locală precede submitLead).
  assert.ok(SCRIPT.indexOf('validateLeadForm(') > 0 && SCRIPT.indexOf('validateLeadForm(') < SCRIPT.indexOf('await submitLead('));
});

test('două submit-uri pornite fără await între ele: pleacă o singură cerere', async () => {
  const classes = new Map();
  const button = {
    textContent: 'Trimite cererea',
    setAttribute: (k, v) => classes.set(k, v),
    getAttribute: (k) => classes.get(k) ?? null,
  };
  const submit = createSubmitButton(button, { label: 'Trimite cererea', busyLabel: 'Se trimite…' });
  let fetches = 0;
  const fetchFn = async () => {
    fetches += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const handler = guardSubmit(submit, () =>
    submitLead({ payload: {}, getToken: async () => 'tok', fetchFn, busy: submit.busy, reenable: submit.idle, resetWidget: () => {} }),
  );
  const event = { preventDefault() {} };
  const first = handler(event); // fără await între ele
  const second = handler(event);
  await Promise.all([first, second]);
  assert.equal(fetches, 1, 'o singură cerere');
});

test('buton: lățime completă sub 480 px, automată de la 480 px; eroarea grupului nu schimbă dimensiunea (outline, nu chenar de 2 px)', () => {
  assert.match(MARKUP, /class="btn btn-primary form-submit"/);
  assert.match(MARKUP, /\.form-submit\s*\{\s*width: 100%;\s*\}/);
  assert.match(MARKUP, /@media \(min-width: 480px\)\s*\{\s*\.form-submit\s*\{\s*width: auto;/);
  assert.ok(!/w-full/.test(MARKUP.match(/<button[\s\S]*?>/)[0]));
  const invalid = MARKUP.match(/\.choices\[aria-invalid='true'\]\s*\{([^}]*)\}/)[1];
  assert.match(invalid, /outline: 1px solid var\(--color-danger\)/);
  assert.ok(!/border:\s*2px|border-width/.test(invalid), 'fără chenar de 2 px: grupul nu sare cu 1 px');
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
  // serviciul contează doar la ofertă; pagina trece prin sanitizePage (cu `%2e`, `/./` și `//` => '/').
  assert.equal(leadEventParams({ interest: 'educatie', service: 'topografie' }).serviciu, 'nespecificat');
  assert.equal(leadEventParams({ interest: 'oferta', service: 'topografie' }).serviciu, 'topografie');
  for (const page of ['/%2e%2e/x', '/a/./b', '//evil.example', '/a%2Fb', 'javascript:1', null]) assert.equal(leadEventParams({ interest: 'oferta', page }).pagina_sursa, '/', String(page));
  // Coada existentă se păstrează.
  const existing = { dataLayer: [{ event: 'x' }] };
  trackLead(existing, { interest: 'altceva' });
  assert.equal(existing.dataLayer.length, 2);
});

test('generate_lead: se declanșează doar la succes, o singură dată; cta_click nu există încă (T13)', () => {
  const code = SCRIPT.replace(/\/\/.*$/gm, '');
  assert.equal(code.split('trackLead(window').length - 1, 1);
  // Nu la succesul `simulated` (preview/local): nu a plecat nimic.
  assert.match(code, /case 'success':[\s\S]{0,500}if \(!result\.simulated\) trackLead\(window as unknown as \{ dataLayer\?: unknown\[\] \}, \{ interest, service, page \}\);[\s\S]{0,40}break;/);
  assert.ok(!/cta_click/.test(`${MARKUP}${SCRIPT}`));
  // Nu încarcă nicio bibliotecă de măsurare: nicio referință la gtag/googletagmanager în componente.
  assert.ok(!/gtag|googletagmanager|google-analytics/i.test(`${MARKUP}${SCRIPT}`));
});
