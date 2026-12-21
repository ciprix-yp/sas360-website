// Butonul principal din hero la /workshopuri/: „Vreau să aflu data” cât calendarul nu are un workshop viitor cu înscrieri
// deschise, „Înscrie-te” când există unul (starea se decide la build și se recalculează în browser). Contract pe sursă.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SRC = readFileSync(fileURLToPath(new URL('../src/pages/workshopuri.astro', import.meta.url)), 'utf8');
const RO = JSON.parse(readFileSync(fileURLToPath(new URL('../src/i18n/ro.json', import.meta.url)), 'utf8'));

test('hero /workshopuri/: textele celor două stări sunt „Înscrie-te” și „Anunță-mă când stabiliți data”, același text ca opțiunea din formular', () => {
  assert.equal(RO['workshops.register'], 'Înscrie-te');
  assert.equal(RO['workshops.emptyCta'], 'Anunță-mă când stabiliți data');
  assert.equal(RO['workshopForm.optionNext'], RO['workshops.emptyCta']);
  assert.equal(RO['workshops.waitlist'], RO['workshops.emptyCta']);
});

test('hero /workshopuri/: fără dată viitoare cu înscrieri deschise butonul e emptyCta, cu una e register', () => {
  assert.ok(SRC.includes("{openUpcoming.length > 0 ? t(lang, 'workshops.register') : emptyLabel}"), 'alegerea textului după openUpcoming');
  assert.ok(SRC.includes("const emptyLabel = t(lang, 'workshops.emptyCta');"));
  assert.ok(SRC.includes('data-ws-main'), 'butonul e marcat pentru corecția din browser');
});

test('hero /workshopuri/: scriptul din browser revine la emptyCta când nu mai rămâne niciun workshop deschis', () => {
  assert.ok(SRC.includes('firstOpenWorkshop(left, today)'));
  assert.ok(SRC.includes('main.dataset.emptyLabel'));
});

test('<time> din calendar: fără aria-label, data completă în span.sr-only', () => {
  assert.ok(!/<time[^>]*aria-label/.test(SRC));
  assert.equal((SRC.match(/<span class="sr-only">\{dateParts\(w\.data\)\.long\}<\/span>/g) ?? []).length, 2);
});
