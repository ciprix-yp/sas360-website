import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleLead, parseLead, notifyEmail, CONSENT_VERSION } from '../server/lead.js';
import { parsePhone, assumedRomanianPrefix } from '../src/lib/phone.js';
import { FIELD_CODES } from '../src/lib/lead-form.js';
import { DATA_PUBLICARII } from '../src/lib/firm.js';
import { allowAllLimiter } from './lead-helpers.mjs';

// Telefonul opțional: validare + normalizare (src/lib/phone.js), parseLead, notificarea către echipă, cerere end-to-end
// prin handler cu fetch fals, câmpul din formular (sursa componentei) și politica de confidențialitate.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const GOOD = { name: 'Ion Popescu', email: 'ion@firmata.ro', interest: 'oferta', message: 'Mesaj', gdpr: true };

test('telefon valid: normalizare (0 -> +40, 00 -> +, + păstrat, doar cifre în rest)', () => {
  const cases = [
    ['0722 123 456', '+40722123456'],
    ['0722123456', '+40722123456'],
    ['+40 722 123 456', '+40722123456'],
    ['+44 20 7946 0958', '+442079460958'],
    ['0040722123456', '+40722123456'],
    ['0044 20 7946 0958', '+442079460958'],
    ['(021) 123.45.67', '+40211234567'], // 10 cifre cu 0 inițial: fix românesc, devine +40
    ['0722-123-456', '+40722123456'],
    ['  0722 123 456  ', '+40722123456'],
    ['123456', '123456'], // minim 6 cifre, fără prefix inventat
    ['1234567890', '1234567890'], // fără +/0/00 la început: doar cifrele
    ['07221234567', '07221234567'], // începe cu 0 dar nu are 10 cifre: nu e număr românesc, doar cifrele
    ['00123456', '+123456'],
    ['+123456789012345', '+123456789012345'], // 15 cifre: maximul
  ];
  for (const [input, expected] of cases) assert.deepEqual(parsePhone(input), { ok: true, value: expected }, input);
});

test('telefon invalid: litere, prea scurt/lung, caractere interzise, + în mijloc, doar simboluri', () => {
  const bad = [
    '0722abc456',
    'abc',
    '12345', // 5 cifre
    '+12345',
    '1234567890123456', // 16 cifre
    '+1234567890123456',
    '1'.repeat(31), // peste 30 de caractere
    `+${' 1'.repeat(16)}`,
    '0722\n123456',
    '0722\t123456',
    '0722\u0000123456',
    `0722${String.fromCodePoint(0x202e)}123456`, // bidi (RLO)
    `0722${String.fromCodePoint(0x200b)}123456`, // zero-width
    `0722${String.fromCodePoint(0xa0)}123456`, // NBSP în interior
    '٠٧٢٢١٢٣٤٥٦', // cifre arabo-indice
    '０７２２１２３４５６', // cifre fullwidth
    '072+2123456',
    '0722 123 456+',
    '++40722123456',
    '+40+722123456',
    '---',
    '()',
    '+',
    '.',
    '0722/123456',
    '0722 123 456 int. 5',
  ];
  for (const input of bad) assert.deepEqual(parsePhone(input), { ok: false }, JSON.stringify(input));
});

test('telefon: lipsă / null / gol / doar spații => null (valid); non-string => invalid', () => {
  for (const input of [undefined, null, '', '   ', '\n', ' \t ']) {
    assert.deepEqual(parsePhone(input), { ok: true, value: null }, JSON.stringify(input));
  }
  for (const input of [123, 0, true, false, [], ['0722123456'], {}, { a: 1 }]) {
    assert.deepEqual(parsePhone(input), { ok: false }, JSON.stringify(input));
  }
});

test('parseLead: phone normalizat, null când lipsește, 400 `phone` când e invalid', () => {
  assert.equal(parseLead({ ...GOOD, phone: '0722 123 456' }).lead.phone, '+40722123456');
  for (const phone of [undefined, null, '', '  ']) {
    const r = parseLead({ ...GOOD, phone });
    assert.equal(r.ok, true);
    assert.equal(r.lead.phone, null);
  }
  assert.equal(parseLead(GOOD).lead.phone, null);
  for (const phone of ['0722abc456', '12345', 123, true, ['0722123456'], '0722\n123456', '٠٧٢٢١٢٣٤٥٦']) {
    assert.deepEqual(parseLead({ ...GOOD, phone }), { ok: false, error: 'phone' }, JSON.stringify(phone));
  }
  // Codul `phone` e cunoscut de client (mesaj + câmp).
  assert.ok(FIELD_CODES.includes('phone'));
});

const leadFor = (phone) => ({
  name: 'Ion Popescu', email: 'ion@firmata.ro', company: null, interest: 'arhitectura', lang: 'ro', utm_source: null, utm_medium: null,
  utm_campaign: null, consentAt: '2026-12-09T10:00:00.000Z', id: 'id-1', phone,
});

test('notificarea: textul introdus apare doar când normalizarea a presupus +40; subiectul nu conține numărul', () => {
  const noteFor = (phone) => {
    const lead = parseLead({ ...GOOD, phone }).lead;
    return notifyEmail({ ...lead, consentAt: 'x', id: 'i' });
  };
  const line = (mail) => mail.text.split('\n').find((l) => l.startsWith('Telefon:'));
  const fr = noteFor('06 12 34 56 78');
  assert.equal(line(fr), 'Telefon: +40612345678 (introdus: 06 12 34 56 78)');
  assert.equal(line(noteFor('0722 123 456')), 'Telefon: +40722123456 (introdus: 0722 123 456)');
  assert.equal(line(noteFor('+44 20 7946 0958')), 'Telefon: +442079460958');
  assert.equal(line(noteFor('0040 722 123 456')), 'Telefon: +40722123456');
  assert.equal(line(noteFor('+40 0722 123 456')), 'Telefon: +40722123456');
  // 10 cifre care încep cu 00: ramura 00 -> +, fără +40 implicit, deci fără „introdus”.
  assert.equal(line(noteFor('00 1234 5678')), 'Telefon: +12345678');
  assert.equal(line(noteFor('0044207946')), 'Telefon: +44207946');
  assert.equal(line(noteFor(undefined)), 'Telefon: -');
  for (const mail of [fr, noteFor('0722 123 456')]) assert.ok(!/\d{4}/.test(mail.subject), mail.subject);
});

test('mobil românesc fără 0 (9 cifre cu 7): +40, textul introdus rămâne în text și HTML, link tel:', () => {
  for (const input of ['712345678', '712 345 678', '712-345-678', '(712) 345 678']) {
    assert.deepEqual(parsePhone(input), { ok: true, value: '+40712345678' }, input);
    assert.deepEqual(parsePhone(parsePhone(input).value), { ok: true, value: '+40712345678' }, `idempotent: ${input}`);
    const mail = notifyEmail({ ...parseLead({ ...GOOD, phone: input }).lead, consentAt: 'x', id: 'i' });
    assert.ok(mail.text.split('\n').includes(`Telefon: +40712345678 (introdus: ${input})`), input);
    assert.ok(mail.html.includes('href="tel:+40712345678"'), input);
    assert.ok(mail.html.includes(`(introdus: ${input})`), input);
  }
});

test('în afara tiparului național: normalizare neschimbată, iar „introdus” doar la numărul cu 0', () => {
  const cases = [
    ['0712345678', '+40712345678', true],
    ['+40712345678', '+40712345678', false],
    ['0040712345678', '+40712345678', false],
    ['+34 712345678', '+34712345678', false],
    ['0034712345678', '+34712345678', false],
    ['71234567', '71234567', false], // 8 cifre
    ['7123456781', '7123456781', false], // 10 cifre
    ['612345678', '612345678', false],
    ['261123456', '261123456', false], // fix fără 0: rămâne cum e
  ];
  for (const [input, expected, typed] of cases) {
    assert.deepEqual(parsePhone(input), { ok: true, value: expected }, input);
    assert.deepEqual(parsePhone(expected), { ok: true, value: expected }, `idempotent: ${input}`);
    assert.equal(assumedRomanianPrefix(input), typed, input);
  }
});

test('notificarea: „Telefon: +40…” după Email, „Telefon: -” fără număr, fără injecție de rânduri', () => {
  const lines = notifyEmail(leadFor('+40722123456')).text.split('\n');
  assert.equal(lines[lines.indexOf('Email: ion@firmata.ro') + 1], 'Telefon: +40722123456');
  assert.ok(notifyEmail(leadFor(null)).text.split('\n').includes('Telefon: -'));
  assert.ok(notifyEmail({ ...leadFor(undefined) }).text.split('\n').includes('Telefon: -'));
  // Chiar dacă o valoare ostilă ar ajunge aici, oneLine o ține pe un singur rând.
  const text = notifyEmail(leadFor('+40722123456\nBcc: evil@x.ro\r\nInteres: lab')).text;
  assert.equal(text.split('\n').filter((l) => l.startsWith('Telefon:')).length, 1);
  assert.ok(!text.split('\n').some((l) => l.startsWith('Bcc:')));
  assert.equal(text.split('\n').filter((l) => l.startsWith('Interes:')).length, 1);
});

// End-to-end prin handleLead, fără D1 (lansarea): notificarea pleacă sincron, confirmarea în fundal.
function e2e() {
  const resend = [];
  const pending = [];
  const fetchFn = async (url, init) => {
    const host = new URL(String(url)).hostname;
    if (host === 'challenges.cloudflare.com') return new Response(JSON.stringify({ success: true, hostname: 'sas360.ro' }), { status: 200 });
    if (host === 'api.resend.com') {
      resend.push(JSON.parse(init.body));
      return new Response('{}', { status: 200 });
    }
    throw new Error(`fetch neasteptat: ${url}`);
  };
  const env = { TURNSTILE_SECRET_KEY: 's', RESEND_API_KEY: 'k', LEAD_RATE_LIMITER: allowAllLimiter(), LEAD_FROM: 'Site <noreply@example.org>', LEAD_NOTIFY_TO: 'inbox@example.org' };
  const run = async (payload) => {
    const request = new Request('https://sas360.ro/api/lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://sas360.ro', 'CF-Connecting-IP': '203.0.113.7' },
      body: JSON.stringify({ ...GOOD, turnstileToken: 'tok', hp_x7: '', ...payload }),
    });
    const res = await handleLead(request, env, {
      fetchFn,
      now: () => new Date('2026-12-09T10:00:00.000Z'),
      randomId: () => 'id-e2e',
      waitUntil: (p) => pending.push(p),
      sleep: async () => {},
    });
    await Promise.all(pending);
    return { res, json: await res.json() };
  };
  return { resend, run };
}

test('end-to-end: 200 cu telefon valid; Resend primește telefonul în text; confirmarea nu-l are', async () => {
  const { resend, run } = e2e();
  const { res, json } = await run({ phone: '0733 987 654', lang: 'en' });
  assert.equal(res.status, 200);
  assert.deepEqual(json, { ok: true });
  const notify = resend.find((m) => m.to[0] === 'inbox@example.org');
  assert.ok(notify.text.split('\n').includes('Telefon: +40733987654 (introdus: 0733 987 654)'));
  assert.ok(notify.html.includes('href="tel:+40733987654"'), 'în HTML, telefonul validat devine link tel:');
  const confirm = resend.find((m) => m.to[0] === 'ion@firmata.ro');
  assert.ok(confirm, 'confirmarea pleacă');
  assert.ok(!JSON.stringify(confirm).includes('733987654'));
  assert.ok(!JSON.stringify(confirm).includes('0733'));
});

test('end-to-end: fără telefon => 200 și „Telefon: -”; telefon invalid => 400 phone, nimic trimis', async () => {
  const none = e2e();
  const ok = await none.run({});
  assert.equal(ok.res.status, 200);
  assert.ok(none.resend.find((m) => m.to[0] === 'inbox@example.org').text.split('\n').includes('Telefon: -'));

  const blank = e2e();
  assert.equal((await blank.run({ phone: '   ' })).res.status, 200);

  const bad = e2e();
  const r = await bad.run({ phone: '0722abc456' });
  assert.equal(r.res.status, 400);
  assert.deepEqual(r.json, { ok: false, error: 'phone' });
  assert.equal(bad.resend.length, 0);
  const typed = await e2e().run({ phone: 123 });
  assert.equal(typed.res.status, 400);
  assert.equal(typed.json.error, 'phone');
});

test('formular: câmp telefon opțional, în ambele limbi, cu etichetă asociată și atribute potrivite', () => {
  const markup = read('src/components/CaptureForm.astro');
  const input = markup.match(/<input\s[^>]*id="field-phone"[^>]*\/>/s)?.[0] ?? '';
  assert.ok(input, 'input#field-phone');
  for (const attr of ['type="tel"', 'name="phone"', 'autocomplete="tel"', 'inputmode="tel"', 'maxlength="30"', 'aria-describedby="phone-help"']) {
    assert.ok(input.includes(attr), attr);
  }
  assert.ok(!/\brequired\b/.test(input) && !input.includes('aria-required'), 'opțional: fără required/aria-required');
  assert.match(markup, /<label for="field-phone"/);
  assert.match(markup, /<p id="phone-help"/);
  // Ordinea: email, telefon, interes.
  assert.ok(markup.indexOf('id="field-email"') < markup.indexOf('id="field-phone"'));
  assert.ok(markup.indexOf('id="field-phone"') < markup.indexOf('name="interest"'));
  // Textele vin din i18n, nu din componentă.
  assert.match(markup, /t\(lang, 'form\.phoneLabel'\)/);
  assert.match(markup, /t\(lang, 'form\.phoneHelp'\)/);
  // Scriptul: aceeași validare ca serverul, telefonul doar când nu e gol, codul 400 `phone` mapat pe câmp.
  const script = read('src/components/CaptureFormScript.astro');
  assert.match(read('src/lib/lead-form.js'), /import \{ parsePhone \} from '\.\/phone\.js'/);
  assert.match(script, /\.\.\.\(phone \? \{ phone \} : \{\}\)/);
  assert.match(script, /phone: TEXT\.errorPhone/);
  assert.match(script, /phone: 'field-phone'/);
  assert.match(read('server/lead.js'), /from '\.\.\/src\/lib\/phone\.js'/);
});

test('i18n: cheile telefonului există în RO, cu exemple românesc și internațional', () => {
  const ro = JSON.parse(read('src/i18n/ro.json'));
  for (const key of ['form.phoneLabel', 'form.phoneHelp', 'form.errorPhone']) {
    assert.ok(typeof ro[key] === 'string' && ro[key].trim() !== '', `ro ${key}`);
  }
  // Exemplele din textul de ajutor sunt acceptate de validator, în forma exactă din text.
  assert.equal(ro['form.phoneHelp'], 'De exemplu, 0722 123 456 sau +40 722 123 456. Acceptăm și numere internaționale.');
  for (const example of ['0722 123 456', '+40 722 123 456']) {
    assert.ok(ro['form.phoneHelp'].includes(example), example);
    assert.deepEqual(parsePhone(example), { ok: true, value: '+40722123456' }, example);
  }
  assert.deepEqual(parsePhone('+44 20 7946 0958'), { ok: true, value: '+442079460958' }, 'exemplul internațional din mesajul de eroare (+44)');
  assert.match(ro['form.errorPhone'], /6–15 cifre/);
});

// Textul juridic (inclusiv mențiunea telefonului în politica de confidențialitate) vine în M2: până atunci paginile
// legale randează marcajul {{TEXT_JURIDIC}}. Rămâne verificabil doar legătura dintre versiunea consimțământului și dată.
test('versiunea de consimțământ e în pas cu data publicării (marcaj până la M2)', () => {
  assert.equal(CONSENT_VERSION, `confidentialitate-${DATA_PUBLICARII}`);
});
