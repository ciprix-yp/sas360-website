// Invariantele din wrangler.jsonc (configurația Worker-ului): ce NU are voie să se schimbe pe tăcute.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseJsonc, stripJsonComments } from './jsonc-helpers.mjs';
import { handleLead, WORKER_NAME } from '../server/lead.js';
import { prodEnv, MAIL_FROM, NOTIFY_TO } from './lead-helpers.mjs';

const config = parseJsonc(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
const TEST_SECRET_SHAPE = /^[123]x0+AA$/;

test('stripJsonComments: scoate comentariile, pastreaza // din siruri si ghilimelele scapate', () => {
  const text = '{\n  // comentariu\n  "a": "https://x.example/p", /* bloc */ "b": "ghilimea \\" // nu e comentariu"\n}';
  assert.deepEqual(JSON.parse(stripJsonComments(text)), { a: 'https://x.example/p', b: 'ghilimea " // nu e comentariu' });
});

test('wrangler.jsonc: numele Worker-ului, domeniile si previews', () => {
  assert.equal(config.name, 'sas360-site');
  assert.equal(config.name, WORKER_NAME);
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, true);
  assert.equal(config.main, 'worker/index.js');
  assert.equal(config.routes, undefined, 'fara rute in config: domeniile se ataseaza din dashboard');
  assert.equal(config.account_id, undefined);
  assert.ok(config.assets.run_worker_first.includes('/api/*'));
  assert.equal(config.assets.binding, 'ASSETS');
});

test('wrangler.jsonc: vars de productie fara WORKERS_SUBDOMAIN si fara secrete', () => {
  for (const name of ['WORKERS_SUBDOMAIN', 'TURNSTILE_SECRET_KEY', 'RESEND_API_KEY']) {
    assert.ok(!(name in config.vars), `${name} nu are voie in vars`);
  }
  assert.ok(config.vars.LEAD_FROM && config.vars.LEAD_NOTIFY_TO);
});

test('wrangler.jsonc: previews cu secretul de test Turnstile, nu cu unul real', () => {
  assert.ok(config.previews, 'blocul previews exista');
  assert.match(config.previews.vars.TURNSTILE_SECRET_KEY, TEST_SECRET_SHAPE);
  assert.ok(!('RESEND_API_KEY' in config.previews.vars));
  assert.equal(typeof config.previews.vars.WORKERS_SUBDOMAIN, 'string');
});

test('wrangler.jsonc: invocation logs oprite in ambele blocuri observability (IP si antete nu se retin)', () => {
  for (const [label, block] of [['productie', config.observability], ['previews', config.previews.observability]]) {
    assert.equal(block.enabled, true, label);
    assert.equal(block.logs.invocation_logs, false, label);
  }
});

test('env de productie (fara WORKERS_SUBDOMAIN): POST pe un host workers.dev de forma preview => 403 origin, fara apel extern', async () => {
  const host = `https://a1b2c3d4-${WORKER_NAME}.exemplu.workers.dev`;
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(String(url));
    throw new Error('fara retea');
  };
  const env = prodEnv({ LEAD_FROM: MAIL_FROM, LEAD_NOTIFY_TO: NOTIFY_TO });
  assert.ok(!('WORKERS_SUBDOMAIN' in env));
  const res = await handleLead(
    new Request(`${host}/api/lead`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: host }, body: '{}' }),
    env,
    { fetchFn },
  );
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { ok: false, error: 'origin' });
  assert.equal(calls.length, 0);
});
