// Mediul se decide dupa hostul cererii: productie (sas360.ro, www) strict, restul = preview care nu trimite email.
// Preview-urile acceptate: cele locale si `<prefix>-sas360-site.<eticheta>.workers.dev` cu SITE_ENV=preview; orice alt host => 403 origin.
// Fara retea: fetch fals. La orice 403 / 500 de configurare nu exista NICIUN apel extern.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleLead, isSameOrigin, environmentOf, WORKER_NAME } from '../server/lead.js';
import { MAIL_FROM, prodEnv, TEST_SECRET } from './lead-helpers.mjs';

const NOW = new Date('2026-11-25T10:00:00.000Z');
const REAL_SECRET = 'secret-real-de-productie';

const body = () => ({ name: 'Ion Popescu', email: 'ion@firmata.ro', interest: 'oferta', message: 'Mesaj', gdpr: true, turnstileToken: 'tok' });

const hostOf = (url) => new URL(String(url)).hostname;

function fakeFetch(captcha) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url: String(url), init });
    if (hostOf(url) === 'challenges.cloudflare.com') return new Response(JSON.stringify(captcha), { status: 200 });
    if (hostOf(url) === 'api.resend.com') return new Response('{}', { status: 200 });
    throw new Error(`fetch neasteptat: ${url}`);
  };
  fn.calls = calls;
  return fn;
}

/** Cerere POST spre `base` (ex. https://sas360.ro); Origin implicit = originea cererii. */
const req = (base, { origin = base, payload = body() } = {}) => {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' };
  if (origin !== null) headers.Origin = origin;
  return new Request(`${base}/api/lead`, { method: 'POST', headers, body: JSON.stringify(payload) });
};

async function call(request, { env = {}, captcha = { success: true, hostname: 'sas360.ro' } } = {}) {
  const fetchFn = fakeFetch(captcha);
  const res = await handleLead(request, prodEnv({ TURNSTILE_SECRET_KEY: REAL_SECRET, ...env }), { fetchFn, now: () => NOW, randomId: () => 'id-1', sleep: async () => {} });
  const json = await res.json();
  const resend = fetchFn.calls.filter((c) => hostOf(c.url) === 'api.resend.com');
  const verify = fetchFn.calls.filter((c) => hostOf(c.url) === 'challenges.cloudflare.com');
  return { res, json, calls: fetchFn.calls, resend, verify };
}

const quiet = async (fn) => {
  const { error, warn, log } = console;
  console.error = console.warn = console.log = () => {};
  try {
    return await fn();
  } finally {
    Object.assign(console, { error, warn, log });
  }
};

const ORIGIN_ERROR = { ok: false, error: 'origin' };

test('helper: LEAD_FROM din teste e o adresa de exemplu', () => {
  assert.match(MAIL_FROM, /@example\.org>$/);
});

test('productie: sas360.ro + secret real + hostname sas360.ro => 200 {ok:true} fara simulated, notificare trimisa', async () => {
  const r = await quiet(() => call(req('https://sas360.ro')));
  assert.equal(r.res.status, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.ok(!('simulated' in r.json));
  assert.ok(r.resend.length >= 1);
  assert.equal(r.verify.length, 1);
});

test('productie: www.sas360.ro cu hostname www => 200 {ok:true}', async () => {
  const r = await quiet(() => call(req('https://www.sas360.ro'), { captcha: { success: true, hostname: 'www.sas360.ro' } }));
  assert.equal(r.res.status, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.ok(r.resend.length >= 1);
});

test('productie: hostname Turnstile gresit (www pe apex, x.pages.dev, evil, example.com, lipsa) => 403 captcha, fara email', async () => {
  const cases = [
    ['https://sas360.ro', 'www.sas360.ro'],
    ['https://www.sas360.ro', 'sas360.ro'],
    ['https://sas360.ro', 'x.pages.dev'],
    ['https://sas360.ro', 'evil.example'],
    ['https://sas360.ro', 'example.com'],
    ['https://sas360.ro', undefined],
  ];
  for (const [base, hostname] of cases) {
    const r = await quiet(() => call(req(base), { captcha: { success: true, ...(hostname ? { hostname } : {}) } }));
    assert.equal(r.res.status, 403, `${base} / ${hostname}`);
    assert.deepEqual(r.json, { ok: false, error: 'captcha' });
    assert.equal(r.resend.length, 0);
  }
});

test('productie: secret de test => 500 server, fara siteverify si fara email', async () => {
  for (const secret of [TEST_SECRET, `2x${'0'.repeat(30)}AA`, `3x${'0'.repeat(30)}AA`]) {
    const r = await quiet(() => call(req('https://sas360.ro'), { env: { TURNSTILE_SECRET_KEY: secret } }));
    assert.equal(r.res.status, 500);
    assert.deepEqual(r.json, { ok: false, error: 'server' });
    assert.equal(r.calls.length, 0);
  }
});

test('productie: result_with_testing_key => 403 captcha', async () => {
  const r = await quiet(() => call(req('https://sas360.ro'), { captcha: { success: true, hostname: 'sas360.ro', metadata: { result_with_testing_key: true } } }));
  assert.equal(r.res.status, 403);
  assert.deepEqual(r.json, { ok: false, error: 'captcha' });
  assert.equal(r.resend.length, 0);
});

test('productie fara RESEND_API_KEY (lipsa sau gol) => 500 inainte de siteverify', async () => {
  for (const key of [undefined, '']) {
    const r = await quiet(() => call(req('https://sas360.ro'), { env: { RESEND_API_KEY: key } }));
    assert.equal(r.res.status, 500);
    assert.deepEqual(r.json, { ok: false, error: 'server' });
    assert.equal(r.calls.length, 0);
  }
});

test('productie fara secret Turnstile => 500, fara apeluri', async () => {
  const r = await quiet(() => call(req('https://sas360.ro'), { env: { TURNSTILE_SECRET_KEY: undefined } }));
  assert.equal(r.res.status, 500);
  assert.equal(r.calls.length, 0);
});

test('hosturi si Origin gresite => 403 origin, zero apeluri externe', async () => {
  const cases = [
    // productie: Origin / host
    req('https://sas360.ro', { origin: 'https://www.evil.ro' }),
    req('https://sas360.ro', { origin: 'http://sas360.ro' }),
    req('https://sas360.ro', { origin: null }),
    req('https://sas360.ro', { origin: 'https://sas360.ro.' }),
    req('https://sas360.ro:8443', { origin: 'https://sas360.ro:8443' }),
    req('http://sas360.ro', { origin: 'http://sas360.ro' }),
    req('https://sas360.ro.'),
    // hosturi straine (inclusiv gazde de preview care nu sunt locale)
    req('https://evil.example'),
    req('https://sas360.pages.dev'),
    req('https://x.sas360.ro.evil.ro'),
    req('https://evil-sas360.ro'),
    // preview local: Origin diferit de originea cererii
    req('https://sas360.pages.dev', { origin: 'https://sas360.ro' }),
    req('http://localhost:8788', { origin: 'http://localhost:4321' }),
    req('http://localhost:8788', { origin: null }),
  ];
  for (const request of cases) {
    const r = await quiet(() => call(request, { env: { TURNSTILE_SECRET_KEY: TEST_SECRET } }));
    assert.equal(r.res.status, 403, `${request.url} / ${request.headers.get('Origin')}`);
    assert.deepEqual(r.json, ORIGIN_ERROR);
    assert.equal(r.calls.length, 0);
  }
});

test('preview local (localhost, 127.0.0.1, [::1]) + secret de test + example.com => 200 simulated, ZERO Resend chiar cu RESEND_API_KEY', async () => {
  const bases = ['http://localhost:8788', 'https://localhost:8788', 'http://127.0.0.1:4321', 'http://[::1]:8788'];
  for (const base of bases) {
    const r = await quiet(() =>
      call(req(base), { env: { TURNSTILE_SECRET_KEY: TEST_SECRET }, captcha: { success: true, hostname: 'example.com', metadata: { result_with_testing_key: true } } }),
    );
    assert.equal(r.res.status, 200, base);
    assert.deepEqual(r.json, { ok: true, simulated: true });
    assert.equal(r.resend.length, 0, base);
    assert.equal(r.verify.length, 1, base);
  }
});

test('preview + secret real => 500 server, fara siteverify', async () => {
  const r = await quiet(() => call(req('http://localhost:8788'), { env: { TURNSTILE_SECRET_KEY: REAL_SECRET }, captcha: { success: true, hostname: 'example.com' } }));
  assert.equal(r.res.status, 500);
  assert.deepEqual(r.json, { ok: false, error: 'server' });
  assert.equal(r.calls.length, 0);
});

test('preview fara secret Turnstile => 500, fara apeluri', async () => {
  const r = await quiet(() => call(req('http://localhost:8788'), { env: { TURNSTILE_SECRET_KEY: undefined } }));
  assert.equal(r.res.status, 500);
  assert.equal(r.calls.length, 0);
});

test('preview: hostname Turnstile sas360.ro (sau altul decat example.com) => 403 captcha', async () => {
  for (const hostname of ['sas360.ro', 'localhost', 'evil.example', undefined]) {
    const r = await quiet(() => call(req('http://localhost:8788'), { env: { TURNSTILE_SECRET_KEY: TEST_SECRET }, captcha: { success: true, ...(hostname ? { hostname } : {}) } }));
    assert.equal(r.res.status, 403, String(hostname));
    assert.deepEqual(r.json, { ok: false, error: 'captcha' });
    assert.equal(r.resend.length, 0);
  }
});

test('configuratia se verifica dupa validarea campurilor si dupa forma tokenului, dar inaintea siteverify', async () => {
  // camp invalid => 400 chiar daca configuratia e gresita (nu se ajunge la config)
  const bad = await quiet(() => call(req('https://sas360.ro', { payload: { ...body(), email: 'x' } }), { env: { TURNSTILE_SECRET_KEY: TEST_SECRET } }));
  assert.equal(bad.res.status, 400);
  // token lipsa => 403 captcha
  const noToken = await quiet(() => call(req('https://sas360.ro', { payload: { ...body(), turnstileToken: '' } }), { env: { TURNSTILE_SECRET_KEY: TEST_SECRET } }));
  assert.equal(noToken.res.status, 403);
  assert.equal(noToken.calls.length, 0);
});

const SOURCE = readFileSync(new URL('../server/lead.js', import.meta.url), 'utf8');

test('text: URL-ul Resend apare o singura data de folosit (in sendEmail) si poarta de mediu e prima instructiune din ea', () => {
  const uses = SOURCE.split('RESEND_URL').length - 1;
  assert.equal(uses, 2, 'declaratia + o singura utilizare');
  const fn = SOURCE.match(/async function sendEmail\([^)]*\) \{\n([\s\S]*?)\n\}\n/);
  assert.ok(fn, 'sendEmail lipseste');
  assert.ok(fn[1].includes('RESEND_URL'), 'apelul Resend sta in sendEmail');
  const firstStatement = fn[1].trimStart().split('\n')[0];
  assert.match(firstStatement, /^if \(environment !== 'production'\) \{$/);
  assert.ok(fn[1].indexOf("environment !== 'production'") < fn[1].indexOf('RESEND_API_KEY'), 'poarta inaintea citirii cheii');
  assert.ok(!SOURCE.includes('[TEST]'));
});

test('isSameOrigin: hosturile de preview ne-locale (pages.dev, editor) sunt respinse; productia si localhost trec', () => {
  const post = (origin) => new Request(`${origin}/api/lead`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(isSameOrigin(post('https://sas360.pages.dev')), false);
  assert.equal(isSameOrigin(post('https://abc.sas360.pages.dev')), false);
  assert.equal(isSameOrigin(post('https://sas360.ro')), true);
  assert.equal(isSameOrigin(post('https://www.sas360.ro')), true);
  assert.equal(isSameOrigin(post('http://localhost:4321')), true);
});

// --- Hosturile de preview ale Worker-ului: `<prefix>-sas360-site.<eticheta>.workers.dev`, cu SITE_ENV=preview ---

const SUB = 'acme-co';
const ENV_SUB = { SITE_ENV: 'preview' };
const hostUrl = (host, { protocol = 'https:', port = '' } = {}) => new URL(`${protocol}//${host}${port}/api/lead`);

test('WORKER_NAME e numele din wrangler.jsonc', () => {
  assert.equal(WORKER_NAME, 'sas360-site');
  const config = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(config, /"name":\s*"sas360-site"/);
});

test('preview Worker: hosturile cu forma exacta sunt preview', () => {
  const ok = [
    `feat-m2-${WORKER_NAME}.${SUB}.workers.dev`,
    `a-${WORKER_NAME}.${SUB}.workers.dev`,
    `0123456789abcdef-${WORKER_NAME}.${SUB}.workers.dev`,
    // majusculele se normalizeaza la parsare (hostnames sunt insensibile la majuscule)
    `Feat-${WORKER_NAME.toUpperCase()}.${SUB.toUpperCase()}.WORKERS.DEV`,
    // doua conturi diferite: subdomeniul contului nu se verifica
    `x-${WORKER_NAME}.a.workers.dev`,
    `x-${WORKER_NAME}.b.workers.dev`,
    // exact 63 de caractere in prima eticheta
    `${'a'.repeat(63 - `-${WORKER_NAME}`.length)}-${WORKER_NAME}.${SUB}.workers.dev`,
  ];
  for (const host of ok) assert.equal(environmentOf(hostUrl(host), ENV_SUB), 'preview', host);
});

test('preview Worker: hosturile gresite sunt refuzate (null)', () => {
  const refused = [
    // URL-ul de productie workers.dev (fara prefix): nu e preview
    `${WORKER_NAME}.${SUB}.workers.dev`,
    // prefix gol
    `-${WORKER_NAME}.${SUB}.workers.dev`,
    // eticheta 1 care nu e eticheta DNS valida (cratima la capat)
    `x-${WORKER_NAME}.acme-.workers.dev`,
    // sufix de domeniu in plus
    `x-${WORKER_NAME}.${SUB}.workers.dev.evil.com`,
    // cinci etichete / trei etichete
    `y.x-${WORKER_NAME}.${SUB}.workers.dev`,
    `x-${WORKER_NAME}.workers.dev`,
    // alt Worker
    `x-altul.${SUB}.workers.dev`,
    `x-${WORKER_NAME}x.${SUB}.workers.dev`,
    // alt domeniu decat workers.dev
    `x-${WORKER_NAME}.${SUB}.pages.dev`,
    `x-${WORKER_NAME}.${SUB}.workers.example`,
    // prefix cu cratima la capat/inceput (forma `--` la inceput)
    `--${WORKER_NAME}.${SUB}.workers.dev`,
    // prima eticheta peste 63 de caractere
    `${'a'.repeat(64 - `-${WORKER_NAME}`.length)}-${WORKER_NAME}.${SUB}.workers.dev`,
  ];
  for (const host of refused) {
    // hosturile peste 63 de caractere pe eticheta sunt respinse chiar de parser (URL arunca) sau de regula noastra
    let url;
    try {
      url = hostUrl(host);
    } catch (_error) {
      continue;
    }
    assert.equal(environmentOf(url, ENV_SUB), null, host);
  }
});

test('preview Worker: numele Worker-ului trebuie precedat de cratima (nu doar sa fie sufix de sir)', () => {
  const refused = [`x${WORKER_NAME}`, `evil${WORKER_NAME}`, `0${WORKER_NAME}`, WORKER_NAME.slice(1)];
  for (const first of refused) {
    assert.equal(environmentOf(hostUrl(`${first}.${SUB}.workers.dev`), ENV_SUB), null, first);
  }
  // si prin handleLead (cu Origin == originea cererii): 403 origin, fara apel extern
  const url = hostUrl(`evil${WORKER_NAME}.${SUB}.workers.dev`);
  assert.equal(isSameOrigin(new Request(url, { method: 'POST', headers: { Origin: url.origin } }), ENV_SUB), false);
});

test('preview Worker: punct final, http:, port explicit, alt protocol', () => {
  const host = `x-${WORKER_NAME}.${SUB}.workers.dev`;
  assert.equal(environmentOf(hostUrl(`${host}.`), ENV_SUB), null, 'punct final');
  assert.equal(environmentOf(hostUrl(host, { protocol: 'http:' }), ENV_SUB), null, 'http:');
  assert.equal(environmentOf(hostUrl(host, { port: ':8443' }), ENV_SUB), null, 'port explicit');
  assert.equal(environmentOf(hostUrl(host, { port: ':443' }), ENV_SUB), 'preview', 'portul implicit dispare la parsare');
  assert.equal(environmentOf(new URL(`ftp://${host}/`), ENV_SUB), null, 'alt protocol');
});

test('preview Worker: fara flag SITE_ENV=preview (lipsa, gol, alta valoare, alt tip) => niciun host workers.dev nu e acceptat', () => {
  const host = `x-${WORKER_NAME}.${SUB}.workers.dev`;
  for (const env of [{}, undefined, null, { SITE_ENV: '' }, { SITE_ENV: undefined }, { SITE_ENV: 'production' }, { SITE_ENV: 'Preview' }, { SITE_ENV: ' preview' }, { SITE_ENV: true }, { SITE_ENV: 5 }]) {
    assert.equal(environmentOf(hostUrl(host), env), null, JSON.stringify(env));
  }
});

test('preview Worker: eticheta 1 trebuie sa fie eticheta DNS valida; eticheta goala => refuz', () => {
  for (const label of ['-acme', 'acme-', '-', 'a_b', 'a'.repeat(64)]) {
    assert.equal(environmentOf(hostUrl(`x-${WORKER_NAME}.${label}.workers.dev`), ENV_SUB), null, label);
  }
  assert.equal(environmentOf(hostUrl(`x-${WORKER_NAME}.a-b.workers.dev`), ENV_SUB), 'preview');
  assert.equal(environmentOf(hostUrl(`x-${WORKER_NAME}.${'a'.repeat(63)}.workers.dev`), ENV_SUB), 'preview');
  assert.equal(environmentOf(new URL(`https://x-${WORKER_NAME}..workers.dev/`), ENV_SUB), null);
});

test('flag de preview pe host de productie => refuz (null); fara flag => productie', () => {
  for (const host of ['https://sas360.ro/', 'https://www.sas360.ro/']) {
    assert.equal(environmentOf(host, ENV_SUB), null, host);
    assert.equal(environmentOf(host, {}), 'production', host);
    assert.equal(environmentOf(host, { SITE_ENV: 'production' }), 'production', host);
  }
});

test('localhost nu depinde de flag: preview cu sau fara SITE_ENV', () => {
  for (const env of [{}, ENV_SUB, undefined]) {
    assert.equal(environmentOf(new URL('http://localhost:8788/'), env), 'preview');
    assert.equal(environmentOf(new URL('http://127.0.0.1:8788/'), env), 'preview');
  }
});

test('environmentOf: sirurile nevalide si hosturile necunoscute => null; productia cere https fara port', () => {
  assert.equal(environmentOf('nu-e-url', {}), null);
  assert.equal(environmentOf('https://sas360.ro/x', {}), 'production');
  assert.equal(environmentOf('http://sas360.ro/', {}), null);
  assert.equal(environmentOf('https://sas360.ro:8443/', {}), null);
  assert.equal(environmentOf('https://sas360.ro./', {}), null);
  assert.equal(environmentOf('https://evil.example/', ENV_SUB), null);
  assert.equal(environmentOf('https://evil.example/', {}), null);
});

test('isSameOrigin cu env: previewul Worker-ului trece doar cu Origin identic si SITE_ENV=preview', () => {
  const origin = `https://x-${WORKER_NAME}.${SUB}.workers.dev`;
  const post = (o, originHeader = o) => new Request(`${o}/api/lead`, { method: 'POST', headers: { Origin: originHeader, 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(isSameOrigin(post(origin), ENV_SUB), true);
  assert.equal(isSameOrigin(post(origin), {}), false);
  assert.equal(isSameOrigin(post(origin), { SITE_ENV: 'production' }), false);
  assert.equal(isSameOrigin(post(origin, 'https://sas360.ro'), ENV_SUB), false);
  assert.equal(isSameOrigin(post('https://sas360.ro'), ENV_SUB), false, 'flag de preview pe host de productie');
});

test('preview Worker prin handleLead, pe doua conturi (a, b): secret de test + example.com => 200 simulated, ZERO Resend', async () => {
  for (const account of ['a', 'b']) {
    const base = `https://feat-x-${WORKER_NAME}.${account}.workers.dev`;
    const r = await quiet(() =>
      call(req(base), { env: { TURNSTILE_SECRET_KEY: TEST_SECRET, ...ENV_SUB }, captcha: { success: true, hostname: 'example.com', metadata: { result_with_testing_key: true } } }),
    );
    assert.equal(r.res.status, 200, account);
    assert.deepEqual(r.json, { ok: true, simulated: true });
    assert.equal(r.resend.length, 0);
  }
});

test('host workers.dev fara flag, sau cu forma gresita, sau flag pe sas360.ro => 403 origin, fara apel extern', async () => {
  const cases = [
    [`https://x-${WORKER_NAME}.${SUB}.workers.dev`, {}],
    [`https://x-${WORKER_NAME}.${SUB}.workers.dev`, { SITE_ENV: 'production' }],
    [`https://${WORKER_NAME}.${SUB}.workers.dev`, ENV_SUB],
    [`https://x-${WORKER_NAME}.${SUB}.workers.dev.evil.com`, ENV_SUB],
    ['https://sas360.pages.dev', ENV_SUB],
    ['https://sas360.ro', ENV_SUB],
    ['https://www.sas360.ro', ENV_SUB],
  ];
  for (const [base, env] of cases) {
    const r = await quiet(() => call(req(base), { env: { TURNSTILE_SECRET_KEY: TEST_SECRET, ...env } }));
    assert.equal(r.res.status, 403, base);
    assert.deepEqual(r.json, { ok: false, error: 'origin' });
    assert.equal(r.calls.length, 0, base);
  }
});
