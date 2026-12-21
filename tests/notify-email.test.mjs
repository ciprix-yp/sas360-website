// Notificarea catre echipa (ADR-0028): varianta HTML (design E2) langa textul simplu, neschimbat. Fara retea, date fictive.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleLead, notifyEmail, oneLine } from '../server/lead.js';
import { buildNotifyHtml, interestLabel, serviceLabel, workshopLabel } from '../server/notify-email.js';
import { esc, mailHref, telHref, multiline, truncate, safeHtml, EMAIL_IMAGES, EMAIL_HEADER_IMG } from '../server/email-html.js';
import { INTERESTS, SERVICES, MESSAGE_MAX_CHARS, NAME_MAX_CHARS, COMPANY_MAX_CHARS } from '../src/lib/lead-contract.js';
import { decodeEntities, stripHtmlComments } from './html-helpers.mjs';
import { NOTIFY_TO, ORIGIN, PROD_HOSTNAME, prodEnv } from './lead-helpers.mjs';

const RO = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));
const META = { consentVersion: 'confidentialitate-2026-12-22', source: 'site' };
const ANA = {
  name: 'Ana Popescu', email: 'ana@example.com', phone: '+40700000000', phoneInput: '0700 000 000', interest: 'oferta', service: 'arhitectura',
  workshop: null, company: 'Exemplu SRL', lang: 'ro', page: '/servicii/arhitectura/', utm_source: null, utm_medium: null, utm_campaign: null,
  consentAt: '2026-12-21T10:15:00.000Z', id: '00000000-0000-4000-8000-000000000000',
  message: 'Bună ziua,\nVrem un releveu.\n\nCasa are parter și etaj.',
};
const html = (over = {}) => buildNotifyHtml({ ...ANA, ...over }, META);
const hrefs = (h) => [...h.matchAll(/href="([^"]*)"/g)].map(([, v]) => decodeEntities(v));
// Secventa de etichete, fara <br> (numarul lor depinde de randurile mesajului, nu de structura).
const tagNames = (h) => [...stripHtmlComments(h).matchAll(/<\/?([a-z][a-z0-9]*)/gi)].map(([, n]) => n.toLowerCase()).filter((n) => n !== 'br');
/** Exista o eticheta reala cu acest nume (deschidere)? */
const hasTag = (source, name) => tagNames(source).includes(name);
const ALLOWED_TAGS = new Set(['html', 'head', 'meta', 'title', 'style', 'body', 'div', 'table', 'tr', 'td', 'p', 'span', 'strong', 'a', 'img', 'br']);

test('textul simplu si subiectul notificarii raman EXACT cele de dinainte (litera cu litera)', () => {
  const { subject, text } = notifyEmail(ANA);
  assert.equal(subject, '[sas360] Cerere nouă (oferta): Ana Popescu');
  assert.equal(
    text,
    [
      'Cerere nouă de pe site',
      '',
      'Nume: Ana Popescu',
      'Email: ana@example.com',
      'Telefon: +40700000000 (introdus: 0700 000 000)',
      'Companie: Exemplu SRL',
      'Interes: oferta',
      'Serviciu: arhitectura',
      'Pagina: /servicii/arhitectura/',
      'UTM: - / - / -',
      'Acord GDPR: 2026-12-21T10:15:00.000Z (confidentialitate-2026-12-22)',
      'Sursa: site',
      'Limba formularului: RO',
      'ID: 00000000-0000-4000-8000-000000000000',
      '',
      'Mesaj:',
      '> Bună ziua,',
      '> Vrem un releveu.',
      '> ',
      '> Casa are parter și etaj.',
      '',
      'Răspunde direct la acest email ca să-i scrii persoanei (Reply-To).',
    ].join('\n'),
  );
  // Fara valori: textul pastreaza randurile cu „-”.
  const bare = notifyEmail({ ...ANA, service: null, company: null }).text;
  assert.ok(bare.includes('Companie: -\n') && bare.includes('Serviciu: -\n'));
});

test('etichetele de interes si serviciu vin din textele formularului (ro.json), pentru fiecare valoare din contract', () => {
  for (const v of INTERESTS) assert.ok(RO[`form.interest${v[0].toUpperCase()}${v.slice(1)}`] === interestLabel(v), v);
  assert.equal(serviceLabel('arhitectura'), RO['form.serviceArhitectura']);
  assert.equal(serviceLabel('topografie'), RO['form.serviceTopografie']);
  assert.equal(serviceLabel('nu-stiu'), RO['form.serviceNuStiu']);
  assert.equal(SERVICES.length, 3);
  const h = html();
  assert.ok(h.includes('>Un proiect sau o nevoie tehnică<') && h.includes('>Arhitectură<'));
  // Eticheta nu poate veni din prototipul Object: `__proto__` sau `constructor` raman text escapat.
  assert.equal(interestLabel('__proto__'), '__proto__');
  assert.equal(serviceLabel('constructor'), 'constructor');
});

test('randurile fara valoare (serviciu, companie) nu apar in HTML; apar cand exista', () => {
  const none = html({ service: null, company: null });
  assert.ok(!none.includes('>Serviciu<') && !none.includes('>Companie<'));
  assert.ok(!/>-<\/td>/.test(none.slice(0, none.indexOf('>Mesaj:<'))), 'fara rand „-” in fapte');
  const full = html();
  assert.ok(full.includes('>Serviciu<') && full.includes('>Companie<') && full.includes('>Exemplu SRL<'));
});

test('workshop: data romaneasca + id; „fara data”; valoarea invalida ramane marcajul fix', () => {
  const ws = html({ interest: 'educatie', service: null, workshop: 'workshop-2027-02-13' });
  assert.ok(ws.includes('>Workshop<') && ws.includes('>13.02.2027<') && ws.includes('workshop-2027-02-13'));
  const next = html({ interest: 'educatie', service: null, workshop: 'urmatoarea-data' });
  assert.ok(next.includes('fără dată (vrea să afle data următorului)'));
  for (const bad of ['nerecunoscut', 'workshop-<script>', 'x'.repeat(500), 'workshop-2027-02-13\r\nBcc: x']) {
    const out = html({ interest: 'educatie', service: null, workshop: bad });
    assert.ok(out.includes('valoare nerecunoscută'), bad.slice(0, 20));
    assert.ok(!hasTag(out, 'script') && !out.includes('Bcc: x') && !out.includes('xxxxxxxx'), 'valoarea primita nu ajunge in HTML');
  }
  assert.equal(workshopLabel('altceva-ostil'), 'valoare nerecunoscută');
  // fara workshop (alt interes) nu exista rand
  assert.ok(!html().includes('>Workshop<'));
});

test('lista FIXA de linkuri si imagini; fara parametri in adrese, fara terti, fara pixel', () => {
  const h = html();
  assert.deepEqual(hrefs(h), ['tel:+40700000000', 'mailto:ana@example.com']);
  assert.deepEqual([...h.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)].map(([, s]) => s), [...EMAIL_IMAGES]);
  assert.equal((h.match(/<img\b/g) ?? []).length, 1);
  assert.equal(EMAIL_IMAGES[0], EMAIL_HEADER_IMG);
  for (const u of [...h.matchAll(/(?:href|src)="([^"]+)"/g)].map(([, v]) => v).filter((v) => v.startsWith('http'))) assert.ok(!/[?#]/.test(u), u);
  assert.ok(!/<(link|script|iframe|object|embed|form|video|audio|svg|input)\b|@import|@font-face|url\(/i.test(h));
  assert.equal((stripHtmlComments(h).match(/<style>/g) ?? []).length, 1);
  // Fara telefon valid: fara link tel:, doar emailul ramane link.
  for (const phone of [null, '', 'abc', '07 00', '+40 700 000 000', '+4070000000000000', 'tel:+40700']) {
    assert.deepEqual(hrefs(html({ phone, phoneInput: null })), ['mailto:ana@example.com'], String(phone));
  }
  assert.equal(telHref('+40700000000'), 'tel:+40700000000');
  assert.equal(telHref('0700000000'), 'tel:0700000000');
  assert.equal(telHref('+40700000000;x=1'), null);
});

test('mailto: din adrese ostile nu poate adauga cc, bcc, subject sau body', () => {
  for (const email of ['x@y.ro?cc=evil@x.ro', 'x@y.ro&bcc=evil@x.ro', 'x@y.ro?subject=a&body=b', 'a,b@x.ro', 'a@x.ro,evil@x.ro', 'x%0Abcc:evil@x.ro', 'a b@x.ro', '<x>@y.ro', 'x@y.ro\r\nBcc: z@x.ro']) {
    const out = html({ email });
    assert.deepEqual(hrefs(out).filter((h) => h.startsWith('mailto:')), [], `fara link pentru ${JSON.stringify(email)}`);
    assert.equal(mailHref(email), null);
  }
  // Valida, dar cu caractere speciale permise de regex: se codifica, nu devin parametri.
  assert.equal(mailHref('a%0Ab@x.ro'), 'mailto:a%250Ab@x.ro');
  assert.equal(mailHref("o'brien+x@x.ro"), "mailto:o'brien%2Bx@x.ro");
  assert.deepEqual(hrefs(html({ email: "o'brien+x@x.ro" })).filter((h) => h.startsWith('mailto:')), ["mailto:o'brien%2Bx@x.ro"]);
  assert.ok(!html({ email: "o'brien+x@x.ro" }).includes(`href="mailto:o'brien`), 'apostroful din atribut e escapat');
});

const HOSTILE = [
  '<script>alert(1)</script>',
  '"><img src=x onerror=alert(1)>',
  "'><svg onload=alert(1)>",
  '</td></tr></table><h1>Cerere falsa</h1>',
  'a & b &amp; c &lt;',
  '" onmouseover="alert(1)',
  '`backtick`',
  'rand1\r\nrand2\rrand3\nBcc: evil@example.com',
  '\u202eevil\u202c \u200bzero\u200dwidth\u2066x\u2069 \ufeffbom',
  'Telefon: +40711111111\nID: fals\nEmail: evil@example.com',
  'x'.repeat(300),
];

test('valori ostile in nume, companie, mesaj, pagina, utm: escapate, structura neschimbata', () => {
  const benign = html();
  for (const v of HOSTILE) {
    const out = html({ name: v.slice(0, NAME_MAX_CHARS), company: v.slice(0, COMPANY_MAX_CHARS), message: v, page: v, utm_source: v, utm_medium: v, utm_campaign: v });
    const names = tagNames(out);
    assert.deepEqual(names, tagNames(benign), `structura difera pentru ${JSON.stringify(v.slice(0, 30))}`);
    assert.ok(names.every((n) => ALLOWED_TAGS.has(n)));
    assert.ok(!hasTag(out, 'script') && !out.includes('<img src=x') && !hasTag(out, 'svg') && !hasTag(out, 'h1'), 'nicio eticheta injectata');
    const realTags = [...stripHtmlComments(out).matchAll(/<[a-z][^>]*>/gi)].map(([t]) => t);
    assert.ok(realTags.every((t) => !/\son[a-z]+\s*=/i.test(t) && !/javascript:/i.test(t)), 'fara atribute de eveniment in etichetele reale');
    assert.equal(out.split('</table>').length, benign.split('</table>').length, 'mesajul nu inchide panoul');
    assert.ok(!/[\u202a-\u202e\u2066-\u2069\u200b-\u200f\u2060-\u2064\ufeff]/.test(out), 'fara bidi/zero-width in HTML');
    assert.ok(!out.includes('\r'), 'fara CR brut');
    assert.deepEqual(hrefs(out), hrefs(benign), 'aceleasi linkuri');
  }
});

test('un singur helper de escapare: text si atribute, ghilimele duble si simple, backtick', () => {
  assert.equal(esc(`<>&"'\``), '&lt;&gt;&amp;&quot;&#39;&#96;');
  assert.equal(esc(null), '');
  assert.equal(esc('a\u202eb\u200bc'), 'abc');
  assert.equal(multiline('a\r\nb\rc\nd'), 'a<br>b<br>c<br>d');
  // Nicio alta functie de escapare in sabloanele de email.
  for (const f of ['../server/notify-email.js', '../server/confirm-email.js']) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.ok(!/&quot;|&lt;|&#39;/.test(src), `${f}: fara escapare proprie (doar esc din email-html.js)`);
  }
  assert.equal(oneLine('a\r\nb\tc'), 'a b c');
});

test('mesajul la lungimea maxima, texte lungi fara spatii: HTML sub 40 KB, cu taiere de cuvinte', () => {
  for (const ch of ['&', '<', '`', "'", 'ă', 'a b\n']) {
    const message = ch.repeat(Math.ceil(MESSAGE_MAX_CHARS / ch.length)).slice(0, MESSAGE_MAX_CHARS);
    const out = html({ message, name: ch.repeat(NAME_MAX_CHARS).slice(0, NAME_MAX_CHARS), company: ch.repeat(COMPANY_MAX_CHARS).slice(0, COMPANY_MAX_CHARS) });
    assert.ok(Buffer.byteLength(out) < 40 * 1024, `${JSON.stringify(ch)}: ${Buffer.byteLength(out)} B`);
  }
  const long = html({ message: 'w'.repeat(MESSAGE_MAX_CHARS), name: 'N'.repeat(NAME_MAX_CHARS), company: 'C'.repeat(COMPANY_MAX_CHARS), page: `/${'p'.repeat(150)}/` });
  assert.ok(long.split('overflow-wrap:anywhere').length > 6, 'valorile lungi se rup (nu largesc emailul)');
  assert.ok(Buffer.byteLength(long) < 40 * 1024);
});

test('cadrul: card de 600 px, mod intunecat, preheader escapat, fara continut invizibil necontrolat', () => {
  const out = html({ message: '<b>x</b>' });
  assert.ok(out.includes('max-width:600px') && out.includes('@media (prefers-color-scheme:dark)'));
  assert.ok(out.includes('Mesaj: &lt;b&gt;x&lt;/b&gt;'), 'previzualizarea ascunsa e escapata');
  assert.ok(out.includes('lang="ro"') && out.includes('<title>Cerere nouă de pe site</title>'));
});

// ---- cap-coada prin handleLead: HTML esuat => notificarea pleaca totusi ca text ----
const NOW = new Date('2026-12-02T10:00:00.000Z');
function e2e(extraDeps = {}) {
  const calls = [];
  const fetchFn = async (url, init) => {
    if (new URL(String(url)).hostname === 'challenges.cloudflare.com') return new Response(JSON.stringify({ success: true, hostname: PROD_HOSTNAME }), { status: 200 });
    calls.push({ body: JSON.parse(init.body), key: init.headers['Idempotency-Key'] });
    return new Response('{}', { status: 200 });
  };
  const pending = [];
  let n = 0;
  const run = async (payload = {}) => {
    const request = new Request(`${ORIGIN}/api/lead`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': '203.0.113.7' },
      body: JSON.stringify({ name: 'Ana Popescu', email: 'ana@example.com', interest: 'oferta', message: 'Mesaj', gdpr: true, turnstileToken: 'tok', hp_x7: '', ...payload }),
    });
    const res = await handleLead(request, prodEnv(), { fetchFn, now: () => NOW, randomId: () => `id-${(n += 1)}`, waitUntil: (p) => pending.push(p), sleep: async () => {}, ...extraDeps });
    await Promise.all(pending);
    return res;
  };
  return { calls, run };
}

test('generarea HTML a notificarii esueaza => cererea trece, notificarea pleaca ca text simplu, eroarea e logata fara date personale', async () => {
  const lines = [];
  const saved = console.error;
  console.error = (...a) => lines.push(a.map(String).join(' '));
  const s = e2e({
    renderNotifyHtml: () => {
      throw new RangeError('ana@example.com a picat');
    },
  });
  let res;
  try {
    res = await s.run();
  } finally {
    console.error = saved;
  }
  assert.equal(res.status, 200);
  const notify = s.calls[0].body;
  assert.deepEqual(notify.to, [NOTIFY_TO]);
  assert.ok(!('html' in notify) && notify.text.includes('Nume: Ana Popescu'));
  assert.equal(notify.reply_to, 'ana@example.com');
  assert.ok(lines.some((l) => l.includes('RangeError')) && !lines.join('\n').includes('ana@example.com') && !lines.join('\n').includes('a picat'));
  assert.deepEqual(s.calls.map((c) => c.body.to[0]), [NOTIFY_TO, 'ana@example.com'], 'confirmarea pleaca dupa notificare');
});

test('notificare normala cap-coada: text + html, subiect pe un rand, cheia de idempotenta per cerere (fara 409 la acelasi continut)', async () => {
  const s = e2e();
  assert.equal((await s.run()).status, 200);
  const n = s.calls[0];
  assert.equal(typeof n.body.html, 'string');
  assert.ok(!/[\r\n]/.test(n.body.subject));
  assert.match(n.key, /^lead-notify-id-\d+$/, 'cheia notificarii = id-ul cererii (unic), nu continutul');
});

// ---- M1: taiere pe code points; nicio valoare a vizitatorului nu lasa un surogat izolat ----
test('emoji la pozitiile 88, 89, 90 ale mesajului: html, subiect si text raman bine formate', () => {
  for (const pos of [86, 88, 89, 90, 91]) {
    const message = `${'a'.repeat(pos)}😀${'b'.repeat(40)}`;
    const mail = notifyEmail({ ...ANA, message });
    for (const [part, value] of [['html', mail.html], ['subject', mail.subject], ['text', mail.text]]) assert.ok(value.isWellFormed(), `${part}, emoji la ${pos}`);
  }
  // Numele lung de emoji: subiectul se taie pe code points, nu pe unitati UTF-16.
  const mail = notifyEmail({ ...ANA, name: '😀'.repeat(120), workshop: 'workshop-2027-02-13', interest: 'educatie' });
  assert.ok(mail.subject.isWellFormed() && [...mail.subject].length <= 180);
  assert.equal([...mail.subject].filter((c) => c === '😀').length, 120, 'subiectul pastreaza toate cele 120 de emoji (un .slice(0, 180) pe unitati UTF-16 le-ar taia)');
  assert.ok(!mail.subject.includes('\ufffd'), 'fara U+FFFD in subiect');
  // Preheader: emoji la limita 90 ramane intreg; fara U+FFFD (toWellFormed ar masca un surogat izolat ca U+FFFD).
  for (const pos of [88, 89, 90]) {
    const out = html({ message: `${'a'.repeat(pos)}😀${'b'.repeat(40)}` });
    const hidden = out.slice(out.indexOf('display:none'), out.indexOf('</div>'));
    assert.ok(!out.includes('\ufffd') && out.isWellFormed(), `html fara U+FFFD, emoji la ${pos}`);
    assert.equal(hidden.includes('😀'), pos < 90, `preheader de 90 code points, emoji la ${pos}`);
  }
  assert.equal(truncate('a😀b', 2), 'a😀');
  assert.equal(truncate('a😀b', 1), 'a');
  assert.equal(truncate('😀😀😀', 2), '😀😀');
  assert.equal(truncate('abc', 10), 'abc');
  assert.equal(truncate(null, 5), '');
  for (const s of [truncate('x'.repeat(89) + '😀', 90), truncate('x'.repeat(89) + '😀', 89 + 1)]) assert.ok(s.isWellFormed() && !s.includes('\ufffd'));
  assert.ok(safeHtmlWellFormed());
});
function safeHtmlWellFormed() {
  return safeHtml('test', () => 'x\ud83dy') === 'x\ufffdy';
}

test('HTML: eticheta „Nume” deasupra titlului si „Mesajul vizitatorului:”; textul simplu ramane cu „Mesaj:”', () => {
  const h = html();
  assert.ok(h.indexOf('>Nume</p>') !== -1 && h.indexOf('>Nume</p>') < h.indexOf('>Ana Popescu</p>'));
  assert.ok(h.includes('>Mesajul vizitatorului:</p>'));
  assert.ok(notifyEmail(ANA).text.includes('\nMesaj:\n> '));
});

// ---- M2: retrimitere fara html doar la 400/422 de la prima incercare ----
function resendHarness(statuses) {
  const calls = [];
  const lines = [];
  let i = 0;
  // Ceas simulat, in cazul cel mai rau: FIECARE apel (siteverify si fiecare trimitere a notificarii, expirat sau nu)
  // consuma limita lui reala de 8 s, iar pauzele de reincercare se aduna. Confirmarea ruleaza in fundal si nu conteaza.
  const clock = { ms: 0 };
  const CALL_LIMIT_MS = 8000;
  const fetchFn = async (url, init) => {
    if (new URL(String(url)).hostname === 'challenges.cloudflare.com') {
      clock.ms += CALL_LIMIT_MS;
      return new Response(JSON.stringify({ success: true, hostname: PROD_HOSTNAME }), { status: 200 });
    }
    const body = JSON.parse(init.body);
    if (body.to[0] === NOTIFY_TO) clock.ms += CALL_LIMIT_MS;
    const status = body.to[0] === NOTIFY_TO ? statuses[Math.min(i++, statuses.length - 1)] : 200;
    if (body.to[0] === NOTIFY_TO) calls.push({ body, key: init.headers['Idempotency-Key'], status });
    if (status === 'timeout') throw Object.assign(new Error('t'), { name: 'TimeoutError' });
    return new Response(JSON.stringify({ name: status === 409 ? 'invalid_idempotent_request' : 'x' }), { status: status === 'timeout' ? 500 : status });
  };
  const run = async () => {
    const saved = { e: console.error, w: console.warn, l: console.log };
    console.error = console.warn = console.log = (...a) => lines.push(a.map(String).join(' '));
    const pending = [];
    try {
      const request = new Request(`${ORIGIN}/api/lead`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': '203.0.113.7' }, body: JSON.stringify({ name: 'Ana Popescu', email: 'ana@example.com', interest: 'oferta', message: 'Mesaj', gdpr: true, turnstileToken: 'tok', hp_x7: '' }) });
      const res = await handleLead(request, prodEnv(), { fetchFn, now: () => NOW, randomId: () => 'id-1', waitUntil: (p) => pending.push(p), sleep: async (ms) => void (clock.ms += ms) });
      await Promise.all(pending);
      return res;
    } finally {
      Object.assign(console, { error: saved.e, warn: saved.w, log: saved.l });
    }
  };
  return { calls, lines, run, clock };
}

/** Retrimiterea text are O SINGURA incercare: 422 apoi timeout sau 5xx = eroare vizibila, exact 2 trimiteri, fara confirmare. */
for (const second of ['timeout', 500]) {
  test(`notificare: 422 apoi ${second} la varianta text => 500, exact 2 trimiteri (a doua fara html, cheia -text), fara confirmare`, async () => {
    const h = resendHarness([422, second, 200]);
    const res = await h.run();
    assert.equal(res.status, 500);
    assert.equal(h.calls.length, 2, 'fara a treia incercare');
    assert.equal(typeof h.calls[0].body.html, 'string');
    assert.ok(!('html' in h.calls[1].body));
    assert.equal(h.calls[1].key, 'lead-notify-id-1-text');
  });
}

test('timp maxim: sub 30 s (limita clientului) pe toate secventele, cu fiecare apel consumand limita lui de 8 s', async () => {
  const rows = [];
  for (const seq of [[422, 200], [422, 422], [422, 'timeout'], [422, 500], ['timeout', 422], [500, 422], ['timeout', 'timeout']]) {
    const h = resendHarness([...seq, 200]);
    await h.run();
    rows.push([JSON.stringify(seq), h.clock.ms, h.calls.length]);
    assert.ok(h.clock.ms < 30_000, `${JSON.stringify(seq)}: ${h.clock.ms} ms`);
    assert.ok(h.calls.length <= 3 && h.calls.filter((c) => !('html' in c.body)).length <= 1);
  }
  assert.equal(Math.max(...rows.map((r) => r[1])), 25_000, 'maximul e 8 (siteverify) + 8 + 1 + 8 = 25 s');
  assert.ok(rows.every(([, , n]) => n <= 2), 'cel mult 2 trimiteri ale notificarii in cazurile cu 422; 2 la timeout');
});

for (const status of [400, 422]) {
  test(`notificare: ${status} cu html apoi 200 => cererea reuseste; a doua trimitere fara html, text identic, cheie distincta`, async () => {
    const h = resendHarness([status, 200]);
    const res = await h.run();
    assert.equal(res.status, 200);
    assert.equal(h.calls.length, 2);
    const [first, second] = h.calls;
    assert.equal(typeof first.body.html, 'string');
    assert.ok(!('html' in second.body));
    assert.equal(second.body.text, first.body.text);
    assert.equal(second.body.subject, first.body.subject);
    assert.equal(second.body.reply_to, first.body.reply_to);
    assert.equal(first.key, 'lead-notify-id-1');
    assert.equal(second.key, 'lead-notify-id-1-text');
    const log = h.lines.join('\n');
    assert.ok(log.includes(String(status)) && !log.includes('ana@example.com') && !log.includes('Mesaj'), 'se logheaza doar statusul');
  });
}

test('notificare: 422 de doua ori => eroarea de azi (500), exact doua trimiteri', async () => {
  const h = resendHarness([422, 422]);
  const res = await h.run();
  assert.equal(res.status, 500);
  assert.equal(h.calls.length, 2);
});

for (const [status, expectedCalls] of [[401, 1], [403, 1], [409, 1], [429, 1], [500, 2], ['timeout', 2]]) {
  test(`notificare: ${status} => FARA retrimitere fara html (comportamentul de pe main: ${expectedCalls} trimiteri, aceeasi cheie, cu html)`, async () => {
    const h = resendHarness([status]);
    const res = await h.run();
    assert.equal(res.status, 500);
    assert.equal(h.calls.length, expectedCalls);
    for (const c of h.calls) {
      assert.equal(c.key, 'lead-notify-id-1');
      assert.equal(typeof c.body.html, 'string');
    }
  });
}

test('notificare: 500/timeout apoi 422 la reincercare => fara retrimitere fara html (bugetul de timp nu creste)', async () => {
  const h = resendHarness([500, 422]);
  const res = await h.run();
  assert.equal(res.status, 500);
  assert.equal(h.calls.length, 2);
});

test('confirmarea NU primeste retrimitere fara html la 422', async () => {
  const calls = [];
  const fetchFn = async (url, init) => {
    if (new URL(String(url)).hostname === 'challenges.cloudflare.com') return new Response(JSON.stringify({ success: true, hostname: PROD_HOSTNAME }), { status: 200 });
    const body = JSON.parse(init.body);
    calls.push(body.to[0]);
    return new Response('{}', { status: body.to[0] === NOTIFY_TO ? 200 : 422 });
  };
  const pending = [];
  const request = new Request(`${ORIGIN}/api/lead`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': '203.0.113.7' }, body: JSON.stringify({ name: 'Ana Popescu', email: 'ana@example.com', interest: 'oferta', message: 'Mesaj', gdpr: true, turnstileToken: 'tok', hp_x7: '' }) });
  const saved = console.error;
  console.error = () => {};
  try {
    const res = await handleLead(request, prodEnv(), { fetchFn, now: () => NOW, randomId: () => 'id-1', waitUntil: (p) => pending.push(p), sleep: async () => {} });
    await Promise.all(pending);
    assert.equal(res.status, 200);
  } finally {
    console.error = saved;
  }
  assert.deepEqual(calls, [NOTIFY_TO, 'ana@example.com'], 'o singura trimitere a confirmarii');
});
