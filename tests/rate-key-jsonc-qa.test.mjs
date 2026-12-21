// QA, ciclul 2: rateKey (cheia limitei de rata), parserul JSONC comun (src/lib/jsonc.js) si logul din catch-ul limitei.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { handleLead, rateKey } from '../server/lead.js';
import { parseJsonc, stripJsonComments } from '../src/lib/jsonc.js';
import { ORIGIN, prodEnv } from './lead-helpers.mjs';
import { WORKERS_PRODUCTION } from './target-env.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));

// ---- rateKey ----

test('rateKey: prefixul /64 conteaza pe toate cele 4 grupuri, nu pe al 5-lea', () => {
  const base = rateKey('2001:db8:aaaa:bbbb::1');
  assert.equal(base, 'v6:2001:db8:aaaa:bbbb::/64');
  assert.equal(rateKey('2001:db8:aaaa:bbbb:1:2:3:4'), base, 'al 5-lea grup nu schimba cheia');
  for (const other of ['2002:db8:aaaa:bbbb::1', '2001:db9:aaaa:bbbb::1', '2001:db8:aaab:bbbb::1', '2001:db8:aaaa:bbbc::1']) {
    assert.notEqual(rateKey(other), base, other);
  }
});

test('rateKey: "::" in cap, la mijloc si la coada se extinde corect (forma comprimata = forma extinsa)', () => {
  const pairs = [
    ['::2:3:4:5:6:7:8', '0:2:3:4:5:6:7:8'],
    ['1::', '1:0:0:0:0:0:0:0'],
    ['1:2::', '1:2:0:0:0:0:0:0'],
    ['1:2:3:4:5:6:7::', '1:2:3:4:5:6:7:0'],
    ['1::8', '1:0:0:0:0:0:0:8'],
    ['1:2::7:8', '1:2:0:0:0:0:7:8'],
    ['1:2:3::5:6:7:8', '1:2:3:0:5:6:7:8'],
    ['::4:5:6:7:8', '0:0:0:4:5:6:7:8'],
    ['1:2:3:4::8', '1:2:3:4:0:0:0:8'],
    ['::1', '0:0:0:0:0:0:0:1'],
    ['::', '0:0:0:0:0:0:0:0'],
    ['2001:db8::', '2001:0db8:0000:0000:0000:0000:0000:0000'],
  ];
  for (const [compressed, expanded] of pairs) {
    assert.notEqual(rateKey(expanded), 'no-ip', expanded);
    assert.equal(rateKey(compressed), rateKey(expanded), `${compressed} vs ${expanded}`);
  }
  // `::` care tine locul grupurilor 2-4 nu poate fi confundat cu zerourile puse la coada.
  assert.notEqual(rateKey('1::5:6:7:8'), rateKey('1:5:6:7:8::'));
});

test('rateKey: IPv4 cu coada incorporata in IPv6 (1:2:3:4:5:6:1.2.3.4) se parseaza; prea multe grupuri => no-ip', () => {
  assert.equal(rateKey('1:2:3:4:5:6:1.2.3.4'), 'v6:1:2:3:4::/64');
  assert.equal(rateKey('1:2:3:4:5:6:7:1.2.3.4'), 'no-ip');
  assert.equal(rateKey('::1.2.3.256'), 'no-ip');
  assert.equal(rateKey('1:2:3:4:5:6:1.2.3.4.5'), 'no-ip');
});

test('rateKey: nu arunca pe intrari ciudate', () => {
  for (const ip of ['', ':', '::::', '1:2', 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:fffff', '0:0:0:0:0:0:0:0:0', '::g', '1.2.3.4:5']) {
    assert.doesNotThrow(() => rateKey(ip), ip);
  }
  assert.equal(rateKey(':::'), 'no-ip');
  assert.equal(rateKey('00000::1'), 'no-ip');
  assert.equal(rateKey('::fffff'), 'no-ip');
});

test('rateKey: IPv4-mapped cu octet peste 255 => no-ip', () => {
  assert.equal(rateKey('::ffff:999.1.1.1'), 'no-ip');
  assert.equal(rateKey('::ffff:1.2.3.256'), 'no-ip');
});

test('rateKey: IPv4-mapped in orice forma devine IPv4 si nu cade in cosul lui ::1', () => {
  for (const form of ['::ffff:1.2.3.4', '0:0:0:0:0:ffff:1.2.3.4', '::ffff:102:304', '::ffff:0102:0304', '::FFFF:0102:0304']) {
    assert.equal(rateKey(form), '1.2.3.4', form);
  }
  assert.notEqual(rateKey('::ffff:0102:0304'), rateKey('::1'));
});

test('rateKey: mapped = grupurile 0-4 zero si al 6-lea ffff; lookalike-urile raman IPv6', () => {
  // un singur grup din 0-4 nenul, sau grupul 5 diferit de ffff => nu e mapped
  for (const ip of ['1::ffff:102:304', '0:0:0:1:0:ffff:102:304', '0:0:0:0:1:ffff:102:304', '::ffff:0:102:304', '::fffe:102:304', '::ffff:102:304:1', '::1:102:304']) {
    assert.ok(rateKey(ip).startsWith('v6:') || rateKey(ip) === 'no-ip', ip);
    assert.notEqual(rateKey(ip), '1.2.3.4', ip);
  }
  assert.equal(rateKey('::ffff:0:102:304').startsWith('v6:'), true);
  assert.equal(rateKey('0:0:0:0:1:ffff:102:304'), 'v6:0:0:0:0::/64');
});

test('rateKey: conversia hex -> octeti pe toata plaja (0.0.0.0, 255.255.255.255, 10.20.30.40, 192.168.1.1)', () => {
  assert.equal(rateKey('::ffff:0:0'), '0.0.0.0');
  assert.equal(rateKey('::ffff:ffff:ffff'), '255.255.255.255');
  assert.equal(rateKey('::ffff:a14:1e28'), '10.20.30.40');
  assert.equal(rateKey('::ffff:c0a8:101'), '192.168.1.1');
  assert.equal(rateKey('::ffff:192.168.1.1'), '192.168.1.1');
  assert.equal(rateKey('::FFFF:C0A8:0101'), '192.168.1.1');
  // forma punctata si cea hex dau aceeasi cheie (acelasi client = acelasi cos ca IPv4-ul simplu)
  assert.equal(rateKey('::ffff:203.0.113.7'), rateKey('203.0.113.7'));
  assert.equal(rateKey('::ffff:cb00:7107'), rateKey('203.0.113.7'));
});

// ---- parseJsonc ----

test('parseJsonc: CR singur, CRLF si LF inchid //; /* */ cu CR in interior; comentariu bloc intre tokenuri nu le lipeste', () => {
  assert.deepEqual(parseJsonc('{"a": 1, // c\r"b": 2}'), { a: 1, b: 2 });
  assert.deepEqual(parseJsonc('{"a": 1, // c\r\n"b": 2}'), { a: 1, b: 2 });
  assert.deepEqual(parseJsonc('{"a": 1, // c\n"b": 2}'), { a: 1, b: 2 });
  assert.deepEqual(parseJsonc('{"a": /* x\ry\r\nz */ 1}'), { a: 1 });
  assert.throws(() => parseJsonc('{"a": 1/*c*/0}'), SyntaxError);
  assert.throws(() => parseJsonc('{"a": tr/*c*/ue}'), SyntaxError);
  assert.throws(() => parseJsonc('{"a": 1.5/**/5}'), SyntaxError);
  assert.deepEqual(parseJsonc('{"a"/**/:/**/1}'), { a: 1 });
});

test('parseJsonc: comentarii la final de linie, /* */ pe mai multe linii, virgule finale (obiect, lista, imbricat, dupa comentariu)', () => {
  const text = '{\n  "a": 1, // sfarsit de linie\n  /* bloc\n     multi-linie */ "b": [1, 2, /* x */ ],\n  "c": { "d": [ { "e": 1, }, ], }, // ultima\n}\n';
  assert.deepEqual(parseJsonc(text), { a: 1, b: [1, 2], c: { d: [{ e: 1 }] } });
  assert.deepEqual(parseJsonc('[1, // c\n]'), [1]);
});

test('parseJsonc: //, /*, */ , virgule si paranteze in siruri raman neatinse; ghilimele si backslash escapate', () => {
  const value = { u: 'https://x.example/a//b', b: 'a /* nu e comentariu */ b', c: 'x, }', d: 'y, ]', e: 'ghilimea " // tot sir', f: 'backslash \\', g: '//' };
  const text = `{ "u": "https://x.example/a//b", "b": "a /* nu e comentariu */ b", "c": "x, }", "d": "y, ]", "e": "ghilimea \\" // tot sir", "f": "backslash \\\\", "g": "//", // coment\n}`;
  assert.deepEqual(parseJsonc(text), value);
  assert.equal(stripJsonComments('{ "a": "x" /* "b": 1 */ }').includes('"b"'), false);
});

test('parseJsonc: un JSON invalid real tot pica', () => {
  for (const bad of ['{a: 1}', '{"a": 1,, }', '[1 2]', '{"a": 1', '{ "a": 1 /* nesfarsit', "{'a': 1}", '{"a": 1} x', '', '{"a": 01}', '[,1]']) {
    assert.throws(() => parseJsonc(bad), SyntaxError, JSON.stringify(bad));
  }
});

// ---- check-deploy: binding doar in comentariu ----

function runDeploy(wrangler) {
  const root = mkdtempSync(join(tmpdir(), 'rate-qa2-'));
  try {
    mkdirSync(join(root, 'scripts'));
    cpSync(join(REPO, 'scripts', 'check-deploy.mjs'), join(root, 'scripts', 'check-deploy.mjs'));
    cpSync(join(REPO, 'server'), join(root, 'server'), { recursive: true });
    mkdirSync(join(root, 'src'));
    cpSync(join(REPO, 'src', 'lib'), join(root, 'src', 'lib'), { recursive: true });
    // server/notify-email.js importa etichetele formularului din src/i18n/ro.json.
    mkdirSync(join(root, 'src', 'i18n'));
    cpSync(join(REPO, 'src', 'i18n', 'ro.json'), join(root, 'src', 'i18n', 'ro.json'));
    writeFileSync(join(root, 'wrangler.jsonc'), wrangler);
    const r = spawnSync(process.execPath, [join(root, 'scripts', 'check-deploy.mjs')], {
      cwd: tmpdir(),
      env: { PATH: process.env.PATH, DIST_DIR: join(root, 'dist-inexistent'), ...WORKERS_PRODUCTION },
      encoding: 'utf8',
    });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const ENTRY = '{ "name": "LEAD_RATE_LIMITER", "namespace_id": "57302914", "simple": { "limit": 5, "period": 60 } }';

test('check-deploy: binding pus doar intr-un comentariu (//, /* */) sau intr-un sir nu trece', () => {
  for (const text of [
    `{\n  // "ratelimits": [${ENTRY}]\n}`,
    `{ /* "ratelimits": [${ENTRY}] */ "name": "x" }`,
    `{ "name": "x", // "ratelimits": [${ENTRY}]\n}`,
    `{ "vars": { "NOTE": "\\"ratelimits\\": [LEAD_RATE_LIMITER]" } }`,
  ]) {
    const r = runDeploy(text);
    assert.equal(r.code, 1, text);
    assert.match(r.out, /nu declara binding-ul LEAD_RATE_LIMITER/, text);
  }
});

test('check-deploy: JSONC cu eroare reala pica cu mesajul de fisier ilizibil', () => {
  const r = runDeploy('{ "ratelimits": [ }');
  assert.equal(r.code, 1);
  assert.match(r.out, /nu se poate citi/);
});

// ---- logul din catch ----

const BODY = { name: 'Ion Popescu', email: 'ion@firmata.ro', interest: 'oferta', message: 'Vreau un releveu 3D pentru o clădire din Satu Mare.', gdpr: true, turnstileToken: 'tok', hp_x7: '' };
const SECRET_IP = '203.0.113.99';

async function logsFor(thrown) {
  const logs = [];
  const original = { log: console.log, info: console.info, warn: console.warn, error: console.error };
  for (const m of Object.keys(original)) console[m] = (...args) => logs.push(args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' '));
  let status;
  try {
    const req = new Request(`${ORIGIN}/api/lead`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': SECRET_IP },
      body: JSON.stringify(BODY),
    });
    const fetchFn = async (url) => (new URL(String(url)).hostname === 'challenges.cloudflare.com' ? Response.json({ success: true, hostname: 'sas360.ro' }) : Response.json({ id: 'x' }));
    const limit = () => {
      throw thrown;
    };
    status = (await handleLead(req, prodEnv({ LEAD_RATE_LIMITER: { limit } }), { fetchFn, waitUntil: () => {}, sleep: async () => {} })).status;
  } finally {
    Object.assign(console, original);
  }
  return { logs, status };
}

test('catch limit(): log fara mesaj, fara obiect, fara IP; numele curatat si taiat la 40; valori ne-Error nu strica nimic', async () => {
  const withName = (name, message) => Object.assign(new Error(message), { name });
  const cases = {
    'mesaj cu IP': new Error(`cheia ${SECRET_IP} a esuat`),
    'nume cu newline si spatii': withName('Eroare\nFALS: ok  lead', `msg ${SECRET_IP}`),
    'nume lung': withName('E'.repeat(200), 'x'),
    sir: `text ${SECRET_IP}`,
    nul: null,
    numar: 42,
    obiect: { name: { toString: () => SECRET_IP }, message: SECRET_IP },
    'nume non-sir': { name: 12345, message: SECRET_IP },
  };
  for (const [label, thrown] of Object.entries(cases)) {
    const { logs, status } = await logsFor(thrown);
    assert.equal(status, 200, label);
    const joined = logs.join('\n');
    assert.ok(!joined.includes(SECRET_IP), `${label}: ${joined}`);
    assert.ok(!joined.includes('a esuat'), `${label}: mesajul erorii in log`);
    assert.ok(logs.every((l) => !l.includes('\n')), `${label}: o singura linie`);
    const ours = logs.filter((l) => l.startsWith('lead: limita de rata'));
    assert.equal(ours.length, 1, label);
    const kind = /\(([^)]*)\)/.exec(ours[0])?.[1] ?? '';
    assert.ok(kind.length <= 40, `${label}: nume de ${kind.length} caractere`);
    assert.match(kind, /^[\w.-]*$/, label);
  }
  const { logs } = await logsFor(new Error('x'));
  assert.ok(logs.some((l) => l.includes('(Error)')));
});
