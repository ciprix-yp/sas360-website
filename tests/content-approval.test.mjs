import test from 'node:test';
import assert from 'node:assert/strict';
import { APPROVED_COPY, ROUTE_PAGE, copyApprovalProblems, pageForRoute } from '../src/lib/content-approval.js';
import { liveRoutes } from '../src/i18n/routes.ts';

const live = ['home', 'privacy', 'cookies', '404'];
const ALL = { acasa: true, confidentialitate: true, cookies: true, 404: true };

test('APPROVED_COPY: acasa e false (fără confirmarea clientului) și fiecare rută live are o intrare', () => {
  assert.equal(APPROVED_COPY.acasa, false);
  for (const { key } of liveRoutes()) {
    assert.ok(Object.hasOwn(APPROVED_COPY, pageForRoute(key)), `ruta live „${key}” nu are intrare în APPROVED_COPY`);
  }
  for (const page of Object.values(ROUTE_PAGE)) assert.equal(typeof APPROVED_COPY[page], 'boolean');
});

test('copyApprovalProblems: totul aprobat nu are probleme', () => {
  assert.deepEqual(copyApprovalProblems(ALL, live), []);
});

test('copyApprovalProblems: câte o problemă pe pagină neaprobată, cu numele paginii și fără alt text', () => {
  assert.deepEqual(copyApprovalProblems({ ...ALL, acasa: false }, live), ['Textul paginii „acasa” nu e aprobat de client.']);
  assert.equal(copyApprovalProblems({ ...ALL, acasa: false, cookies: false }, live).length, 2);
  assert.equal(copyApprovalProblems(APPROVED_COPY, live).length, live.length);
});

test('copyApprovalProblems: doar `true` strict aprobă; lipsa, „true”, 1, null și obiectul nevalid pică', () => {
  for (const value of ['true', 1, null, undefined, {}, 'da']) {
    assert.equal(copyApprovalProblems({ ...ALL, acasa: value }, ['home']).length, 1, String(value));
  }
  const { acasa: _omitted, ...withoutHome } = ALL;
  assert.equal(copyApprovalProblems(withoutHome, ['home']).length, 1);
  for (const bad of [null, undefined, 'x', 5]) assert.equal(copyApprovalProblems(bad, ['home']).length, 1);
});

test('copyApprovalProblems: o rută live nouă, fără intrare, pică (nu trece implicit)', () => {
  assert.deepEqual(copyApprovalProblems(ALL, ['home', 'services']), ['Textul paginii „services” nu e aprobat de client.']);
  assert.deepEqual(copyApprovalProblems(ALL, ['constructor']), ['Textul paginii „constructor” nu e aprobat de client.']);
});

test('copyApprovalProblems: fără rute live nu cere nimic; aceeași pagină din mai multe rute se numără o dată', () => {
  assert.deepEqual(copyApprovalProblems(APPROVED_COPY, []), []);
  assert.equal(copyApprovalProblems({ ...ALL, acasa: false }, ['home', 'home']).length, 1);
});
