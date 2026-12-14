// ADR-0013 (T12b): contractul câmpurilor la server (interest, service, message, page) și intrările ostile.
// Fără rețea: fetch fals pentru siteverify și Resend.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleLead, parseLead, sanitizePage, notifyEmail, SERVICES, INTERESTS, MESSAGE_MAX_CHARS } from '../server/lead.js';
import { INTERESTS as FORM_INTERESTS, SERVICES as FORM_SERVICES, MESSAGE_MAX_CHARS as FORM_MAX } from '../src/lib/lead-form.js';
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

test('listele din formular și din server sunt identice (ADR-0013)', () => {
  assert.deepEqual(FORM_INTERESTS, INTERESTS);
  assert.deepEqual(FORM_SERVICES, SERVICES);
  assert.equal(FORM_MAX, MESSAGE_MAX_CHARS);
  assert.deepEqual([...SERVICES], ['arhitectura', 'topografie', 'nu-stiu']);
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
  // Caracterele se construiesc din code points (fără literale bidi în sursă): NUL, BEL, ESC, DEL, NEL, LS, RLO, ZWSP, BOM.
  const controls = [0x0000, 0x0007, 0x001b, 0x007f, 0x0085, 0x2028, 0x202e, 0x200b, 0xfeff].map((cp) => `a${String.fromCodePoint(cp)}b`);
  for (const bad of controls) {
    assert.deepEqual(parseLead({ ...GOOD, message: bad }), { ok: false, error: 'message' }, JSON.stringify(bad));
  }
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
  assert.ok(!('html' in notify), 'corpul notificării nu are html');
  assert.ok(!('headers' in notify), 'fără header-e personalizate');
  assert.match(notify.text, /Interes: oferta\n/);
  assert.match(notify.text, /Serviciu: nu-stiu\n/);
  assert.match(notify.text, /Pagina: \/contact\/\n/);
  assert.match(notify.text, /Mesaj:\nRând 1\nRând 2\n/);
  assert.equal(notify.reply_to, 'ion@firmata.ro');
  assert.equal(notify.subject, '[sas360] Cerere nouă (oferta): Ion Popescu');
});

test('payload-uri ostile: HTML/script în mesaj ajunge doar ca text, în corpul text; subiectul și header-ele rămân curate', async () => {
  const message = '<script>alert(1)</script><img src=x onerror=alert(2)>\nSubject: injectat\nBcc: x@evil.example';
  const { res, mails } = await send({ ...GOOD, message });
  assert.equal(res.status, 200);
  const notify = mails[0];
  assert.ok(notify.text.includes(message), 'mesajul e păstrat ca text');
  assert.ok(!('html' in notify));
  assert.ok(!notify.subject.includes('script') && !notify.subject.includes('injectat'));
  assert.ok(!/[\r\n]/.test(notify.subject));
  assert.ok(!/[\r\n]/.test(notify.reply_to));
  for (const key of Object.keys(notify)) assert.ok(['from', 'to', 'reply_to', 'subject', 'text'].includes(key), `cheie neașteptată: ${key}`);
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
});
