import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CTA_IDS, CTA_LOCS, ctaClickHandler, trackCta } from '../src/lib/cta-track.js';

test('trackCta: pune {event, cta_id, cta_loc} în dataLayer, fără alt parametru', () => {
  const win = {};
  assert.equal(trackCta(win, { cta_id: 'solicita_oferta', cta_loc: 'hero' }), true);
  assert.deepEqual(win.dataLayer, [{ event: 'cta_click', cta_id: 'solicita_oferta', cta_loc: 'hero' }]);
  trackCta(win, { cta_id: 'participa_educatie', cta_loc: 'impact', nume: 'x', email: 'a@b.ro' });
  assert.deepEqual(win.dataLayer[1], { event: 'cta_click', cta_id: 'participa_educatie', cta_loc: 'impact' });
});

test('trackCta: valori din afara listelor sau ne-text nu produc evenimente', () => {
  const win = { dataLayer: [] };
  for (const cta of [
    { cta_id: 'altceva', cta_loc: 'hero' },
    { cta_id: 'solicita_oferta', cta_loc: 'oriunde' },
    { cta_id: 'solicita_oferta' },
    { cta_id: ['solicita_oferta'], cta_loc: 'hero' },
    {},
  ]) assert.equal(trackCta(win, cta), false, JSON.stringify(cta));
  assert.deepEqual(win.dataLayer, []);
});

test('trackCta: păstrează coada existentă și nu încarcă nimic (doar dataLayer)', () => {
  const win = { dataLayer: [{ event: 'altul' }] };
  trackCta(win, { cta_id: 'solicita_oferta', cta_loc: 'hero' });
  assert.equal(win.dataLayer.length, 2);
  assert.deepEqual(Object.keys(win), ['dataLayer']);
  const src = readFileSync(new URL('../src/lib/cta-track.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /createElement|fetch\(|XMLHttpRequest|sendBeacon|import\(/);
});

test('ctaClickHandler: măsoară elementul cu data-cta-id cel mai apropiat de țintă; restul nu', () => {
  const win = {};
  const handler = ctaClickHandler(win);
  const link = { dataset: { ctaId: 'participa_educatie', ctaLoc: 'impact' } };
  handler({ target: { closest: (selector) => (selector === '[data-cta-id]' ? link : null) } });
  handler({ target: { closest: () => null } });
  handler({ target: {} });
  handler({ target: null });
  assert.deepEqual(win.dataLayer, [{ event: 'cta_click', cta_id: 'participa_educatie', cta_loc: 'impact' }]);
});

test('listele conțin valorile din ADR-0013', () => {
  assert.deepEqual(CTA_IDS, ['solicita_oferta', 'descopera_proiecte', 'participa_educatie']);
  assert.ok(CTA_LOCS.includes('hero') && CTA_LOCS.includes('impact'));
});
