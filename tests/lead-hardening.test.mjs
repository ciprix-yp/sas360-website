// Codurile siteverify, destinatarii obligatorii si contractul honeypot. Fara D1, fara retea (fetch fals).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleLead, HONEYPOT_FIELD } from '../server/lead.js';
import { allowAllLimiter } from './lead-helpers.mjs';
import { escapeRegExp } from './regex-helpers.mjs';

const ORIGIN = 'https://sas360.ro';
const NOW = new Date('2026-11-25T10:00:00.000Z');
const body = () => ({ name: 'Ion Popescu', email: 'ion@firmata.ro', interest: 'oferta', message: 'Mesaj', gdpr: true, turnstileToken: 'tok', hp_x7: '' });
const hostOf = (url) => new URL(String(url)).hostname;

const request = (payload = body()) =>
  new Request(`${ORIGIN}/api/lead`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': '203.0.113.7' },
    body: JSON.stringify(payload),
  });

function run({ captcha, env = {}, payload } = {}) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url: String(url), init });
    if (hostOf(url) === 'challenges.cloudflare.com') return captcha();
    if (hostOf(url) === 'api.resend.com') return new Response('{}', { status: 200 });
    throw new Error(`fetch neasteptat: ${url}`);
  };
  const logs = [];
  const prev = { error: console.error, warn: console.warn, log: console.log };
  console.error = console.warn = console.log = (...args) => logs.push(args.join(' '));
  return handleLead(request(payload), { TURNSTILE_SECRET_KEY: 'secret-real', RESEND_API_KEY: 'k', LEAD_RATE_LIMITER: allowAllLimiter(), LEAD_FROM: 'Site <noreply@example.org>', LEAD_NOTIFY_TO: 'inbox@example.org', ...env }, { fetchFn, now: () => NOW, randomId: () => 'id-1', sleep: async () => {} })
    .then(async (res) => ({ res, json: await res.json(), calls, logs, resend: calls.filter((c) => hostOf(c.url) === 'api.resend.com') }))
    .finally(() => Object.assign(console, prev));
}

const siteverify = (payload, status = 200) => () => new Response(JSON.stringify(payload), { status });
const failed = (...codes) => siteverify({ success: false, 'error-codes': codes });

// Configuratie / serviciu => 500 (nu vina vizitatorului)
for (const code of ['missing-input-secret', 'invalid-input-secret', 'bad-request', 'internal-error']) {
  test(`siteverify ${code} => 500 server, fara email`, async () => {
    const r = await run({ captcha: failed(code) });
    assert.equal(r.res.status, 500);
    assert.deepEqual(r.json, { ok: false, error: 'server' });
    assert.equal(r.resend.length, 0);
    assert.ok(r.logs.some((l) => l.includes(code)));
  });
  test(`siteverify ${code} cu HTTP 400 => tot 500 server (JSON-ul se citeste inaintea response.ok)`, async () => {
    const r = await run({ captcha: siteverify({ success: false, 'error-codes': [code] }, 400) });
    assert.equal(r.res.status, 500);
  });
}

// Vina vizitatorului => 403
for (const code of ['missing-input-response', 'invalid-input-response', 'timeout-or-duplicate']) {
  test(`siteverify ${code} => 403 captcha, fara email`, async () => {
    const r = await run({ captcha: failed(code) });
    assert.equal(r.res.status, 403);
    assert.deepEqual(r.json, { ok: false, error: 'captcha' });
    assert.equal(r.resend.length, 0);
  });
  test(`siteverify ${code} cu HTTP 400 => tot 403 captcha`, async () => {
    const r = await run({ captcha: siteverify({ success: false, 'error-codes': [code] }, 400) });
    assert.equal(r.res.status, 403);
  });
}

test('siteverify cod necunoscut => 403 si se logheaza codul', async () => {
  const r = await run({ captcha: failed('cod-nou-necunoscut') });
  assert.equal(r.res.status, 403);
  assert.deepEqual(r.json, { ok: false, error: 'captcha' });
  assert.ok(r.logs.some((l) => l.includes('cod-nou-necunoscut')));
});

test('siteverify fara coduri: 200 => 403; non-2xx => 500; non-JSON (200 sau 503) => 500', async () => {
  assert.equal((await run({ captcha: siteverify({ success: false }) })).res.status, 403);
  assert.equal((await run({ captcha: siteverify({}, 503) })).res.status, 500);
  assert.equal((await run({ captcha: () => new Response('<html>', { status: 200 }) })).res.status, 500);
  assert.equal((await run({ captcha: () => new Response('<html>', { status: 503 }) })).res.status, 500);
});

test('jurnal siteverify: cel mult 5 coduri, doar siruri `^[a-z-]{1,40}$`, fara token, corp sau date personale', async () => {
  const codes = ['a-1', 'ok-code', 'b', 'c', 'd', 'e', 'f', 'g', 'x'.repeat(41), 'Cu Spatii', { nested: 'ion@firmata.ro' }, 'ion@firmata.ro'];
  const r = await run({ captcha: failed(...codes) });
  const log = r.logs.join('\n');
  assert.equal(r.res.status, 403);
  assert.ok(log.includes('ok-code'));
  const line = r.logs.find((l) => l.includes('siteverify respins'));
  assert.ok(line);
  const listed = line.split(': ').pop().split(',');
  assert.ok(listed.length <= 5, line);
  for (const code of listed) assert.match(code, /^[a-z-]{1,40}$/);
  for (const secret of ['tok', 'ion@firmata.ro', 'Ion Popescu', '203.0.113.7', 'secret-real', 'nested']) assert.ok(!log.includes(secret), secret);
});

test('succes siteverify cu HTTP non-2xx => 500 (nu se accepta)', async () => {
  const r = await run({ captcha: siteverify({ success: true, hostname: 'sas360.ro' }, 500) });
  assert.equal(r.res.status, 500);
  assert.equal(r.resend.length, 0);
});

// LEAD_NOTIFY_TO
test('LEAD_NOTIFY_TO lipsa, gol, spatii sau doar virgule => 500 server, fara valoare implicita, fara siteverify si fara email', async () => {
  for (const value of [undefined, '', '   ', ' , ', ',,,']) {
    const r = await run({ captcha: siteverify({ success: true, hostname: 'sas360.ro' }), env: { LEAD_NOTIFY_TO: value } });
    assert.equal(r.res.status, 500, JSON.stringify(value));
    assert.deepEqual(r.json, { ok: false, error: 'server' });
    assert.equal(r.calls.length, 0, 'nici siteverify, nici Resend');
    assert.ok(r.logs.some((l) => l.includes('LEAD_NOTIFY_TO')), 'jurnalul numeste variabila lipsa');
  }
  // LEAD_FROM lipsa: la fel, nicio valoare implicita pentru expeditor
  const noFrom = await run({ captcha: siteverify({ success: true, hostname: 'sas360.ro' }), env: { LEAD_FROM: undefined } });
  assert.equal(noFrom.res.status, 500);
  assert.equal(noFrom.calls.length, 0);
  assert.ok(noFrom.logs.some((l) => l.includes('LEAD_FROM')));
  const r = await run({ captcha: siteverify({ success: true, hostname: 'sas360.ro' }), env: { LEAD_NOTIFY_TO: ' a@x.ro , b@y.ro ' } });
  assert.deepEqual(JSON.parse(r.resend[0].init.body).to, ['a@x.ro', 'b@y.ro']);
});

// Honeypot
test('honeypot: numele e identic in server, markup si script si nu e un nume cunoscut de managerii de parole', () => {
  assert.equal(HONEYPOT_FIELD, 'hp_x7');
  const markup = readFileSync(new URL('../src/components/CaptureForm.astro', import.meta.url), 'utf8');
  const script = readFileSync(new URL('../src/components/CaptureFormScript.astro', import.meta.url), 'utf8');
  assert.match(markup, new RegExp(`name="${escapeRegExp(HONEYPOT_FIELD)}"`));
  assert.match(script, new RegExp(`input\\[name="${escapeRegExp(HONEYPOT_FIELD)}"\\]`));
  assert.match(script, new RegExp(`${escapeRegExp(HONEYPOT_FIELD)}: honeypot\\?\\.value`));
  // `phone` nu mai e în listă: e câmp real al formularului (field-phone); capcana rămâne `hp_x7`, nume neutru.
  for (const old of ['website', 'url', 'address', 'fax', 'nickname']) {
    assert.ok(!markup.includes(`name="${old}"`), old);
    assert.ok(!script.includes(`input[name="${old}"]`), old);
  }
  const input = markup.match(/<input\s[^>]*name="hp_x7"[^>]*\/>/s)?.[0] ?? '';
  for (const attr of ['autocomplete="off"', 'data-1p-ignore', 'data-lpignore="true"', 'data-form-type="other"', 'tabindex="-1"', 'aria-hidden="true"']) {
    assert.ok(input.includes(attr), attr);
  }
});
