import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WORKERS_PREVIEW, WORKERS_PRODUCTION } from './target-env.mjs';

const SCRIPT = fileURLToPath(new URL('../scripts/guard-build.mjs', import.meta.url));
const TEST_KEY = '1x00000000000000000000AA';
const REAL_KEY = '0x4AAAAAAAfake-site-key-for-tests';

// Mediul copilului e construit de la zero (doar PATH), deci nicio variabilă CI din procesul de test nu se moștenește.
const run = (env) => {
  const r = spawnSync(process.execPath, [SCRIPT], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};

// Matrice pe ținta din resolveTarget: mediul, ținta așteptată.
const PRODUCTION_ENVS = [
  ['Workers Builds, main', WORKERS_PRODUCTION],
  ['Pages, main', { CF_PAGES: '1', CF_PAGES_BRANCH: 'main' }],
  ['local cu SITE_TARGET=production', { SITE_TARGET: 'production' }],
  ['Workers Builds, alt branch, SITE_TARGET=production', { ...WORKERS_PREVIEW, SITE_TARGET: 'production' }],
];
const NON_PRODUCTION_ENVS = [
  ['local', {}],
  ['GitHub Actions', { CI: 'true', GITHUB_ACTIONS: 'true' }],
  ['Workers Builds, alt branch', WORKERS_PREVIEW],
  ['Pages, alt branch', { CF_PAGES: '1', CF_PAGES_BRANCH: 'fix/site-formular-gdpr' }],
  ['local cu SITE_TARGET=preview', { SITE_TARGET: 'preview' }],
];
const INVALID_ENVS = [
  ['CI necunoscut', { CI: 'true' }, /CI necunoscut/],
  ['Workers Builds fără branch', { CI: 'true', WORKERS_CI: '1' }, /WORKERS_CI_BRANCH/],
  ['Workers Builds cu branch gol', { CI: 'true', WORKERS_CI: '1', WORKERS_CI_BRANCH: '' }, /WORKERS_CI_BRANCH/],
  ['Pages fără branch', { CF_PAGES: '1' }, /CF_PAGES_BRANCH/],
  ['CF_PAGES=0', { CF_PAGES: '0', CF_PAGES_BRANCH: 'main' }, /CF_PAGES/],
  ['două platforme', { ...WORKERS_PRODUCTION, GITHUB_ACTIONS: 'true' }, /mai multe platforme/],
  ['SITE_TARGET mai permisiv pe main', { ...WORKERS_PRODUCTION, SITE_TARGET: 'preview' }, /mai strictă/],
  ['SITE_TARGET necunoscut', { SITE_TARGET: 'weird' }, /SITE_TARGET/],
];

for (const [label, env] of PRODUCTION_ENVS) {
  test(`producție (${label}): fără cheie sau cu cheia de test => eșec; cu cheie reală => ok`, () => {
    for (const key of [undefined, '', '  ', TEST_KEY]) {
      const r = run({ ...env, ...(key === undefined ? {} : { PUBLIC_TURNSTILE_SITE_KEY: key }) });
      assert.equal(r.code, 1, JSON.stringify(key));
      assert.match(r.out, /PUBLIC_TURNSTILE_SITE_KEY/);
      assert.match(r.out, /Build oprit/);
      assert.ok(!r.out.includes(TEST_KEY), 'nu afișează cheia');
    }
    assert.equal(run({ ...env, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY }).code, 0);
  });
}

for (const [label, env] of NON_PRODUCTION_ENVS) {
  test(`non-producție (${label}): nu cere cheie`, () => {
    assert.equal(run(env).code, 0, 'fără cheie');
    assert.equal(run({ ...env, PUBLIC_TURNSTILE_SITE_KEY: TEST_KEY }).code, 0, 'cu cheia de test');
  });
}

for (const [label, env, message] of INVALID_ENVS) {
  test(`țintă nedeterminabilă (${label}): eșec cu mesaj clar, chiar cu cheie reală`, () => {
    const r = run({ ...env, PUBLIC_TURNSTILE_SITE_KEY: REAL_KEY });
    assert.equal(r.code, 1);
    assert.match(r.out, message);
    assert.match(r.out, /^guard-build: site-target:/m);
    assert.ok(!r.out.includes(REAL_KEY) && !r.out.includes('weird'), 'nu afișează valori');
  });
}
