import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  DIST_SCANNED,
  NOINDEX_BLOCK,
  applyTargetToDist,
  consentProblems,
  findPlaceholders,
  hasNoindexEverywhere,
  hasRobotsTag,
  isIsoDate,
  scanPlaceholders,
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
  // SITE_TARGET=production pe un build de preview înăsprește gărzile, dar noindex urmează ținta detectată.
  withDist((dir) => {
    writeFileSync(join(dir, '_headers'), PUBLIC_HEADERS);
    const env = { ...WORKERS_PREVIEW, WORKERS_CI_BRANCH: 'feat/x', SITE_TARGET: 'production' };
    siteTargetIntegration(env).hooks['astro:build:done']({ dir: pathToFileURL(`${dir}/`) });
    assert.ok(hasNoindexEverywhere(readFileSync(join(dir, '_headers'), 'utf8')), 'noindex rămâne pe preview cu SITE_TARGET=production');
  });
  // ...iar marcajele din dist/ opresc build-ul (gardă înăsprită) fără să scrie _headers.
  withDist((dir) => {
    writeFileSync(join(dir, 'index.html'), '<p>{{FIRMA_CUI}}</p>');
    const env = { ...WORKERS_PREVIEW, SITE_TARGET: 'production' };
    assert.throws(() => siteTargetIntegration(env).hooks['astro:build:done']({ dir: pathToFileURL(`${dir}/`) }), /build de producție oprit/);
  });
  // Ținta nedeterminabilă oprește build-ul.
  withDist((dir) => {
    assert.throws(() => siteTargetIntegration({ CI: 'true' }).hooks['astro:build:done']({ dir: pathToFileURL(`${dir}/`) }), /CI necunoscut/);
  });
});

// Marcaje {{…}} (CLAUDE.md §11).
test('findPlaceholders: marcajele distincte, în ordine; acoladele din JSDoc sau CSS nu sunt marcaje', () => {
  assert.deepEqual(findPlaceholders('a {{FIRMA_CUI}} b {{AN}} c {{FIRMA_CUI}}'), ['{{FIRMA_CUI}}', '{{AN}}']);
  for (const text of ['', '{{ ok: true }}', '{{firma}}', '{{A-B}}', '{ {A} }', 'a{b{c}}']) assert.deepEqual(findPlaceholders(text), [], text);
});

test('scanPlaceholders: recursiv, doar fișierele potrivite, numește fișierul; director lipsă => []', () => {
  withDist((dir) => {
    mkdirSync(join(dir, 'legal', 'x'), { recursive: true });
    writeFileSync(join(dir, 'index.html'), '<p>{{FIRMA_CUI}} {{FIRMA_CUI}} {{AN}}</p>');
    writeFileSync(join(dir, 'legal', 'x', 'p.js'), 'const a = "{{DATA_PUBLICARII}}";');
    writeFileSync(join(dir, 'curat.html'), '<p>{{ ok }}</p>');
    writeFileSync(join(dir, 'font.woff2'), '{{FIRMA_CUI}}');
    const found = scanPlaceholders(dir, DIST_SCANNED).sort();
    assert.deepEqual(found, [
      `${join(dir, 'index.html')}: {{FIRMA_CUI}} {{AN}}`,
      `${join(dir, 'legal', 'x', 'p.js')}: {{DATA_PUBLICARII}}`,
    ]);
    assert.deepEqual(scanPlaceholders(join(dir, 'lipsa'), DIST_SCANNED), []);
  });
});

test('DIST_SCANNED: fișierele text din dist/, inclusiv _headers și _redirects; nu fonturi sau imagini raster', () => {
  for (const name of ['a.html', 'a.js', 'a.mjs', 'a.css', 'sitemap-0.xml', 'robots.txt', 'llms.txt', 'a.json', 'site.webmanifest', 'logo.svg', '_headers', '_redirects']) {
    assert.ok(DIST_SCANNED.test(name), name);
  }
  for (const name of ['a.woff2', 'a.png', 'a.webp', 'a.avif', 'x_headers', '_headers.bak']) assert.ok(!DIST_SCANNED.test(name), name);
});

test('applyTargetToDist: production cu marcaje în dist/ aruncă și numește fișierul; preview le lasă', () => {
  withDist((dir) => {
    writeFileSync(join(dir, 'index.html'), '<p>{{FIRMA_CUI}}</p>');
    assert.throws(() => applyTargetToDist(dir, 'production'), /build de producție oprit[\s\S]*index\.html: \{\{FIRMA_CUI\}\}/);
    assert.ok(!existsSync(join(dir, '_headers')));
    applyTargetToDist(dir, 'preview');
    assert.ok(hasNoindexEverywhere(readFileSync(join(dir, '_headers'), 'utf8')));
  });
  withDist((dir) => {
    writeFileSync(join(dir, 'robots.txt'), 'Sitemap: {{SITE}}\n');
    assert.throws(() => applyTargetToDist(dir, 'production'), /robots\.txt: \{\{SITE\}\}/);
  });
});

test('isIsoDate: doar date calendaristice reale YYYY-MM-DD', () => {
  for (const value of ['2026-01-15', '2024-02-29', '2026-12-31']) assert.ok(isIsoDate(value), value);
  for (const value of ['', '{{DATA_PUBLICARII}}', '2026-1-15', '15.01.2026', '2026-02-30', '2025-02-29', '2026-13-01', '2026-00-10', ' 2026-01-15', '2026-01-15T00:00']) {
    assert.ok(!isIsoDate(value), value);
  }
});

test('consentProblems: marcaj, dată invalidă, nepotrivire; fără valori în mesaje', () => {
  assert.deepEqual(consentProblems({ consentVersion: 'confidentialitate-2026-01-15', dataPublicarii: '2026-01-15' }), []);
  const now = consentProblems({ consentVersion: 'confidentialitate-{{DATA_PUBLICARII}}', dataPublicarii: '{{DATA_PUBLICARII}}' });
  assert.equal(now.length, 2);
  assert.match(now[0], /CONSENT_VERSION .* marcaj/);
  assert.match(now[1], /YYYY-MM-DD/);
  const mismatch = consentProblems({ consentVersion: 'confidentialitate-2025-12-01', dataPublicarii: '2026-01-15' });
  assert.equal(mismatch.length, 1);
  assert.match(mismatch[0], /nu e 'confidentialitate-' \+ DATA_PUBLICARII/);
  assert.ok(!mismatch[0].includes('2025-12-01') && !mismatch[0].includes('2026-01-15'));
  assert.equal(consentProblems({ consentVersion: 'confidentialitate-{{DATA_PUBLICARII}}', dataPublicarii: '2026-01-15' }).length, 2);
});
