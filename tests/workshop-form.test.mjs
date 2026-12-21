// Lotul 2 (ADR-0027): înscrierea la workshop din pagina /workshopuri/. Contractul câmpului `workshop` (lead-contract.js),
// serverul (parseLead, notifyEmail, handleLead), preselecția din URL (lead-form.js) și numele fișierelor din colecție.
// Fără rețea: fetch fals pentru siteverify și Resend. Datele sunt sintetice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parseWorkshop, workshopDay, WORKSHOP_NEXT, WORKSHOP_MAX_LENGTH, WORKSHOP_UNRECOGNIZED } from '../src/lib/lead-contract.js';
import { preselectWorkshop, validateWorkshopChoice } from '../src/lib/lead-form.js';
import { handleLead, parseLead, notifyEmail } from '../server/lead.js';
import { ORIGIN, NOTIFY_TO, prodEnv } from './lead-helpers.mjs';

const GOOD = { name: 'Ion Popescu', email: 'ion@firmata.ro', interest: 'educatie', message: 'Vin cu o clasă.', gdpr: true };
const ID = 'workshop-2027-01-15';
const hostOf = (url) => new URL(String(url)).hostname;

async function send(body, { raw } = {}) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url: String(url), init });
    if (hostOf(url) === 'challenges.cloudflare.com') return new Response(JSON.stringify({ success: true, hostname: 'sas360.ro' }), { status: 200 });
    return new Response('{}', { status: 200 });
  };
  const pending = [];
  const request = new Request(`${ORIGIN}/api/lead`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': '203.0.113.7' },
    body: raw ?? JSON.stringify({ ...body, turnstileToken: 'tok' }),
  });
  const res = await handleLead(request, prodEnv(), { fetchFn, now: () => new Date('2026-12-14T10:00:00Z'), randomId: () => 'id-1', waitUntil: (p) => pending.push(p), sleep: async () => {} });
  await Promise.all(pending);
  const mails = calls.filter((c) => hostOf(c.url) === 'api.resend.com').map((c) => JSON.parse(c.init.body));
  const notify = mails.find((m) => [m.to].flat().includes(NOTIFY_TO));
  const confirm = mails.find((m) => ![m.to].flat().includes(NOTIFY_TO));
  return { res, json: await res.json(), notify, confirm };
}

test('parseWorkshop: urmatoarea-data și id-uri workshop-AAAA-LL-ZZ[-sufix] cu dată reală', () => {
  for (const ok of [WORKSHOP_NEXT, ID, 'workshop-2026-12-11', 'workshop-2028-02-29', `${ID}-b`, `${ID}-dim2`, `${ID}-dimineata`]) assert.equal(parseWorkshop(ok), ok, ok);
});

test('parseWorkshop: sufixul are 1–12 caractere: 12 acceptat, 13 respins; maximul rămâne sub limita de 40', () => {
  const twelve = `${ID}-${'a'.repeat(12)}`;
  assert.equal(parseWorkshop(twelve), twelve);
  assert.ok(twelve.length <= WORKSHOP_MAX_LENGTH, `${twelve.length}`);
  assert.equal(parseWorkshop(`${ID}-${'a'.repeat(13)}`), null);
});

test('parseWorkshop: tip, lungime, format și dată reală; comparație exactă', () => {
  const bad = [
    undefined, null, 5, true, {}, [], [ID], ['urmatoarea-data'], '', ' ',
    ` ${ID}`, `${ID} `, `${ID}\n`, `${ID}\r\nBcc: x@y.z`, ID.toUpperCase(), 'URMATOAREA-DATA', 'urmatoarea-data ',
    'workshop-2027-02-30', 'workshop-2027-13-01', 'workshop-2027-00-10', 'workshop-2027-01-32', 'workshop-2027-1-5', 'workshop-27-01-15',
    'workshop-2027-02-29', // 2027 nu e an bisect
    `${ID}-`, `${ID}-ABC`, `${ID}-prea-lung-sufix`, `${ID}-1234567890123`, `${ID}--b`,
    '<script>alert(1)</script>', `${ID}<b>`, 'workshop-2027-01-15\u200b', `workshop-2027-01-15\u202e`, 'workshop-２０２７-01-15',
    'scanare-3d-robotica-masuratori-2026-12-11', '../workshop-2027-01-15', `${ID}/../x`,
    `${ID}-b`.padEnd(WORKSHOP_MAX_LENGTH + 1, 'x'), 'a'.repeat(5000),
  ];
  for (const value of bad) assert.equal(parseWorkshop(value), null, JSON.stringify(value));
  assert.equal(workshopDay(ID), '2027-01-15');
  assert.equal(workshopDay(`${ID}-b`), '2027-01-15');
  assert.equal(workshopDay(WORKSHOP_NEXT), null);
  assert.equal(workshopDay('x'), null);
});

test('parseLead: workshop doar la interest=educatie; altfel sau cu valoare invalidă se IGNORĂ (ca service), cererea nu se respinge', () => {
  assert.equal(parseLead({ ...GOOD, workshop: ID }).lead.workshop, ID);
  assert.equal(parseLead({ ...GOOD, workshop: WORKSHOP_NEXT }).lead.workshop, WORKSHOP_NEXT);
  assert.equal(parseLead(GOOD).lead.workshop, null);
  for (const interest of ['oferta', 'colaborare', 'altceva']) {
    const r = parseLead({ ...GOOD, interest, workshop: ID });
    assert.equal(r.ok, true);
    assert.equal(r.lead.workshop, null, interest);
  }
  // Lipsă sau null: nimic trimis. O valoare trimisă, dar invalidă: cererea se acceptă, valoarea nu se păstrează, rămâne marcajul.
  assert.equal(parseLead({ ...GOOD, workshop: null }).lead.workshop, null);
  for (const workshop of [5, [], {}, [ID], `${ID}\n`, 'workshop-2027-02-30', '<img src=x onerror=1>', 'a'.repeat(100_000)]) {
    const r = parseLead({ ...GOOD, workshop });
    assert.equal(r.ok, true, JSON.stringify(workshop)?.slice(0, 40));
    assert.equal(r.lead.workshop, WORKSHOP_UNRECOGNIZED);
  }
  // La alt interes valoarea se ignoră, chiar dacă e invalidă.
  assert.equal(parseLead({ ...GOOD, interest: 'oferta', workshop: 'x' }).lead.workshop, null);
});

test('notifyEmail: subiectele din ciornă și rândul „Workshop”; fără workshop, subiectul și corpul rămân ca înainte', () => {
  const dated = notifyEmail({ ...parseLead({ ...GOOD, workshop: ID }).lead, id: 'x', consentAt: 't' });
  assert.equal(dated.subject, '[sas360] Înscriere workshop (2027-01-15): Ion Popescu');
  assert.ok(dated.text.split('\n').includes(`Workshop: ${ID}`));
  const next = notifyEmail({ ...parseLead({ ...GOOD, workshop: WORKSHOP_NEXT }).lead, id: 'x', consentAt: 't' });
  assert.equal(next.subject, '[sas360] Interes workshop, fără dată: Ion Popescu');
  assert.match(next.text, /^Workshop: fără dată/m);
  const plain = notifyEmail({ ...parseLead(GOOD).lead, id: 'x', consentAt: 't' });
  assert.equal(plain.subject, '[sas360] Cerere nouă (educatie): Ion Popescu');
  assert.doesNotMatch(plain.text, /^Workshop:/m);
});

test('notifyEmail: injecție în subiect (CR/LF, invizibile, nume lung) nu produce antete și nu depășește 180', () => {
  const evil = { ...GOOD, workshop: ID, name: 'Ion\r\nBcc: atacator@example.org\u2028X' };
  const parsed = parseLead(evil);
  // Numele cu CR/LF fie se respinge, fie ajunge pe un singur rând; în ambele cazuri subiectul nu are linii noi.
  if (parsed.ok) {
    const { subject } = notifyEmail({ ...parsed.lead, id: 'x', consentAt: 't' });
    assert.doesNotMatch(subject, /[\r\n\u2028\u2029]/);
  } else assert.equal(parsed.error, 'name');
  const hand = notifyEmail({ ...parseLead({ ...GOOD, workshop: ID }).lead, name: 'A\r\nBcc: x@y.z'.repeat(40), id: 'x', consentAt: 't' });
  assert.doesNotMatch(hand.subject, /[\r\n]/);
  assert.ok(hand.subject.length <= 180);
  // Un lead construit în altă parte, cu workshop nevalidat, nu poate aduce linii noi în subiect sau în rândul din corp.
  const raw = notifyEmail({ ...parseLead(GOOD).lead, workshop: `${ID}\r\nBcc: x@y.z`, id: 'x', consentAt: 't' });
  assert.doesNotMatch(raw.subject, /[\r\n]/);
});

test('handleLead de capăt la capăt: subiectul, rândul din corp, câmp duplicat, workshop cu alt interes; confirmarea neschimbată', async () => {
  const withWs = await send({ ...GOOD, workshop: ID });
  assert.equal(withWs.res.status, 200);
  assert.equal(withWs.notify.subject, '[sas360] Înscriere workshop (2027-01-15): Ion Popescu');
  assert.ok(withWs.notify.text.split('\n').includes(`Workshop: ${ID}`));

  const withoutDate = await send({ ...GOOD, workshop: WORKSHOP_NEXT });
  assert.equal(withoutDate.notify.subject, '[sas360] Interes workshop, fără dată: Ion Popescu');

  // Câmp duplicat în JSON: câștigă ultimul (JSON.parse); valoarea rămâne validată.
  const dup = await send(null, { raw: `{"name":"Ion Popescu","email":"ion@firmata.ro","interest":"educatie","message":"m","gdpr":true,"workshop":"${ID}","workshop":"x\\r\\nBcc: a@b.c","turnstileToken":"tok"}` });
  assert.equal(dup.res.status, 200);
  assert.ok(dup.notify.text.split('\n').includes('Workshop: valoare nerecunoscută'));
  assert.doesNotMatch(dup.notify.text, /Bcc:|x\r/);
  assert.equal(dup.notify.subject, '[sas360] Cerere nouă (educatie): Ion Popescu');

  const otherInterest = await send({ ...GOOD, interest: 'oferta', workshop: ID });
  assert.equal(otherInterest.notify.subject, '[sas360] Cerere nouă (oferta): Ion Popescu');
  assert.doesNotMatch(otherInterest.notify.text, /^Workshop:/m);

  const wrongType = await send({ ...GOOD, workshop: { id: ID } });
  assert.equal(wrongType.res.status, 200);
  assert.ok(wrongType.notify.text.split('\n').includes('Workshop: valoare nerecunoscută'));

  // Valoare invalidă: cererea se acceptă, valoarea primită nu apare nicăieri în email și nu se loghează.
  const secret = 'valoare-unica-QZX7-workshop-gresit';
  const logged = [];
  const origLog = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  for (const k of Object.keys(origLog)) console[k] = (...a) => logged.push(a.map(String).join(' '));
  let bad;
  try {
    bad = await send({ ...GOOD, workshop: secret });
  } finally {
    Object.assign(console, origLog);
  }
  assert.equal(bad.res.status, 200);
  assert.equal(bad.json.ok, true);
  assert.ok(bad.notify.text.split('\n').includes('Workshop: valoare nerecunoscută'));
  assert.equal(bad.notify.subject, '[sas360] Cerere nouă (educatie): Ion Popescu');
  assert.ok(!JSON.stringify(bad.notify).includes('QZX7'), 'valoarea nu apare în notificare');
  assert.ok(!JSON.stringify(bad.confirm).includes('QZX7'), 'valoarea nu apare în confirmare');
  assert.ok(!logged.join('\n').includes('QZX7'), 'valoarea nu se loghează');

  // Confirmarea către vizitator: identică cu și fără workshop (text fix).
  const plain = await send(GOOD);
  assert.ok(withWs.confirm && plain.confirm);
  assert.equal(withWs.confirm.subject, plain.confirm.subject);
  assert.equal(withWs.confirm.text, plain.confirm.text);
  assert.equal(withWs.confirm.html, plain.confirm.html);
  assert.doesNotMatch(String(withWs.confirm.text) + String(withWs.confirm.html), /workshop-2027/);
});

test('preselectWorkshop: doar valori din lista paginii, comparație exactă; URL malițios nu trece', () => {
  const allowed = ['', ID, WORKSHOP_NEXT];
  assert.equal(preselectWorkshop(`?workshop=${ID}`, allowed), ID);
  assert.equal(preselectWorkshop(`?workshop=${WORKSHOP_NEXT}`, allowed), WORKSHOP_NEXT);
  assert.equal(preselectWorkshop('?workshop=', allowed), null);
  assert.equal(preselectWorkshop('', allowed), null);
  assert.equal(preselectWorkshop('?workshop=workshop-2026-12-11', allowed), null, 'workshop trecut sau absent din listă');
  for (const evil of [`${ID} `, ID.toUpperCase(), `${ID}%0d%0aBcc:x@y.z`, '<script>alert(1)</script>', '%3Cimg%20src=x%3E', `${ID}x`, 'a'.repeat(5000), '__proto__', 'constructor']) {
    assert.equal(preselectWorkshop(`?workshop=${evil}`, allowed), null, evil.slice(0, 30));
  }
  // Parametru dublat: primul contează (URLSearchParams.get), și tot trebuie să fie din listă.
  assert.equal(preselectWorkshop(`?workshop=x&workshop=${ID}`, allowed), null);
  // Lista fără workshopuri: doar opțiunea fără dată.
  assert.equal(preselectWorkshop(`?workshop=${ID}`, [WORKSHOP_NEXT]), null);
  assert.equal(preselectWorkshop(`?workshop=${WORKSHOP_NEXT}`, [WORKSHOP_NEXT]), WORKSHOP_NEXT);
});

test('validateWorkshopChoice: gol, necunoscut sau tip greșit => eroare „workshop”', () => {
  const allowed = ['', ID, WORKSHOP_NEXT];
  assert.deepEqual(validateWorkshopChoice(ID, allowed), []);
  assert.deepEqual(validateWorkshopChoice(WORKSHOP_NEXT, allowed), []);
  for (const v of ['', 'x', null, undefined, 5, ['x'], 'workshop-2026-12-11']) assert.deepEqual(validateWorkshopChoice(v, allowed), ['workshop'], String(v));
});

test('colecția workshops: numele fișierului dă un id valid pentru contract (build-ul pică altfel)', () => {
  const dir = new URL('../src/content/workshops/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.md'));
  assert.ok(files.length > 0);
  for (const f of files) {
    const id = f.replace(/\.(ro|en)\.md$/, '');
    assert.notEqual(parseWorkshop(id), null, f);
    assert.notEqual(id, WORKSHOP_NEXT);
    // Ziua din nume = data din frontmatter (altfel subiectul emailului ar minți).
    const data = /^data: (\d{4}-\d{2}-\d{2})$/m.exec(readFileSync(new URL(f, dir), 'utf8'))?.[1];
    assert.equal(workshopDay(id), data, f);
  }
});
