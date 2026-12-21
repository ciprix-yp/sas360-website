// ADR-0013 (T12b): contractul câmpurilor la server (interest, service, message, page) și intrările ostile.
// Fără rețea: fetch fals pentru siteverify și Resend.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleLead, parseLead, sanitizePage, notifyEmail, SERVICES, INTERESTS, MESSAGE_MAX_CHARS } from '../server/lead.js';
import { ORIGIN, prodEnv } from './lead-helpers.mjs';

const GOOD = { name: 'Ion Popescu', email: 'ion@firmata.ro', interest: 'oferta', message: 'Vreau o ofertă.', gdpr: true };
const hostOf = (url) => new URL(String(url)).hostname;
const EMOJI = String.fromCodePoint(0x1f600);

async function send(body) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url: String(url), init });
    if (hostOf(url) === 'challenges.cloudflare.com') return new Response(JSON.stringify({ success: true, hostname: 'sas360.ro' }), { status: 200 });
    return new Response('{}', { status: 200 });
  };
  const pending = [];
  const request = new Request(`${ORIGIN}/api/lead`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': '203.0.113.7' },
    body: JSON.stringify({ ...body, turnstileToken: 'tok' }),
  });
  const res = await handleLead(request, prodEnv(), { fetchFn, now: () => new Date('2026-12-14T10:00:00Z'), randomId: () => 'id-1', waitUntil: (p) => pending.push(p), sleep: async () => {} });
  await Promise.all(pending);
  const mails = calls.filter((c) => hostOf(c.url) === 'api.resend.com').map((c) => JSON.parse(c.init.body));
  return { res, json: await res.json(), mails, calls };
}

test('valorile din ADR-0013 (o singură sursă: src/lib/lead-contract.js, re-exportată de server)', () => {
  assert.deepEqual([...INTERESTS], ['oferta', 'educatie', 'colaborare', 'altceva']);
  assert.deepEqual([...SERVICES], ['arhitectura', 'topografie', 'nu-stiu']);
  assert.equal(MESSAGE_MAX_CHARS, 2000);
});

test('service: acceptat doar la interest=oferta și doar cu valorile din listă; altfel IGNORAT (nu respins)', () => {
  for (const service of SERVICES) assert.equal(parseLead({ ...GOOD, service }).lead.service, service);
  for (const interest of ['educatie', 'colaborare', 'altceva']) {
    const r = parseLead({ ...GOOD, interest, service: 'topografie' });
    assert.equal(r.ok, true, interest);
    assert.equal(r.lead.service, null, `service ignorat la ${interest}`);
  }
  for (const service of ['altceva', '', 'Topografie', 5, null, {}, ['topografie']]) {
    const r = parseLead({ ...GOOD, service });
    assert.equal(r.ok, true, String(service));
    assert.equal(r.lead.service, null, String(service));
  }
  assert.equal(parseLead(GOOD).lead.service, null);
});

test('message: obligatoriu, 2000 de code points trec, 2001 pică; numărat pe code points, nu pe unități UTF-16', () => {
  assert.equal(parseLead({ ...GOOD, message: 'a'.repeat(2000) }).ok, true);
  assert.deepEqual(parseLead({ ...GOOD, message: 'a'.repeat(2001) }), { ok: false, error: 'message' });
  // 2000 de emoji = 4000 de unități UTF-16, dar 2000 de code points: trece; 2001 pică.
  assert.equal(parseLead({ ...GOOD, message: EMOJI.repeat(2000) }).ok, true);
  assert.deepEqual(parseLead({ ...GOOD, message: EMOJI.repeat(2001) }), { ok: false, error: 'message' });
  for (const message of [undefined, null, '', '  \n ', 42, ['x'], {}]) {
    assert.deepEqual(parseLead({ ...GOOD, message }), { ok: false, error: 'message' }, String(message));
  }
});

test('message: se păstrează doar \\n (\\r\\n normalizat); TAB devine spațiu; restul caracterelor de control se resping', () => {
  assert.equal(parseLead({ ...GOOD, message: 'a\r\nb\rc\nd' }).lead.message, 'a\nb\nc\nd');
  assert.equal(parseLead({ ...GOOD, message: 'a\tb' }).lead.message, 'a b');
  // Se resping cu `message_chars`. Caracterele se construiesc din code points (fără literale bidi în sursă):
  // NUL, BEL, ESC, DEL, NEL, LS, PS, LRE, RLE, PDF, LRO, RLO, LRI, RLI, FSI, PDI, tag (U+E0041, U+E007F), uz privat.
  const rejected = [
    0x0000, 0x0007, 0x001b, 0x007f, 0x0085, 0x2028, 0x2029, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069,
    0xe0041, 0xe007f, 0xe000, 0x0600, 0x180e,
  ].map((cp) => `a${String.fromCodePoint(cp)}b`);
  for (const bad of rejected) {
    assert.deepEqual(parseLead({ ...GOOD, message: bad }), { ok: false, error: 'message_chars' }, JSON.stringify(bad));
  }
  // Surogat izolat (JSON poate transporta „\ud800” singur).
  assert.deepEqual(parseLead({ ...GOOD, message: 'a\ud800b' }), { ok: false, error: 'message_chars' });
  assert.deepEqual(parseLead({ ...GOOD, message: 'a\udc00' }), { ok: false, error: 'message_chars' });
});

test('invizibile de copy-paste: se SCOT fără eroare (soft hyphen, ZWSP, LRM, RLM, ALM, U+2060–2064, BOM); ZWNJ și ZWJ rămân', () => {
  const strip = [0x00ad, 0x200b, 0x200e, 0x200f, 0x061c, 0x2060, 0x2061, 0x2062, 0x2063, 0x2064, 0xfeff];
  for (const cp of strip) {
    const r = parseLead({ ...GOOD, message: `Sa${String.fromCodePoint(cp)}lut` });
    assert.equal(r.ok, true, cp.toString(16));
    assert.equal(r.lead.message, 'Salut', cp.toString(16));
  }
  // Emoji cu ZWJ (👨‍💻) trece neschimbat; ZWNJ la fel.
  const developer = `Salut ${String.fromCodePoint(0x1f468, 0x200d, 0x1f4bb)}`;
  assert.equal(parseLead({ ...GOOD, message: developer }).lead.message, developer);
  const zwnj = `a${String.fromCodePoint(0x200c)}b`;
  assert.equal(parseLead({ ...GOOD, message: zwnj }).lead.message, 'ab');
  // Un mesaj doar din invizibile devine gol => `message`, nu `message_chars`.
  assert.deepEqual(parseLead({ ...GOOD, message: `${String.fromCodePoint(0x200b)}${String.fromCodePoint(0xfeff)}` }), { ok: false, error: 'message' });
  // Aceeași regulă la nume și companie (fără \n).
  assert.equal(parseLead({ ...GOOD, name: `Io${String.fromCodePoint(0x200e)}n` }).lead.name, 'Ion');
  assert.equal(parseLead({ ...GOOD, company: `Fi${String.fromCodePoint(0x00ad)}rma` }).lead.company, 'Firma');
  assert.deepEqual(parseLead({ ...GOOD, name: `Ion${String.fromCodePoint(0x202e)}` }), { ok: false, error: 'name' });
  assert.deepEqual(parseLead({ ...GOOD, name: `Ion${String.fromCodePoint(0xe0041)}` }), { ok: false, error: 'name' });
  assert.deepEqual(parseLead({ ...GOOD, company: `X${String.fromCodePoint(0x202e)}` }), { ok: false, error: 'company' });
  assert.deepEqual(parseLead({ ...GOOD, name: 'Ion\nPopescu' }), { ok: false, error: 'name' });
});

test('page: doar cale relativă pe site; orice altceva devine null, iar cererea NU e respinsă', () => {
  for (const ok of ['/', '/contact/', '/servicii/topografie/', '/a_b-c.d/']) assert.equal(sanitizePage(ok), ok, ok);
  const hostile = [
    '//evil.example',
    '//evil.example/x',
    '/\\evil.example',
    '\\\\evil.example',
    'https://evil.example/',
    'javascript:alert(1)',
    '/../etc/passwd',
    '/a/../b',
    '/a//b',
    '/%2e%2e/x',
    '/%2E%2E/x',
    '/a%2fb',
    '/a%2Fb',
    '/a%5cb',
    '/a%5Cb',
    '/./a',
    '/a/./b',
    '/a/.',
    '/a\nb',
    '/a\u0000b',
    '/a b',
    '/<script>',
    '/?x=1',
    'contact',
    '',
    '/' + 'a'.repeat(200),
    5,
    null,
    {},
  ];
  for (const page of hostile) {
    assert.equal(sanitizePage(page), null, JSON.stringify(page));
    const r = parseLead({ ...GOOD, page });
    assert.equal(r.ok, true, `cererea nu se respinge: ${JSON.stringify(page)}`);
    assert.equal(r.lead.page, null);
  }
  assert.equal(parseLead({ ...GOOD, page: '/contact/' }).lead.page, '/contact/');
});

test('câmpurile necunoscute se ignoră: nu apar în lead', () => {
  const r = parseLead({ ...GOOD, admin: true, to: 'x@y.ro', subject: 'x', html: '<b>x</b>', consentAt: 'azi' });
  assert.equal(r.ok, true);
  for (const key of ['admin', 'to', 'subject', 'html', 'consentAt']) assert.ok(!(key in r.lead), key);
});

test('notificarea: interest, service, page și message ca TEXT SIMPLU; fără html; nimic în header-e în afară de reply_to', async () => {
  const { res, mails } = await send({ ...GOOD, service: 'nu-stiu', page: '/contact/', message: 'Rând 1\r\nRând 2' });
  assert.equal(res.status, 200);
  const notify = mails[0];
  assert.equal(typeof notify.html, 'string', 'notificarea are și varianta HTML (ADR-0031), pe lângă textul simplu');
  assert.ok(!('headers' in notify), 'fără header-e personalizate');
  assert.match(notify.text, /Interes: oferta\n/);
  assert.match(notify.text, /Serviciu: nu-stiu\n/);
  assert.match(notify.text, /Pagina: \/contact\/\n/);
  assert.match(notify.text, /Mesaj:\n> Rând 1\n> Rând 2\n/);
  assert.equal(notify.reply_to, 'ion@firmata.ro');
  assert.equal(notify.subject, '[sas360] Cerere nouă (oferta): Ion Popescu');
});

test('payload-uri ostile: HTML/script în mesaj ajunge doar ca text, în corpul text; subiectul și header-ele rămân curate', async () => {
  const message = '<script>alert(1)</script><img src=x onerror=alert(2)>\nSubject: injectat\nBcc: x@evil.example';
  const { res, mails } = await send({ ...GOOD, message });
  assert.equal(res.status, 200);
  const notify = mails[0];
  assert.ok(notify.text.includes(message.split('\n').map((line) => `> ${line}`).join('\n')), 'mesajul e păstrat ca text, cu `> ` pe fiecare rând');
  // Un rând al vizitatorului nu poate imita un rând al notificării: „Subject:” / „Bcc:” apar doar cu prefix.
  assert.ok(!/^(Subject|Bcc|Email|Nume): /m.test(notify.text.split('Mesaj:\n')[1]), 'niciun rând din mesaj fără prefix');
  assert.ok(!notify.html.includes('<script') && !notify.html.includes('<img src=x'), 'în HTML mesajul e escapat, nu brut');
  assert.ok(!notify.subject.includes('script') && !notify.subject.includes('injectat'));
  assert.ok(!/[\r\n]/.test(notify.subject));
  assert.ok(!/[\r\n]/.test(notify.reply_to));
  for (const key of Object.keys(notify)) assert.ok(['from', 'to', 'reply_to', 'subject', 'text', 'html'].includes(key), `cheie neașteptată: ${key}`);
});

test('payload-uri ostile: CRLF în nume și în email se resping înainte de Turnstile și de orice email', async () => {
  for (const [patch, code] of [
    [{ name: 'Ion\r\nBcc: x@evil.example' }, 'name'],
    [{ name: 'Ion\nSubject: x' }, 'name'],
    [{ email: 'ion@firmata.ro\r\nBcc: x@evil.example' }, 'email'],
    [{ email: 'ion@firmata.ro\nBcc: x@evil.example' }, 'email'],
    [{ email: 'a@b.ro>\r\nBcc: x@evil.example' }, 'email'],
  ]) {
    const { res, json, calls } = await send({ ...GOOD, ...patch });
    assert.equal(res.status, 400, JSON.stringify(patch));
    assert.deepEqual(json, { ok: false, error: code }, JSON.stringify(patch));
    assert.equal(calls.length, 0, 'niciun apel extern');
  }
});

test('payload-uri ostile: page cu //evil.example, javascript: și /\\evil nu ajung în email; cererea trece cu „-”', async () => {
  for (const page of ['//evil.example', 'javascript:alert(1)', '/\\evil.example']) {
    const { res, mails } = await send({ ...GOOD, page });
    assert.equal(res.status, 200, page);
    assert.match(mails[0].text, /Pagina: -\n/, page);
    assert.ok(!mails[0].text.includes('evil'), page);
    assert.ok(!mails[0].text.includes('javascript'), page);
  }
});

test('service ignorat la alt interes: nu apare în email; „Serviciu: -”', async () => {
  const { res, mails } = await send({ ...GOOD, interest: 'educatie', service: 'topografie' });
  assert.equal(res.status, 200);
  assert.match(mails[0].text, /Serviciu: -\n/);
  assert.match(mails[0].text, /Interes: educatie\n/);
});

test('un mesaj de 2000 de emoji (≈ 8000 de octeți) încape în limita corpului; 2001 pică la validare, nu la dimensiune', async () => {
  const ok = await send({ ...GOOD, message: EMOJI.repeat(2000) });
  assert.equal(ok.res.status, 200);
  const over = await send({ ...GOOD, message: EMOJI.repeat(2001) });
  assert.equal(over.res.status, 400);
  assert.deepEqual(over.json, { ok: false, error: 'message' });
});

test('notifyEmail fără câmpurile noi (apel direct) nu aruncă și pune „-”', () => {
  const { text } = notifyEmail({ name: 'a', interest: 'altceva', email: 'a@b.ro', company: null, consentAt: 'x', id: 'i' });
  assert.match(text, /Serviciu: -\n/);
  assert.match(text, /Pagina: -\n/);
  assert.match(text, /Mesaj:\n-\n/);
  assert.match(notifyEmail({ name: 'a', interest: 'altceva', email: 'a@b.ro', company: null, consentAt: 'x', id: 'i', message: 'x\n\ny' }).text, /Mesaj:\n> x\n> \n> y\n/);
});
