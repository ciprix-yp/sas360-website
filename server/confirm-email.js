// Confirmarea trimisa vizitatorului dupa ce formularul a ajuns la echipa.
// Text FIX, fara niciun camp introdus de vizitator: acelasi continut pentru aceeasi limba, deci (a) nu poate fi
// folosit ca releu de spam si (b) cheia de idempotenta Resend ramane valida (acelasi corp => fara 409).
// Fara dependente: ruleaza in Worker si in `node --test`.

/** Datele firmei: COPIE a valorilor din src/lib/firm.js (serverul nu importa build-ul site-ului);
 *  tests/lead-confirm.test.mjs pica daca difera. Un camp gol lipseste din subsolul emailului. */
export const CONFIRM_FIRM = Object.freeze({
  denumire: 'SAS 360 S.R.L.',
  sediu: 'Str. Gavril Lazăr de Purcăreți nr. 12, Satu Mare, jud. Satu Mare',
  // Forma EN (email EN); copie a FIRMA_SEDIU_EN din src/lib/firm.js. Serverul nu citeste override-uri din mediu.
  sediuEn: 'Str. Gavril Lazăr de Purcăreți nr. 12, Satu Mare, Satu Mare County, Romania',
  rc: 'J2025049076009',
  cui: '52105000',
});

const SITE_URL = 'https://sas360.ro/';

/** Antete anti-raspuns-automat (Resend le accepta in campul `headers`). */
export const CONFIRM_HEADERS = Object.freeze({
  'Auto-Submitted': 'auto-generated',
  'X-Auto-Response-Suppress': 'All',
});

const COPY = Object.freeze({
  ro: {
    htmlLang: 'ro',
    subject: 'Am primit mesajul tău – SAS 360',
    // Corpul, ca blocuri: `p` = paragraf, `list` = listă de linkuri, `sign` = semnătura (rânduri + link opțional).
    // Textul vine din lotul copywriterului v1.0 (15.12.2026), cu ciorna `continut/contact.md` din intern; formularea despre mesajele trimise din greșeală nu promite ștergerea datelor.
    body: (replyTo) => [
      { p: 'Bună,' },
      { p: `Am primit mesajul tău. Îți mulțumim că ne-ai scris. Îți vom răspunde în cel mult două zile lucrătoare, de la adresa ${replyTo}, pentru a clarifica solicitarea și următorul pas.` },
      { p: 'Dacă nu găsești răspunsul nostru în acest interval, verifică și folderul de mesaje nedorite (Spam).' },
      { p: `Dacă nu ai trimis tu solicitarea, poți ignora acest mesaj sau ne poți semnala situația la ${replyTo}.` },
      { sign: { lines: ['Echipa SAS 360', 'Dincolo de vizibil.'], url: SITE_URL } },
    ],
    seat: 'Sediu',
    registry: 'Nr. Reg. Com.',
    cui: 'CUI',
    policy: 'Politica de confidențialitate',
    policyUrl: `${SITE_URL}legal/confidentialitate/`,
  },
  en: {
    htmlLang: 'en',
    subject: 'Thank you for contacting us – SAS 360',
    body: (replyTo) => [
      { p: 'Hello,' },
      { p: 'Thank you for contacting us! We received the details you sent through the form on sas360.ro.' },
      { p: `We will reply within two working days from ${replyTo}. If you can’t find our message, please check your spam folder too.` },
      { list: [{ label: 'Website', url: `${SITE_URL}en/` }] },
      { p: `If you did not fill in the form, please ignore this message or write to us at ${replyTo} and we will delete your address from our records.` },
      { sign: { lines: ['The SAS 360 team'] } },
    ],
    seat: 'Registered office',
    registry: 'Trade Register no.',
    cui: 'Tax ID (CUI)',
    policy: 'Privacy policy',
    policyUrl: `${SITE_URL}en/legal/privacy/`,
  },
});

// Culori neutre (gri), alese pentru contrast pe fundal deschis; paleta de brand vine in M1.
const INK = '#1C1C1C';
const MUTED = '#555555';
const LINK = '#1F4E79';
const PAGE_BG = '#F2F2F2';
const CARD_BG = '#FAFAFA';
const RULE = '#D0D0D0'; // doar decorativ (linii): nu poarta text, deci contrastul nu se aplica
export const CONFIRM_COLORS = Object.freeze({ INK, MUTED, LINK, PAGE_BG, CARD_BG });

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Subsolul legal: doar campurile completate ale firmei, separate prin " · ". */
function legalLine(c, l) {
  const parts = [
    CONFIRM_FIRM.denumire,
    CONFIRM_FIRM.sediu && `${c.seat}: ${l === 'en' ? CONFIRM_FIRM.sediuEn || CONFIRM_FIRM.sediu : CONFIRM_FIRM.sediu}`,
    CONFIRM_FIRM.rc && `${c.registry}: ${CONFIRM_FIRM.rc}`,
    CONFIRM_FIRM.cui && `${c.cui}: ${CONFIRM_FIRM.cui}`,
  ];
  return parts.filter(Boolean).join(' · ');
}

/**
 * @param {'ro'|'en'} [lang] orice altceva decat 'en' => 'ro'
 * @param {string} replyTo adresa de la care raspunde firma (primul destinatar din LEAD_NOTIFY_TO); obligatorie
 * @returns {{ subject: string, text: string, html: string, headers: Record<string,string> }}
 */
export function buildConfirmEmail(lang = 'ro', replyTo) {
  if (typeof replyTo !== 'string' || replyTo.trim() === '') throw new Error('buildConfirmEmail: replyTo lipseste');
  const l = lang === 'en' ? 'en' : 'ro';
  const c = COPY[l];
  const blocks = c.body(replyTo);
  const legal = legalLine(c, l);

  const blockText = (b) => {
    if (b.p !== undefined) return b.p;
    if (b.list) return b.list.map((i) => `${i.label}: ${i.url}`).join('\n');
    return [...b.sign.lines, ...(b.sign.url ? [b.sign.url] : [])].join('\n');
  };
  const text = [...blocks.flatMap((b) => [blockText(b), '']), '--', ...(legal ? [legal] : []), `${c.policy}: ${c.policyUrl}`].join('\n');

  // `tap`: tinta mai mare pe telefon pentru linkurile din lista
  const link = (href, label, tap = false) =>
    `<a href="${esc(href)}" style="color:${LINK};text-decoration:underline;${tap ? 'display:inline-block;padding:4px 0;' : ''}">${esc(label)}</a>`;
  const p = (s, extra = '') => `<p style="margin:0 0 16px 0;${extra}">${s}</p>`;
  const blockHtml = (b) => {
    if (b.p !== undefined) return p(esc(b.p));
    if (b.list) return `<ul style="margin:0 0 16px 0;padding-left:20px;">\n${b.list.map((i) => `<li>${esc(i.label)}: ${link(i.url, i.url, true)}</li>`).join('\n')}\n</ul>`;
    const [name, ...rest] = b.sign.lines;
    return p([`<strong>${esc(name)}</strong>`, ...rest.map(esc), ...(b.sign.url ? [link(b.sign.url, b.sign.url, true)] : [])].join('<br>'));
  };
  const html = [
    '<!doctype html>',
    `<html lang="${c.htmlLang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(c.subject)}</title></head>`,
    `<body style="margin:0;padding:0;background:${PAGE_BG};">`,
    `<div style="background:${PAGE_BG};padding:24px 12px;">`,
    `<div style="max-width:560px;margin:0 auto;background:${CARD_BG};color:${INK};padding:28px 24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;">`,
    `<p style="margin:0 0 8px 0;font-weight:bold;font-size:18px;letter-spacing:0.5px;color:${INK};">SAS 360</p>`,
    `<div style="height:3px;line-height:3px;font-size:0;background:${RULE};margin:0 0 24px 0;">&nbsp;</div>`,
    ...blocks.map(blockHtml),
    `<hr style="border:0;border-top:1px solid ${RULE};margin:20px 0;">`,
    ...(legal ? [p(esc(legal), `font-size:13px;line-height:1.5;color:${MUTED};margin-bottom:8px;`)] : []),
    p(link(c.policyUrl, c.policy), `font-size:13px;color:${MUTED};margin-bottom:0;`),
    '</div></div></body></html>',
  ].join('\n');

  return { subject: c.subject, text, html, headers: { ...CONFIRM_HEADERS } };
}

/** SHA-256 hex (Web Crypto: Workers si Node). */
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Cheia de idempotenta pentru confirmare: stabila pentru aceeasi casuta (dupa normalizarea de deduplicare
 * primita de la apelant), fara adresa in clar. Resend o pastreaza 24 h => cel mult o confirmare / 24 h / casuta.
 * Lungime: 13 + 64 = 77 (limita Resend: 256).
 */
export async function confirmIdempotencyKey(normalizedEmail) {
  return `lead-confirm-${await sha256Hex(normalizedEmail)}`;
}
