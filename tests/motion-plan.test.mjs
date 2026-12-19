import test from 'node:test';
import assert from 'node:assert/strict';
import { CHOREO, MOTION, failsafeState, parseTimeMs, planBatch, planSection, riseFor, sectionSplit } from '../src/lib/motion-system.ts';

const A = (progress, currentTime) => ({ progress, currentTime });

test('C19 failsafeState: decizia vine din ceasul animației, nu din performance.now()', () => {
  // TTFB 1000, modul imediat: ceasul paginii (1050) > 900, dar animația abia a pornit (în întârziere) => idle (se animă)
  assert.equal(failsafeState([A(null, 50), A(null, 50)], 1050, 900), 'idle');
  assert.equal(failsafeState([A(null, 0)], 5000, 900), 'idle');
  // fade în curs
  assert.equal(failsafeState([A(0.5, 1020)], 1500, 900), 'running');
  assert.equal(failsafeState([A(null, 900)], 1500, 900), 'running');
  assert.equal(failsafeState([A(0, 900), A(1, 1140)], 1500, 900), 'running');
  // terminată (fill forwards): progress 1
  assert.equal(failsafeState([A(1, 1140), A(1, 1140)], 2000, 900), 'done');
  // fără animație (poarta nu a pus motion-ok): rezerva pe timp
  assert.equal(failsafeState([], 300, 900), 'idle');
  assert.equal(failsafeState([], 900, 900), 'done');
  assert.equal(failsafeState([], 1500, 900), 'done');
  assert.equal(parseTimeMs('900ms'), 900);
  assert.equal(parseTimeMs(' 0.9s '), 900);
  assert.ok(Number.isNaN(parseTimeMs('var(--x)')));
});

test('C15 riseFor: 24 titlu, 12 text și rând, 0 media; planSection îl folosește', () => {
  assert.deepEqual(['lead', 'text', 'item', 'media'].map(riseFor), [24, 12, 12, 0]);
  assert.deepEqual(planSection(blocks('lead', 'text', 'item', 'media')).map((s) => s.y), ['lead', 'text', 'item', 'media'].map(riseFor));
});

test('C15 sectionSplit: declanșatorul e blocul cu `at` minim din primul ecran (și nu capul), rolurile rămân pe rol', () => {
  const b = (role, at) => ({ role, at });
  const text = b('text', 100);
  const lead = b('lead', 140);
  const far = b('text', 900);
  const s = sectionSplit([text, lead, far], 300);
  assert.equal(s.trigger, text);
  assert.deepEqual(s.first, [text, lead]);
  assert.deepEqual(s.rest, [far]);
  // titlul pornește primul chiar dacă textul e înaintea lui în document
  assert.deepEqual(planSection(s.first).map((x) => x.delay), [CHOREO.textAt, 0]);
  // fără blocuri deasupra capului, capul e declanșatorul; fără lead, primul bloc
  assert.equal(sectionSplit([lead, b('text', 200)], 300).trigger, lead);
  assert.equal(sectionSplit([b('text', 50), b('item', 60)], 300).trigger.at, 50);
  assert.equal(sectionSplit([], 300), null);
});

test('C20 planBatch: lotul urmează planul secțiunii pornit de la 0, total ≤ 310 ms la orice lungime', () => {
  const steps = planBatch(blocks('lead', 'text', ...Array(6).fill('item')));
  assert.deepEqual(delays(steps), [0, 0.08, 0.16, 0.22, 0.27, 0.31, 0.31, 0.31]);
  for (const n of [1, 4, 10, 40]) {
    for (const head of [[], ['lead'], ['text'], ['lead', 'text', 'media']]) {
      const d = delays(planBatch(blocks(...head, ...Array(n).fill('item'))));
      assert.ok(Math.max(...d) <= 0.31 + 1e-9, `${head.join()}+${n} rânduri: ${Math.max(...d)}`);
      assert.equal(Math.min(...d), 0, 'pornește de la 0');
    }
  }
  assert.deepEqual(planBatch([]), []);
  // un lot de text fără titlu nu așteaptă degeaba
  assert.deepEqual(delays(planBatch(blocks('text', 'text'))), [0, 0]);
});

test('C15 batch: într-un lot, titlul (lead) are decalajul cel mai mic chiar dacă textul e primul în lot', () => {
  const steps = planSection(blocks('text', 'lead'));
  assert.ok(steps[1].delay < steps[0].delay);
  assert.equal(steps[1].y, 24);
});

// Coregrafia pe secțiune (audit §c, pasul 3): funcția pură `planSection`, fără DOM.
const blocks = (...roles) => roles.map((role) => (Array.isArray(role) ? { role: role[0], group: role[1] } : { role }));
const delays = (steps) => steps.map((s) => s.delay);

test('planSection: ordinea pe roluri, titlu 0 -> text +80 ms -> media +80 ms -> listă +160 ms', () => {
  const steps = planSection(blocks('lead', 'text', 'media', 'item'));
  assert.deepEqual(delays(steps), [0, 0.08, 0.08, 0.16]);
  assert.deepEqual(steps.map((s) => s.index), [0, 1, 2, 3]);
  assert.ok(steps[0].delay < steps[1].delay && steps[1].delay === steps[2].delay && steps[2].delay < steps[3].delay);
});

test('planSection: urcarea e 24 px pe titlu, 12 px pe text și rânduri, 0 pe media (cortina nu se deplasează)', () => {
  const [lead, text, media, item] = planSection(blocks('lead', 'text', 'media', 'item'));
  assert.equal(lead.y, MOTION.riseLead);
  assert.equal(lead.y, 24);
  assert.equal(text.y, 12);
  assert.equal(item.y, 12);
  assert.equal(media.y, 0);
});

test('planSection: rândurile unei liste au decalaje descrescătoare 60 -> 50 -> 40 ms, cel mult 4 decalate, restul cu ultimul', () => {
  const steps = planSection(blocks('lead', ...Array(8).fill('item')));
  const list = steps.slice(1).map((s) => s.delay);
  const gaps = list.slice(1).map((d, i) => Math.round((d - list[i]) * 1000));
  assert.deepEqual(gaps, [60, 50, 40, 0, 0, 0, 0]);
  assert.ok(gaps.slice(0, 3).every((g, i, a) => i === 0 || g < a[i - 1]), 'descrescătoare');
  assert.ok(new Set(list).size <= 4, 'cel mult 4 momente distincte');
  assert.equal(list[3], list[7], 'rândurile de la al 4-lea încolo pornesc odată cu al 4-lea');
  assert.equal(list[0], CHOREO.listAt);
});

test('planSection: totalul listei (primul -> ultimul start) ≤ 300 ms, la orice lungime', () => {
  for (const n of [1, 2, 4, 6, 12, 40]) {
    const list = planSection(blocks(...Array(n).fill('item'))).map((s) => s.delay);
    assert.ok(Math.max(...list) - Math.min(...list) <= 0.3, `${n} rânduri`);
  }
});

test('planSection: două liste în aceeași secțiune se numără separat (grupul lor)', () => {
  const steps = planSection(blocks(['item', 1], ['item', 1], ['item', 2], ['item', 2]));
  assert.deepEqual(delays(steps), [0.16, 0.22, 0.16, 0.22]);
});

test('planSection: text suplimentar în primul ecran pornește odată cu primul text; fără blocuri, plan gol', () => {
  assert.deepEqual(delays(planSection(blocks('lead', 'text', 'text'))), [0, 0.08, 0.08]);
  assert.deepEqual(planSection([]), []);
});

test('planSection: tokenii vin din MOTION (beat 80 ms) și primul ecran e 35% din viewport', () => {
  assert.equal(CHOREO.textAt, MOTION.beat);
  assert.equal(CHOREO.listAt, 2 * MOTION.beat);
  assert.equal(CHOREO.firstScreen, 0.35);
});
