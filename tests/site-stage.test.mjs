import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTarget, TARGETS, PRODUCTION_BRANCH, TEST_SITE_KEY, turnstileSiteKey } from '../src/lib/site-stage.js';

test('turnstileSiteKey: preview si local => mereu cheia de test, oricare ar fi variabila; productie => variabila', () => {
  assert.equal(TEST_SITE_KEY, '1x00000000000000000000AA');
  const reale = [undefined, '', '   ', '0x4AAAAAAAfake-site-key-for-tests', TEST_SITE_KEY];
  for (const value of reale) {
    const env = value === undefined ? {} : { PUBLIC_TURNSTILE_SITE_KEY: value };
    assert.equal(turnstileSiteKey('preview', env), TEST_SITE_KEY, `preview ${JSON.stringify(value)}`);
    assert.equal(turnstileSiteKey('local', env), TEST_SITE_KEY, `local ${JSON.stringify(value)}`);
  }
  assert.equal(turnstileSiteKey('preview', null), TEST_SITE_KEY);
  // productie: exact comportamentul de dinainte (valoarea fara spatii; garda de build o cere reala si refuza cheia de test)
  assert.equal(turnstileSiteKey('production', { PUBLIC_TURNSTILE_SITE_KEY: ' 0x4AAAAAAAfake-site-key-for-tests ' }), '0x4AAAAAAAfake-site-key-for-tests');
  assert.equal(turnstileSiteKey('production', { PUBLIC_TURNSTILE_SITE_KEY: '   ' }), '');
  assert.equal(turnstileSiteKey('production', {}), '');
  assert.equal(turnstileSiteKey('production', null), '');
});

test('constante: țintele în ordinea strictății și branch-ul de producție', () => {
  assert.deepEqual([...TARGETS], ['local', 'preview', 'production']);
  assert.equal(PRODUCTION_BRANCH, 'main');
});

// Matricea platformă x branch, cu rezultatul așteptat scris independent de implementare.
const BRANCHES = ['main', 'feat/x', 'Main', 'main ', 'cms-sandbox', undefined, '', '  '];
const PLATFORMS = {
  'Workers Builds': (branch) => ({ CI: 'true', WORKERS_CI: '1', ...(branch === undefined ? {} : { WORKERS_CI_BRANCH: branch }) }),
  'Cloudflare Pages': (branch) => ({ CI: 'true', CF_PAGES: '1', ...(branch === undefined ? {} : { CF_PAGES_BRANCH: branch }) }),
};

for (const [platform, envFor] of Object.entries(PLATFORMS)) {
  for (const branch of BRANCHES) {
    test(`resolveTarget: ${platform}, branch ${JSON.stringify(branch)}`, () => {
      const env = envFor(branch);
      if (branch === undefined || branch.trim() === '') {
        assert.throws(() => resolveTarget(env), /lipsește sau e gol/);
      } else {
        assert.equal(resolveTarget(env), branch === 'main' ? 'production' : 'preview');
      }
    });
  }
}

test('resolveTarget: Workers Builds fără variabila CI (ex. suprascrisă) rămâne Workers Builds', () => {
  assert.equal(resolveTarget({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' }), 'production');
  assert.equal(resolveTarget({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'x' }), 'preview');
});

test('resolveTarget: GitHub Actions => preview, oricare ar fi branch-ul', () => {
  assert.equal(resolveTarget({ CI: 'true', GITHUB_ACTIONS: 'true' }), 'preview');
  assert.equal(resolveTarget({ CI: 'true', GITHUB_ACTIONS: 'true', GITHUB_REF_NAME: 'main' }), 'preview');
});

test('resolveTarget: nicio variabilă de CI => local', () => {
  assert.equal(resolveTarget(undefined), 'local');
  assert.equal(resolveTarget(null), 'local');
  assert.equal(resolveTarget({}), 'local');
  assert.equal(resolveTarget({ CI: '', WORKERS_CI: '', CF_PAGES: '', GITHUB_ACTIONS: '' }), 'local');
  // Branch-urile fără marcajul platformei nu contează.
  assert.equal(resolveTarget({ WORKERS_CI_BRANCH: 'main', CF_PAGES_BRANCH: 'main' }), 'local');
});

test('resolveTarget: CI necunoscut aruncă (fail-closed)', () => {
  for (const ci of ['true', '1', 'yes']) {
    assert.throws(() => resolveTarget({ CI: ci }), /CI necunoscut/, ci);
  }
});

test('resolveTarget: marcaj de platformă cu valoare neașteptată aruncă, fără a afișa valoarea', () => {
  for (const env of [
    { WORKERS_CI: 'true', WORKERS_CI_BRANCH: 'main' },
    { WORKERS_CI: '0', WORKERS_CI_BRANCH: 'main' },
    { CF_PAGES: '0', CF_PAGES_BRANCH: 'main' },
    { GITHUB_ACTIONS: 'yes-secret-ish' },
  ]) {
    assert.throws(
      () => resolveTarget(env),
      (error) => /valoare neașteptată/.test(error.message) && !error.message.includes('secret-ish'),
      JSON.stringify(env),
    );
  }
});

test('resolveTarget: două platforme deodată aruncă', () => {
  assert.throws(() => resolveTarget({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main', CF_PAGES: '1', CF_PAGES_BRANCH: 'main' }), /mai multe platforme/);
  assert.throws(() => resolveTarget({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main', GITHUB_ACTIONS: 'true' }), /mai multe platforme/);
});

// SITE_TARGET x ținta detectată: are voie doar să urce în strictețe.
const DETECTED = {
  local: {},
  preview: { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'feat/x' },
  production: { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' },
};
const RANK = { local: 0, preview: 1, production: 2 };

for (const [detected, base] of Object.entries(DETECTED)) {
  for (const override of ['local', 'preview', 'production']) {
    test(`resolveTarget: SITE_TARGET=${override} pe ținta detectată ${detected}`, () => {
      const env = { ...base, SITE_TARGET: override };
      if (RANK[override] < RANK[detected]) {
        assert.throws(() => resolveTarget(env), /mai strictă/);
      } else {
        assert.equal(resolveTarget(env), override);
      }
    });
  }
}

test('resolveTarget: SITE_TARGET gol e ignorat; valoare necunoscută aruncă fără a o afișa', () => {
  assert.equal(resolveTarget({ SITE_TARGET: '' }), 'local');
  for (const bad of ['Production', 'staging', ' production', 'secret-looking-value']) {
    assert.throws(
      () => resolveTarget({ SITE_TARGET: bad }),
      (error) => /SITE_TARGET/.test(error.message) && !error.message.includes('secret-looking-value') && TARGETS.every((t) => error.message.includes(t)),
      JSON.stringify(bad),
    );
  }
});

test('resolveTarget: PUBLIC_SITE_STAGE (vechea suprascriere) nu mai schimbă ținta', () => {
  assert.equal(resolveTarget({ PUBLIC_SITE_STAGE: 'production' }), 'local');
  assert.equal(resolveTarget({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main', PUBLIC_SITE_STAGE: 'preview' }), 'production');
});
