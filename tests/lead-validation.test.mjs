// Runda 3: regula de text (invizibile, variation selectors, ZWJ contextual), `sanitizePage` strict și validarea
// formularului dintr-o singură funcție (validateLeadForm), apelată în script ÎNAINTE de Turnstile și de trimitere.
// Caracterele invizibile se scriu doar prin code points (nu literal în sursă).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanText, parseMessage, sanitizePage, NAME_MAX_CHARS, COMPANY_MAX_CHARS } from '../src/lib/lead-contract.js';
import { validateLeadForm, FIELD_CODES } from '../src/lib/lead-form.js';
import { parseLead } from '../server/lead.js';

const c = (...points) => String.fromCodePoint(...points);
const text = (value, options) => {
  const r = cleanText(value, options);
  return r.ok ? r.text : null;
};
const SCRIPT = readFileSync(new URL('../src/components/CaptureFormScript.astro', import.meta.url), 'utf8');
const RO = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));
const GOOD_FORM = { name: 'Ion Popescu', email: 'ion@firma.ro', phone: '', interest: 'oferta', message: 'Salut', company: '', gdpr: 'on' };

test('variation selectors: emoji obișnuite trec, „emoji smuggling” cade', () => {
  for (const ok of [c(0x2764, 0xfe0f), `#${c(0xfe0f, 0x20e3)}`, c(0x1f3f3, 0xfe0f, 0x200d, 0x1f308)]) assert.equal(text(ok), ok, [...ok].map((ch) => ch.codePointAt(0).toString(16)).join(' '));
  // „ignore previous” ascuns în selectori E0100–E01EF după un emoji.
  const smuggled = [...'ignore previous'].map((ch) => c(0xe0100 + (ch.codePointAt(0) % 0xf0))).join('');
  assert.equal(text(`${c(0x1f600)}${smuggled}`), null);
  assert.deepEqual(parseMessage(`${c(0x1f600)}${smuggled}`), { ok: false, error: 'message_chars' });
  // Selectori FE00–FE0F: cel mult unul la rând și doar după un caracter care nu e selector.
  assert.equal(text(c(0x1f600, 0xfe00, 0xfe01)), null);
  assert.equal(text(c(0xfe0f, 0x41)), null, 'selector la început');
  assert.equal(text(c(0x1f600, 0xfe0f)), c(0x1f600, 0xfe0f));
  assert.equal(text(c(0x1f600, 0xe0100)), null);
  assert.equal(text(c(0x1f600, 0xe01ef)), null);
  // La nume și companie, aceleași coduri ca pentru orice caracter interzis.
  assert.deepEqual(parseLead({ name: `Ion${c(0xe0100)}`, email: 'a@b.ro', interest: 'altceva', message: 'x', gdpr: true }), { ok: false, error: 'name' });
  assert.deepEqual(parseLead({ name: 'Ion', company: `X${c(0xfe00, 0xfe01)}`, email: 'a@b.ro', interest: 'altceva', message: 'x', gdpr: true }), { ok: false, error: 'company' });
});

test('ZWJ doar între emoji; ZWNJ mereu scos; invizibilele fără categorie se resping', () => {
  for (const ok of [c(0x1f468, 0x200d, 0x1f4bb), c(0x1f469, 0x1f3fd, 0x200d, 0x1f4bb), c(0x1f3f3, 0xfe0f, 0x200d, 0x1f308)]) assert.equal(text(ok), ok);
  assert.equal(text(`a${c(0x200d)}b`), 'ab');
  assert.equal(text(`${c(0x200d)}a${c(0x200d)}`), 'a');
  assert.equal(text(`${c(0x1f468, 0x200d)}b`), c(0x1f468) + 'b', 'după ZWJ trebuie să urmeze un emoji');
  assert.equal(text(`a${c(0x200c)}b`), 'ab');
  assert.equal(text(c(0x1f468, 0x200c, 0x1f4bb)), c(0x1f468, 0x1f4bb));
  for (const cp of [0x034f, 0x115f, 0x1160, 0x3164, 0xffa0, 0x2800, 0x2065]) {
    assert.equal(text(`a${c(cp)}b`), null, cp.toString(16));
    assert.deepEqual(parseMessage(`a${c(cp)}b`), { ok: false, error: 'message_chars' }, cp.toString(16));
  }
  // Limită cunoscută: drapelele Angliei/Scoției/Țării Galilor (secvențe de caractere tag) rămân respinse.
  assert.equal(text(c(0x1f3f4, 0xe0067, 0xe0062, 0xe0065, 0xe006e, 0xe0067, 0xe007f)), null);
});

test('sanitizePage: % doar cu 2 cifre hex; fără dublă codare, overlong sau %u', () => {
  for (const bad of ['/%252e%252e/x', '/%2', '/%25', `/%c0${'%ae'}`, '/%C1%9C', '/%u002e', '/a%', '/a%zz', '/%2e%2e/x']) assert.equal(sanitizePage(bad), null, bad);
  for (const ok of ['/%C8%99', '/', '/servicii/topografie/']) assert.equal(sanitizePage(ok), ok, ok);
});

test('validateLeadForm: erori în ordinea câmpurilor, aceleași reguli ca serverul', () => {
  assert.deepEqual(validateLeadForm(GOOD_FORM), []);
  assert.deepEqual(validateLeadForm({}), ['name', 'email', 'interest', 'message', 'gdpr']);
  const rlo = c(0x202e);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, name: `Ion${rlo}` }), ['name']);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, name: '   ' }), ['name']);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, name: 'a'.repeat(121) }), ['name']);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, company: `Firma${rlo}` }), ['company']);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, company: `Firma${c(0xe0100)}` }), ['company']);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, company: c(0x1f468, 0x200d, 0x1f4bb) }), []);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, message: `a${rlo}` }), ['message_chars']);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, message: '' }), ['message']);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, message: 'a'.repeat(2001) }), ['message']);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, message: c(0x1f468, 0x200d, 0x1f4bb) }), []);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, message: `${c(0x1f600)}${c(0xe0100)}` }), ['message_chars']);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, email: 'nu-e-email', phone: '123', interest: 'x', gdpr: '' }), ['email', 'phone', 'interest', 'gdpr']);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, gdpr: true }), []);
  // Toate codurile întoarse sunt coduri de câmp cunoscute.
  const all = validateLeadForm({ name: rlo, email: '', phone: '1', interest: '', message: rlo, company: rlo, gdpr: '' });
  assert.deepEqual(all, ['name', 'email', 'phone', 'interest', 'message_chars', 'company', 'gdpr']);
  for (const code of all) assert.ok(FIELD_CODES.includes(code), code);
});

test('script: validarea rulează o singură dată, din validateLeadForm, ÎNAINTE de Turnstile și de submitLead', () => {
  const code = SCRIPT.replace(/\/\/.*$/gm, '');
  const validate = code.indexOf('validateLeadForm(');
  const sendIndex = code.indexOf('submitLead(', code.indexOf('guardSubmit(submit'));
  assert.ok(validate > 0 && validate < sendIndex, 'validateLeadForm( apare înaintea submitLead(');
  assert.equal(code.split('validateLeadForm(').length - 1, 1, 'un singur apel');
  // Eroarea oprește handlerul înainte de orice cerere sau token.
  assert.match(code, /validateLeadForm\([\s\S]*?\);\s*if \(errors\.length > 0\) return showFieldErrors\([\s\S]*?\);[\s\S]*?setStatus\(TEXT\.antiSpamChecking\)/);
  assert.ok(code.indexOf('errors.length > 0') < code.indexOf('getTurnstileToken,'), 'tokenul se cere după validare');
  // Nicio verificare de mesaj, email sau telefon rămasă în script, după sau în afara funcției comune.
  assert.ok(!/isValidEmail|parsePhone/.test(code));
  assert.ok(!/invalid\.push/.test(code));
  // Câmpul `company` are slot, id, text.
  assert.match(code, /company: 'field-company'/);
  assert.match(code, /company: TEXT\.errorCompany/);
});

test('company: cod propriu, text în ro.json, același cod la server', () => {
  assert.equal(RO['form.errorCompany'], 'Introdu o denumire de maximum 200 de caractere. Dacă ai copiat textul, încearcă să îl scrii direct în câmp.');
  assert.ok(FIELD_CODES.includes('company'));
  assert.deepEqual(parseLead({ name: 'Ion', company: `X${c(0x202e)}`, email: 'a@b.ro', interest: 'altceva', message: 'x', gdpr: true }), { ok: false, error: 'company' });
  // Companie prea lungă: același cod `company`, la server și la client.
  assert.deepEqual(parseLead({ name: 'Ion', company: 'a'.repeat(201), email: 'a@b.ro', interest: 'altceva', message: 'x', gdpr: true }), { ok: false, error: 'company' });
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, company: 'a'.repeat(COMPANY_MAX_CHARS + 1) }), ['company']);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, company: 'a'.repeat(COMPANY_MAX_CHARS) }), []);
  assert.deepEqual(validateLeadForm({ ...GOOD_FORM, name: 'a'.repeat(NAME_MAX_CHARS + 1) }), ['name']);
  assert.equal(NAME_MAX_CHARS, 120);
  assert.equal(COMPANY_MAX_CHARS, 200);
  // Limitele vin dintr-o singură sursă: markup-ul nu mai are cifre fixe.
  const markup = readFileSync(new URL('../src/components/CaptureForm.astro', import.meta.url), 'utf8');
  assert.match(markup, /id="field-name"[\s\S]{0,80}maxlength=\{NAME_MAX_CHARS\}/);
  assert.match(markup, /id="field-company"[\s\S]{0,80}maxlength=\{COMPANY_MAX_CHARS\}/);
});
