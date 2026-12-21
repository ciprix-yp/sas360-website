// Calendarul workshopurilor: modulul pur (src/lib/workshops.ts), schema colecției, poarta de conținut, Event JSON-LD.
// Datele din teste sunt sintetice: în conținut nu există workshopuri viitoare inventate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { z } from 'astro/zod';
import { bucharestDay, dateParts, eventEligible, groupWorkshops, isUpcoming, timeRange } from '../src/lib/workshops.ts';
import { makeSchemas } from '../src/lib/content-schemas.ts';
import { gateProblems, isPublishable, selectContent } from '../src/lib/content-gate.ts';
import { event, serializeJsonLd } from '../src/lib/seo.ts';

const schema = makeSchemas(() => z.string()).workshops;
const w = (data, extra = {}) => ({ data, title: `W ${data}`, ...extra });
const valid = {
  slug: 'test-workshop',
  title: 'Test',
  description: 'Descriere',
  sursa: 'derivat',
  stare: 'de-validat',
  data: '2027-03-04',
  loc: 'Sala X',
  pentruCine: 'Elevi',
  participare: 'Gratuită',
  inscrieri: 'deschis',
  rezumat: 'Rezumat',
};

test('bucharestDay: ziua din Europe/Bucharest, nu din UTC (iarnă, EET = UTC+2)', () => {
  assert.equal(bucharestDay(new Date('2026-12-10T21:59:59Z')), '2026-12-10');
  assert.equal(bucharestDay(new Date('2026-12-10T22:00:00Z')), '2026-12-11', 'miezul nopții la București, UTC încă 10');
  assert.equal(bucharestDay(new Date('2026-12-11T21:59:59Z')), '2026-12-11');
});

test('bucharestDay: ora de vară (EEST = UTC+3) și trecerile de oră', () => {
  assert.equal(bucharestDay(new Date('2026-07-10T20:59:59Z')), '2026-07-10');
  assert.equal(bucharestDay(new Date('2026-07-10T21:00:00Z')), '2026-07-11');
  // Trecerea la ora de vară: 29.03.2026, la 03:00 ceasul sare la 04:00 (01:00 UTC).
  assert.equal(bucharestDay(new Date('2026-03-28T21:59:59Z')), '2026-03-28');
  assert.equal(bucharestDay(new Date('2026-03-28T22:00:00Z')), '2026-03-29');
  assert.equal(bucharestDay(new Date('2026-03-29T20:59:59Z')), '2026-03-29');
  assert.equal(bucharestDay(new Date('2026-03-29T21:00:00Z')), '2026-03-30');
  // Trecerea la ora de iarnă: 25.10.2026 (01:00 UTC): ziua începe la 21:00 UTC pe 24.10 (EEST), se încheie la 22:00 UTC pe 25.10 (EET).
  assert.equal(bucharestDay(new Date('2026-10-24T21:00:00Z')), '2026-10-25');
  assert.equal(bucharestDay(new Date('2026-10-25T21:59:59Z')), '2026-10-25');
  assert.equal(bucharestDay(new Date('2026-10-25T22:00:00Z')), '2026-10-26');
});

test('bucharestDay: schimbarea anului și data invalidă', () => {
  assert.equal(bucharestDay(new Date('2026-12-31T22:00:00Z')), '2027-01-01');
  assert.throws(() => bucharestDay(new Date('nu-e-data')), RangeError);
});

test('isUpcoming: ziua evenimentului încă e „ce urmează”; ziua următoare nu', () => {
  assert.equal(isUpcoming('2026-12-11', '2026-12-10'), true);
  assert.equal(isUpcoming('2026-12-11', '2026-12-11'), true, 'ziua evenimentului');
  assert.equal(isUpcoming('2026-12-11', '2026-12-12'), false);
  assert.equal(isUpcoming('2027-01-01', '2026-12-31'), true, 'peste an');
  assert.throws(() => isUpcoming('11.12.2026', '2026-12-11'), RangeError);
  assert.throws(() => isUpcoming('2026-12-11', ''), RangeError);
});

test('limita la miezul nopții: UTC încă pe 10, București deja pe 11', () => {
  const now = new Date('2026-12-10T22:30:00Z');
  const today = bucharestDay(now);
  assert.equal(today, '2026-12-11');
  // Un workshop din 10 decembrie a trecut la București, deși în UTC ziua de 10 încă n-a ieșit.
  assert.equal(isUpcoming('2026-12-10', today), false);
  assert.equal(isUpcoming('2026-12-11', today), true);
});

test('groupWorkshops: calendar gol', () => {
  assert.deepEqual(groupWorkshops([], '2026-12-21'), { upcoming: [], past: [] });
});

test('groupWorkshops: un singur eveniment, viitor sau trecut', () => {
  assert.deepEqual(groupWorkshops([w('2027-01-15')], '2026-12-21'), { upcoming: [w('2027-01-15')], past: [] });
  assert.deepEqual(groupWorkshops([w('2026-12-11')], '2026-12-21'), { upcoming: [], past: [w('2026-12-11')] });
});

test('groupWorkshops: mai multe, în orice ordine de intrare; viitor crescător, trecut descrescător, azi în „ce urmează”', () => {
  const items = [w('2027-02-01'), w('2026-11-05'), w('2026-12-21'), w('2026-12-11'), w('2027-01-10')];
  const { upcoming, past } = groupWorkshops(items, '2026-12-21');
  assert.deepEqual(upcoming.map((x) => x.data), ['2026-12-21', '2027-01-10', '2027-02-01']);
  assert.deepEqual(past.map((x) => x.data), ['2026-12-11', '2026-11-05']);
  assert.equal(items.length, 5, 'intrarea nu se modifică');
});

test('groupWorkshops: același workshop trece din viitor în trecut când se schimbă ziua', () => {
  const items = [w('2026-12-22')];
  assert.equal(groupWorkshops(items, bucharestDay(new Date('2026-12-22T21:59:00Z'))).upcoming.length, 1);
  assert.equal(groupWorkshops(items, bucharestDay(new Date('2026-12-22T22:00:00Z'))).upcoming.length, 0);
});

test('dateParts: română, fără ICU; respinge zile inexistente', () => {
  assert.deepEqual(dateParts('2026-12-11'), { day: '11', month: 'dec.', monthLong: 'decembrie', year: '2026', weekday: 'vineri', long: '11 decembrie 2026' });
  assert.equal(dateParts('2027-03-04').long, '4 martie 2027');
  assert.equal(dateParts('2028-02-29').weekday, 'marți', 'an bisect');
  assert.throws(() => dateParts('2027-02-29'), RangeError);
  assert.throws(() => dateParts('2027-13-01'), RangeError);
  assert.throws(() => dateParts('x'), RangeError);
});

test('timeRange: fără oră, doar început, interval', () => {
  assert.equal(timeRange(), null);
  assert.equal(timeRange(undefined, '12:00'), null);
  assert.equal(timeRange('11:00'), '11:00');
  assert.equal(timeRange('11:00', '12:00'), '11:00 – 12:00');
});

test('eventEligible: doar viitor și cu toate câmpurile cerute', () => {
  const full = { data: '2027-01-15', title: 'T', rezumat: 'D', loc: 'L', localitate: 'Satu Mare' };
  assert.equal(eventEligible(full, '2026-12-21'), true);
  assert.equal(eventEligible(full, '2027-01-15'), true, 'ziua evenimentului');
  assert.equal(eventEligible(full, '2027-01-16'), false, 'trecut');
  assert.equal(eventEligible({ ...full, localitate: undefined }, '2026-12-21'), false);
  assert.equal(eventEligible({ ...full, loc: '  ' }, '2026-12-21'), false);
  assert.equal(eventEligible({ ...full, rezumat: '' }, '2026-12-21'), false);
});

test('Event JSON-LD: câmpurile cerute, fără stradă, organizator prin @id; câmp gol aruncă', () => {
  const node = event({ name: 'N', description: 'D', startDate: '2027-01-15T10:00:00', locationName: 'L', locality: 'Satu Mare', url: 'https://sas360.ro/workshopuri/' });
  assert.equal(node['@type'], 'Event');
  assert.equal(node.startDate, '2027-01-15T10:00:00');
  assert.deepEqual(node.location.address, { '@type': 'PostalAddress', addressLocality: 'Satu Mare', addressCountry: 'RO' });
  assert.deepEqual(node.organizer, { '@id': 'https://sas360.ro/#business' });
  assert.doesNotMatch(serializeJsonLd(node), /streetAddress|postalCode/);
  for (const field of ['name', 'description', 'startDate', 'locationName', 'locality', 'url']) {
    const input = { name: 'N', description: 'D', startDate: '2027-01-15', locationName: 'L', locality: 'S', url: 'https://sas360.ro/workshopuri/', [field]: ' ' };
    assert.throws(() => event(input), (err) => err instanceof Error && err.message.includes(`event: ${field} `), field);
  }
});

test('schema workshops: acceptă un workshop valid, cu sau fără oră', () => {
  assert.equal(schema.safeParse(valid).success, true);
  assert.equal(schema.safeParse({ ...valid, oraStart: '11:00', oraSfarsit: '12:30' }).success, true);
  assert.equal(schema.safeParse({ ...valid, oraStart: '09:00' }).success, true);
  assert.equal(schema.safeParse({ ...valid, data: new Date('2027-03-04T00:00:00Z') }).success, true, 'data YAML nequotată');
});

test('schema workshops: respinge câmpuri lipsă, valori greșite și ore incoerente', () => {
  for (const field of ['slug', 'title', 'description', 'sursa', 'stare', 'data', 'loc', 'pentruCine', 'participare', 'inscrieri', 'rezumat']) {
    const { [field]: _omitted, ...rest } = valid;
    assert.equal(schema.safeParse(rest).success, false, `fără ${field}`);
  }
  const bad = [
    { data: '2027-02-30' },
    { data: '4 martie 2027' },
    { inscrieri: 'închis' },
    { oraStart: '24:00' },
    { oraStart: '9:00' },
    { oraSfarsit: '12:00' },
    { oraStart: '12:00', oraSfarsit: '11:00' },
    { oraStart: '12:00', oraSfarsit: '12:00' },
    { stare: 'aprobat' },
    { aprobatLa: '2026-12-21' },
    { loc: '' },
  ];
  for (const patch of bad) assert.equal(schema.safeParse({ ...valid, ...patch }).success, false, JSON.stringify(patch));
  assert.equal(schema.safeParse({ ...valid, stare: 'aprobat', aprobatLa: '2026-12-21' }).success, true);
});

test('poarta de conținut: în producție ciornele workshops nu se listează, fără să pice build-ul când lista rămâne goală', () => {
  const draft = { collection: 'workshops', key: 'a', lang: 'ro', stare: 'de-validat' };
  const approved = { ...draft, key: 'b', stare: 'aprobat' };
  assert.equal(isPublishable(draft, 'production'), false);
  assert.equal(isPublishable(approved, 'production'), true);
  assert.equal(isPublishable(draft, 'preview'), true);
  assert.equal(isPublishable(draft, 'local'), true);
  const page = { collection: 'pages', key: 'education', lang: 'ro', stare: 'aprobat' };
  const routes = { education: { ro: { path: '/workshopuri/', status: 'live' }, en: { path: '/en/workshops/', status: 'planned' } } };
  assert.deepEqual(selectContent([page, draft, approved], 'workshops', 'ro', 'production', routes).map((e) => e.key), ['b']);
  assert.deepEqual(gateProblems([page], 'production', routes), [],'rută live, zero workshopuri aprobate: nu e eroare');
  assert.equal(gateProblems([{ ...page, stare: 'de-validat' }], 'production', routes).length, 1, 'pagina neaprobată rămâne blocată');
});

test('pagina Workshopuri: calendarul grupează la build și se corectează în browser cu aceeași funcție', () => {
  const src = readFileSync(new URL('../src/pages/workshopuri.astro', import.meta.url), 'utf8');
  assert.match(src, /groupWorkshops\(workshops, today\)/);
  assert.equal((src.match(/bucharestDay(?:OrNull)?\(new Date\(\)\)/g) ?? []).length, 2, 'la build și în browser');
  // Lotul 2: înscrierea e formularul din pagină; linkurile duc la #inscriere și preselectează workshopul.
  assert.match(src, /registerHref\(/, 'linkurile se construiesc cu registerHref din src/lib/workshops.ts');
  assert.match(readFileSync(new URL('../src/lib/workshops.ts', import.meta.url), 'utf8'), /`\?workshop=\$\{[^`]*\}#inscriere`/);
  assert.match(src, /<CaptureForm lang=\{lang\} variant="workshop" workshops=\{formWorkshops\} \/>/);
  assert.match(src, /hidden=\{upcoming\.length > 0\}/, 'mesajul „nu există evenimente viitoare” e în HTML-ul de build');
});
