import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseLegalText } from '../src/lib/legal-text.js';

test('legal-text: text, câmp al firmei și link în același șir', () => {
  assert.deepEqual(parseLegalText('a {FIRMA_CUI} b [x](https://example.com/p) c [m](mailto:a@b.ro)'), [
    { type: 'text', text: 'a ' },
    { type: 'firm', name: 'FIRMA_CUI' },
    { type: 'text', text: ' b ' },
    { type: 'link', text: 'x', href: 'https://example.com/p', external: true },
    { type: 'text', text: ' c ' },
    { type: 'link', text: 'm', href: 'mailto:a@b.ro', external: false },
  ]);
});

test('legal-text: câmp necunoscut, href periculos sau neverificat aruncă eroare; `<` rămâne text', () => {
  assert.throws(() => parseLegalText('{NU_EXISTA}'), /câmp necunoscut/);
  for (const href of ['javascript:alert(1)', 'http://example.com', '/relativ', 'data:text/html,x']) {
    assert.throws(() => parseLegalText(`[x](${href})`), /href nepermis/, href);
  }
  assert.deepEqual(parseLegalText('<script>x</script>'), [{ type: 'text', text: '<script>x</script>' }]);
});

test('legal-text: marcaj greșit aruncă eroare în loc să rămână literal', () => {
  const bad = [
    '[x](https://a.ro/(b))', // paranteză în href: link trunchiat + `)` rătăcit
    '[x]( https://a.ro/)', // spațiu în href
    '[x]()', // href gol
    'a {firma_cui} b', // câmp cu litere mici
    'a { b', 'a } b', 'a [ b', 'a ] b',
    '[x](https://a.ro/ y)',
  ];
  for (const source of bad) assert.throws(() => parseLegalText(source), /legal-text:/, source);
  // ancora `^` din ALLOWED_HREF: schema permisă nu poate fi doar în interiorul href-ului
  for (const href of ['javascript:x//mailto:a', 'javascript:x//https://a.ro', 'xhttps://a.ro', 'jtel:1']) {
    assert.throws(() => parseLegalText(`[x](${href})`), /href nepermis/, href);
  }
  assert.doesNotThrow(() => parseLegalText('[x](https://a.ro/b?c=1#d) [m](mailto:a@b.ro) [t](tel:+40123)'));
});

test('mutații: fără verificările noi / fără ancora ^, testele detectează', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'legal-mut-'));
  const lib = fileURLToPath(new URL('../src/lib/', import.meta.url));
  try {
    writeFileSync(join(dir, 'firm.js'), readFileSync(join(lib, 'firm.js')));
    writeFileSync(join(dir, 'site-stage.js'), readFileSync(join(lib, 'site-stage.js')));
    const src = readFileSync(join(lib, 'legal-text.js'), 'utf8');
    const mutants = {
      'fara-text-strict': src.replace('if (stray) {', 'if (false) {'),
      'fara-href-strict': src.replace("if (href === '' || /[()\\s]/.test(href))", 'if (false)'),
      'fara-ancora': src.replace('/^(https:\\/\\/|mailto:|tel:)/', '/(https:\\/\\/|mailto:|tel:)/'),
    };
    const probes = { 'fara-text-strict': '{firma_cui}', 'fara-href-strict': '[x](https://a.ro/(b))', 'fara-ancora': '[x](javascript:x//mailto:a)' };
    for (const [name, code] of Object.entries(mutants)) {
      assert.notEqual(code, src, `mutantul ${name} nu s-a aplicat`);
      writeFileSync(join(dir, `${name}.mjs`), code);
      const mod = await import(pathToFileURL(join(dir, `${name}.mjs`)).href);
      assert.doesNotThrow(() => mod.parseLegalText(probes[name]), `mutantul ${name} trebuie să lase eroarea să treacă`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('legal-text: îngroșat **…**: simplu, mai multe pe un rând, `<` și `&` rămân text', () => {
  assert.deepEqual(parseLegalText('**Cloudflare**, pentru găzduire'), [
    { type: 'strong', text: 'Cloudflare' },
    { type: 'text', text: ', pentru găzduire' },
  ]);
  assert.deepEqual(parseLegalText('a **b** c **d** {FIRMA_CUI}'), [
    { type: 'text', text: 'a ' },
    { type: 'strong', text: 'b' },
    { type: 'text', text: ' c ' },
    { type: 'strong', text: 'd' },
    { type: 'text', text: ' ' },
    { type: 'firm', name: 'FIRMA_CUI' },
  ]);
  assert.deepEqual(parseLegalText('**<b>x</b> & y**'), [{ type: 'strong', text: '<b>x</b> & y' }]);
});

test('legal-text: `**` neînchis rămâne text literal; marcaj greșit în îngroșat aruncă eroare', () => {
  assert.deepEqual(parseLegalText('a **b c'), [{ type: 'text', text: 'a **b c' }]);
  assert.deepEqual(parseLegalText('****'), [{ type: 'text', text: '****' }]);
  assert.throws(() => parseLegalText('**[x]**'), /legal-text:/);
  assert.throws(() => parseLegalText('**{firma}**'), /legal-text:/);
});

test('mutații pe îngroșat: fără ramura strong, fără verificarea textului, cu `*` permis, testele detectează', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'legal-mut-'));
  const lib = fileURLToPath(new URL('../src/lib/', import.meta.url));
  try {
    writeFileSync(join(dir, 'firm.js'), readFileSync(join(lib, 'firm.js')));
    writeFileSync(join(dir, 'site-stage.js'), readFileSync(join(lib, 'site-stage.js')));
    const src = readFileSync(join(lib, 'legal-text.js'), 'utf8');
    const mutants = {
      'fara-strong': src.replace('if (m[4] !== undefined) {', 'if (false) {'),
      'strong-fara-verificare': src.replace('text: textSegment(m[4]).text', 'text: m[4]'),
      'strong-cu-stea': src.replace('\\*\\*([^*]+)\\*\\*', '\\*\\*(.+)\\*\\*'),
    };
    const probes = { 'fara-strong': '**a**', 'strong-fara-verificare': '**[x]**', 'strong-cu-stea': '**a** si **b**' };
    const outcome = (parse, source) => {
      try { return JSON.stringify(parse(source)); } catch (e) { return `eroare:${e.message}`; }
    };
    for (const [name, code] of Object.entries(mutants)) {
      assert.notEqual(code, src, `mutantul ${name} nu s-a aplicat`);
      writeFileSync(join(dir, `${name}.mjs`), code);
      const mod = await import(pathToFileURL(join(dir, `${name}.mjs`)).href);
      // pe sondă, mutantul se comportă altfel decât parserul real (pe care testele de mai sus îl fixează)
      assert.notEqual(outcome(mod.parseLegalText, probes[name]), outcome(parseLegalText, probes[name]), `mutantul ${name} nu e detectat`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
