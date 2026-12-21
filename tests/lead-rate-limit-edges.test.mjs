// QA independent pe limita de rata (server/lead.js `enforceRateLimit`, scripts/check-deploy.mjs `rateLimitProblem`):
// cazuri-limita si mutanti care au supravietuit testelor din lead-rate-limit.test.mjs / check-deploy.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { handleLead, RATE_LIMIT_BINDING, RATE_LIMIT_PERIOD_SECONDS } from '../server/lead.js';
import { parseJsonc } from './jsonc-helpers.mjs';
import { ORIGIN, prodEnv, TEST_SECRET } from './lead-helpers.mjs';
import { WORKERS_PRODUCTION } from './target-env.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const WRANGLER_TEXT = readFileSync(join(REPO, 'wrangler.jsonc'), 'utf8');
const IP = '203.0.113.77';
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

const request = ({ ip = IP, url = URL_, body = BODY } = {}) => {
  const headers = { 'Content-Type': 'application/json', Origin: new URL(url).origin };
  if (ip !== null) headers['CF-Connecting-IP'] = ip;
  return new Request(url, { method: 'POST', headers, body: JSON.stringify(body) });
};

function limiter(behaviour = true) {
  const keys = [];
  return {
    keys,
    limit: (arg) => {
      keys.push(arg.key);
      if (behaviour === 'throw') throw new Error(`cheia ${arg.key} a esuat`);
      if (behaviour === 'reject') return Promise.reject(new Error(`cheia ${arg.key} respinsa`));
      if (behaviour === 'undefined') return Promise.resolve(undefined);
      return Promise.resolve({ success: behaviour });
    },
  };
}

function fakeFetch({ resendStatus = 200, hostname = 'sas360.ro' } = {}) {
  const calls = [];
  const fn = async (url) => {
    calls.push(String(url));
    if (new URL(String(url)).hostname === 'challenges.cloudflare.com') return Response.json({ success: true, hostname });
    return resendStatus === 200 ? Response.json({ id: 'x' }) : Response.json({ message: 'boom' }, { status: resendStatus });
  };
  return { calls, fn };
}
const deps = (fetchFn) => ({ fetchFn, waitUntil: () => {}, sleep: async () => {} });

/** Capteaza TOATE metodele console.* si intoarce liniile (cu argumentele serializate). */
async function captureConsole(fn) {
  const methods = ['log', 'info', 'warn', 'error', 'debug', 'trace'];
  const saved = Object.fromEntries(methods.map((m) => [m, console[m]]));
  const lines = [];
  for (const m of methods) console[m] = (...args) => lines.push(args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : String(a))).join(' '));
  try {
    await fn();
  } finally {
    for (const m of methods) console[m] = saved[m];
  }
  return lines;
}

// ---- wrangler.jsonc real (criteriul 1) ----

test('wrangler.jsonc real: LEAD_RATE_LIMITER 5 / 60 s, in pas cu constantele din server/lead.js, fara identificatori de cont', () => {
  const config = parseJsonc(WRANGLER_TEXT);
  assert.ok(Array.isArray(config.ratelimits));
  const entries = config.ratelimits.filter((item) => item.name === RATE_LIMIT_BINDING);
  assert.equal(entries.length, 1, 'exact un binding cu numele cerut');
  assert.deepEqual(entries[0].simple, { limit: 5, period: RATE_LIMIT_PERIOD_SECONDS });
  assert.equal(RATE_LIMIT_PERIOD_SECONDS, 60);
  assert.equal(typeof entries[0].namespace_id, 'string', 'schema wrangler: namespace_id e sir');
  assert.match(entries[0].namespace_id, /^[0-9]+$/);
  assert.equal(config.account_id, undefined);
  assert.equal(config.zone_id, undefined);
  assert.equal(config.routes, undefined);
  assert.equal(config.workers_dev, false);
  const hostsFound = [...WRANGLER_TEXT.matchAll(/[a-z0-9-]+\.workers\.dev/gi)].map((m) => m[0]);
  assert.deepEqual(hostsFound, [], 'niciun subdomeniu workers.dev in config (comentarii incluse)');
  assert.ok(!/account[_-]?id|zone[_-]?id/i.test(WRANGLER_TEXT.replace(/^\s*\/\/.*$/gm, '').replace(/\/\/.*$/gm, '')), 'fara account_id/zone_id in cod');
});

// ---- cheia (IP) ----

test('IPv6 cu litere mari: cheie de prefix /64 in minuscule (nu cade pe no-ip)', async () => {
  const lim = limiter(true);
  await handleLead(request({ ip: '2001:DB8::ABCD' }), prodEnv({ LEAD_RATE_LIMITER: lim }), deps(fakeFetch().fn));
  assert.deepEqual(lim.keys, ['v6:2001:db8:0:0::/64']);
});

test('IP peste 64 de caractere sau gol: no-ip; exact 64: ramane cheie', async () => {
  const lim = limiter(true);
  const at64 = 'a'.repeat(64);
  for (const ip of ['a'.repeat(65), '', '   ', at64]) {
    await handleLead(request({ ip }), prodEnv({ LEAD_RATE_LIMITER: lim }), deps(fakeFetch().fn));
  }
  assert.deepEqual(lim.keys, ['no-ip', 'no-ip', 'no-ip', at64]);
});

test('IP cu injectie (spatii, virgula, cod) nu devine cheie: no-ip', async () => {
  const lim = limiter(true);
  for (const ip of ['1.2.3.4, 5.6.7.8', '1.2.3.4 ; DROP', '<script>', '1.2.3.4\u0000']) {
    // `Headers` refuza unele valori: cererea se construieste doar daca valoarea e acceptata de platforma.
    let req;
    try {
      req = request({ ip });
    } catch (_error) {
      continue;
    }
    await handleLead(req, prodEnv({ LEAD_RATE_LIMITER: lim }), deps(fakeFetch().fn));
  }
  assert.ok(lim.keys.length >= 2);
  assert.ok(lim.keys.every((k) => k === 'no-ip'), `chei: ${lim.keys.join(' | ')}`);
});

// ---- limita se aplica oriunde exista binding ----

test('preview si local CU binding: limita se aplica (doar lipsa binding-ului e fara limita)', async () => {
  const preview = (extra) => ({ TURNSTILE_SECRET_KEY: TEST_SECRET, LEAD_NOTIFY_TO: 'a@example.org', LEAD_FROM: 'S <b@example.org>', SITE_ENV: 'preview', ...extra });
  for (const url of ['https://abc-sas360-site.cont.workers.dev/api/lead', 'http://localhost:4321/api/lead']) {
    const f = fakeFetch({ hostname: 'example.com' });
    const res = await handleLead(request({ url }), preview({ LEAD_RATE_LIMITER: limiter(false) }), deps(f.fn));
    assert.equal(res.status, 429, url);
    assert.deepEqual(f.calls, [], url);
  }
});

test('un singur apel limit() per cerere, cu exact un argument { key }', async () => {
  const seen = [];
  const lim = { limit: async (arg) => (seen.push(arg), { success: true }) };
  await handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: lim }), deps(fakeFetch().fn));
  assert.deepEqual(seen, [{ key: IP }]);
});

test('429: JSON, Retry-After 60, fara Set-Cookie, fara IP in corp', async () => {
  const res = await handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: limiter(false) }), deps(fakeFetch().fn));
  assert.equal(res.status, 429);
  assert.match(res.headers.get('Content-Type') ?? '', /application\/json/);
  assert.equal(res.headers.get('Retry-After'), String(RATE_LIMIT_PERIOD_SECONDS));
  assert.equal(res.headers.get('Set-Cookie'), null);
  assert.ok(!(await res.text()).includes(IP));
});

// ---- limit() defect: cererea continua, fara IP in log ----

test('limit() sincron care arunca, promisiune respinsa sau raspuns gol: cererea continua, IP absent din orice console.*', async () => {
  for (const behaviour of ['throw', 'reject', 'undefined']) {
    const f = fakeFetch();
    let status;
    const lines = await captureConsole(async () => {
      status = (await handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: limiter(behaviour) }), deps(f.fn))).status;
    });
    assert.equal(status, 200, behaviour);
    assert.ok(f.calls.length >= 2, behaviour);
    assert.ok(lines.every((l) => !l.includes(IP)), `${behaviour}: ${lines.join(' | ')}`);
  }
});

// ---- IP nu apare in niciun console.* (criteriul 4), pe mai multe cai ----

test('IP-ul nu apare in niciun console.*: succes, 429, binding lipsa, honeypot, Turnstile respins, Resend 500', async () => {
  const paths = {
    succes: () => handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: limiter(true) }), deps(fakeFetch().fn)),
    limitat: () => handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: limiter(false) }), deps(fakeFetch().fn)),
    'binding lipsa': () => handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: undefined }), deps(fakeFetch().fn)),
    honeypot: () => handleLead(request({ body: { ...BODY, hp_x7: 'bot' } }), prodEnv({ LEAD_RATE_LIMITER: limiter(true) }), deps(fakeFetch().fn)),
    'Resend 500': () => handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: limiter(true) }), deps(fakeFetch({ resendStatus: 500 }).fn)),
    'Turnstile respins': () =>
      handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: limiter(true) }), deps(async () => Response.json({ success: false, 'error-codes': ['invalid-input-response'] }))),
    'Turnstile retea': () =>
      handleLead(request(), prodEnv({ LEAD_RATE_LIMITER: limiter(true) }), deps(async () => { throw new Error(`retea ${IP}`); })),
  };
  for (const [label, go] of Object.entries(paths)) {
    const lines = await captureConsole(async () => {
      await go();
    });
    assert.ok(lines.every((l) => !l.includes(IP)), `${label}: ${lines.join(' | ')}`);
  }
});

// ---- check-deploy: rateLimitProblem pe copia reala a scriptului ----

/** Sandbox cu scriptul REAL, server/ si src/lib/ reale, si un wrangler.jsonc dat; ruleaza pe tinta production, din `cwd`. */
function runDeploy(wrangler, { cwd, extraRootFile } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'rate-deploy-'));
  try {
    mkdirSync(join(root, 'scripts'));
    cpSync(join(REPO, 'scripts', 'check-deploy.mjs'), join(root, 'scripts', 'check-deploy.mjs'));
    cpSync(join(REPO, 'server'), join(root, 'server'), { recursive: true });
    mkdirSync(join(root, 'src'));
    cpSync(join(REPO, 'src', 'lib'), join(root, 'src', 'lib'), { recursive: true });
    // server/notify-email.js importa etichetele formularului din src/i18n/ro.json.
    mkdirSync(join(root, 'src', 'i18n'));
    cpSync(join(REPO, 'src', 'i18n', 'ro.json'), join(root, 'src', 'i18n', 'ro.json'));
    if (wrangler !== null) writeFileSync(join(root, 'wrangler.jsonc'), wrangler);
    if (extraRootFile) writeFileSync(join(root, extraRootFile), '{}');
    const result = spawnSync(process.execPath, [join(root, 'scripts', 'check-deploy.mjs')], {
      cwd: cwd ?? tmpdir(),
      env: { PATH: process.env.PATH, DIST_DIR: join(root, 'dist-inexistent'), ...WORKERS_PRODUCTION },
      encoding: 'utf8',
    });
    return { code: result.status, out: `${result.stdout}${result.stderr}` };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const withEntry = (entry) => `{ "ratelimits": [${entry}] }`;
const OK_ENTRY = '{ "name": "LEAD_RATE_LIMITER", "namespace_id": "57302914", "simple": { "limit": 5, "period": 60 } }';
const RATE_MESSAGE = /LEAD_RATE_LIMITER|wrangler\.jsonc/;

test('check-deploy: o configuratie corecta nu pica din cauza binding-ului (ajunge la verificarile urmatoare)', () => {
  const r = runDeploy(withEntry(OK_ENTRY));
  assert.equal(r.code, 1, 'pica din alt motiv: nu exista dist/ si cheia Turnstile');
  assert.doesNotMatch(r.out, RATE_MESSAGE, r.out);
  assert.match(r.out, /PUBLIC_TURNSTILE_SITE_KEY lipseste|consimtamant|dist/i, r.out);
});

test('check-deploy: wrangler.jsonc-ul REAL din repo nu pica din cauza binding-ului, indiferent de cwd', () => {
  const r = runDeploy(WRANGLER_TEXT, { cwd: tmpdir() });
  assert.doesNotMatch(r.out, RATE_MESSAGE, r.out);
});

test('check-deploy: "//" in interiorul unui sir (URL) nu strica parserul', () => {
  const text = `// antet\n{\n  // vars\n  "vars": { "DOCS": "https://example.org/a//b" },\n  "ratelimits": [${OK_ENTRY}]\n}\n`;
  const r = runDeploy(text);
  assert.doesNotMatch(r.out, RATE_MESSAGE, r.out);
});

test('check-deploy: comentariu la final de linie, /* */, virgula finala si "//" intr-un sir => nu pica din cauza binding-ului', () => {
  const text = `{
  "vars": { "DOCS": "https://example.org/a//b, ]" }, // comentariu la final de linie
  /* bloc
     pe mai multe linii */
  "ratelimits": [
    { "name": "LEAD_RATE_LIMITER", "namespace_id": "57302914", "simple": { "limit": 5, "period": 60, }, }, // virgula finala
  ],
}
`;
  const r = runDeploy(text);
  assert.doesNotMatch(r.out, RATE_MESSAGE, r.out);
});

test('check-deploy: wrangler.json sau wrangler.toml langa wrangler.jsonc => esec', () => {
  for (const extraRootFile of ['wrangler.json', 'wrangler.toml']) {
    const r = runDeploy(withEntry(OK_ENTRY), { extraRootFile });
    assert.equal(r.code, 1, extraRootFile);
    assert.ok(r.out.includes(extraRootFile), r.out);
  }
});

test('check-deploy: ratelimits doar in "previews" (nu la nivel de Worker) => esec', () => {
  const r = runDeploy(`{ "previews": { "ratelimits": [${OK_ENTRY}] } }`);
  assert.equal(r.code, 1);
  assert.match(r.out, /LEAD_RATE_LIMITER/);
});

test('check-deploy: intrare fara "simple" sau "ratelimits" de alt tip => esec cu mesaj, fara stiva', () => {
  for (const text of [
    withEntry('{ "name": "LEAD_RATE_LIMITER", "namespace_id": "57302914" }'),
    '{ "ratelimits": {} }',
    '{ "ratelimits": "LEAD_RATE_LIMITER" }',
    '{ "ratelimits": null }',
    withEntry('null'),
    '[]',
    'null',
  ]) {
    const r = runDeploy(text);
    assert.equal(r.code, 1, text);
    assert.match(r.out, /LEAD_RATE_LIMITER|nu se poate citi/, text);
    assert.doesNotMatch(r.out, /TypeError|at file:|node:internal/, `${text}\n${r.out}`);
  }
});

test('check-deploy: limit nu e intreg pozitiv (5.5, -1, null, "5") => esec', () => {
  for (const limit of ['5.5', '-1', 'null', '"5"', 'true']) {
    const r = runDeploy(withEntry(`{ "name": "LEAD_RATE_LIMITER", "namespace_id": "1", "simple": { "limit": ${limit}, "period": 60 } }`));
    assert.equal(r.code, 1, limit);
    assert.match(r.out, /simple\.limit/, limit);
  }
});

test('check-deploy: period 60 ca sir sau absent => esec', () => {
  for (const period of ['"60"', 'null', '600']) {
    const r = runDeploy(withEntry(`{ "name": "LEAD_RATE_LIMITER", "namespace_id": "1", "simple": { "limit": 5, "period": ${period} } }`));
    assert.equal(r.code, 1, period);
  }
  assert.equal(runDeploy(withEntry('{ "name": "LEAD_RATE_LIMITER", "namespace_id": "1", "simple": { "limit": 5 } }')).code, 1);
});

test('check-deploy: wrangler.jsonc lipsa => esec cu mesaj despre fisier (nu stiva)', () => {
  const r = runDeploy(null);
  assert.equal(r.code, 1);
  assert.match(r.out, /nu exista wrangler\.jsonc/);
});
