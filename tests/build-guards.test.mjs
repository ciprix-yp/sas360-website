import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  NOINDEX_BLOCK,
  applyTargetToDist,
  hasNoindexEverywhere,
  hasRobotsTag,
  siteTargetIntegration,
  withNoindex,
} from '../src/lib/build-guards.js';
import { WORKERS_PREVIEW, WORKERS_PRODUCTION } from './target-env.mjs';

const PUBLIC_HEADERS = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');

function withDist(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'build-guards-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('hasRobotsTag: orice linie X-Robots-Tag, indiferent de litere, spații, CRLF; comentariile nu contează', () => {
  for (const text of ['/*\n  X-Robots-Tag: noindex', '/*\n  x-robots-tag : none\n', '/*\r\n  X-ROBOTS-TAG: noindex\r\n', 'X-Robots-Tag: noindex']) {
    assert.ok(hasRobotsTag(text), JSON.stringify(text));
  }
  for (const text of ['', '# X-Robots-Tag: noindex\n/*\n  X-Frame-Options: DENY\n', '/*\n  X-Robots-Tagx: noindex\n', PUBLIC_HEADERS]) {
    assert.ok(!hasRobotsTag(text), JSON.stringify(text));
  }
});

test('hasNoindexEverywhere: doar bloc /* cu valoarea noindex', () => {
  assert.ok(hasNoindexEverywhere(NOINDEX_BLOCK));
  assert.ok(hasNoindexEverywhere('/*\r\n  X-Robots-Tag: NOINDEX\r\n'));
  assert.ok(hasNoindexEverywhere('/*\n  X-Robots-Tag: nofollow,noindex\n'));
  for (const text of ['', PUBLIC_HEADERS, '/admin/*\n  X-Robots-Tag: noindex\n', '/*\n  X-Robots-Tag: nofollow\n', '# /*\n#  X-Robots-Tag: noindex\n', '/*\n  X-Robots-Tag: noindexx\n', '/*\n  bad line\n']) {
    assert.ok(!hasNoindexEverywhere(text), JSON.stringify(text));
  }
});

test('withNoindex: adaugă blocul la final, o singură dată, fără să schimbe antetele existente', () => {
  const out = withNoindex(PUBLIC_HEADERS, 'preview');
  assert.ok(out.startsWith(PUBLIC_HEADERS));
  assert.ok(out.endsWith(NOINDEX_BLOCK));
  assert.ok(hasNoindexEverywhere(out));
  assert.equal(withNoindex(out, 'preview'), out, 'idempotent');
  assert.equal(withNoindex(null, 'local').endsWith(NOINDEX_BLOCK), true, 'fișier lipsă');
  assert.ok(hasNoindexEverywhere(withNoindex('/x\n  A: b', 'local')), 'fără newline final');
});

test('applyTargetToDist: production lasă _headers neatins; preview/local adaugă noindex (și creează fișierul)', () => {
  withDist((dir) => {
    writeFileSync(join(dir, '_headers'), PUBLIC_HEADERS);
    applyTargetToDist(dir, 'production');
    assert.equal(readFileSync(join(dir, '_headers'), 'utf8'), PUBLIC_HEADERS);
  });
  withDist((dir) => {
    applyTargetToDist(dir, 'production');
    assert.ok(!existsSync(join(dir, '_headers')));
  });
  for (const target of ['preview', 'local']) {
    withDist((dir) => {
      writeFileSync(join(dir, '_headers'), PUBLIC_HEADERS);
      applyTargetToDist(dir, target);
      const text = readFileSync(join(dir, '_headers'), 'utf8');
      assert.ok(text.startsWith(PUBLIC_HEADERS) && hasNoindexEverywhere(text), target);
    });
    withDist((dir) => {
      applyTargetToDist(dir, target);
      assert.ok(hasNoindexEverywhere(readFileSync(join(dir, '_headers'), 'utf8')), `${target}, fără _headers`);
    });
  }
});

test('siteTargetIntegration: hook-ul astro:build:done aplică ținta din mediul dat', () => {
  const cases = [
    [{}, true],
    [{ CI: 'true', GITHUB_ACTIONS: 'true' }, true],
    [WORKERS_PREVIEW, true],
    [WORKERS_PRODUCTION, false],
  ];
  for (const [env, noindex] of cases) {
    withDist((dir) => {
      writeFileSync(join(dir, '_headers'), PUBLIC_HEADERS);
      const integration = siteTargetIntegration(env);
      assert.equal(integration.name, 'site-target');
      integration.hooks['astro:build:done']({ dir: pathToFileURL(`${dir}/`) });
      assert.equal(hasRobotsTag(readFileSync(join(dir, '_headers'), 'utf8')), noindex, JSON.stringify(env));
    });
  }
  // Ținta nedeterminabilă oprește build-ul.
  withDist((dir) => {
    assert.throws(() => siteTargetIntegration({ CI: 'true' }).hooks['astro:build:done']({ dir: pathToFileURL(`${dir}/`) }), /CI necunoscut/);
  });
});
