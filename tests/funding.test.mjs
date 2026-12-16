import test from 'node:test';
import assert from 'node:assert/strict';
import { FUNDING, fundingForFooter, fundingProblems } from '../src/lib/funding.js';

const COMPLETE = { project: 'Proiect de test', smis: '123456' };

test('FUNDING: valorile oficiale ale proiectului, exact (cratima e „-”, U+002D)', () => {
  assert.deepEqual(FUNDING, { project: 'RISE UP - Revigorarea comunităților urbane prin implicare socială', smis: '308922' });
  assert.deepEqual(fundingProblems(FUNDING), []);
  assert.ok(!FUNDING.project.includes('–'));
});

test('fundingProblems: null, undefined și non-obiecte sunt semnalate', () => {
  assert.equal(fundingProblems(null).length, 1);
  assert.equal(fundingProblems(undefined).length, 1);
  assert.equal(fundingProblems('x').length, 1);
  assert.equal(fundingProblems([]).length, 1);
});

test('fundingProblems: datele complete nu au probleme', () => {
  assert.deepEqual(fundingProblems(COMPLETE), []);
});

test('fundingProblems: project gol sau cu marcaj, smis gol sau cu litere/spații/număr, fără a repeta valorile', () => {
  const cases = [
    [{ ...COMPLETE, project: '' }, /project/],
    [{ ...COMPLETE, project: '   ' }, /project/],
    [{ ...COMPLETE, project: '{{PROIECT}}' }, /project/],
    [{ ...COMPLETE, project: 42 }, /project/],
    [{ project: COMPLETE.project }, /smis/],
    [{ ...COMPLETE, smis: '' }, /smis/],
    [{ ...COMPLETE, smis: '12A456' }, /smis/],
    [{ ...COMPLETE, smis: '123 456' }, /smis/],
    [{ ...COMPLETE, smis: 123456 }, /smis/],
  ];
  for (const [value, re] of cases) {
    const problems = fundingProblems(value);
    assert.ok(problems.some((p) => re.test(p)), JSON.stringify(value));
    assert.ok(!problems.join('\n').includes('12A456'), 'fără valori în mesaje');
  }
});

test('fundingForFooter: datele complete trec, cele incomplete dau null', () => {
  assert.equal(fundingForFooter(COMPLETE), COMPLETE);
  assert.equal(fundingForFooter({ ...COMPLETE, smis: 'x' }), null);
  assert.equal(fundingForFooter(null), null);
  assert.equal(fundingForFooter(), FUNDING);
});
