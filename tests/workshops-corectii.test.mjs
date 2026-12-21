// Workshopuri, lotul de corecturi: ordinea la aceeași zi (A4), offset-ul din JSON-LD (A5), butonul din hero care duce la primul
// workshop încă deschis (A1) și contractele pe sursă ale corecției din browser (mutațiile M4b, M7, M8 din QA: fiecare linie
// din scripturi e legată de un test care pică fără ea). Datele sunt sintetice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareWorkshops, firstOpenWorkshop, groupWorkshops, partitionExpired, registerHref, startDateIso } from '../src/lib/workshops.ts';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const w = (id, data, extra = {}) => ({ id, formId: id, data, inscrieri: 'deschis', ...extra });

test('A4: la aceeași dată, ordinea e oraStart, apoi id; fără oră înaintea celor cu oră', () => {
  const items = [w('workshop-2027-01-10-b', '2027-01-10', { oraStart: '14:00' }), w('z', '2027-01-10', { oraStart: '09:00' }), w('workshop-2027-01-10-a', '2027-01-10', { oraStart: '14:00' }), w('fara-ora', '2027-01-10'), w('mai-devreme', '2027-01-09', { oraStart: '18:00' })];
  const { upcoming } = groupWorkshops(items, '2026-12-21');
  assert.deepEqual(upcoming.map((x) => x.id), ['mai-devreme', 'fara-ora', 'z', 'workshop-2027-01-10-a', 'workshop-2027-01-10-b']);
  // Ordinea nu depinde de ordinea de intrare.
  assert.deepEqual(groupWorkshops([...items].reverse(), '2026-12-21').upcoming.map((x) => x.id), upcoming.map((x) => x.id));
  assert.ok(compareWorkshops({ data: '2027-01-10', oraStart: '09:00' }, { data: '2027-01-10', oraStart: '10:00' }) < 0);
  assert.equal(compareWorkshops({ data: '2027-01-10', id: 'a' }, { data: '2027-01-10', id: 'a' }), 0);
});

test('A4: „au avut loc” e ordinea inversă, la aceeași zi ora descrescător', () => {
  const items = [w('a', '2026-12-01', { oraStart: '09:00' }), w('b', '2026-12-01', { oraStart: '15:00' }), w('c', '2026-11-30')];
  assert.deepEqual(groupWorkshops(items, '2026-12-21').past.map((x) => x.id), ['b', 'a', 'c']);
});

test('A5: startDate cu offset Europe/Bucharest, +02:00 iarna și +03:00 vara', () => {
  assert.equal(startDateIso('2027-01-15', '11:00'), '2027-01-15T11:00:00+02:00');
  assert.equal(startDateIso('2027-07-15', '11:00'), '2027-07-15T11:00:00+03:00');
  assert.equal(startDateIso('2027-01-15'), '2027-01-15', 'fără oră rămâne doar data');
  // Zilele de trecere: 28.03.2027 (03:00 -> 04:00) și 31.10.2027 (04:00 -> 03:00).
  assert.equal(startDateIso('2027-03-28', '02:30'), '2027-03-28T02:30:00+02:00');
  assert.equal(startDateIso('2027-03-28', '04:30'), '2027-03-28T04:30:00+03:00');
  assert.equal(startDateIso('2027-10-31', '02:30'), '2027-10-31T02:30:00+03:00');
  assert.equal(startDateIso('2027-10-31', '05:00'), '2027-10-31T05:00:00+02:00');
  assert.equal(startDateIso('2027-10-31', '03:30'), '2027-10-31T03:30:00+03:00', 'ora repetată: prima apariție');
  assert.equal(startDateIso('2027-03-28', '03:30'), '2027-03-28T03:30:00+02:00', 'ora inexistentă: ora de iarnă');
  assert.throws(() => startDateIso('15.01.2027', '11:00'), RangeError);
  assert.throws(() => startDateIso('2027-01-15', '25:00'), RangeError);
});

test('A5: pagina folosește startDateIso pentru JSON-LD', () => {
  assert.match(read('src/pages/workshopuri.astro'), /startDate: startDateIso\(w\.data, w\.oraStart\)/);
});

test('A1: butonul din hero duce la primul workshop încă deschis, nu la primul din listă', () => {
  const items = [w('workshop-2027-03-01', '2027-03-01'), w('workshop-2027-01-10', '2027-01-10', { inscrieri: 'complet' }), w('workshop-2027-02-01', '2027-02-01'), w('workshop-2026-12-01', '2026-12-01')];
  assert.equal(firstOpenWorkshop(items, '2026-12-21')?.formId, 'workshop-2027-02-01', 'sare peste „complet” și peste trecut');
  // După ce expiră cel din față, linkul trece la următorul deschis.
  assert.equal(firstOpenWorkshop(items, '2027-02-02')?.formId, 'workshop-2027-03-01');
  assert.equal(firstOpenWorkshop(items, '2027-02-01')?.formId, 'workshop-2027-02-01', 'ziua evenimentului încă e deschisă');
});

test('A1: când nu mai e niciun workshop deschis, href-ul revine la urmatoarea-data', () => {
  const items = [w('workshop-2027-01-10', '2027-01-10')];
  assert.equal(firstOpenWorkshop(items, '2027-01-11'), undefined);
  assert.equal(firstOpenWorkshop([w('workshop-2027-01-10', '2027-01-10', { inscrieri: 'complet' })], '2026-12-21'), undefined);
  assert.equal(registerHref(firstOpenWorkshop(items, '2027-01-11')?.formId), '?workshop=urmatoarea-data#inscriere');
  assert.equal(registerHref('workshop-2027-01-10'), '?workshop=workshop-2027-01-10#inscriere');
  assert.equal(registerHref(), '?workshop=urmatoarea-data#inscriere');
});

test('partitionExpired: ce a trecut iese, fără zi rămâne, ziua de azi rămâne', () => {
  const items = [{ day: '2026-12-20' }, { day: '2026-12-21' }, { day: undefined }, { day: '2027-01-01' }];
  const { keep, expired } = partitionExpired(items, '2026-12-21');
  assert.deepEqual(expired, [{ day: '2026-12-20' }]);
  assert.equal(keep.length, 3);
});

const pageScript = () => {
  const src = read('src/pages/workshopuri.astro');
  // nosemgrep: javascript.lang.security.audit.unknown-value-with-script-tag.unknown-value-with-script-tag -- fals pozitiv: test care taie textul sursei .astro, nu produce HTML
  return src.slice(src.lastIndexOf('<script>'));
};

test('A1 (M4b): scriptul din hero setează href-ul din primul workshop deschis rămas, la fiecare corecție', () => {
  const script = pageScript();
  assert.ok(script.includes('firstOpenWorkshop(left, today)'), 'primul deschis dintre cele rămase');
  assert.ok(script.includes("main.setAttribute('href', registerHref(first?.formId));"), 'href-ul se setează mereu, nu doar la „niciunul”');
  assert.ok(script.includes('if (first === undefined) main.textContent = main.dataset.emptyLabel ?? main.textContent;'), 'eticheta de rezervă doar când nu mai e niciunul');
  assert.ok(read('src/pages/workshopuri.astro').includes('const mainHref = registerHref(firstOpenWorkshop(upcoming, today)?.formId);'), 'la randare: același primul deschis');
});

test('M8: corecția din browser există: workshopurile expirate se mută în „au avut loc” cu aceeași funcție ca la build', () => {
  const script = pageScript();
  assert.ok(script.includes("const { expired } = partitionExpired(Array.from(upcomingList.querySelectorAll<HTMLElement>('li[data-ws-day]'), (li) => ({ li, day: li.dataset.wsDay })), today);"));
  assert.ok(script.includes('for (const { li } of expired) {'));
  assert.ok(script.includes('pastList.insertBefore(li, before);'));
  assert.ok(script.includes("li.querySelector('[data-ws-actions]')?.remove();"), 'butonul de înscriere dispare');
  assert.ok(script.includes('const today = bucharestDay(new Date());'));
});

test('M7: opțiunea expirată iese din formular în browser', () => {
  const src = read('src/components/CaptureFormScript.astro');
  assert.ok(src.includes('for (const { option } of partitionExpired(Array.from(workshopSelect.options, (option) => ({ option, day: option.dataset.wsDay })), today).expired) option.remove();'), 'opțiunea expirată se scoate efectiv');
});

test('li din calendar poartă id-ul și starea pentru corecția din hero', () => {
  assert.ok(read('src/pages/workshopuri.astro').includes('<li class="ws-item" data-ws-day={w.data} data-ws-form={w.formId} data-ws-status={w.inscrieri}>'));
});
