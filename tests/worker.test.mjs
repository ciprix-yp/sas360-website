// Intrarea Worker-ului (worker/index.js): rutarea /api/lead, 405 pe alte metode, 404 JSON pe restul /api/*, ASSETS pe rest.
// `env` si `ctx` sunt false; fara retea (cererile la /api/lead sunt respinse inainte de orice apel extern, sau au fetch injectat).
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { prodEnv, TEST_SECRET } from './lead-helpers.mjs';

const BASE = 'https://sas360.ro';
const ASSET_RESPONSE = new Response('<h1>asset</h1>', { status: 200 });

function makeEnv(extra = {}) {
  const assetCalls = [];
  const env = {
    ...prodEnv(),
    ASSETS: {
      fetch: async (request) => {
        assetCalls.push(request);
        return ASSET_RESPONSE;
      },
    },
    ...extra,
  };
  return { env, assetCalls };
}

function makeCtx() {
  const waited = [];
  const ctx = {
    // `this` trebuie pastrat: Worker-ul leaga metoda la ctx (waitUntil.bind(ctx)).
    waitUntil(promise) {
      assert.equal(this, ctx, 'waitUntil apelat cu ctx ca this');
      waited.push(promise);
    },
  };
  return { ctx, waited };
}

const request = (path, init = {}) => new Request(`${BASE}${path}`, init);

test('/api/lead cu GET, PUT, OPTIONS, HEAD, DELETE => 405 JSON cu Allow: POST, fara ASSETS', async () => {
  for (const method of ['GET', 'PUT', 'OPTIONS', 'HEAD', 'DELETE', 'PATCH']) {
    const { env, assetCalls } = makeEnv();
    const { ctx } = makeCtx();
    const res = await worker.fetch(request('/api/lead', { method }), env, ctx);
    assert.equal(res.status, 405, method);
    assert.equal(res.headers.get('Allow'), 'POST', method);
    assert.equal(res.headers.get('Content-Type'), 'application/json; charset=utf-8', method);
    assert.equal(res.headers.get('Cache-Control'), 'no-store', method);
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff', method);
    assert.match(res.headers.get('Strict-Transport-Security'), /max-age=31536000/, method);
    assert.equal(res.headers.get('Content-Security-Policy'), "default-src 'none'; frame-ancestors 'none'", method);
    if (method !== 'HEAD') assert.deepEqual(await res.json(), { ok: false, error: 'method' }, method);
    assert.equal(assetCalls.length, 0, method);
  }
});

test('/api/altceva, /api/lead/, /api/ si /api => 404 JSON, fara ASSETS', async () => {
  for (const path of ['/api/altceva', '/api/lead/', '/api/lead/x', '/api/', '/api', '/api/Lead']) {
    for (const method of ['GET', 'POST']) {
      const { env, assetCalls } = makeEnv();
      const { ctx } = makeCtx();
      const res = await worker.fetch(request(path, { method }), env, ctx);
      assert.equal(res.status, 404, `${method} ${path}`);
      assert.deepEqual(await res.json(), { ok: false, error: 'not_found' }, `${method} ${path}`);
      assert.equal(res.headers.get('Content-Type'), 'application/json; charset=utf-8');
      assert.equal(assetCalls.length, 0, `${method} ${path}`);
    }
  }
});

test('restul cailor merge la ASSETS, cu aceeasi cerere si raspunsul lui', async () => {
  for (const path of ['/', '/contact/', '/nu-exista/', '/_astro/x.js', '/apiary/', '/robots.txt']) {
    const { env, assetCalls } = makeEnv();
    const { ctx } = makeCtx();
    const req = request(path);
    const res = await worker.fetch(req, env, ctx);
    assert.equal(res, ASSET_RESPONSE, path);
    assert.deepEqual(assetCalls, [req], path);
  }
});

test('POST /api/lead merge la handleLead: waitUntil primit si apelat cu confirmarea catre vizitator', async () => {
  const { env } = makeEnv({ TURNSTILE_SECRET_KEY: 'secret-real-de-productie' });
  const { ctx, waited } = makeCtx();
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push(new URL(String(url)).hostname);
    if (calls.at(-1) === 'challenges.cloudflare.com') return new Response(JSON.stringify({ success: true, hostname: 'sas360.ro' }), { status: 200 });
    return new Response('{}', { status: 200 });
  };
  const { error, warn, log } = console;
  console.error = console.warn = console.log = () => {};
  try {
    const res = await worker.fetch(
      request('/api/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: BASE, 'CF-Connecting-IP': '203.0.113.7' },
        body: JSON.stringify({ name: 'Ion Popescu', email: 'ion@firmata.ro', interest: 'oferta', message: 'Mesaj', gdpr: true, turnstileToken: 'tok' }),
      }),
      env,
      ctx,
    );
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(waited.length, 1, 'confirmarea catre vizitator intra in waitUntil');
    await Promise.all(waited);
  } finally {
    globalThis.fetch = realFetch;
    Object.assign(console, { error, warn, log });
  }
  // notificarea (asteptata) + confirmarea (din waitUntil) pleaca amandoua prin Resend
  assert.deepEqual(calls.filter((host) => host === 'api.resend.com').length, 2);
});

test('POST /api/lead fara Origin => 403 origin (handleLead primeste env-ul complet)', async () => {
  const { env } = makeEnv();
  const { ctx, waited } = makeCtx();
  const res = await worker.fetch(request('/api/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }), env, ctx);
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { ok: false, error: 'origin' });
  assert.equal(waited.length, 0);
});

test('host de preview al Worker-ului: SITE_ENV din env ajunge la handleLead', async () => {
  const origin = 'https://x-sas360-site.acme.workers.dev';
  const send = (siteEnv) => {
    const { env } = makeEnv({ TURNSTILE_SECRET_KEY: TEST_SECRET, ...(siteEnv === undefined ? {} : { SITE_ENV: siteEnv }) });
    const { ctx } = makeCtx();
    const req = new Request(`${origin}/api/lead`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: '{}' });
    return worker.fetch(req, env, ctx);
  };
  // fara flag => 403 origin; cu flag trece de poarta de host (corpul gol e apoi respins la validare)
  assert.equal((await send(undefined)).status, 403);
  assert.equal((await send('')).status, 403);
  assert.notEqual((await send('preview')).status, 403);
});
