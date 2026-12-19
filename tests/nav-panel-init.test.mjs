// Legăturile panoului „Meniu” (src/lib/nav-panel-init.js), cu obiecte false bazate pe EventTarget (fără DOM, fără dependențe).
import test from 'node:test';
import assert from 'node:assert/strict';
import { initNavPanel } from '../src/lib/nav-panel-init.js';

const evt = (type, props = {}) => {
  const e = new Event(type);
  for (const [k, v] of Object.entries(props)) Object.defineProperty(e, k, { value: v });
  return e;
};

function setup(count = 3, inline = false, extra = {}) {
  const doc = Object.assign(new EventTarget(), { activeElement: null });
  const link = { focus: () => { doc.activeElement = link; } };
  const button = Object.assign(new EventTarget(), {
    hidden: true,
    attrs: {},
    setAttribute(name, value) { this.attrs[name] = value; },
    focus: () => { doc.activeElement = button; },
  });
  const panel = Object.assign(new EventTarget(), {
    open: false,
    sheet: undefined,
    classList: { toggle: (name, force) => { if (name === 'is-open') panel.open = force; if (name === 'is-sheet') panel.sheet = force; } },
    querySelector: (sel) => (sel === 'a' ? link : null),
    contains: (n) => n === link || n === panel,
  });
  const navbar = Object.assign(new EventTarget(), { contains: (n) => n === button || n === panel || n === link });
  const mq = Object.assign(new EventTarget(), { query: '', matches: inline });
  const win = { matchMedia: (query) => { mq.query = query; return mq; } };
  const api = initNavPanel({ navbar, button, panel, doc, win, count, ...extra });
  return { api, doc, link, button, panel, mq, navbar };
}

test('modul „sheet”: sub prag panoul îl primește la pornire, peste prag nu; trecerea pragului îl comută', () => {
  assert.equal(setup().panel.sheet, true, 'sub prag');
  assert.equal(setup(3, true).panel.sheet, false, 'peste prag');
  const s = setup();
  s.button.dispatchEvent(evt('click'));
  s.mq.dispatchEvent(evt('change', { matches: true }));
  assert.deepEqual([s.panel.open, s.panel.sheet], [false, false], 'peste prag: închis și în rând');
  s.mq.dispatchEvent(evt('change', { matches: false }));
  assert.deepEqual([s.panel.open, s.panel.sheet], [false, true], 'înapoi sub prag: „sheet”, închis');
  s.api.destroy();
  assert.equal(s.panel.sheet, false, 'destroy scoate modul');
});

test('focusout din antet spre un element din afara lui (Tab după ultimul link) închide panoul, fără a muta focusul', () => {
  const s = setup();
  const outside = {};
  s.button.dispatchEvent(evt('click'));
  s.navbar.dispatchEvent(evt('focusout', { relatedTarget: s.button }));
  assert.equal(s.panel.open, true, 'focusul rămâne în antet: panoul rămâne deschis');
  s.navbar.dispatchEvent(evt('focusout', { relatedTarget: null }));
  assert.equal(s.panel.open, true, 'fereastra pierde focusul (fără țintă): panoul rămâne deschis');
  s.navbar.dispatchEvent(evt('focusout', { relatedTarget: outside }));
  assert.deepEqual([s.panel.open, s.button.attrs['aria-expanded'], s.doc.activeElement], [false, 'false', s.link]);
});

test('focusul care pleacă din document (relatedTarget nul: bara browserului, altă fereastră) nu închide planșa', () => {
  const s = setup();
  s.button.dispatchEvent(evt('click'));
  s.navbar.dispatchEvent(evt('focusout', { relatedTarget: null }));
  assert.deepEqual([s.panel.open, s.button.attrs['aria-expanded']], [true, 'true']);
});

test('închiderea cu planșa deja închisă (Esc, apoi trecerea peste prag) nu apelează onChange și nu atinge `inert`', () => {
  const main = { inert: false };
  const calls = [];
  const s = setup(3, false, { background: [main], onChange: (open) => calls.push(open) });
  s.doc.dispatchEvent(evt('keydown', { key: 'Escape' }));
  s.mq.dispatchEvent(evt('change', { matches: true }));
  s.api.hide();
  assert.deepEqual([calls, main.inert], [[], false]);
  s.mq.dispatchEvent(evt('change', { matches: false }));
  s.button.dispatchEvent(evt('click'));
  s.doc.dispatchEvent(evt('keydown', { key: 'Escape' }));
  s.doc.dispatchEvent(evt('keydown', { key: 'Escape' }));
  assert.deepEqual(calls, [true, false], 'o singură pereche deschis/închis');
});

test('întreruperea: un al doilea tap în timpul deschiderii închide imediat (starea nu așteaptă animația)', () => {
  const s = setup();
  s.button.dispatchEvent(evt('click'));
  s.button.dispatchEvent(evt('click'));
  assert.deepEqual([s.panel.open, s.button.attrs['aria-expanded']], [false, 'false']);
  s.button.dispatchEvent(evt('click'));
  assert.deepEqual([s.panel.open, s.button.attrs['aria-expanded']], [true, 'true']);
});

test('cortina deschisă: `background` devine inert și `onChange` e apelat; la închidere, la trecerea pragului și în destroy se scot', () => {
  const run = (close) => {
    const main = { inert: false };
    const footer = { inert: false };
    const calls = [];
    const s = setup(3, false, { background: [main, footer], onChange: (open) => calls.push(open) });
    s.button.dispatchEvent(evt('click'));
    assert.deepEqual([main.inert, footer.inert, calls], [true, true, [true]], 'deschis');
    close(s);
    assert.deepEqual([main.inert, footer.inert, calls], [false, false, [true, false]], 'închis');
  };
  run((s) => s.button.dispatchEvent(evt('click')));
  run((s) => s.doc.dispatchEvent(evt('keydown', { key: 'Escape' })));
  run((s) => s.mq.dispatchEvent(evt('change', { matches: true })));
  run((s) => s.api.destroy());
});

test('pornire: butonul „Meniu” se arată (hidden=false) și pragul în rem e cel al numărului de elemente', () => {
  const s = setup(3);
  assert.equal(s.button.hidden, false);
  assert.equal(s.mq.query, '(min-width: 70rem)');
  assert.equal(setup(2).mq.query, '(min-width: 30rem)');
});

test('toggle: deschide cu focus pe primul link și aria-expanded=true; al doilea click închide cu focus pe buton', () => {
  const s = setup();
  s.button.dispatchEvent(evt('click'));
  assert.deepEqual([s.panel.open, s.button.attrs['aria-expanded'], s.doc.activeElement], [true, 'true', s.link]);
  s.button.dispatchEvent(evt('click'));
  assert.deepEqual([s.panel.open, s.button.attrs['aria-expanded'], s.doc.activeElement], [false, 'false', s.button]);
});

test('Escape: închide și duce focusul pe buton; închis, nu face nimic; alte taste sunt ignorate', () => {
  const s = setup();
  s.doc.dispatchEvent(evt('keydown', { key: 'Escape' }));
  assert.equal(s.doc.activeElement, null, 'închis: nicio mutare de focus');
  s.button.dispatchEvent(evt('click'));
  s.doc.dispatchEvent(evt('keydown', { key: 'Tab' }));
  assert.equal(s.panel.open, true);
  s.doc.dispatchEvent(evt('keydown', { key: 'Escape' }));
  assert.deepEqual([s.panel.open, s.doc.activeElement], [false, s.button]);
});

test('click pe un link din panou îl închide, fără a muta focusul; click pe zona fără link nu', () => {
  const s = setup();
  s.button.dispatchEvent(evt('click'));
  s.panel.dispatchEvent(evt('click', { target: { closest: () => null } }));
  assert.equal(s.panel.open, true);
  s.panel.dispatchEvent(evt('click', { target: { closest: (sel) => (sel === 'a' ? {} : null) } }));
  assert.equal(s.panel.open, false);
  assert.equal(s.doc.activeElement, s.link, 'focusul nu se mută la link');
});

test('click în afara antetului închide; în interiorul lui nu', () => {
  const s = setup();
  s.button.dispatchEvent(evt('click'));
  s.doc.dispatchEvent(evt('click', { target: s.panel }));
  assert.equal(s.panel.open, true);
  s.doc.dispatchEvent(evt('click', { target: {} }));
  assert.equal(s.panel.open, false);
});

test('trecerea peste prag închide; matches=false (înapoi sub prag) nu face nimic', () => {
  const s = setup();
  s.button.dispatchEvent(evt('click'));
  s.mq.dispatchEvent(evt('change', { matches: false }));
  assert.equal(s.panel.open, true);
  s.mq.dispatchEvent(evt('change', { matches: true }));
  assert.equal(s.panel.open, false);
});

test('a doua inițializare pe același buton întoarce aceeași instanță, fără handlere duble', () => {
  const s = setup();
  let focusCalls = 0;
  const original = s.link.focus;
  s.link.focus = () => { focusCalls++; original(); };
  const again = initNavPanel({ navbar: s.navbar, button: s.button, panel: s.panel, doc: s.doc, win: { matchMedia: () => s.mq }, count: 3 });
  assert.equal(again, s.api);
  s.button.dispatchEvent(evt('click'));
  assert.equal(focusCalls, 1, 'un singur toggle');
  assert.equal(s.panel.open, true, 'două handlere ar fi deschis și închis');
});

test('destroy: scoate handlerele, închide panoul și permite o nouă inițializare', () => {
  const s = setup();
  s.button.dispatchEvent(evt('click'));
  s.api.destroy();
  assert.deepEqual([s.panel.open, s.button.attrs['aria-expanded']], [false, 'false']);
  s.button.dispatchEvent(evt('click'));
  s.doc.dispatchEvent(evt('keydown', { key: 'Escape' }));
  assert.equal(s.panel.open, false, 'click-ul nu mai deschide panoul');
  const fresh = initNavPanel({ navbar: s.navbar, button: s.button, panel: s.panel, doc: s.doc, win: { matchMedia: () => s.mq }, count: 3 });
  assert.notEqual(fresh, s.api);
  s.button.dispatchEvent(evt('click'));
  assert.equal(s.panel.open, true, 'instanța nouă funcționează, o singură dată');
});

test('hide: închide panoul; cu focusul în panou îl mută pe buton, altfel nu atinge focusul; închis, nu face nimic', () => {
  const s = setup();
  s.api.hide();
  assert.equal(s.doc.activeElement, null);
  s.button.dispatchEvent(evt('click'));
  assert.equal(s.doc.activeElement, s.link);
  s.api.hide();
  assert.deepEqual([s.api.isOpen(), s.panel.open, s.doc.activeElement], [false, false, s.button]);
  s.button.dispatchEvent(evt('click'));
  s.doc.activeElement = null;
  s.api.hide();
  assert.equal(s.doc.activeElement, null, 'focusul nu era în panou');
});
