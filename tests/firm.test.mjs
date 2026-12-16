import test from 'node:test';
import assert from 'node:assert/strict';
import { firm, FIRM_FIELDS, FIRMA_SEDIU_EN, FIRMA_STRADA, FIRMA_LOCALITATE, FIRMA_JUDET, firmFileValues, emptyFirmFields, DATA_PUBLICARII, DATA_PUBLICARII_RO, DATA_PUBLICARII_EN } from '../src/lib/firm.js';

import * as firmModule from '../src/lib/firm.js';
import { TARGET_VARS, WORKERS_PREVIEW, WORKERS_PRODUCTION } from './target-env.mjs';

// firm() citește mediul la fiecare apel, deci testele pot seta și restaura variabilele.
const KEYS = [...TARGET_VARS, 'FIRM_TEST', 'FIRM_FIRMA_SEDIU_EN', ...FIRM_FIELDS.map((f) => `FIRM_${f}`)];

function withRawEnv(env, fn) {
  const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, env);
  try {
    return fn();
  } finally {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
}

// Testele nu depind de ce e completat în src/lib/firm.js: pornesc de la o stare „câmpuri goale” impusă prin
// FIRM_TEST=1 + FIRM_<CÂMP>='', peste care aplică `env`.
const EMPTY_BASE = { FIRM_TEST: '1', ...Object.fromEntries(FIRM_FIELDS.map((f) => [`FIRM_${f}`, ''])) };
function withEnv(env, fn) {
  return withRawEnv({ ...EMPTY_BASE, ...env }, fn);
}

test('non-producție: câmp gol => {{NUME}}; câmp necunoscut aruncă', () => {
  withEnv({}, () => {
    assert.equal(firm('FIRMA_DENUMIRE'), '{{FIRMA_DENUMIRE}}');
    assert.equal(firm('FIRMA_CAPITAL'), '{{FIRMA_CAPITAL}}');
    assert.throws(() => firm('FIRMA_SCURT'), /necunoscut/);
  });
});

// Matrice pe ținta din resolveTarget (src/lib/site-stage.js): doar `production` oprește build-ul pe câmpuri goale.
const TARGET_CASES = [
  ['local', {}],
  ['GitHub Actions', { CI: 'true', GITHUB_ACTIONS: 'true' }],
  ['Workers Builds, alt branch', WORKERS_PREVIEW],
  ['Pages, alt branch', { CF_PAGES: '1', CF_PAGES_BRANCH: 'fix/exemplu' }],
  ['branch main fără platformă', { WORKERS_CI_BRANCH: 'main', CF_PAGES_BRANCH: 'main' }],
  ['Workers Builds, main', WORKERS_PRODUCTION, 'production'],
  ['Pages, main', { CF_PAGES: '1', CF_PAGES_BRANCH: 'main' }, 'production'],
  ['local cu SITE_TARGET=production', { SITE_TARGET: 'production' }, 'production'],
];

for (const [label, env, target] of TARGET_CASES) {
  test(`câmpuri goale, ${label}: ${target === 'production' ? 'aruncă și numește câmpurile lipsă' : '{{NUME}}'}`, () => {
    withEnv(env, () => {
      if (target !== 'production') {
        assert.equal(firm('FIRMA_CUI'), '{{FIRMA_CUI}}');
        return;
      }
      assert.throws(
        () => firm('FIRMA_CUI'),
        (e) => {
          const m = String(e.message);
          for (const f of FIRM_FIELDS) assert.ok(m.includes(f), f);
          return /producție/.test(m);
        },
      );
    });
  });
}

test('ținta nedeterminabilă (CI necunoscut, branch lipsă) oprește firm() (fail-closed)', () => {
  withEnv({ CI: 'true' }, () => assert.throws(() => firm('FIRMA_CUI'), /CI necunoscut/));
  withEnv({ WORKERS_CI: '1' }, () => assert.throws(() => firm('FIRMA_CUI'), /WORKERS_CI_BRANCH/));
});

test('suprascriere din FIRM_* doar cu FIRM_TEST=1', () => {
  // Fără FIRM_TEST=1 suprascrierea e ignorată: valoarea rămâne cea din fișier (oricare ar fi ea).
  const fromFile = withRawEnv({}, () => firm('FIRMA_CUI'));
  assert.notEqual(fromFile, 'zz-override');
  withRawEnv({ FIRM_FIRMA_CUI: 'zz-override' }, () => assert.equal(firm('FIRMA_CUI'), fromFile));
  withRawEnv({ FIRM_FIRMA_CUI: 'zz-override', FIRM_TEST: '0' }, () => assert.equal(firm('FIRMA_CUI'), fromFile));
  withRawEnv({ FIRM_FIRMA_CUI: 'zz-override', FIRM_TEST: '1' }, () => assert.equal(firm('FIRMA_CUI'), 'zz-override'));
});

test('producție cu toate câmpurile completate (override de test) nu aruncă', () => {
  const env = { ...WORKERS_PRODUCTION, FIRM_TEST: '1' };
  for (const f of FIRM_FIELDS) env[`FIRM_${f}`] = `v-${f}`;
  withEnv(env, () => assert.equal(firm('FIRMA_RC'), 'v-FIRMA_RC'));
});

test('câmp necunoscut aruncă', () => {
  assert.throws(() => firm('NU_EXISTA'), /necunoscut/);
});

test('emptyFirmFields numește doar câmpurile goale (după trim)', () => {
  const values = Object.fromEntries(FIRM_FIELDS.map((f) => [f, `v-${f}`]));
  assert.deepEqual(emptyFirmFields(values), []);
  assert.deepEqual(emptyFirmFields({ ...values, FIRMA_CUI: '  ', FIRMA_RC: '' }), ['FIRMA_RC', 'FIRMA_CUI']);
  assert.deepEqual(emptyFirmFields({ ...values, FIRMA_RC: undefined }), ['FIRMA_RC']);
});

test('firmFileValues are toate câmpurile, tăiate la capete', () => {
  assert.deepEqual(Object.keys(firmFileValues()), [...FIRM_FIELDS]);
});

test('data publicării: marcaj (până la publicare) sau ISO coerent cu formele RO și EN', () => {
  if (DATA_PUBLICARII.startsWith('{{')) {
    // Marcajul oprește build-ul de producție prin check:deploy; cele trei forme îl poartă la fel.
    assert.equal(DATA_PUBLICARII_RO, DATA_PUBLICARII);
    assert.equal(DATA_PUBLICARII_EN, DATA_PUBLICARII);
    return;
  }
  assert.match(DATA_PUBLICARII, /^\d{4}-\d{2}-\d{2}$/);
  const [y, m, d] = DATA_PUBLICARII.split('-').map(Number);
  const ro = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
  const en = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  assert.equal(DATA_PUBLICARII_RO, `${d} ${ro[m - 1]} ${y}`);
  assert.equal(DATA_PUBLICARII_EN, `${d} ${en[m - 1]} ${y}`);
});

test('sediul EN: FIRM_FIRMA_SEDIU suprascrie ambele limbi; FIRM_FIRMA_SEDIU_EN doar EN', () => {
  // Doar FIRMA_SEDIU suprascris: EN nu mai afișează adresa veche din fișier, ci valoarea suprascrisă ca atare.
  withEnv({ FIRM_FIRMA_SEDIU: 'Str. Test nr. 1, Oras Test' }, () => {
    assert.equal(firm('FIRMA_SEDIU', 'ro'), 'Str. Test nr. 1, Oras Test');
    assert.equal(firm('FIRMA_SEDIU', 'en'), 'Str. Test nr. 1, Oras Test');
  });
  // Ambele suprascrise: fiecare limbă ia valoarea ei.
  withEnv({ FIRM_FIRMA_SEDIU: 'RO val', FIRM_FIRMA_SEDIU_EN: 'EN val' }, () => {
    assert.equal(firm('FIRMA_SEDIU', 'ro'), 'RO val');
    assert.equal(firm('FIRMA_SEDIU', 'en'), 'EN val');
  });
  // Doar varianta EN suprascrisă, cu sediul RO gol: rămâne marcajul și în EN, ca garda de producție să-l prindă.
  withEnv({ FIRM_FIRMA_SEDIU_EN: 'EN val' }, () => {
    assert.equal(firm('FIRMA_SEDIU', 'ro'), '{{FIRMA_SEDIU}}');
    assert.equal(firm('FIRMA_SEDIU', 'en'), '{{FIRMA_SEDIU}}');
  });
  // Fără FIRM_TEST=1 nimic nu se suprascrie.
  withRawEnv({ FIRM_FIRMA_SEDIU: 'zz', FIRM_FIRMA_SEDIU_EN: 'yy' }, () => {
    assert.notEqual(firm('FIRMA_SEDIU', 'en'), 'yy');
    assert.notEqual(firm('FIRMA_SEDIU', 'ro'), 'zz');
  });
});

test('toate constantele șir exportate din firm.js și valorile din fișier sunt nevide (fail-closed pentru marcajele din i18n)', () => {
  for (const [name, value] of Object.entries(firmModule)) {
    if (typeof value === 'string') assert.notEqual(value.trim(), '', `${name} e gol`);
  }
  for (const [name, value] of Object.entries(firmFileValues())) assert.notEqual(value, '', `${name} e gol`);
  assert.deepEqual(emptyFirmFields(), []);
});

test('capitalul social: spațiu fix (U+00A0) între sumă și monedă', () => {
  const capital = firmFileValues().FIRMA_CAPITAL;
  assert.equal(capital, '500 de lei');
  assert.ok(!capital.includes(' '), 'fără spațiu obișnuit');
});

test('sediul din fișier se compune din părțile exportate (sursa unică)', () => {
  assert.equal(firmFileValues().FIRMA_SEDIU, `${FIRMA_STRADA}, ${FIRMA_LOCALITATE}, jud. ${FIRMA_JUDET}`);
  assert.ok(FIRMA_SEDIU_EN.startsWith(`${FIRMA_STRADA}, ${FIRMA_LOCALITATE}, `));
});

test('sediul EN din fișier: fără traducere completată, EN afișează sediul ca atare', () => {
  assert.equal(typeof FIRMA_SEDIU_EN, 'string');
  const ro = withRawEnv({}, () => firm('FIRMA_SEDIU', 'ro'));
  const en = withRawEnv({}, () => firm('FIRMA_SEDIU', 'en'));
  assert.equal(en, FIRMA_SEDIU_EN === '' ? ro : FIRMA_SEDIU_EN);
});
