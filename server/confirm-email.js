// Confirmarea trimisa vizitatorului dupa ce formularul a ajuns la echipa.
// Text FIX, fara niciun camp introdus de vizitator: acelasi continut pentru aceeasi limba, deci (a) nu poate fi
// folosit ca releu de spam si (b) cheia de idempotenta Resend ramane valida (acelasi corp => fara 409).
// Fara dependente: ruleaza in Worker si in `node --test`. HTML-ul (design E2, antet grafit) foloseste sablonul comun din
// server/email-html.js; subiectul si varianta text nu s-au schimbat (tests/lead-confirm.test.mjs le compara litera cu litera).
import { CONTACT_EMAIL, CONTACT_TELEPHONE, CONTACT_TELEPHONE_INTL } from '../src/lib/contact.ts';
import { EMAIL_COLORS as C, SITE_URL, DISPLAY, esc, link, mailHref, telHref, emailShell, safeHtml } from './email-html.js';

/** Datele firmei: COPIE a valorilor din src/lib/firm.js (serverul nu importa build-ul site-ului);
 *  tests/lead-confirm.test.mjs pica daca difera. Un camp gol lipseste din subsolul emailului. */
export const CONFIRM_FIRM = Object.freeze({
  denumire: 'SAS 360 S.R.L.',
  rc: 'J2025049076009',
  cui: '52105000',
});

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
    // Doar pentru HTML: `lead` = prima propoziție (afișată mare), `strong` = fragment îngroșat, `note` = notă mică sub linie; textul simplu le ignoră.
    // Textul vine din lotul copywriterului v1.0 (15.12.2026), cu ciorna `continut/contact.md` din intern; formularea despre mesajele trimise din greșeală nu promite ștergerea datelor.
    body: (replyTo) => [
      { p: 'Bună,' },
      { p: `Am primit mesajul tău. Îți mulțumim că ne-ai scris. Îți vom răspunde în cel mult două zile lucrătoare, de la adresa ${replyTo}, pentru a clarifica solicitarea și următorul pas.`, lead: 'Am primit mesajul tău.', strong: 'în cel mult două zile lucrătoare' },
      { p: 'Dacă nu găsești răspunsul nostru în acest interval, verifică și folderul de mesaje nedorite (Spam).', note: true },
      { p: `Dacă nu ai trimis tu solicitarea, poți ignora acest mesaj sau ne poți semnala situația la ${replyTo}.`, note: true },
      { sign: { lines: ['Echipa SAS 360', 'Dincolo de vizibil.'], url: SITE_URL } },
    ],
    preheader: (replyTo) => `Îți vom răspunde în cel mult două zile lucrătoare, de la adresa ${replyTo}, pentru a clarifica solicitarea și următorul pas.`,
    emailLabel: 'E-mail',
    phoneLabel: 'Telefon',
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
      { p: 'Thank you for contacting us! We received the details you sent through the form on sas360.ro.', lead: 'Thank you for contacting us!' },
      { p: `We will reply within two working days from ${replyTo}. If you can’t find our message, please check your spam folder too.`, strong: 'within two working days' },
      { list: [{ label: 'Website', url: `${SITE_URL}en/` }] },
      { p: `If you did not fill in the form, please ignore this message or write to us at ${replyTo} and we will delete your address from our records.`, note: true },
      { sign: { lines: ['The SAS 360 team'] } },
    ],
    preheader: (replyTo) => `We will reply within two working days from ${replyTo}.`,
    emailLabel: 'Email',
    phoneLabel: 'Phone',
    registry: 'Trade Register no.',
    cui: 'Tax ID (CUI)',
    policy: 'Privacy policy',
    policyUrl: `${SITE_URL}en/legal/privacy/`,
  },
});

/** Subsolul legal: doar campurile completate ale firmei, separate prin " · ". */
function legalLine(c) {
  const parts = [
    CONFIRM_FIRM.denumire,
    CONFIRM_FIRM.rc && `${c.registry}: ${CONFIRM_FIRM.rc}`,
    CONFIRM_FIRM.cui && `${c.cui}: ${CONFIRM_FIRM.cui}`,
  ];
  return parts.filter(Boolean).join(' · ');
}

/**
 * @param {'ro'|'en'} [lang] orice altceva decat 'en' => 'ro'
 * @param {string} replyTo adresa de la care raspunde firma (primul destinatar din LEAD_NOTIFY_TO); obligatorie
 * @param {typeof confirmHtml} [renderHtml] doar pentru teste (simuleaza o eroare de generare)
 * @returns {{ subject: string, text: string, html: string, headers: Record<string,string> }}
 */
export function buildConfirmEmail(lang = 'ro', replyTo, renderHtml = confirmHtml) {
  if (typeof replyTo !== 'string' || replyTo.trim() === '') throw new Error('buildConfirmEmail: replyTo lipseste');
  const l = lang === 'en' ? 'en' : 'ro';
  const c = COPY[l];
  const blocks = c.body(replyTo);
  const legal = legalLine(c);

  const blockText = (b) => {
    if (b.p !== undefined) return b.p;
    if (b.list) return b.list.map((i) => `${i.label}: ${i.url}`).join('\n');
    return [...b.sign.lines, ...(b.sign.url ? [b.sign.url] : [])].join('\n');
  };
  const text = [...blocks.flatMap((b) => [blockText(b), '']), '--', ...(legal ? [legal] : []), `${c.policy}: ${c.policyUrl}`].join('\n');

  // Un HTML care nu se poate genera nu opreste confirmarea: pleaca doar textul (`html` lipseste).
  const html = safeHtml('confirmarii', () => renderHtml(c, blocks, legal, replyTo));
  return { subject: c.subject, text, ...(html ? { html } : {}), headers: { ...CONFIRM_HEADERS } };
}

const P = `margin:0 0 16px 0;font-size:16px;line-height:26px;color:${C.ink};`;

/** HTML-ul confirmarii (design E2): antet grafit, text aprobat, subsol grafit cu emailul si telefonul firmei. */
function confirmHtml(c, blocks, legal, replyTo) {
  const replyHref = mailHref(replyTo);
  // Textul se escapeaza INTAI; adresa de raspuns devine link doar daca e valida (fiecare aparitie).
  const rich = (s, strong) => {
    let out = esc(s);
    if (replyHref) out = out.replaceAll(esc(replyTo), () => link(replyHref, replyTo));
    return strong ? out.replace(esc(strong), (m) => `<strong>${m}</strong>`) : out;
  };
  const tap = 'display:inline-block;padding:4px 0;';
  const block = (b, i, all) => {
    if (b.p !== undefined && b.note) {
      const first = !all[i - 1]?.note;
      const gap = all[i + 1]?.note ? 10 : 28;
      return `<p class="m ln" style="margin:0 0 ${gap}px 0;${first ? `padding-top:20px;margin-top:24px;border-top:1px solid ${C.line};` : ''}font-size:14px;line-height:22px;color:${C.steel};">${rich(b.p)}</p>`;
    }
    if (b.p !== undefined && b.lead) {
      return `<p class="t" style="${P}"><span class="t h1" style="display:block;margin:0 0 12px 0;font-family:${DISPLAY};font-size:30px;line-height:1.2;letter-spacing:-0.3px;font-weight:bold;color:${C.ink};">${esc(b.lead)}</span><!--[if mso]><br><![endif]-->${rich(b.p.slice(b.lead.length), b.strong)}</p>`;
    }
    if (b.p !== undefined) return `<p class="t" style="${P}${i === 0 ? 'margin-bottom:12px;' : ''}">${rich(b.p, b.strong)}</p>`;
    if (b.list) return b.list.map((x) => `<p class="t" style="${P}">${esc(x.label)}: ${link(x.url, x.url, tap)}</p>`).join('');
    const [name, slogan] = b.sign.lines;
    const slogHtml = slogan ? `<br><span class="m" style="color:${C.steel};">${esc(slogan)}</span>` : '';
    const urlHtml = b.sign.url ? `<br>${link(b.sign.url, b.sign.url, tap)}` : '';
    return `<p class="t" style="margin:0;font-size:16px;line-height:26px;color:${C.ink};"><strong style="font-family:${DISPLAY};">${esc(name)}</strong>${slogHtml}${urlHtml}</p>`;
  };
  // Celula din subsol: eticheta mica + valoarea, toata celula se apasa. Fara link valid, doar text.
  const cell = (label, href, value, first) => {
    const style = 'display:inline-block;padding:3px 0;font-size:15px;line-height:22px;color:' + C.onInk + ';text-decoration:none;white-space:nowrap;';
    const inner = href ? `<a href="${esc(href)}" style="${style}">${esc(value)}</a>` : `<span style="${style}">${esc(value)}</span>`;
    return `<td class="cell${first ? ' cell1' : ''}" width="50%" valign="top" style="width:50%;padding:18px 12px 18px ${first ? 40 : 24}px;${first ? `border-right:1px solid ${C.inkLine};` : ''}border-bottom:1px solid ${C.inkLine};font-size:13px;line-height:20px;"><span style="color:${C.onInkMuted};">${esc(label)}</span><br>${inner}</td>`;
  };
  const legalHtml = legal.split(' · ').map((x) => `<span style="white-space:nowrap;">${esc(x)}</span>`).join(' · ');
  const rows = [
    `<tr><td class="px" style="padding:36px 40px 36px 40px;">\n${blocks.map(block).join('\n')}\n</td></tr>`,
    `<tr><td bgcolor="${C.ink}" style="background:${C.ink};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${cell(c.emailLabel, mailHref(CONTACT_EMAIL), CONTACT_EMAIL, true)}${cell(c.phoneLabel, telHref(CONTACT_TELEPHONE_INTL), CONTACT_TELEPHONE, false)}</tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="px" style="padding:18px 40px 24px 40px;font-size:13px;line-height:20px;"><span style="color:${C.onInkMuted};">${legalHtml}</span><br><a href="${esc(c.policyUrl)}" style="display:inline-block;padding:6px 0;color:${C.onInk};text-decoration:underline;">${esc(c.policy)}</a></td></tr></table>
</td></tr>`,
  ];
  return emailShell({ lang: c.htmlLang, title: c.subject, preheader: c.preheader(replyTo), rows });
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
