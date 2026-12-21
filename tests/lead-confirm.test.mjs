// Confirmarea catre vizitator: dupa o notificare reusita, best-effort prin waitUntil, text fix RO/EN, dedupe prin
// cheia de idempotenta Resend (24 h). Nicio cerere reala: fetch e fals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { handleLead, normalizeEmail, confirmEmail } from '../server/lead.js';
import { readFileSync, existsSync } from 'node:fs';
import { buildConfirmEmail, confirmIdempotencyKey, CONFIRM_FIRM } from '../server/confirm-email.js';
import { EMAIL_COLORS, EMAIL_IMAGES, EMAIL_HEADER_IMG, SITE_URL } from '../server/email-html.js';
import { CONTACT_EMAIL, CONTACT_TELEPHONE, CONTACT_TELEPHONE_INTL } from '../src/lib/contact.ts';
import { emptyFirmFields, firmFileValues, FIRMA_STRADA_NUME } from '../src/lib/firm.js';
import { normalizeForMatch } from '../src/lib/build-guards.js';
import { decodeEntities, htmlText, stripHtmlComments } from './html-helpers.mjs';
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
  const run = async (request = req(), extraDeps = {}) => {
    const res = await handleLead(request, fullEnv, { ...deps, ...extraDeps });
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
  assert.ok(c.html.startsWith('<!doctype html>\n<html lang="en" '));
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

test('notificarea are exact cheile asteptate (fara headers): from, to, reply_to, subject, text, html', async () => {
  const s = setup();
  await (await s.run()).settle();
  assert.deepEqual(Object.keys(s.calls[0].body).sort(), ['from', 'html', 'reply_to', 'subject', 'text', 'to']);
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
    const textTokens = new Set(text.split(/\s+/));
    const flat = flatText(html);
    for (const line of text.split('\n').filter((l) => l.length > 30 && !l.includes('http'))) {
      assert.ok(flat.includes(line.trim()), `${lang}: lipseste din html: ${line}`);
    }
    // Linkurile web sunt si in text; mailto:/tel: au lista lor fixa in testul urmator.
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
      const h = decodeEntities(href);
      assert.ok(textTokens.has(h) || h.startsWith('mailto:') || h.startsWith('tel:'), `${lang}: ${href} lipseste din text`);
    }
    assert.ok(!/<(link|script|iframe|object|embed|form)\b/i.test(html), 'fara fonturi, scripturi, cadre sau formulare');
    assert.equal((stripHtmlComments(html).match(/<style>/g) ?? []).length, 1, 'un singur bloc <style> (plus cel din comentariul conditional Outlook), cel al sablonului');
    assert.ok(!/@import|@font-face|url\(/i.test(html), 'fara resurse in CSS');
  }
});

test('continut: lista FIXA de linkuri si imagini permise; nimic altceva (fara pixel, fara parametri, fara terti)', () => {
  const SIGN_ROS = 'https://sas360.ro/';
  for (const [lang, expectedLinks] of [
    ['ro', [`mailto:${NOTIFY_TO}`, `mailto:${NOTIFY_TO}`, SIGN_ROS, 'mailto:contact@sas360.ro', 'tel:+40744523220', 'https://sas360.ro/legal/confidentialitate/']],
    ['en', [`mailto:${NOTIFY_TO}`, 'https://sas360.ro/en/', `mailto:${NOTIFY_TO}`, 'mailto:contact@sas360.ro', 'tel:+40744523220', 'https://sas360.ro/en/legal/privacy/']],
  ]) {
    const { text, html } = buildConfirmEmail(lang, NOTIFY_TO);
    assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(([, h]) => decodeEntities(h)), expectedLinks, lang);
    assert.deepEqual([...html.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)].map(([, s]) => s), [...EMAIL_IMAGES], 'o singura imagine: antetul de pe domeniul propriu');
    assert.equal((html.match(/<img\b/g) ?? []).length, 1);
    for (const u of [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(([, v]) => v)) assert.ok(!/[?#]/.test(u), `fara parametri in adrese: ${u}`);
    assert.ok(!/wa\.me|WhatsApp/i.test(`${text}${html}`));
    assert.ok(!/tel:|0744/.test(text), 'varianta text nu are telefonul (textul aprobat ramane neschimbat)');
    assert.ok(text.includes(lang === 'ro' ? 'două zile lucrătoare' : 'two working days'));
    assert.ok(!text.includes('48'));
    assert.ok(html.length < 40 * 1024, `HTML sub 40 KB (${html.length} B)`);
  }
});

test('confirmare: emailul si telefonul firmei vin din sursa unica (src/lib/contact.ts), nu sunt scrise de mana', () => {
  const { html } = buildConfirmEmail('ro', NOTIFY_TO);
  assert.ok(html.includes(`href="mailto:${CONTACT_EMAIL}"`) && html.includes(`>${CONTACT_EMAIL}</a>`));
  assert.ok(html.includes(`href="tel:${CONTACT_TELEPHONE_INTL}"`) && html.includes(`>${CONTACT_TELEPHONE}</a>`));
  assert.ok(html.includes('>E-mail</span>') && html.includes('>Telefon</span>'));
  assert.ok(buildConfirmEmail('en', NOTIFY_TO).html.includes('>Email</span>'));
  const src = readFileSync(new URL('../server/confirm-email.js', import.meta.url), 'utf8');
  assert.ok(!src.includes(CONTACT_EMAIL) && !src.includes(CONTACT_TELEPHONE), 'valorile nu sunt copiate in server/confirm-email.js');
});

test('confirmare: adresa din text se apasa doar daca e valida; invalida ramane text', () => {
  const { html } = buildConfirmEmail('ro', NOTIFY_TO);
  assert.ok(html.includes(`<a href="mailto:${NOTIFY_TO}"`));
  for (const hostile of ['a b@x.ro?bcc=evil@x.ro', 'x@y.ro?cc=evil@x.ro', 'x%0Abcc:evil@x.ro', 'x@y.ro&subject=z']) {
    const bad = buildConfirmEmail('ro', hostile).html;
    const mailtos = [...bad.matchAll(/href="(mailto:[^"]*)"/g)].map(([, a]) => decodeEntities(a));
    assert.deepEqual(mailtos, ['mailto:contact@sas360.ro'], `${hostile}: nicio legatura mailto din valoarea invalida`);
  }
  // O adresa valida, dar cu `%0A` in partea locala: se codifica, nu devine rand nou (si fara `?`/`&` in link).
  const tricky = buildConfirmEmail('ro', 'a%0Ab@x.ro').html;
  assert.ok(tricky.includes('href="mailto:a%250Ab@x.ro"'));
});

test('generarea HTML-ului esueaza => confirmarea pleaca totusi, ca text identic, cu eroarea logata fara date personale', async () => {
  const boom = () => {
    throw new TypeError(`ceva cu ${VISITOR}`);
  };
  const s = setup();
  const out = await capture(async () => {
    const r = await s.run(req(), { renderConfirmHtml: boom });
    await r.settle();
    return r;
  });
  assert.equal(out.result.res.status, 200);
  assert.deepEqual(s.calls.map((c) => c.kind), ['notify', 'confirm']);
  const c = s.calls[1].body;
  assert.ok(!('html' in c), 'fara html, doar text');
  assert.equal(c.text, buildConfirmEmail('ro', NOTIFY_TO).text);
  assert.equal(c.subject, buildConfirmEmail('ro', NOTIFY_TO).subject);
  const logged = out.lines.map(([, m]) => m).join('\n');
  assert.ok(logged.includes('TypeError') && !logged.includes(VISITOR) && !logged.includes('ceva cu'), 'doar numele erorii, fara date personale');
});

test('SITE_URL din sablon = SITE_ORIGIN din src/lib/seo.ts (o singura adresa a site-ului)', () => {
  const seo = readFileSync(new URL('../src/lib/seo.ts', import.meta.url), 'utf8');
  const origin = /export const SITE_ORIGIN = '([^']+)'/.exec(seo)[1];
  assert.equal(SITE_URL, `${origin}/`);
  assert.equal(EMAIL_HEADER_IMG, `${origin}/img/email/email-antet-grafit.v1.png`);
  assert.ok(existsSync(new URL('../public/img/email/email-antet-grafit.v1.png', import.meta.url)), 'PNG-ul exista in public/');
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
  // HTML: aceleași paragrafe în aceeași ordine; în plus doar celulele de contact din subsol (E-mail, Telefon).
  assert.ok(html.includes(`<title>${subject}</title>`));
  const expected = EXPECTED_RO_TEXT.split('\n').filter((line) => line !== '' && line !== '--');
  const at = expected.findIndex((line) => line.startsWith('SAS 360 S.R.L.'));
  const withContact = [...expected.slice(0, at), 'E-mail contact@sas360.ro Telefon 0744 523 220', ...expected.slice(at)];
  const wanted = withContact.map((line) => (line.startsWith('Politica de confidențialitate:') ? 'Politica de confidențialitate' : line)).join(' ');
  assert.equal(flatText(html), flatText(wanted));
});

/** Textul vizibil dintr-un HTML, cu spatii normalizate (fara previzualizarea ascunsa din inbox); `<br>` = spatiu, fara spatiu inainte de , si . */
function flatText(source) {
  let html = source;
  const hidden = html.indexOf('display:none');
  if (hidden !== -1) html = html.slice(0, html.lastIndexOf('<div', hidden)) + html.slice(html.indexOf('</div>', hidden) + 6);
  const text = htmlText(stripHtmlComments(html).replaceAll('<br>', ' '), ' ');
  return text.split(/\s+/).filter(Boolean).join(' ').replaceAll(' ,', ',').replaceAll(' .', '.');
}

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
    assert.ok(html.includes('<meta name="color-scheme" content="light dark">') && html.includes('<meta name="supported-color-schemes" content="light dark">'));
    assert.ok(html.includes('alt="SAS 360"') && html.includes('max-width:600px'), 'antetul cu logo, in cardul de 600 px');
    assert.ok(html.includes('@media (prefers-color-scheme:dark)') && html.includes('@media (max-width:480px)'));
  }
  assert.ok(en.text.includes('The SAS 360 team'));
  const enReply = `We will reply within two working days from ${NOTIFY_TO}.`;
  assert.ok(en.text.includes(enReply) && flatText(en.html).includes(enReply), 'EN: acelasi text in text si html');
  assert.deepEqual(buildConfirmEmail('xx', NOTIFY_TO), ro);
  assert.deepEqual(confirmEmail(undefined, NOTIFY_TO), ro);
  for (const bad of [undefined, '', '   ', null]) assert.throws(() => buildConfirmEmail('ro', bad), /replyTo/);
});

test('continut: contrast WCAG AA pentru text si linkuri, in modul luminos si in cel intunecat', () => {
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const K = EMAIL_COLORS;
  // [text, fundal]: luminos (card alb, panou tint, buton accent, antet/subsol grafit) si intunecat (clientii cu prefers-color-scheme)
  const pairs = [
    [K.ink, K.white], [K.steel, K.white], [K.accent, K.white], [K.ink, K.tint], [K.steel, K.tint], [K.white, K.accent], [K.accent, K.tint],
    [K.onInk, K.ink], [K.onInkMuted, K.ink],
    [K.dText, K.dCard], [K.dMuted, K.dCard], [K.dLink, K.dCard], [K.dText, K.dPanel], [K.dMuted, K.dPanel], [K.dLink, K.dPanel],
  ];
  for (const [fg, bg] of pairs) assert.ok(ratio(fg, bg) >= 4.5, `${fg} pe ${bg}: ${ratio(fg, bg).toFixed(2)}`);
});

// ---- strictetea veche, readusa: paragrafe, zona de atins a linkului din lista (EN), previzualizarea ascunsa ----
/** Paragrafele (`<p>`) din HTML, ca text plat. */
const htmlParagraphs = (source) =>
  stripHtmlComments(source)
    .split('<p ')
    .slice(1)
    .map((part) => flatText(`<p ${part.slice(0, part.indexOf('</p>') + 4)}`))
    .filter(Boolean);

test('structura pe paragrafe: fiecare bloc de text e un <p> separat, in ordine (doua lipite pica)', () => {
  for (const lang of ['ro', 'en']) {
    const { text, html } = buildConfirmEmail(lang, NOTIFY_TO);
    const expected = text.split('\n--\n')[0].split('\n\n').map((b) => b.trim()).filter(Boolean).map((b) => b.split('\n').join(' '));
    assert.deepEqual(htmlParagraphs(html), expected.map((b) => flatText(b)), `${lang}: paragrafele HTML = blocurile textului`);
  }
});

test('EN: linkul din lista si linkul din semnatura au zona de atins mare (display:inline-block, padding 4px)', () => {
  const en = buildConfirmEmail('en', NOTIFY_TO).html;
  const tap = 'display:inline-block;padding:4px 0;';
  const listLink = en.slice(en.indexOf('<a href="https://sas360.ro/en/"'), en.indexOf('</a>', en.indexOf('<a href="https://sas360.ro/en/"')));
  assert.ok(listLink.includes(tap), 'link Website (EN)');
  const ro = buildConfirmEmail('ro', NOTIFY_TO).html;
  const sign = ro.slice(ro.indexOf('<a href="https://sas360.ro/"'), ro.indexOf('</a>', ro.indexOf('<a href="https://sas360.ro/"')));
  assert.ok(sign.includes(tap), 'link semnatura (RO)');
});

test('previzualizarea (preheader) e textul prevazut, escapat, pentru RO si EN', () => {
  const hiddenText = (source) => {
    const at = source.indexOf('display:none');
    const open = source.indexOf('>', at) + 1;
    const raw = source.slice(open, source.indexOf('</div>', at)).replaceAll('&#847;', '').replaceAll('&zwnj;', '').replaceAll('&nbsp;', '');
    return decodeEntities(raw).trim();
  };
  assert.equal(hiddenText(buildConfirmEmail('ro', NOTIFY_TO).html), `Îți vom răspunde în cel mult două zile lucrătoare, de la adresa ${NOTIFY_TO}, pentru a clarifica solicitarea și următorul pas.`);
  assert.equal(hiddenText(buildConfirmEmail('en', NOTIFY_TO).html), `We will reply within two working days from ${NOTIFY_TO}.`);
  const hostile = buildConfirmEmail('ro', 'a<b>&"\'@x.ro').html;
  assert.ok(!hostile.slice(hostile.indexOf('display:none'), hostile.indexOf('</div>')).includes('<b>'), 'preheader escapat');
});
