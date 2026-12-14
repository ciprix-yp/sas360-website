import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const SCRIPT = fileURLToPath(new URL('../scripts/check-content.mjs', import.meta.url));
const run = (dir) => spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });

function withContent(files, fn) {
  const root = mkdtempSync(join(tmpdir(), 'check-content-'));
  try {
    for (const [path, slug] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      // o valoare care începe cu `---` e frontmatter brut; altfel e doar slug-ul
      writeFileSync(join(root, path), slug.startsWith('---') ? slug : `---\nslug: "${slug}"\ntitle: x\n---\n`);
    }
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('check-content: conținut valid trece, inclusiv conținutul real din repo; director lipsă = nimic de verificat', () => {
  withContent({ 'pages/about.ro.md': 'despre' }, (root) => {
    assert.equal(run(root).status, 0);
  });
  const real = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
  assert.equal(real.status, 0, real.stderr);
  assert.equal(run(join(tmpdir(), 'check-content-inexistent-dir')).status, 0);
});

test('check-content: o cheie doar în EN (fără RO, singura limbă cerută azi) oprește build-ul (cod 1, fișierul lipsă numit)', () => {
  withContent({ 'pages/about.en.md': 'about' }, (root) => {
    const r = run(root);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /pages\/about\.ro\.md/);
    assert.match(r.stderr, /lipsește/);
  });
});

test('check-content: slug duplicat și slug lipsă sunt erori', () => {
  withContent(
    { 'pages/about.ro.md': 'la-fel', 'pages/contact.ro.md': 'la-fel' },
    (root) => assert.match(run(root).stderr, /duplicat/),
  );
  withContent({ 'pages/about.ro.md': '' }, (root) => {
    const r = run(root);
    assert.equal(r.status, 1);
  });
});

test('check-content: slug-ul care contrazice harta de rute pică build-ul', () => {
  withContent({ 'pages/privacy.ro.md': 'altceva' }, (root) => {
    const r = run(root);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /pages\/privacy\.ro\.md/);
    assert.match(r.stderr, /confidentialitate/);
  });
  withContent({ 'pages/privacy.ro.md': 'confidentialitate' }, (root) => {
    assert.equal(run(root).status, 0);
  });
});
