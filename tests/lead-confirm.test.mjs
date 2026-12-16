// Confirmarea catre vizitator: dupa o notificare reusita, best-effort prin waitUntil, text fix RO/EN, dedupe prin
// cheia de idempotenta Resend (24 h). Nicio cerere reala: fetch e fals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { handleLead, normalizeEmail, confirmEmail } from '../server/lead.js';
import { buildConfirmEmail, confirmIdempotencyKey, CONFIRM_FIRM, CONFIRM_COLORS } from '../server/confirm-email.js';
import { emptyFirmFields, firmFileValues, FIRMA_STRADA_NUME } from '../src/lib/firm.js';
import { normalizeForMatch } from '../src/lib/build-guards.js';
import { decodeEntities, htmlText } from './html-helpers.mjs';
import { NOTIFY_TO, ORIGIN, PROD_HOSTNAME, prodEnv } from './lead-helpers.mjs';

const NOW = new Date('2026-12-02T10:00:00.000Z');
const VISITOR = 'ion@firmata.ro';

const body = (over = {}) => ({
  name: 'Ion Popescu', email: VISITOR, interest: 'oferta', message: 'Mesaj', company: 'Firma SRL', gdpr: true, turnstileToken: 'tok', hp_x7: '', ...over,
});
const req = (payload = body(), origin = ORIGIN) =>
  new Request(`${origin}/api/lead`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, 'CF-Connecting-IP': '203.0.113.7' },
    body: JSON.stringify(payload),
  });
const hostOf = (url) => new URL(String(url)).hostname;
const sha = (s) => createHash('sha256').update(s).digest('hex');

/** `resend(call)`: call = { body, raw, key, kind }; intoarce Response sau arunca. kind = 'notify' | 'confirm'. */
function setup({ env = {}, resend } = {}) {
  const calls = [];
  const fetchFn = async (url, init) => {
    if (hostOf(url) === 'challenges.cloudflare.com') {
      return new Response(JSON.stringify({ success: true, hostname: PROD_HOSTNAME }), { status: 200 });
    }
    if (hostOf(url) !== 'api.resend.com') throw new Error(`fetch neasteptat: ${url}`);
    const parsed = JSON.parse(init.body);
    const call = { body: parsed, raw: init.body, key: init.headers['Idempotency-Key'], kind: parsed.to[0] === NOTIFY_TO ? 'notify' : 'confirm' };
    calls.push(call);
    return resend ? resend(call) : new Response('{}', { status: 200 });
  };
  const pending = [];
  const sleeps = [];
  let n = 0;
  const fullEnv = prodEnv(env);
  const deps = { fetchFn, now: () => NOW, randomId: () => `id-${(n += 1)}`, waitUntil: (p) => pending.push(p), sleep: async (ms) => void sleeps.push(ms) };
  /** Intoarce raspunsul DUPA handleLead, fara sa astepte waitUntil; `settle()` asteapta lucrul din fundal. */
  const run = async (request = req()) => {
    const res = await handleLead(request, fullEnv, deps);
    return { res, json: await res.json(), settle: () => Promise.all(pending) };
  };
  return { calls, run, sleeps };
}

/** Captureaza tot ce se scrie in console in timpul rularii. */
async function capture(fn) {
  const lines = [];
  const saved = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(saved)) console[k] = (...a) => lines.push([k, a.map(String).join(' ')]);
  try {
    return { result: await fn(), lines };
  } finally {
    Object.assign(console, saved);
  }
}

test('confirmarea pleaca DUPA notificare, in fundal: raspunsul nu asteapta confirmarea', async () => {
  const s = setup();
  const { res, json, settle } = await s.run();
  assert.equal(res.status, 200);
  assert.deepEqual(json, { ok: true });
  assert.deepEqual(s.calls.map((c) => c.kind), ['notify'], 'la momentul raspunsului a plecat doar notificarea');
  await settle();
  assert.deepEqual(s.calls.map((c) => c.kind), ['notify', 'confirm']);
});

test('confirmare: un singur destinatar (vizitatorul), Reply-To firma, antete anti-raspuns, text + html, RO implicit', async () => {
  const s = setup();
  await (await s.run()).settle();
  const c = s.calls[1].body;
  assert.deepEqual(c.to, [VISITOR]);
  assert.equal(c.reply_to, NOTIFY_TO);
  assert.deepEqual(c.headers, { 'Auto-Submitted': 'auto-generated', 'X-Auto-Response-Suppress': 'All' });
  assert.equal(c.subject, 'Am primit mesajul tău – SAS 360');
  assert.ok(c.text.split('\n').includes(`Am primit mesajul tău. Îți mulțumim că ne-ai scris. Îți vom răspunde în cel mult două zile lucrătoare, de la adresa ${NOTIFY_TO}, pentru a clarifica solicitarea și următorul pas.`));
  assert.ok(c.text && c.html);
  assert.ok(!('cc' in c) && !('bcc' in c));
});

test('lang=en => subiect si corp in engleza', async () => {
  const s = setup();
  await (await s.run(req(body({ lang: 'en' })))).settle();
  const c = s.calls[1].body;
  assert.equal(c.subject, 'Thank you for contacting us – SAS 360');
  const lines = c.text.split('\n');
  assert.equal(lines[0], 'Hello,');
  assert.ok(lines.includes('Thank you for contacting us! We received the details you sent through the form on sas360.ro.'));
  assert.ok(c.html.startsWith('<!doctype html>\n<html lang="en">'));
  assert.ok(lines.includes('Privacy policy: https://sas360.ro/en/legal/privacy/'));
});

test('notificarea esueaza => 500 si confirmarea NU pleaca (nici 4xx, nici 5xx)', async () => {
  for (const status of [401, 422, 500]) {
    const s = setup({ resend: () => new Response('{"name":"x"}', { status }) });
    const out = await capture(() => s.run());
    await out.result.settle();
    assert.equal(out.result.res.status, 500, `status ${status}`);
    assert.ok(s.calls.every((c) => c.kind === 'notify'), `status ${status}: nicio confirmare`);
  }
});

test('LEAD_CONFIRM: off|false|0|no (trim, litere mici) opresc confirmarea; notificarea pleaca; restul nu opreste', async () => {
  for (const value of ['off', ' OFF ', 'false', '0', 'no']) {
    const s = setup({ env: { LEAD_CONFIRM: value } });
    await (await s.run()).settle();
    assert.deepEqual(s.calls.map((c) => c.kind), ['notify'], value);
  }
  for (const value of [undefined, '', 'on', '1', 'yes']) {
    const s = setup({ env: { LEAD_CONFIRM: value } });
    await (await s.run()).settle();
    assert.deepEqual(s.calls.map((c) => c.kind), ['notify', 'confirm'], String(value));
  }
});

test('adrese din domeniul propriu (domeniul primului destinatar, orice litere): fara confirmare; alt subdomeniu/domeniu nu e exceptat', async () => {
  for (const email of ['x@example.org', 'X@EXAMPLE.ORG']) {
    const s = setup();
    await (await s.run(req(body({ email })))).settle();
    assert.deepEqual(s.calls.map((c) => c.kind), ['notify'], email);
  }
  for (const email of ['x@mail.example.org', 'x@example.com', 'x@notexample.org']) {
    const s = setup();
    await (await s.run(req(body({ email })))).settle();
    assert.deepEqual(s.calls.map((c) => c.kind), ['notify', 'confirm'], email);
  }
});

test('notificarea are exact cheile asteptate (fara html/headers): from, to, reply_to, subject, text', async () => {
  const s = setup();
  await (await s.run()).settle();
  assert.deepEqual(Object.keys(s.calls[0].body).sort(), ['from', 'reply_to', 'subject', 'text', 'to']);
});

test('payload cu campuri ostile: nume/companie nu apar in corp, subiect, antete sau cheie la confirmare', async () => {
  const s = setup();
  await (await s.run(req(body({ name: 'Zorba Zeta', company: 'Firma Ostila SRL' })))).settle();
  const c = s.calls[1];
  for (const part of [c.raw, c.key]) {
    assert.ok(!part.includes('Zorba') && !part.includes('Ostila'), 'campurile vizitatorului nu ajung in confirmare');
  }
});

test('cheia de idempotenta: lead-confirm- + sha256(email normalizat); identica pentru variante, diferita pentru alte adrese', async () => {
  const keyFor = async (email) => {
    const s = setup();
    await (await s.run(req(body({ email })))).settle();
    return s.calls[1].key;
  };
  const base = await keyFor('ion.popescu@gmail.com');
  assert.equal(base, `lead-confirm-${sha('ionpopescu@gmail.com')}`);
  assert.match(base, /^lead-confirm-[0-9a-f]{64}$/);
  for (const variant of ['Ion.Popescu@Gmail.com', 'ionpopescu+qr@gmail.com', 'i.o.n.p.o.p.e.s.c.u@gmail.com', 'ionpopescu@googlemail.com', ' ionpopescu@gmail.com ']) {
    assert.equal(await keyFor(variant), base, variant);
  }
  assert.notEqual(await keyFor('altcineva@gmail.com'), base);
  assert.notEqual(await keyFor('ion.popescu@firmata.ro'), base);
  // punctele conteaza in afara gmail
  assert.notEqual(await keyFor('a.b@firmata.ro'), await keyFor('ab@firmata.ro'));
  assert.equal(await confirmIdempotencyKey(normalizeEmail('A+x@Gmail.com')), `lead-confirm-${sha('a@gmail.com')}`);
});

/** Ruleaza o cerere cu raspunsul dat pe confirmare; intoarce { status, confirmCalls, lines, sleeps }. */
async function confirmWith(resendResponse) {
  const s = setup({ resend: (c) => (c.kind === 'confirm' ? resendResponse() : new Response('{}', { status: 200 })) });
  const out = await capture(async () => {
    const r = await s.run();
    await r.settle();
    return r;
  });
  return { status: out.result.res.status, confirmCalls: s.calls.filter((c) => c.kind === 'confirm'), lines: out.lines, sleeps: s.sleeps };
}

test('409 invalid_idempotent_request pe confirmare = deja confirmat: 200, fara reincercare, fara log de eroare, fara adresa', async () => {
  const r = await confirmWith(() => new Response('{"name":"invalid_idempotent_request","message":"x ion@firmata.ro"}', { status: 409 }));
  assert.equal(r.status, 200);
  assert.equal(r.confirmCalls.length, 1, 'fara reincercare');
  assert.deepEqual(r.sleeps, []);
  assert.deepEqual(r.lines.filter(([level]) => level === 'error' || level === 'warn'), []);
  assert.ok(r.lines.some(([level, text]) => level === 'log' && text.includes('a primit deja una')), 'log informativ');
  assert.ok(!r.lines.some(([, text]) => text.includes(VISITOR)));
});

test('409 concurrent_idempotent_requests: silentios (fara eroare, fara reincercare), log „stare necunoscuta”', async () => {
  const r = await confirmWith(() => new Response('{"name":"concurrent_idempotent_requests"}', { status: 409 }));
  assert.equal(r.status, 200);
  assert.equal(r.confirmCalls.length, 1);
  assert.deepEqual(r.lines.filter(([level]) => level !== 'log'), []);
  assert.ok(r.lines.some(([, text]) => text.includes('stare necunoscuta')));
  assert.ok(!r.lines.some(([, text]) => text.includes('a primit deja una')));
});

test('alt 409 (resource_locked / fara nume): eroare logata, fara reincercare, raspuns 200', async () => {
  for (const payload of ['{"name":"resource_locked"}', '{}', 'nu e json']) {
    const r = await confirmWith(() => new Response(payload, { status: 409 }));
    assert.equal(r.status, 200, payload);
    assert.equal(r.confirmCalls.length, 1, payload);
    assert.ok(r.lines.some(([level, text]) => level === 'error' && text.includes('409')), payload);
  }
});

test('numele de eroare de dedupe cu alt status (422/429/400) = eroare, nu dedupe', async () => {
  for (const status of [400, 422, 429]) {
    for (const name of ['invalid_idempotent_request', 'concurrent_idempotent_requests']) {
      const r = await confirmWith(() => new Response(JSON.stringify({ name }), { status }));
      assert.equal(r.status, 200);
      assert.ok(r.lines.some(([level, text]) => level === 'error' && text.includes(String(status))), `${status} ${name}`);
      assert.ok(!r.lines.some(([level, text]) => level === 'log' && /omisa/.test(text)), `${status} ${name}`);
    }
  }
});

test('409 pe NOTIFICARE ramane eroare (nu e tratat ca dedupe): 500', async () => {
  const s = setup({ resend: () => new Response('{"name":"invalid_idempotent_request"}', { status: 409 }) });
  const out = await capture(() => s.run());
  assert.equal(out.result.res.status, 500);
  assert.ok(s.calls.every((c) => c.kind === 'notify'));
});

test('alt 4xx pe confirmare (422): se logheaza ca eroare, fara reincercare, raspunsul ramane 200, fara adresa in log', async () => {
  const r = await confirmWith(() => new Response('{"name":"validation_error"}', { status: 422 }));
  assert.equal(r.status, 200);
  assert.equal(r.confirmCalls.length, 1);
  assert.ok(r.lines.some(([level, text]) => level === 'error' && text.includes('422')));
  assert.ok(!r.lines.some(([, text]) => text.includes(VISITOR)));
});

test('5xx pe confirmare: o reincercare (1 s, aceeasi cheie si acelasi corp), raspunsul ramane 200', async () => {
  const r = await confirmWith(() => new Response('{}', { status: 503 }));
  assert.equal(r.status, 200);
  assert.equal(r.confirmCalls.length, 2);
  assert.equal(r.confirmCalls[0].key, r.confirmCalls[1].key);
  assert.equal(r.confirmCalls[0].raw, r.confirmCalls[1].raw);
  assert.deepEqual(r.sleeps, [1000]);
  assert.ok(!r.lines.some(([, text]) => text.includes(VISITOR)));
});

test('eroare de retea pe confirmare: 200, doua incercari, fara adresa in log', async () => {
  const r = await confirmWith(() => {
    throw new TypeError('retea jos pentru ion@firmata.ro');
  });
  assert.equal(r.status, 200);
  assert.equal(r.confirmCalls.length, 2);
  assert.ok(!r.lines.some(([, text]) => text.includes(VISITOR)), 'mesajul erorii nu ajunge in log');
});

test('promisiunea waitUntil nu cade niciodata (chiar daca derivarea cheii arunca)', async () => {
  const s = setup();
  const realDigest = crypto.subtle.digest;
  crypto.subtle.digest = async () => {
    throw new Error('digest jos');
  };
  try {
    const out = await capture(async () => {
      const r = await s.run();
      await r.settle();
      return r;
    });
    assert.equal(out.result.res.status, 200);
  } finally {
    crypto.subtle.digest = realDigest;
  }
  assert.deepEqual(s.calls.map((c) => c.kind), ['notify']);
});

test('continut: html si text spun acelasi lucru; link-urile din html sunt si in text; fara resurse externe', () => {
  for (const lang of ['ro', 'en']) {
    const { text, html } = buildConfirmEmail(lang, NOTIFY_TO);
    const plain = htmlText(html);
    const blocks = plain.split('\n').map((l) => l.trim()).filter(Boolean);
    const textTokens = new Set(text.split(/\s+/));
    for (const line of text.split('\n').filter((l) => l.length > 30 && !l.includes('http'))) {
      assert.ok(blocks.some((b) => b.includes(line.trim()) || line.includes(b)), `${lang}: lipseste din html: ${line}`);
    }
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) assert.ok(textTokens.has(decodeEntities(href)), `${lang}: ${href} lipseste din text`);
    assert.ok(html.includes('max-width:560px'));
    assert.ok(!/<(img|link|script|style|iframe)\b/i.test(html), 'fara imagini, fonturi, scripturi sau urmarire');
    assert.ok(!/src=|url\(/i.test(html));
  }
});

test('continut: linkurile = site, politica; fara telefon si WhatsApp (nu exista date de contact publice in M0)', () => {
  for (const [lang, site, policy] of [
    ['ro', 'https://sas360.ro/', 'https://sas360.ro/legal/confidentialitate/'],
    ['en', 'https://sas360.ro/en/', 'https://sas360.ro/en/legal/privacy/'],
  ]) {
    const { text, html } = buildConfirmEmail(lang, NOTIFY_TO);
    assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(([, h]) => decodeEntities(h)), [site, policy]);
    assert.ok(!/wa\.me|tel:|WhatsApp/i.test(`${text}${html}`));
    assert.ok(text.includes(lang === 'ro' ? 'două zile lucrătoare' : 'two working days'));
    assert.ok(!text.includes('48'));
  }
});

test('continut: subsolul legal apare doar cu campurile completate din firma; copia din server = firm.js', () => {
  // Copia din server trebuie sa fie identica cu valorile din firm.js (goale pana la M1, completate dupa).
  const f = firmFileValues();
  assert.equal(CONFIRM_FIRM.denumire, f.FIRMA_DENUMIRE);
  assert.ok(!('sediu' in CONFIRM_FIRM) && !('sediuEn' in CONFIRM_FIRM), 'adresa sediului nu mai e în email (ADR-0016)');
  assert.equal(CONFIRM_FIRM.rc, f.FIRMA_RC);
  assert.equal(CONFIRM_FIRM.cui, f.FIRMA_CUI);
  const { text } = buildConfirmEmail('ro', NOTIFY_TO);
  const footer = text.split('\n--\n')[1].split('\n');
  const expectedParts = [f.FIRMA_DENUMIRE, f.FIRMA_RC && `Nr. Reg. Com.: ${f.FIRMA_RC}`, f.FIRMA_CUI && `CUI: ${f.FIRMA_CUI}`].filter(Boolean);
  if (emptyFirmFields().length === FIRM_FIELD_COUNT) {
    assert.equal(footer.length, 1, 'cu datele firmei goale, subsolul are doar linkul politicii');
  } else {
    assert.equal(footer[0], expectedParts.join(' · '));
  }
});
const FIRM_FIELD_COUNT = 5;

test('adresa sediului nu apare în email: nici strada (FIRMA_STRADA), nici „Sediu”/„Registered office”, în RO și EN, text și HTML', () => {
  for (const lang of ['ro', 'en']) {
    const { text, html } = buildConfirmEmail(lang, NOTIFY_TO);
    for (const [name, body] of [['text', text], ['html', html]]) {
      assert.ok(!normalizeForMatch(body).includes(normalizeForMatch(FIRMA_STRADA_NUME)), `${lang}/${name}: numele străzii (formă normalizată)`);
      assert.ok(!/sediu|registered office/i.test(body), `${lang}/${name}: eticheta sediului`);
    }
  }
});

// Versiunea editorială v2 (secțiunea 10 din textele site-ului), litera cu literă; `{adresa}` = adresa de răspuns.
const EXPECTED_RO_TEXT = [
  'Bună,',
  '',
  'Am primit mesajul tău. Îți mulțumim că ne-ai scris. Îți vom răspunde în cel mult două zile lucrătoare, de la adresa {adresa}, pentru a clarifica solicitarea și următorul pas.',
  '',
  'Dacă nu găsești răspunsul nostru în acest interval, verifică și folderul de mesaje nedorite (Spam).',
  '',
  'Dacă nu ai trimis tu solicitarea, poți ignora acest mesaj sau ne poți semnala situația la {adresa}.',
  '',
  'Echipa SAS 360',
  'Dincolo de vizibil.',
  'https://sas360.ro/',
  '',
  '--',
  'SAS 360 S.R.L. · Nr. Reg. Com.: J2025049076009 · CUI: 52105000',
  'Politica de confidențialitate: https://sas360.ro/legal/confidentialitate/',
].join('\n').replaceAll('{adresa}', NOTIFY_TO);

test('confirmare RO: subiectul și textul sunt cele din versiunea editorială v2 (exact), în text și în HTML', () => {
  const { subject, text, html } = buildConfirmEmail('ro', NOTIFY_TO);
  assert.equal(subject, 'Am primit mesajul tău – SAS 360');
  assert.equal(text, EXPECTED_RO_TEXT);
  // HTML: titlul „SAS 360”, aceleași paragrafe, semnătura cu sloganul și linkul, subsolul legal.
  assert.ok(html.includes('>SAS 360</p>'));
  assert.ok(html.includes(`<title>${subject}</title>`));
  const plain = htmlText(html)
    .split('\n').map((line) => line.trim()).filter(Boolean);
  const expected = EXPECTED_RO_TEXT.split('\n').filter((line) => line !== '' && line !== '--');
  // Titlul „SAS 360” din antet și distanțierul sunt în plus față de text; restul liniilor apar în aceeași ordine.
  const body = plain.filter((line) => line !== 'SAS 360' && line !== '&nbsp;');
  assert.deepEqual(body, expected.filter((line) => !line.startsWith('Politica de confidențialitate:')).concat(['Politica de confidențialitate']));
});

// Textul EN de acum (nemodificat de revizia v2), înghețat literă cu literă.
const EXPECTED_EN_TEXT = [
  'Hello,',
  '',
  'Thank you for contacting us! We received the details you sent through the form on sas360.ro.',
  '',
  'We will reply within two working days from {adresa}. If you can’t find our message, please check your spam folder too.',
  '',
  'Website: https://sas360.ro/en/',
  '',
  'If you did not fill in the form, please ignore this message or write to us at {adresa} and we will delete your address from our records.',
  '',
  'The SAS 360 team',
  '',
  '--',
  'SAS 360 S.R.L. · Trade Register no.: J2025049076009 · Tax ID (CUI): 52105000',
  'Privacy policy: https://sas360.ro/en/legal/privacy/',
].join('\n').replaceAll('{adresa}', NOTIFY_TO);

test('confirmare EN: subiectul și textul rămân exact cele de dinainte de revizia v2', () => {
  const { subject, text } = buildConfirmEmail('en', NOTIFY_TO);
  assert.equal(subject, 'Thank you for contacting us – SAS 360');
  assert.equal(text, EXPECTED_EN_TEXT);
});

test('confirmare: adresa de răspuns cu caractere HTML apare escapată în HTML, nu brută', () => {
  const hostile = 'a<b>&"\'@x.ro';
  for (const lang of ['ro', 'en']) {
    const { html, text } = buildConfirmEmail(lang, hostile);
    assert.ok(!html.includes(hostile), `${lang}: valoarea brută nu are voie în HTML`);
    assert.ok(html.includes('a&lt;b&gt;&amp;&quot;&#39;@x.ro'), `${lang}: forma escapată lipsește`);
    assert.ok(text.includes(hostile), `${lang}: textul simplu păstrează valoarea`);
  }
});

test('continut: texte cerute (RO/EN), fara marketing; limba necunoscuta => RO; adresa de raspuns obligatorie', () => {
  const ro = buildConfirmEmail('ro', NOTIFY_TO);
  assert.ok(ro.text.includes(`Dacă nu ai trimis tu solicitarea, poți ignora acest mesaj sau ne poți semnala situația la ${NOTIFY_TO}.`));
  assert.ok(!/ștergem|șterge/.test(ro.text), 'RO: nu promite ștergerea automată a datelor');
  assert.ok(ro.text.includes(`de la adresa ${NOTIFY_TO}, pentru a clarifica solicitarea și următorul pas.`));
  const en = buildConfirmEmail('en', NOTIFY_TO);
  assert.ok(en.text.includes(`If you did not fill in the form, please ignore this message or write to us at ${NOTIFY_TO} and we will delete your address from our records.`));
  for (const { html } of [ro, en]) {
    assert.ok(html.includes('<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">'));
    assert.ok(html.includes('>SAS 360</p>') && html.includes('height:3px'));
    assert.equal(html.split('display:inline-block;padding:4px 0;').length - 1, 1, 'un link in lista cu tinta mai mare');
  }
  assert.ok(en.text.includes('The SAS 360 team'));
  const enReply = `We will reply within two working days from ${NOTIFY_TO}.`;
  assert.ok(en.text.includes(enReply) && en.html.includes(enReply), 'EN: acelasi text in text si html');
  assert.deepEqual(buildConfirmEmail('xx', NOTIFY_TO), ro);
  assert.deepEqual(confirmEmail(undefined, NOTIFY_TO), ro);
  for (const bad of [undefined, '', '   ', null]) assert.throws(() => buildConfirmEmail('ro', bad), /replyTo/);
});

test('continut: contrast WCAG AA pentru text si linkuri pe fundalul deschis', () => {
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  for (const fg of [CONFIRM_COLORS.INK, CONFIRM_COLORS.MUTED, CONFIRM_COLORS.LINK]) {
    for (const bg of [CONFIRM_COLORS.CARD_BG, CONFIRM_COLORS.PAGE_BG]) assert.ok(ratio(fg, bg) >= 4.5, `${fg} pe ${bg}: ${ratio(fg, bg).toFixed(2)}`);
  }
});
