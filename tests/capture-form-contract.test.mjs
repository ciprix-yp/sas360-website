import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLead } from '../server/lead.js';
import { FIELD_CODES } from '../src/lib/lead-form.js';
import { mentionsHost, stripHtmlComments } from './html-helpers.mjs';
import { escapeRegExp } from './regex-helpers.mjs';

// Contractul dintre server/lead.js si scriptul din CaptureForm.astro, plus cazurile limita ale variantei fara
// cheie Turnstile. Fara browser: sursa componentei se citeste ca text. Testele care ruleaza build-ul real sunt in
// capture-form.test.mjs: doua build-uri paralele (fisiere de test diferite) se calca pe cache-ul Astro.
const MARKUP = readFileSync(new URL('../src/components/CaptureForm.astro', import.meta.url), 'utf8');
const SCRIPT = readFileSync(new URL('../src/components/CaptureFormScript.astro', import.meta.url), 'utf8');
const LIB = readFileSync(new URL('../src/lib/lead-form.js', import.meta.url), 'utf8');
// Markup + script impreuna, pentru verificarile care nu depind de fisier.
const SOURCE = `${MARKUP}\n${SCRIPT}`;
// Textele formularului nu mai sunt in componente: stau in src/i18n/ro.json (aici: varianta RO, cea publicata).
const RO = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));

/** Cheile obiectului `const <name>: Record<string, string> = { ... }` din scriptul componentei. */
function recordKeys(name) {
  const patterns = {
    FIELD_MESSAGES: /const FIELD_MESSAGES[^=]*=\s*\{([^}]*)\}/,
    FIELD_IDS: /const FIELD_IDS[^=]*=\s*\{([^}]*)\}/,
  };
  const m = SOURCE.match(patterns[name]);
  assert.ok(m, `${name} lipseste din CaptureForm.astro`);
  return [...m[1].matchAll(/(\w+)\s*:\s*(?:'|TEXT\.)/g)].map((x) => x[1]);
}

const GOOD = { name: 'Ion Popescu', email: 'ion@firmata.ro', interest: 'oferta', message: 'Mesaj de test', gdpr: true };

// Un payload per cod de eroare pe care serverul il poate intoarce din parseLead.
const BAD_PAYLOADS = {
  name: { ...GOOD, name: '   ' },
  email: { ...GOOD, email: 'ion@' },
  interest: { ...GOOD, interest: 'altceva-invalid' },
  message: { ...GOOD, message: '  ' },
  message_chars: { ...GOOD, message: 'a\u0000b' },
  gdpr: { ...GOOD, gdpr: false },
  invalid: { ...GOOD, company: 42 },
};

test('fiecare cod de eroare al serverului are mesaj la client (sau cade pe mesajul tehnic, doar „invalid”)', () => {
  const messages = recordKeys('FIELD_MESSAGES');
  for (const [code, payload] of Object.entries(BAD_PAYLOADS)) {
    const result = parseLead(payload);
    assert.equal(result.ok, false, code);
    assert.equal(result.error, code, `payload-ul pentru ${code} trebuie sa produca exact acel cod`);
    if (code !== 'invalid') assert.ok(messages.includes(code), `FIELD_MESSAGES nu are „${code}”`);
  }
  assert.ok(!messages.includes('invalid'), '„invalid” nu e eroare de camp: ramane mesajul tehnic');
});

test('codurile cu camp vizibil primesc focus: name, email, gdpr prin id; interest prin primul radio', () => {
  const ids = recordKeys('FIELD_IDS');
  assert.deepEqual(ids.sort(), ['company', 'email', 'gdpr', 'message', 'message_chars', 'name', 'phone']);
  assert.match(SOURCE, /code === 'interest'[\s\S]{0,120}input\[name="interest"\]/);
  // Fiecare id folosit pentru focus exista in markup.
  for (const id of ['field-name', 'field-email', 'field-phone', 'field-message', 'field-company', 'field-gdpr']) assert.ok(SOURCE.includes(`id="${id}"`), id);
});

test('a11y si scroll: aria-invalid pe radiogroup (nu pe radio), scroll-margin pe #form-error, un singur <script> Turnstile', () => {
  assert.match(MARKUP, /role="radiogroup" aria-labelledby="interest-legend"/);
  assert.match(MARKUP, /id="interest-legend"/);
  assert.ok(!/role="group"/.test(MARKUP), 'radio-urile sunt in radiogroup');
  assert.match(SCRIPT, /field\.closest\('\[role="radiogroup"\]'\) \?\? field/);
  // Panoul de eroare nu mai are stil inline: scroll-margin vine din clasa .form-panel.
  assert.match(MARKUP, /<div id="form-error" class="form-panel /);
  assert.match(MARKUP, /\.form-panel\s*\{[^}]*scroll-margin-top: calc\(var\(--nav-h\) \+ 12px\)/);
  // La esec/timeout scriptul vechi se scoate inainte de reincercare, cu handlerele anulate.
  assert.match(SCRIPT, /script\.onload = null;\s*script\.onerror = null;\s*script\.remove\(\);\s*turnstileLoading = null/);
});

test('butonul de trimitere: fara aria-label, etichetele de stare cu caracterul … (U+2026)', () => {
  const button = SOURCE.match(/<button\s[^>]*id="submit-btn"[^>]*>/);
  assert.ok(button, 'butonul #submit-btn lipseste');
  assert.ok(!/aria-label/.test(button[0]), 'aria-label ar putea diferi de textul vizibil');
  assert.equal(RO['form.submit'], 'Trimite mesajul');
  assert.equal(RO['form.submitting'], 'Se trimite…');
  assert.ok(!/Se trimite\.\.\./.test(JSON.stringify(RO)), 'trei puncte in loc de …');
  assert.match(button[0], /class="btn btn-primary/);
  assert.ok(!/\bdisabled\b/.test(button[0].replace(/aria-disabled/g, '')), 'fara atributul `disabled`: focusul nu se pierde');
  // Eticheta de repaus din script e identica cu textul din markup (se restaureaza dupa eroare): aceeasi cheie in ambele.
  // Varianta de înscriere (workshop) are propriul text; varianta de contact rămâne cu form.submit.
  assert.match(MARKUP, />\n\s+\{isWorkshop \? t\(lang, 'workshopForm\.submit'\) : t\(lang, 'form\.submit'\)\}\n\s+<\/button>/, 'textul din buton vine din form.submit / workshopForm.submit');
  assert.match(SCRIPT, /submit: isWorkshop \? t\(lang, 'workshopForm\.submit'\) : t\(lang, 'form\.submit'\)/);
  assert.equal(RO['workshopForm.submit'], 'Trimite cererea');
  assert.match(SCRIPT, /submitting: t\(lang, 'form\.submitting'\)/);
  assert.match(SCRIPT, /createSubmitButton\(submitBtn, \{ label: TEXT\.submit, busyLabel: TEXT\.submitting \}\)/);
});

test('mesajele de eroare se construiesc fara innerHTML; emailul vine dintr-o singura sursa (frontmatter)', () => {
  const code = stripHtmlComments(SOURCE.replace(/\/\/.*$/gm, ''));
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(code), 'DOM construit prin createElement/textContent');
  // Adresa vine din src/lib/contact.ts; niciun literal de adresa in componente.
  const mails = [...SOURCE.matchAll(/const (?:EMAIL|MAIL) = ([^;\n]+);/g)].map((m) => m[1]);
  assert.deepEqual(mails, ['CONTACT_EMAIL', "errorDiv.dataset.mail ?? ''"], 'adresa e citita din contact.ts, nu scrisa in componente');
  assert.ok(!/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(code), 'niciun email scris direct in componente');
  assert.match(SCRIPT, /const MAIL = errorDiv\.dataset\.mail/);
  assert.match(MARKUP, /data-mail=\{EMAIL\}/);
});

test('codurile de camp din modul coincid cu mesajele din componenta; 429 „rate” are mesaj propriu cu mailto', () => {
  assert.deepEqual([...FIELD_CODES].sort(), recordKeys('FIELD_MESSAGES').sort());
  assert.match(SCRIPT, /case 'rate':\s*showError\(RATE_ERROR\)/);
  assert.match(SCRIPT, /const RATE_ERROR: Message = messageFrom\(TEXT\.errorRate\)/);
  assert.match(RO['form.errorRate'], /\{mail\}/);
});

test('succesul vine doar din rezultatul „success” al modulului (2xx + ok:true); nu exista alta cale', () => {
  const code = SCRIPT.replace(/\/\/.*$/gm, '');
  assert.match(LIB.replace(/\/\/.*$/gm, ''), /body\?\.ok !== true\) return \{ kind: 'technical'/);
  assert.equal(code.split("form.style.display = 'none'").length - 1, 1);
  assert.equal(code.split("successDiv.classList.remove('hidden')").length - 1, 1);
  assert.match(code, /case 'success':[\s\S]{0,120}form\.style\.display = 'none'/);
  assert.match(code, /default:[\s\S]{0,120}showError\(TECHNICAL_ERROR\)/);
  // La succes focusul trece pe mesaj (formularul e ascuns), care ramane role="status".
  assert.match(code, /successDiv\.focus\(\)/);
  assert.match(MARKUP, /id="form-success"[^>]*role="status"[^>]*tabindex="-1"/);
});

test('allowSimulated se activeaza doar in afara sas360.ro / www si afiseaza randul TEST', () => {
  const code = SCRIPT.replace(/\/\/.*$/gm, '');
  assert.match(code, /PRODUCTION_HOSTNAMES = \['sas360\.ro', 'www\.sas360\.ro'\]/);
  assert.match(code, /allowSimulated = !PRODUCTION_HOSTNAMES\.includes\(window\.location\.hostname\)/);
  assert.match(code, /allowSimulated,\n/);
  assert.equal(RO['form.previewNothingSent'], 'TEST: nimic nu a fost trimis.');
  assert.match(SCRIPT, /previewNothingSent: t\(lang, 'form\.previewNothingSent'\)/);
  assert.match(code, /note\.textContent = TEXT\.previewNothingSent/);
  assert.match(LIB, /allowSimulated = false/);
});

test('fetch spre /api/lead are redirect: "error" si semnal de timeout (un 301/302 pe POST nu devine succes)', () => {
  const call = LIB.match(/fetchFn\('\/api\/lead',\s*\{[\s\S]*?body: JSON\.stringify/);
  assert.ok(call, 'apelul fetch lipseste');
  assert.match(call[0], /redirect: 'error'/);
  assert.match(call[0], /signal: controller\.signal/);
});

test('starea de succes: textul din ciorna clientului, fara promisiuni in plus (adresa expeditorului, confirmare, spam)', () => {
  const block = SOURCE.match(/<div id="form-success"[\s\S]*?<\/div>\s*<CaptureFormScript lang=\{lang\} \{variant\} \/>/);
  assert.ok(block, 'starea de succes lipseste');
  // Textele stau in ro.json: starea de succes le ia din cheile form.success*.
  for (const key of ['form.successTitle', 'form.successBody']) {
    assert.ok(block[0].includes(`'${key}'`) || block[0].includes(`"${key}"`), `${key} lipseste din starea de succes`);
  }
  const text = [RO['form.successTitle'], RO['form.successBody']]
    .join(' ')
    .replace(/\{\/?(?:strong|link)\}/g, '')
    .replace(/\s+/g, ' ');
  assert.equal(text, 'Mesajul a fost trimis. Îți mulțumim că ne-ai scris. Îți răspundem în cel mult două zile lucrătoare, la adresa de e-mail indicată, pentru a clarifica solicitarea și următorul pas.');
  assert.ok(!/(ți-am trimis|am trimis|primești) (un )?(email|mesaj|confirmare)/i.test(text), text);
  // Fara marcaje si fara adresa in text: nu se mai afiseaza adresa expeditorului.
  assert.ok(!/\{[a-z/]+\}/.test(`${RO['form.successTitle']}${RO['form.successBody']}`), 'fara marcaje in textul de succes');
});

test('eroarea tehnica are mailto (valoarea vine din frontmatter, prin data-mail); fara telefon si WhatsApp', () => {
  // Sabloanele (ro.json) au marcajul {mail}; scriptul il transforma in link mailto.
  assert.match(SCRIPT, /const TECHNICAL_ERROR: Message = messageFrom\(TEXT\.errorTechnical\)/);
  assert.ok(RO['form.errorTechnical'].includes('{mail}'));
  const mapper = SCRIPT.match(/function messageFrom\(template: string\): Message \{([\s\S]*?)\n    \}/);
  assert.ok(mapper, 'messageFrom lipseste');
  assert.match(mapper[1], /\{ mail: MAIL \}/);
  assert.ok(!/\{tel\}|\{wa\}|wa\.me|WA_URL/.test(`${SOURCE}${JSON.stringify(RO)}`), 'fara marcaje de telefon / WhatsApp');
});

test('Turnstile se încarcă doar la trimitere: fără focusin/focus în script; URL-ul apare o singură dată, ca sursă lazy', () => {
  const code = SCRIPT.replace(/(^|[^:])\/\/.*$/gm, '$1'); // fără comentarii, dar nu din „https://”
  assert.ok(!/focusin|focusout|addEventListener\('focus'/.test(code), 'niciun handler de focus nu încarcă Turnstile');
  assert.equal(code.split('challenges.cloudflare.com').length - 1, 1);
  assert.match(code, /script\.src = TURNSTILE_SRC/);
  // loadTurnstile se apelează doar din getTurnstileToken (apelat de submitLead după validarea locală).
  assert.equal(code.split('await loadTurnstile()').length - 1, 1);
  assert.ok(!mentionsHost(MARKUP, 'challenges.cloudflare.com'), 'nicio referință în markup (script src/preload)');
});

test('stare de așteptare: regiune role="status" aria-live="polite" în markup; textele noi grupate în TEXT', () => {
  assert.match(MARKUP, /<p id="form-status"[^>]*role="status"[^>]*aria-live="polite"/);
  // Textele scriptului: JSON generat la build din ro.json (#form-texts), citit in script ca TEXT.
  assert.match(SCRIPT, /<script type="application\/json" id="form-texts" is:inline set:html=\{textsJson\} \/>/);
  assert.match(SCRIPT, /const TEXT = JSON\.parse\(textsEl\.textContent \?\? '\{\}'\) as FormTexts/);
  assert.match(SCRIPT, /antiSpamChecking: t\(lang, 'form\.antiSpamChecking'\)/);
  assert.equal(RO['form.antiSpamChecking'], 'Verificare de securitate…');
  assert.match(RO['form.errorCaptcha'], /^Verificarea de securitate nu a reușit\. Încearcă din nou sau scrie-ne la /);
  assert.match(SCRIPT, /case 'captcha_unavailable':[\s\S]{0,160}showError\(CAPTCHA_UNAVAILABLE\)/);
  assert.match(SCRIPT, /const CAPTCHA_UNAVAILABLE: Message = messageFrom\(TEXT\.errorCaptcha\)/);
  assert.ok(RO['form.errorCaptcha'].includes('{mail}'));
});

test('legatura script -> submitLead: busy, reenable si resetWidget sunt date, butonul nu se blocheaza de mana', () => {
  const call = SCRIPT.match(/await submitLead\(\{([\s\S]*?)\n      \}\);/);
  assert.ok(call, 'apelul submitLead lipseste din CaptureFormScript.astro');
  assert.match(call[1], /\bbusy:\s*submit\.busy\b/, 'fara busy: butonul nu se blocheaza la trimitere');
  assert.match(call[1], /\breenable:\s*submit\.idle\b/, 'fara reenable: dupa o eroare butonul ramane blocat');
  assert.match(call[1], /\bresetWidget:\s*resetTurnstile\b/, 'fara resetWidget: tokenul Turnstile expirat nu se reseteaza');
  assert.ok(!/submit\.busy\(\)/.test(SCRIPT), 'submit.busy() se apeleaza in submitLead, nu in script (un singur loc)');
});

test('submitLead nu are valori implicite pentru busy/reenable/resetWidget (omisiunea se prinde la tipuri si la rulare)', () => {
  const signature = LIB.slice(LIB.indexOf('export async function submitLead'), LIB.indexOf('}) {', LIB.indexOf('export async function submitLead')));
  for (const name of ['busy', 'reenable', 'resetWidget']) {
    assert.match(signature, new RegExp(`\\b${escapeRegExp(name)},`), `${name} lipseste din parametri`);
    assert.ok(!new RegExp(`\\b${escapeRegExp(name)}\\s*=`).test(signature), `${name} nu are voie sa aiba valoare implicita`);
    assert.match(LIB, new RegExp(`@param \\{\\(\\) => void\\} options\\.${escapeRegExp(name)}\\b`), `JSDoc: ${name} obligatoriu (fara [])`);
  }
});

test('GDPR: eroarea se curata la bifare (script) si linkul politicii are tinta >= 44 px', () => {
  // Bifarea șterge DOAR eroarea GDPR (celelalte erori rămân).
  assert.match(SCRIPT, /clearConsentErrorOnCheck\(gdprBox,\s*clearGdprError\)/);
  const clear = SCRIPT.match(/function clearGdprError\(\) \{([\s\S]*?)\n    \}/)[1];
  assert.match(clear, /getElementById\('error-gdpr'\)/);
  assert.ok(!/hideError|querySelectorAll/.test(clear), 'nu atinge celelalte câmpuri');
  assert.match(SCRIPT, /getElementById\('field-gdpr'\)/);
  // Linkul vine din legalLink(lang, 'privacy') (RO: /legal/confidentialitate; EN: pagina EN sau cea românească).
  assert.match(MARKUP, /legalLink\(lang, 'privacy'\)/);
  const link = MARKUP.match(/<a href=\{privacy\.href\}[^>]*>/);
  assert.ok(link, 'linkul politicii lipseste');
  assert.match(link[0], /min-h-\[44px\]/);
  assert.match(link[0], /inline-flex items-center/);
});

test('limba paginii: lang in corpul trimis la /api/lead si language la turnstile.render; textele vin din JSON, nu din bundle', () => {
  assert.match(SCRIPT, /lang: TEXT\.lang,/);
  assert.match(SCRIPT, /language: TEXT\.lang,/);
  assert.match(SCRIPT, /language: 'ro' \| 'en';/);
  // Bundle-ul nu importa JSON-urile de limba (ar duce ambele limbi in pagina).
  // (importurile din bundle sunt indentate; cel din frontmatter, pentru t(), e la coloana 0)
  const bundleImports = SCRIPT.match(/^ {2}import .*$/gm) ?? [];
  assert.ok(bundleImports.length >= 2, 'importurile din script nu au fost gasite');
  assert.ok(!bundleImports.some((line) => /i18n/.test(line)), 'scriptul din browser nu importa i18n');
  // JSON-ul de texte nu e cod executabil (CSP script-src 'self').
  assert.match(SCRIPT, /type="application\/json" id="form-texts"/);
  assert.match(SCRIPT, /replace\(\/<\/g, '\\\\u003c'\)/);
});

test('T12a: garda anti-dubla trimitere e legata in handlerul de submit; butonul nu foloseste `disabled`', () => {
  const code = SCRIPT.replace(/\/\/.*$/gm, '');
  assert.match(code, /form\.addEventListener\('submit', guardSubmit\(submit, async \(\) => \{/);
  assert.ok(!/submitBtn\.disabled/.test(code), 'butonul nu se blocheaza cu `disabled`');
  assert.ok(!/button\.disabled|\bdisabled = true/.test(LIB.replace(/\/\/.*$/gm, '')), 'lead-form.js nu pune `disabled` pe buton');
});

test('T12a: fiecare camp are mesajul de eroare sub el, legat prin aria-describedby (indiciul telefonului ramane legat)', () => {
  for (const code of ['name', 'email', 'phone', 'interest', 'message', 'company', 'gdpr']) {
    assert.match(MARKUP, new RegExp(`<p id="error-${escapeRegExp(code)}" class="field-error[^"]*" hidden></p>`), `error-${code}`);
  }
  // Indiciul telefonului sta sub camp si e legat din start; la eroare se adauga mesajul, nu il inlocuieste.
  assert.match(MARKUP, /<input[^>]*id="field-phone"[^>]*aria-describedby="phone-help"/);
  assert.match(MARKUP, /<p id="phone-help" class="form-hint">/);
  assert.ok(MARKUP.indexOf('id="phone-help"') > MARKUP.indexOf('id="field-phone"'), 'indiciul e sub camp');
  assert.match(SCRIPT, /helpId \? `\$\{helpId\} \$\{slot\.id\}` : slot\.id/);
  assert.match(SCRIPT, /setAttribute\('aria-invalid', 'true'\)/);
  // Validare completa, focus pe primul camp gresit.
  assert.match(SCRIPT, /first\?\.focus\(\)/);
  assert.match(SCRIPT, /if \(errors\.length > 0\) return showFieldErrors\(errors\.map/);
});

test('T12a: fara culori inline (#ff5050, #ff8080), fara stil inline, fara placeholder; eticheta „Nume și prenume”', () => {
  const all = `${MARKUP}\n${SCRIPT}`;
  assert.ok(!/#ff5050|#ff8080/i.test(all), 'culorile inline vechi au disparut');
  assert.ok(!/#[0-9a-f]{3,8}\b(?![\w-])/i.test(MARKUP.replace(/id="[^"]*"|href="[^"]*"/g, '')), 'nicio culoare hex in componenta');
  assert.ok(!/\sstyle=/.test(MARKUP), 'fara atribut style in markup');
  assert.ok(!/\.style\./.test(SCRIPT.replace(/form\.style\.display = 'none'/g, '')), 'fara stil inline setat din script (in afara de ascunderea formularului)');
  assert.ok(!/placeholder/i.test(MARKUP), 'fara placeholder, nici in markup, nici in CSS');
  assert.equal(RO['form.nameLabel'], 'Nume și prenume');
  assert.ok(!/bg-charcoal/.test(MARKUP), 'fundalul sectiunii e surface');
  assert.match(MARKUP, /<section id="contact" class="contact bg-surface /);
});

test('T12a: dimensiuni din specificatie — camp 48 px / 11-14 px / 4 px / 16 px, casuta GDPR 24 px, eticheta >= 44 px', () => {
  const input = MARKUP.match(/\n  \.form-input\s*\{([^}]*)\}/)[1];
  assert.match(input, /min-height: 48px/);
  assert.match(input, /padding: 11px 14px/);
  assert.match(input, /border: 1px solid var\(--color-line-strong\)/);
  assert.match(input, /border-radius: var\(--radius-field\)/);
  assert.match(input, /font-size: 1rem/);
  assert.match(input, /background: var\(--color-surface\)/);
  assert.match(MARKUP, /\.form-input:hover\s*\{[^}]*border-color: var\(--color-fg\)/);
  assert.match(MARKUP, /\.form-input\[aria-invalid='true'\]\s*\{[^}]*border-width: 2px;[^}]*border-color: var\(--color-danger\)/);
  assert.match(MARKUP, /\.gdpr-box\s*\{[^}]*width: 24px;[^}]*height: 24px/);
  assert.match(MARKUP, /\.gdpr-label\s*\{[^}]*min-height: 44px/);
  assert.match(MARKUP, /\.contact-form\s*\{\s*grid-column: 7 \/ 13/);
  assert.match(MARKUP, /\.contact-copy\s*\{\s*grid-column: 1 \/ 6/);
  assert.match(MARKUP, /id="form-success" class="form-success hidden bg-surface-alt border-l-\[3px\] border-accent"/);
  assert.match(MARKUP, /class="success-mark text-accent font-display" aria-hidden="true">✓/);
  assert.match(MARKUP, /id="form-error" class="form-panel hidden [^"]*border-l-\[3px\] border-danger"/);
});

test('focus de tastatura vizibil pe .form-input (contur 2px accent, nu doar linia de jos)', () => {
  const rule = MARKUP.match(/\.form-input:focus-visible\s*\{([^}]*)\}/);
  assert.ok(rule, 'lipseste .form-input:focus-visible');
  assert.match(rule[1], /outline:\s*2px solid var\(--color-accent\)/);
  assert.match(rule[1], /outline-offset:\s*2px/);
  const base = MARKUP.match(/\n  \.form-input\s*\{([^}]*)\}/)[1];
  assert.match(base, /outline:\s*none/, 'aspectul in repaus ramane neschimbat');
});

test('Turnstile error-callback: respinge cu turnstileFailure(code), logheaza doar codul, intoarce true', () => {
  const cb = SCRIPT.match(/'error-callback': \(code\) => \{([\s\S]*?)\n          \},/);
  assert.ok(cb, 'error-callback lipseste');
  assert.match(cb[1], /const failure = turnstileFailure\(code\)/);
  assert.match(cb[1], /console\.error\('Turnstile error code:', failure\.code\)/);
  assert.match(cb[1], /pending\?\.reject\(failure\)/);
  assert.match(cb[1], /return true;/);
  assert.ok(!/new Error\(/.test(cb[1]), 'fara Error simplu (ar ajunge in ramura technical)');
});

test('Turnstile before-interactive-callback: scrollIntoView centrat, auto cu prefers-reduced-motion; statusul e deasupra butonului', () => {
  const cb = SCRIPT.match(/'before-interactive-callback': \(\) => \{([\s\S]*?)\n          \},/);
  assert.ok(cb, 'before-interactive-callback lipseste');
  assert.match(cb[1], /matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches/);
  assert.match(cb[1], /box\.scrollIntoView\(\{ block: 'center', behavior: reduce \? 'auto' : 'smooth' \}\)/);
  assert.ok(MARKUP.indexOf('id="form-status"') < MARKUP.indexOf('id="submit-btn"'), 'statusul trebuie sa fie deasupra butonului');
  assert.ok(MARKUP.indexOf('id="form-status"') > MARKUP.indexOf('id="turnstile-box"'));
  assert.match(MARKUP, /<p id="form-status"[^>]*role="status"[^>]*aria-live="polite"/);
});

test('Turnstile timeout-callback si unsupported-callback: aceeasi cale ca error-callback (captcha_unavailable)', () => {
  for (const [name, reason, returnsTrue] of [['timeout-callback', 'timeout', false], ['unsupported-callback', 'unsupported', true]]) {
    const cb = SCRIPT.match(new RegExp(`'${escapeRegExp(name)}': \\(\\) => \\{([\\s\\S]*?)\\n          \\},`));
    assert.ok(cb, `${name} lipseste`);
    assert.match(cb[1], new RegExp(`pending\\?\\.reject\\(turnstileFailure\\('${escapeRegExp(reason)}'\\)\\)`));
    assert.equal(/return true;/.test(cb[1]), returnsTrue, name);
    assert.ok(!/new Error\(/.test(cb[1]), name);
  }
  assert.match(SCRIPT, /'timeout-callback': \(\) => void;/);
  assert.match(SCRIPT, /'unsupported-callback': \(\) => boolean;/);
});

test('form.errorCaptcha: textul exact RO, cu {mail} o singura data', () => {
  assert.equal(RO['form.errorCaptcha'], 'Verificarea de securitate nu a reușit. Încearcă din nou sau scrie-ne la {mail}.');
  assert.equal(RO['form.errorCaptcha'].split('{mail}').length - 1, 1);
});
