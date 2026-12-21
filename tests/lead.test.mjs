// Formularul de contact (server/lead.js): fara baza de date si fara limita de cereri in aplicatie (ADR: nu stocam nimic;
// notificarea pe email e singura urma). Fetch fals pentru siteverify si Resend; ceasul, id-ul si pauzele sunt injectate.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  handleLead,
  MAX_BODY_BYTES,
  CONSENT_VERSION,
  INTERESTS,
  REQUIRED_ENV,
  missingEnv,
  normalizeEmail,
  notifyEmail,
  confirmEmail,
  environmentOf,
  recipients,
  parseLead,
} from '../server/lead.js';
import { MAIL_FROM, NOTIFY_TO, ORIGIN, prodEnv, TEST_SECRET } from './lead-helpers.mjs';

const URL_ = `${ORIGIN}/api/lead`;
const NOW = new Date('2026-11-25T10:00:00.000Z');

const validBody = () => ({
  name: 'Ion Popescu',
  email: 'ion@firmata.ro',
  interest: 'oferta',
  message: 'Vreau un releveu 3D pentru o clădire din Satu Mare.',
  company: 'Firma SRL',
  gdpr: true,
  utm_source: 'qr',
  turnstileToken: 'tok',
  hp_x7: '',
});

function makeRequest(body, { origin = ORIGIN, headers = {}, raw } = {}) {
  const h = { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7', ...headers };
  if (origin !== null) h.Origin = origin;
  return new Request(URL_, { method: 'POST', headers: h, body: raw ?? JSON.stringify(body) });
}

const hostOf = (url) => new URL(String(url)).hostname;

/** fetch fals: siteverify si Resend. `resend` poate fi o functie (numarul apelului) care intoarce statusul. */
function fakeFetch({ captcha = { success: true, hostname: 'sas360.ro' }, resend = () => 200 } = {}) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url: String(url), init });
    if (hostOf(url) === 'challenges.cloudflare.com') return new Response(JSON.stringify(captcha), { status: 200 });
    if (hostOf(url) === 'api.resend.com') {
      const n = calls.filter((c) => hostOf(c.url) === 'api.resend.com').length;
      const status = resend(n, init);
      return new Response('{}', { status });
    }
    throw new Error(`fetch neasteptat: ${url}`);
  };
  fn.calls = calls;
  return fn;
}

function setup(envOverrides = {}, fetchOpts = {}) {
  const fetchFn = fakeFetch(fetchOpts);
  const pending = [];
  const env = prodEnv(envOverrides);
  let counter = 0;
  const deps = { fetchFn, now: () => NOW, randomId: () => `id-${(counter += 1)}`, waitUntil: (p) => pending.push(p), sleep: async () => {} };
  const run = async (request) => {
    const res = await handleLead(request, env, deps);
    await Promise.all(pending);
    return { res, json: await res.json() };
  };
  return { fetchFn, env, run };
}

const resendCalls = (fetchFn) => fetchFn.calls.filter((c) => hostOf(c.url) === 'api.resend.com');
const mailsOf = (fetchFn) => resendCalls(fetchFn).map((c) => JSON.parse(c.init.body));

async function quiet(fn) {
  const saved = { error: console.error, warn: console.warn, log: console.log };
  console.error = console.warn = console.log = () => {};
  try {
    return await fn();
  } finally {
    Object.assign(console, saved);
  }
}

test('cerere valida: 200 {ok:true}, notificare catre firma (Reply-To vizitator) si confirmare catre vizitator', async () => {
  const { fetchFn, run } = setup();
  const { res, json } = await run(makeRequest(validBody()));
  assert.equal(res.status, 200);
  assert.deepEqual(json, { ok: true });
  const mails = mailsOf(fetchFn);
  assert.equal(mails.length, 2);
  assert.deepEqual(mails[0].to, [NOTIFY_TO]);
  assert.equal(mails[0].from, MAIL_FROM);
  assert.equal(mails[0].reply_to, 'ion@firmata.ro');
  assert.equal(mails[0].subject, '[sas360] Cerere nouă (oferta): Ion Popescu');
  assert.deepEqual(mails[1].to, ['ion@firmata.ro']);
  assert.equal(mails[1].reply_to, NOTIFY_TO);
  assert.ok(!mails[1].text.includes('Ion Popescu'), 'confirmarea nu contine campurile vizitatorului');
  assert.equal(mails[1].subject, 'Am primit mesajul tău – SAS 360');
  assert.match(mails[1].text, /^Bună,\n\nAm primit mesajul tău\. Îți mulțumim că ne-ai scris\./);
});

test('nimic nu se stocheaza: raspunsul nu depinde de vreun binding de date si nu exista limita de cereri in aplicatie', async () => {
  const { run } = setup({ LEADS_DB: undefined });
  for (let i = 0; i < 12; i += 1) {
    const { res } = await run(makeRequest(validBody()));
    assert.equal(res.status, 200, `cererea ${i + 1}`);
  }
});

test('validare: coduri pe camp, inaintea Turnstile (fara apeluri externe)', async () => {
  const cases = [
    [{ name: '' }, 'name'],
    [{ name: 'x'.repeat(121) }, 'name'],
    [{ name: 5 }, 'name'],
    [{ email: 'fara-arond' }, 'email'],
    [{ email: `${'a'.repeat(250)}@b.ro` }, 'email'],
    [{ interest: 'altceva-invalid' }, 'interest'],
    [{ interest: undefined }, 'interest'],
    [{ message: undefined }, 'message'],
    [{ message: '   ' }, 'message'],
    [{ message: 5 }, 'message'],
    [{ message: 'a\u0000b' }, 'message_chars'],
    [{ message: 'x'.repeat(2001) }, 'message'],
    [{ gdpr: false }, 'gdpr'],
    [{ gdpr: 'true' }, 'gdpr'],
    [{ company: 'c'.repeat(201) }, 'company'],
  ];
  for (const [patch, code] of cases) {
    const { fetchFn, run } = setup();
    const { res, json } = await run(makeRequest({ ...validBody(), ...patch }));
    assert.equal(res.status, 400, JSON.stringify(patch));
    assert.deepEqual(json, { ok: false, error: code }, JSON.stringify(patch));
    assert.equal(fetchFn.calls.length, 0, 'validarea e inaintea Turnstile');
  }
});

test('interesele acceptate sunt cele din ADR-0013: oferta, educatie, colaborare, altceva', async () => {
  assert.deepEqual([...INTERESTS], ['oferta', 'educatie', 'colaborare', 'altceva']);
  for (const interest of INTERESTS) {
    const { res } = await setup().run(makeRequest({ ...validBody(), interest }));
    assert.equal(res.status, 200, interest);
  }
  // Valorile vechi nu mai sunt interese.
  for (const interest of ['arhitectura', 'topografie']) {
    const { res, json } = await setup().run(makeRequest({ ...validBody(), interest }));
    assert.equal(res.status, 400, interest);
    assert.deepEqual(json, { ok: false, error: 'interest' });
  }
});

test('corpul nu e obiect, JSON invalid, Content-Type gresit, payload prea mare => 400/413', async () => {
  for (const raw of ['[]', '"x"', 'null', '5']) {
    const { res, json } = await setup().run(makeRequest(null, { raw }));
    assert.equal(res.status, 400, raw);
    assert.deepEqual(json, { ok: false, error: 'invalid' });
  }
  assert.equal((await setup().run(makeRequest(null, { raw: '{nu e json' }))).res.status, 400);
  assert.equal((await setup().run(makeRequest(validBody(), { headers: { 'Content-Type': 'text/plain' } }))).res.status, 400);
  const big = { ...validBody(), company: 'x'.repeat(MAX_BODY_BYTES) };
  assert.equal((await setup().run(makeRequest(big))).res.status, 413);
});

test('Origin gresit sau lipsa => 403 origin, fara efecte', async () => {
  for (const origin of ['https://evil.example', 'http://sas360.ro', null]) {
    const { fetchFn, run } = setup();
    const { res, json } = await run(makeRequest(validBody(), { origin }));
    assert.equal(res.status, 403, String(origin));
    assert.deepEqual(json, { ok: false, error: 'origin' });
    assert.equal(fetchFn.calls.length, 0);
  }
});

test('raspunsurile au HSTS, nosniff, CSP restrictiv si no-store', async () => {
  const { res } = await setup().run(makeRequest(validBody()));
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.match(res.headers.get('Strict-Transport-Security'), /max-age=31536000/);
  assert.match(res.headers.get('Content-Security-Policy'), /default-src 'none'/);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
});

test('doar calea exacta /api/lead: variantele primesc 404 JSON', async () => {
  for (const path of ['/api/lead/', '/api/Lead', '/api/lead2', '/lead', '/api/lead/x']) {
    const { fetchFn, run } = setup();
    const { res, json } = await run(new Request(`${ORIGIN}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN }, body: JSON.stringify(validBody()) }));
    assert.equal(res.status, 404, path);
    assert.deepEqual(json, { ok: false, error: 'not_found' });
    assert.equal(fetchFn.calls.length, 0);
  }
});

test('honeypot completat: 400 invalid, fara Turnstile si fara email; hp_x7 gol/lipsa trece; campul vechi `website` se ignora', async () => {
  const bad = setup();
  const r = await quiet(() => bad.run(makeRequest({ ...validBody(), hp_x7: 'http://spam' })));
  assert.equal(r.res.status, 400);
  assert.deepEqual(r.json, { ok: false, error: 'invalid' });
  assert.equal(bad.fetchFn.calls.length, 0);
  const { hp_x7: _omit, ...withoutTrap } = validBody();
  assert.equal((await setup().run(makeRequest(withoutTrap))).res.status, 200);
  assert.equal((await setup().run(makeRequest({ ...validBody(), website: 'x' }))).res.status, 200);
});

test('Turnstile: token invalid, hostname strain sau lipsa tokenului => 403 captcha, fara email', async () => {
  for (const [captcha, patch] of [
    [{ success: false, 'error-codes': ['invalid-input-response'] }, {}],
    [{ success: true, hostname: 'evil.example' }, {}],
    [{ success: true, hostname: 'sas360.ro' }, { turnstileToken: '' }],
  ]) {
    const { fetchFn, run } = setup({}, { captcha });
    const r = await quiet(() => run(makeRequest({ ...validBody(), ...patch })));
    assert.equal(r.res.status, 403);
    assert.deepEqual(r.json, { ok: false, error: 'captcha' });
    assert.equal(resendCalls(fetchFn).length, 0);
  }
});

test('Turnstile: siteverify primeste secretul, tokenul si remoteip', async () => {
  const { fetchFn, run } = setup();
  await run(makeRequest(validBody()));
  const verify = fetchFn.calls.find((c) => hostOf(c.url) === 'challenges.cloudflare.com');
  const sent = new URLSearchParams(String(verify.init.body));
  assert.equal(sent.get('secret'), 's');
  assert.equal(sent.get('response'), 'tok');
  assert.equal(sent.get('remoteip'), '203.0.113.7');
});

test('configuratie: lipsa oricarei variabile obligatorii => 500 server inainte de siteverify; mesajul numeste doar variabila', async () => {
  for (const name of REQUIRED_ENV) {
    const { fetchFn, run } = setup({ [name]: undefined });
    const r = await quiet(() => run(makeRequest(validBody())));
    assert.equal(r.res.status, 500, name);
    assert.deepEqual(r.json, { ok: false, error: 'server' });
    assert.equal(fetchFn.calls.length, 0, name);
  }
  assert.deepEqual(missingEnv({}, 'production').sort(), ['LEAD_FROM', 'LEAD_NOTIFY_TO', 'RESEND_API_KEY', 'TURNSTILE_SECRET_KEY']);
  assert.deepEqual(missingEnv(prodEnv(), 'production'), []);
  assert.deepEqual(missingEnv({ TURNSTILE_SECRET_KEY: TEST_SECRET, LEAD_NOTIFY_TO: NOTIFY_TO, LEAD_FROM: MAIL_FROM }, 'preview'), []);
});

test('notificarea e sincrona: daca Resend cade, cererea esueaza (500); la 5xx se reincearca o data, la 4xx deloc', async () => {
  const down = setup({}, { resend: () => 500 });
  assert.equal((await quiet(() => down.run(makeRequest(validBody())))).res.status, 500);
  assert.equal(resendCalls(down.fetchFn).length, 2, 'o reincercare la 5xx');
  const rejected = setup({}, { resend: () => 422 });
  assert.equal((await quiet(() => rejected.run(makeRequest(validBody())))).res.status, 500);
  // 400/422 = corp respins sigur: o singura retrimitere fara html (ADR-0028), nu o reincercare cu acelasi corp.
  assert.equal(resendCalls(rejected.fetchFn).length, 2, '422: o retrimitere doar ca text');
  for (const status of [401, 403, 409, 429]) {
    const other = setup({}, { resend: () => status });
    assert.equal((await quiet(() => other.run(makeRequest(validBody())))).res.status, 500);
    assert.equal(resendCalls(other.fetchFn).length, 1, `fara reincercare la ${status}`);
  }
  const flaky = setup({}, { resend: (n) => (n === 1 ? 503 : 200) });
  assert.equal((await quiet(() => flaky.run(makeRequest(validBody())))).res.status, 200);
});

test('siteverify non-200 sau exceptie de retea => 500 server, fara email', async () => {
  const s = setup();
  const sent = [];
  const guarded = (inner) => async (url, init) => {
    if (hostOf(url) === 'api.resend.com') sent.push(url);
    return inner(url, init);
  };
  const non200 = guarded(async () => new Response('{}', { status: 503 }));
  const boom = guarded(async () => {
    throw new Error('retea');
  });
  for (const fetchFn of [non200, boom]) {
    const res = await quiet(() => handleLead(makeRequest(validBody()), s.env, { fetchFn, now: () => NOW, sleep: async () => {} }));
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { ok: false, error: 'server' });
  }
  assert.equal(sent.length, 0, 'nicio notificare cand siteverify nu raspunde');
});

test('notificarea esuata: jurnalul are doar eticheta sigura, nu mesajul erorii (adresa vizitatorului)', async () => {
  const lines = [];
  const saved = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(saved)) console[k] = (...a) => lines.push(a.map(String).join(' '));
  let res;
  try {
    const fetchFn = async (url) => {
      if (hostOf(url) === 'challenges.cloudflare.com') return new Response(JSON.stringify({ success: true, hostname: 'sas360.ro' }), { status: 200 });
      throw new TypeError('retea jos pentru ion@firmata.ro');
    };
    res = await handleLead(makeRequest(validBody()), prodEnv(), { fetchFn, now: () => NOW, randomId: () => 'id-1', sleep: async () => {} });
  } finally {
    Object.assign(console, saved);
  }
  assert.equal(res.status, 500);
  assert.ok(lines.some((l) => l.includes('notificarea a esuat') && l.includes('TypeError')), 'calea de notificare logheaza eticheta');
  assert.ok(!lines.some((l) => l.includes('ion@firmata.ro')), 'adresa nu ajunge in jurnal');
});

test('daca notificarea pica, confirmarea nu pleaca niciodata', async () => {
  const { fetchFn, run } = setup({}, { resend: () => 500 });
  await quiet(() => run(makeRequest(validBody())));
  assert.ok(mailsOf(fetchFn).every((m) => m.to[0] === NOTIFY_TO), 'doar tentativele de notificare');
});

test('confirmarea esuata nu strica raspunsul: 200, notificarea a plecat', async () => {
  const { fetchFn, run } = setup({}, { resend: (n) => (n === 1 ? 200 : 500) });
  const r = await quiet(() => run(makeRequest(validBody())));
  assert.equal(r.res.status, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.ok(resendCalls(fetchFn).length >= 2);
});

test('confirmarea: LEAD_CONFIRM=off o opreste; adresa din domeniul firmei nu primeste confirmare; notificarea merge mereu', async () => {
  for (const value of ['off', ' OFF ', 'false', '0', 'no']) {
    const { fetchFn, run } = setup({ LEAD_CONFIRM: value });
    await run(makeRequest(validBody()));
    assert.equal(mailsOf(fetchFn).length, 1, value);
  }
  const own = setup();
  await own.run(makeRequest({ ...validBody(), email: 'coleg@example.org' }));
  assert.equal(mailsOf(own.fetchFn).length, 1, 'domeniul primului destinatar nu primeste confirmare');
});

test('in afara productiei (localhost) nimic nu pleaca, raspunsul spune simulated', async () => {
  const fetchFn = fakeFetch({ captcha: { success: true, hostname: 'example.com' } });
  const res = await quiet(() =>
    handleLead(
      new Request('http://localhost:8788/api/lead', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:8788' }, body: JSON.stringify(validBody()) }),
      prodEnv({ TURNSTILE_SECRET_KEY: TEST_SECRET }),
      { fetchFn, now: () => NOW, randomId: () => 'id-1', waitUntil: () => {}, sleep: async () => {} },
    ),
  );
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, simulated: true });
  assert.equal(resendCalls(fetchFn).length, 0);
});

test('injectie de header: CR/LF din nume nu ajung in subiect; notificarea e text simplu pe randuri controlate', () => {
  const { subject, text } = notifyEmail({ ...parseLead(validBody()).lead, name: 'Ion\r\nBcc: evil@x.ro', consentAt: NOW.toISOString(), id: 'i' });
  assert.ok(!/[\r\n]/.test(subject));
  assert.ok(!text.split('\n').some((l) => l.startsWith('Bcc:')));
});

test('campuri extra ignorate: momentul acordului, sursa si versiunea consimtamantului le pune serverul', () => {
  const { lead } = parseLead({ ...validBody(), consentAt: '1999', source: 'evil', consent_version: 'x' });
  assert.deepEqual(Object.keys(lead).sort(), ['company', 'email', 'interest', 'lang', 'message', 'name', 'page', 'phone', 'phoneInput', 'service', 'utm_campaign', 'utm_medium', 'utm_source', 'workshop']);
  const { text } = notifyEmail({ ...lead, consentAt: NOW.toISOString(), id: 'i' });
  assert.ok(text.includes(`Acord GDPR: ${NOW.toISOString()} (${CONSENT_VERSION})`), text);
  assert.match(text, /Sursa: site/);
});

test('UTM cu format invalid se arunca, restul cererii trece', () => {
  const { lead } = parseLead({ ...validBody(), utm_source: 'ok_1', utm_medium: '<script>', utm_campaign: 'x'.repeat(101) });
  assert.equal(lead.utm_source, 'ok_1');
  assert.equal(lead.utm_medium, null);
  assert.equal(lead.utm_campaign, null);
});

test('caractere de control sau bidi in nume/companie => respins; TAB se transforma in spatiu', () => {
  // Lista completa din sursa (12) + cazurile adaugate la port: NUL, LF, DEL, NEL, LRE-RLO, LRI/RLI/FSI/PDI, LS/PS,
  // ZWSP/ZWNJ/ZWJ/LRM/RLM, ALM, BOM.
  const bad = [
    '\u0000', '\n', '\u007f', '\u0085',
    '\u202a', '\u202b', '\u202c', '\u202d', '\u202e',
    '\u2066', '\u2067', '\u2068', '\u2069',
    '\u2028', '\u2029',
  ].map((c) => `Ion${c}X`);
  for (const value of bad) {
    assert.deepEqual(parseLead({ ...validBody(), name: value }), { ok: false, error: 'name' }, JSON.stringify(value));
    assert.deepEqual(parseLead({ ...validBody(), company: value }), { ok: false, error: 'company' }, JSON.stringify(value));
  }
  // Invizibilele de copy-paste (ZWSP, LRM, RLM, ALM, BOM) se scot; ZWNJ \u0219i ZWJ r\u0103m\u00e2n (regula din src/lib/lead-contract.js).
  for (const c of ['\u200b', '\u200e', '\u200f', '\u061c', '\ufeff']) assert.equal(parseLead({ ...validBody(), name: `Ion${c}X` }).lead.name, 'IonX');
  for (const c of ['\u200c', '\u200d']) assert.equal(parseLead({ ...validBody(), name: `Ion${c}X` }).lead.name, 'IonX');
  assert.equal(parseLead({ ...validBody(), name: 'Ion\tPopescu' }).lead.name, 'Ion Popescu');
  const diacritics = parseLead({ ...validBody(), name: '\u0218tefan \u021a\u0103ranu-\u00ceng\u00e2mfat', company: '\u0218&\u021a SRL' });
  assert.equal(diacritics.ok, true, 'diacriticele legitime trec');
});

test('corp mare trimis in bucati, fara Content-Length: 413; corp valid trimis in bucati: acceptat', async () => {
  const enc = new TextEncoder();
  const stream = (parts) =>
    new ReadableStream({
      start(controller) {
        for (const part of parts) controller.enqueue(enc.encode(part));
        controller.close();
      },
    });
  const streamed = (parts) => new Request(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN }, body: stream(parts), duplex: 'half' });
  const big = JSON.stringify({ ...validBody(), company: 'x'.repeat(MAX_BODY_BYTES) });
  assert.equal((await setup().run(streamed([big.slice(0, 4000), big.slice(4000)]))).res.status, 413);
  const ok = JSON.stringify(validBody());
  assert.equal((await setup().run(streamed([ok.slice(0, 10), ok.slice(10)]))).res.status, 200);
});

test('normalizeEmail: litere mici, fara punct final in domeniu, fara +tag, gmail fara puncte', () => {
  assert.equal(normalizeEmail(' Ion@Firma.RO. '), 'ion@firma.ro');
  assert.equal(normalizeEmail('ion+x@firma.ro'), 'ion@firma.ro');
  assert.equal(normalizeEmail('i.o.n+tag@googlemail.com'), 'ion@gmail.com');
  assert.equal(normalizeEmail('fara-arond'), 'fara-arond');
});

test('mediul: sas360.ro si www.sas360.ro sunt productie; localhost e preview; orice alt host e refuzat (null)', () => {
  assert.equal(environmentOf(new URL('https://sas360.ro/'), {}), 'production');
  assert.equal(environmentOf(new URL('https://www.sas360.ro/'), {}), 'production');
  assert.equal(environmentOf(new URL('http://localhost:8788/'), {}), 'preview');
  for (const origin of ['https://sas360.pages.dev', 'https://evil.sas360.ro', 'https://sas360.ro.evil.ro', 'http://sas360.ro']) {
    assert.equal(environmentOf(new URL(origin), {}), null, origin);
  }
});

test('destinatari: lista separata prin virgula, fara valori implicite', () => {
  assert.deepEqual(recipients(' a@x.ro , b@y.ro '), ['a@x.ro', 'b@y.ro']);
  assert.deepEqual(recipients(undefined), []);
  assert.deepEqual(recipients(' , '), []);
});

test('confirmarea nu depinde de input si cere adresa de raspuns', () => {
  assert.deepEqual(confirmEmail('ro', NOTIFY_TO), confirmEmail('ro', NOTIFY_TO));
  assert.notEqual(confirmEmail('en', NOTIFY_TO).subject, confirmEmail('ro', NOTIFY_TO).subject);
  assert.throws(() => confirmEmail('ro', ''), /replyTo/);
  assert.throws(() => confirmEmail('ro'), /replyTo/);
});

test('fetch-urile externe au timeout (AbortSignal)', async () => {
  const { fetchFn, run } = setup();
  await run(makeRequest(validBody()));
  for (const call of fetchFn.calls) assert.ok(call.init.signal instanceof AbortSignal, call.url);
});
