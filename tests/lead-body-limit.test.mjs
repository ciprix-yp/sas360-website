// Limita corpului cererii: valoare FIXĂ (16 KB, ADR-0013), nu importată din server, ca schimbarea ei să pice testul.
// Un mesaj de 2000 de caractere poate ocupa ≈ 8000 de octeți; marja acoperă restul câmpurilor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleLead } from '../server/lead.js';
import { ORIGIN, prodEnv } from './lead-helpers.mjs';

const LIMIT = 16384;
const GOOD = { name: 'Ion Popescu', email: 'ion@firmata.ro', interest: 'oferta', message: 'Vreau o ofertă.', gdpr: true, turnstileToken: 'tok' };

async function call(raw) {
  const fetchFn = async (url) =>
    new URL(String(url)).hostname === 'challenges.cloudflare.com'
      ? new Response(JSON.stringify({ success: true, hostname: 'sas360.ro' }))
      : new Response('{}');
  const pending = [];
  const res = await handleLead(
    new Request(`${ORIGIN}/api/lead`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': '203.0.113.5' }, body: raw }),
    prodEnv(),
    { fetchFn, now: () => new Date('2026-12-14T10:00:00Z'), randomId: () => 'id-1', waitUntil: (p) => pending.push(p), sleep: async () => {} },
  );
  await Promise.all(pending);
  return res.status;
}

/** Corp JSON de exact `total` octeți (completat cu un câmp necunoscut, care se ignoră). */
function withBytes(total) {
  const base = JSON.stringify({ ...GOOD, pad: '' });
  return JSON.stringify({ ...GOOD, pad: 'x'.repeat(total - new TextEncoder().encode(base).length) });
}

test('corp de exact 16384 de octeți trece, 16385 primește 413 (valoare fixă)', async () => {
  assert.equal(new TextEncoder().encode(withBytes(LIMIT)).length, LIMIT);
  assert.equal(await call(withBytes(LIMIT)), 200);
  assert.equal(await call(withBytes(LIMIT + 1)), 413);
  assert.equal(await call(withBytes(2 * LIMIT)), 413);
});
