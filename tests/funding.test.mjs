import test from 'node:test';
import assert from 'node:assert/strict';
import { FUNDING, fundingForFooter, fundingProblems } from '../src/lib/funding.js';

const LOGO = { src: '/finantare/sigla.svg', alt: 'Sigla programului', width: 120, height: 48 };
const COMPLETE = { program: 'Program de test', notice: 'Mențiune de test', href: 'https://exemplu.ro/program', logos: [LOGO] };

test('FUNDING e null până vin datele de la client, iar garda îl respinge', () => {
  assert.equal(FUNDING, null);
  const problems = fundingProblems(FUNDING);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /FUNDING/);
  assert.deepEqual(fundingProblems(undefined).length, 1);
});

test('fundingProblems: datele complete nu au probleme', () => {
  assert.deepEqual(fundingProblems(COMPLETE), []);
  assert.deepEqual(fundingProblems({ ...COMPLETE, logos: [LOGO, { ...LOGO, src: '/finantare/alta.svg' }] }), []);
});

test('fundingProblems: fiecare câmp lipsă sau greșit e semnalat, fără a repeta valorile', () => {
  const cases = [
    [{ ...COMPLETE, program: '' }, /program/],
    [{ ...COMPLETE, program: '   ' }, /program/],
    [{ ...COMPLETE, notice: undefined }, /notice/],
    [{ ...COMPLETE, notice: '{{MENTIUNE}}' }, /notice/],
    [{ ...COMPLETE, href: '' }, /href/],
    [{ ...COMPLETE, href: 'nu e url' }, /href/],
    [{ ...COMPLETE, href: 'http://exemplu.ro/' }, /href/],
    [{ ...COMPLETE, href: 'javascript:alert(1)' }, /href/],
    [{ ...COMPLETE, logos: [] }, /logos/],
    [{ ...COMPLETE, logos: 'sigla' }, /logos/],
    [{ ...COMPLETE, logos: [{ ...LOGO, src: 'sigla.svg' }] }, /logos\[0\]\.src/],
    [{ ...COMPLETE, logos: [{ ...LOGO, src: '//exemplu.ro/sigla.svg' }] }, /logos\[0\]\.src/],
    [{ ...COMPLETE, logos: [{ ...LOGO, src: 'https://exemplu.ro/sigla.svg' }] }, /logos\[0\]\.src/],
    [{ ...COMPLETE, logos: [LOGO, { ...LOGO, alt: '' }] }, /logos\[1\]\.alt/],
    [{ ...COMPLETE, logos: [{ ...LOGO, width: 0 }] }, /logos\[0\]\.width/],
    [{ ...COMPLETE, logos: [{ ...LOGO, height: 1.5 }] }, /logos\[0\]\.height/],
    [{ ...COMPLETE, logos: [null] }, /logos\[0\]\.src/],
    ['text', /obiect/],
    [[], /obiect/],
  ];
  for (const [value, expected] of cases) {
    const problems = fundingProblems(value);
    assert.ok(problems.some((p) => expected.test(p)), `${JSON.stringify(value)} => ${problems.join(' | ')}`);
    assert.ok(!/https?:|\/\/|javascript/i.test(problems.join('\n')), 'mesajele nu repetă valorile');
  }
});

test('fundingForFooter: celula apare doar cu date complete', () => {
  assert.equal(fundingForFooter(), null, 'FUNDING e null azi');
  assert.equal(fundingForFooter({ ...COMPLETE, logos: [] }), null);
  assert.equal(fundingForFooter(COMPLETE), COMPLETE);
});
