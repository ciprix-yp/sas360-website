// Limita de rata per IP pe /api/lead (server/lead.js, enforceRateLimit) cu binding-ul Workers Rate Limiting (LEAD_RATE_LIMITER).
// Binding-ul e fals; `fetch` fals numara apelurile externe (siteverify, Resend): sub 429 nu trebuie sa existe niciunul.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { handleLead, rateKey, RATE_LIMIT_BINDING } from '../server/lead.js';
import { ORIGIN, prodEnv, TEST_SECRET } from './lead-helpers.mjs';

const hostOf = (url) => new URL(String(url)).hostname;

const URL_ = `${ORIGIN}/api/lead`;
const BODY = {
  name: 'Ion Popescu',
  email: 'ion@firmata.ro',
  interest: 'oferta',
  message: 'Vreau un releveu 3D pentru o clădire din Satu Mare.',
  gdpr: true,
  turnstileToken: 'tok',
  hp_x7: '',
};

const request = ({ ip = '203.0.113.7', url = URL_, origin = new URL(url).origin } = {}) => {
  const headers = { 'Content-Type': 'application/json', Origin: origin };
  if (ip !== null) headers['CF-Connecting-IP'] = ip;
  return new Request(url, { method: 'POST', headers, body: JSON.stringify(BODY) });
};

/** Binding fals: inregistreaza cheile si raspunde cu `success` dat (sau arunca). */
function limiter(success = true) {
  const keys = [];
  return {
    keys,
    limit: async ({ key }) => {
      keys.push(key);
      if (success === 'throw') throw new Error('indisponibil');
      return { success };
    },
  };
}

/** fetch fals: orice apel (Turnstile sau Resend) e inregistrat si primeste un raspuns de succes. */
function fakeFetch(hostname = 'sas360.ro') {
  const calls = [];
  const fn = async (url) => {
    calls.push(String(url));
    // `hostname`: sas360.ro pentru secretul real; cheile de test Turnstile raspund cu example.com.
    return hostOf(url) === 'challenges.cloudflare.com' ? Response.json({ success: true, hostname }) : Response.json({ id: 'x' });
  };
  return { calls, fn };
}

const noWait = () => {};
const deps = (fetchFn) => ({ fetchFn, waitUntil: noWait, sleep: async () => {} });

/** Rulează `fn` cu console.error captat; întoarce liniile logate. */
async function captureErrors(fn) {
  const logs = [];
  const original = console.error;
  console.error = (...args) => logs.push(args.join(' '));
  try {
    await fn();
  } finally {
    console.error = original;
  }
  return logs;
}

test('sub limita: cererea trece mai departe (Turnstile si Resend apelate), cu IP-ul drept cheie', async () => {
  const lim = limiter(true);
  const f = fakeFetch();
  const res = await handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: lim }), deps(f.fn));
  assert.equal(res.status, 200);
  assert.deepEqual(lim.keys, ['203.0.113.7']);
  assert.ok(f.calls.some((u) => hostOf(u) === 'challenges.cloudflare.com'));
  assert.ok(f.calls.some((u) => hostOf(u) === 'api.resend.com'));
});

test('peste limita: 429 { ok:false, error:"rate" } cu Retry-After, fara niciun apel extern', async () => {
  const f = fakeFetch();
  const res = await handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: limiter(false) }), deps(f.fn));
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('Retry-After'), '60');
  assert.deepEqual(await res.json(), { ok: false, error: 'rate' });
  assert.deepEqual(f.calls, [], 'limita se aplica inainte de Turnstile si Resend');
});

test('limita se aplica inainte de citirea corpului (corp invalid, tot 429)', async () => {
  const req = new Request(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': '203.0.113.7' }, body: '{nu e json' });
  const res = await handleLead(req, prodEnv({ LEAD_RATE_LIMITER: limiter(false) }), deps(fakeFetch().fn));
  assert.equal(res.status, 429);
});

test('originea straina e refuzata (403) inainte de limita: nu consuma din cota', async () => {
  const lim = limiter(true);
  const res = await handleLead(request({ origin: 'https://evil.example' }), prodEnv({ LEAD_RATE_LIMITER: lim }), deps(fakeFetch().fn));
  assert.equal(res.status, 403);
  assert.deepEqual(lim.keys, []);
});

test('prin Worker: 429 cu Retry-After si codul rate', async () => {
  const env = { ...prodEnv({ LEAD_RATE_LIMITER: limiter(false) }), ASSETS: { fetch: async () => new Response('x') } };
  const res = await worker.fetch(request(), env, { waitUntil: noWait });
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('Retry-After'), '60');
  assert.equal((await res.json()).error, 'rate');
});

test('binding lipsa in productie: eroare de configurare (500 server), fara apel extern, fara IP in log', async () => {
  const f = fakeFetch();
  const logs = await captureErrors(async () => {
    for (const missing of [undefined, {}, { limit: 'nu-e-functie' }]) {
      const res = await handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: missing }), deps(f.fn));
      assert.equal(res.status, 500);
      assert.deepEqual(await res.json(), { ok: false, error: 'server' });
    }
  });
  assert.deepEqual(f.calls, []);
  assert.equal(logs.length, 3);
  assert.ok(logs.every((line) => line.includes(RATE_LIMIT_BINDING) && !line.includes('203.0.113.7')));
});

test('binding lipsa in preview si local: fara limita, cererea trece (nimic nu pleaca pe email)', async () => {
  const preview = { TURNSTILE_SECRET_KEY: TEST_SECRET, LEAD_NOTIFY_TO: 'a@example.org', LEAD_FROM: 'S <b@example.org>', SITE_ENV: 'preview' };
  const res = await handleLead(request({ url: 'https://abc-sas360-site.cont.workers.dev/api/lead' }), preview, deps(fakeFetch('example.com').fn));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).simulated, true);
  const local = await handleLead(request({ url: 'http://localhost:4321/api/lead' }), preview, deps(fakeFetch('example.com').fn));
  assert.equal(local.status, 200);
});

test('IP lipsa sau invalid: cheie comuna "no-ip" (nu trece fara limita, valoarea nu se foloseste)', async () => {
  const lim = limiter(true);
  await handleLead(request({ ip: null }), prodEnv({ LEAD_RATE_LIMITER: lim }), deps(fakeFetch().fn));
  await handleLead(request({ ip: 'nu-este-ip!' }), prodEnv({ LEAD_RATE_LIMITER: lim }), deps(fakeFetch().fn));
  assert.deepEqual(lim.keys, ['no-ip', 'no-ip']);
  const blocked = await handleLead(request({ ip: null }), prodEnv({ LEAD_RATE_LIMITER: limiter(false) }), deps(fakeFetch().fn));
  assert.equal(blocked.status, 429);
});

test('IPv6: cheia e prefixul /64; la siteverify merge adresa completa', async () => {
  const lim = limiter(true);
  const f = fakeFetch();
  const bodies = [];
  const spy = async (url, init) => {
    if (hostOf(url) === 'challenges.cloudflare.com') bodies.push(String(init?.body));
    return f.fn(url, init);
  };
  await handleLead(request({ ip: '2001:db8::1' }), prodEnv({ LEAD_RATE_LIMITER: lim }), deps(spy));
  assert.deepEqual(lim.keys, ['v6:2001:db8:0:0::/64']);
  assert.deepEqual(bodies.map((b) => new URLSearchParams(b).get('remoteip')), ['2001:db8::1'], 'siteverify primeste adresa completa');
});

test('rateKey: aceeasi cheie in acelasi /64, alta cheie in alt /64', () => {
  assert.equal(rateKey('2001:db8::1'), rateKey('2001:db8:0:0:ffff::2'));
  assert.notEqual(rateKey('2001:db8:0:1::1'), rateKey('2001:db8::1'));
  assert.equal(rateKey('2001:db8::1'), 'v6:2001:db8:0:0::/64');
});

test('rateKey: forma comprimata, extinsa, cu zerouri in fata si cu majuscule dau aceeasi cheie', () => {
  const forms = ['2001:db8::1', '2001:0db8:0000:0000:0000:0000:0000:0001', '2001:DB8::1', '2001:db8:0:0:0:0:0:1', '2001:0DB8::0001'];
  assert.equal(new Set(forms.map(rateKey)).size, 1);
});

test('rateKey: IPv4 neschimbat, IPv4-mapped devine IPv4, lipsa devine no-ip', () => {
  assert.equal(rateKey('203.0.113.7'), '203.0.113.7');
  assert.equal(rateKey('::ffff:203.0.113.7'), '203.0.113.7');
  assert.equal(rateKey('::FFFF:203.0.113.7'), '203.0.113.7');
  assert.equal(rateKey(null), 'no-ip');
});

test('rateKey: IPv6 malformat => no-ip, fara exceptii', () => {
  const bad = ['1::2::3', '1:2:3:4:5:6:7:8:9', '12345::1', '1:2:3:4:5:6:7', ':::', ':1:2:3:4:5:6:7', '1:2:3:4:5:6:7:8:', 'g::1', '::1.2.3.999', '1.2.3.4:::'];
  for (const ip of bad) assert.equal(rateKey(ip), 'no-ip', ip);
});

test('rateKey: adrese speciale (::1, ::, ultimul grup al /64)', () => {
  assert.equal(rateKey('::1'), 'v6:0:0:0:0::/64');
  assert.equal(rateKey('::'), 'v6:0:0:0:0::/64');
  assert.equal(rateKey('2001:db8:1:2:3:4:5:6'), 'v6:2001:db8:1:2::/64');
});

test('limit() care arunca: cererea continua (Turnstile ramane), eroarea se logheaza fara IP', async () => {
  const f = fakeFetch();
  const logs = await captureErrors(async () => {
    const res = await handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: limiter('throw') }), deps(f.fn));
    assert.equal(res.status, 200);
  });
  assert.ok(f.calls.some((u) => hostOf(u) === 'challenges.cloudflare.com'));
  assert.equal(logs.length, 1);
  assert.ok(!logs[0].includes('203.0.113.7'));
  assert.match(logs[0], /\(Error\)/, 'numele erorii apare in log');
  assert.ok(!logs[0].includes('indisponibil'), 'mesajul erorii nu apare in log');
});
