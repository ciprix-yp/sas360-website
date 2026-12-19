// Legătura NavBar.astro -> initNavPanel pentru blocarea derulării (ADR-0024). În tests/nav-panel-init.test.mjs `onChange`
// e un spion, deci o legătură ruptă (fără `lenis.start()`) n-ar fi prinsă acolo. Verificarea e pe fragmente, nu pe formatare.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const NAVBAR = readFileSync(new URL('../src/components/NavBar.astro', import.meta.url), 'utf8');
const SCRIPT = NAVBAR.split('<script>')[1].split('</script>')[0];

test('NavBar: onChange oprește Lenis la deschidere și îl repornește la închidere; background = main + footer', () => {
  const onChange = /onChange:\s*\(open\)\s*=>[^,]*,/.exec(SCRIPT)?.[0] ?? '';
  assert.ok(onChange.includes('?.stop()'), 'deschis: lenis.stop()');
  assert.ok(onChange.includes('?.start()'), 'închis: lenis.start()');
  assert.ok(onChange.indexOf('?.stop()') < onChange.indexOf('?.start()'), 'stop la deschidere (ramura „adevărat”), start la închidere');
  assert.ok(onChange.includes('open ?'), 'ramura depinde de `open`');
  assert.ok(SCRIPT.includes("querySelectorAll<HTMLElement>('main, footer')"), 'background: main și subsolul');
  assert.ok(/background:/.test(SCRIPT) && /initNavPanel\(\{/.test(SCRIPT));
});
