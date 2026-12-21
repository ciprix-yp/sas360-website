// Notificarea catre echipa: HTML-ul (design E2) si etichetele; textul simplu ramane in server/lead.js (`notifyEmail`).
// Toate valorile vin de la vizitator: trec prin `esc` din server/email-html.js; linkurile mailto:/tel: se construiesc doar
// din valori validate. Etichetele de interes si serviciu vin din textele formularului (src/i18n/ro.json), nu sunt copiate.
import ro from '../src/i18n/ro.json' with { type: 'json' };
import { parseWorkshop, workshopDay, WORKSHOP_NEXT } from '../src/lib/lead-contract.js';
import { EMAIL_COLORS as C, DISPLAY, WRAP, esc, oneLine, truncate, mailHref, telHref, multiline, emailShell } from './email-html.js';

const INTEREST_KEYS = { oferta: 'form.interestOferta', educatie: 'form.interestEducatie', colaborare: 'form.interestColaborare', altceva: 'form.interestAltceva' };
const SERVICE_KEYS = { arhitectura: 'form.serviceArhitectura', topografie: 'form.serviceTopografie', 'nu-stiu': 'form.serviceNuStiu' };
const has = (map, key) => typeof key === 'string' && Object.hasOwn(map, key);

/** Eticheta interesului, asa cum o vede vizitatorul in formular; o valoare necunoscuta ramane ca atare (se escapeaza la afisare). */
export const interestLabel = (value) => (has(INTEREST_KEYS, value) ? ro[INTEREST_KEYS[value]] : String(value));
/** Eticheta serviciului din formular. */
export const serviceLabel = (value) => (has(SERVICE_KEYS, value) ? ro[SERVICE_KEYS[value]] : String(value));

/** Rândul „Workshop” din notificare: doar un id validat (parseWorkshop) ajunge în text; orice altă valoare dă rândul fix. */
export function workshopLabel(workshop) {
  if (workshop === WORKSHOP_NEXT) return 'fără dată (vrea să afle data următorului)';
  return parseWorkshop(workshop) === null ? 'valoare nerecunoscută' : workshop;
}

/** `AAAA-LL-ZZ` -> `ZZ.LL.AAAA` (data din id-ul validat al workshopului). */
const roDate = (day) => day.split('-').reverse().join('.');

/** Telefonul normalizat +40 se afiseaza cu spatii; orice altceva ramane cum e. */
const showPhone = (phone) => (/^\+40\d{9}$/.test(phone) ? phone.replace(/^(\+40)(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4') : phone);

const TABLE = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="table-layout:fixed;">';
const GAP = '<tr><td height="10" style="height:10px;font-size:0;line-height:0;">&nbsp;</td></tr>';

/** Rand de fapte: eticheta mica + valoare, optional o a doua linie mica. */
const factRow = ([label, value, small], i) => {
  const top = i ? `border-top:1px solid ${C.line};` : '';
  const sub = small ? `<br><span class="m" style="font-size:13px;color:${C.steel};">${esc(small)}</span>` : '';
  return `<tr><td class="m ln" width="96" valign="top" style="width:96px;padding:10px 8px 10px 0;${top}font-size:14px;line-height:22px;color:${C.steel};">${esc(label)}</td><td class="t ln" valign="top" style="padding:10px 0;${top}font-size:16px;line-height:22px;color:${C.ink};${WRAP}">${esc(value)}${sub}</td></tr>`;
};

/** Buton pe tot randul: eticheta mica + valoarea mare; fara `href` valid e doar text, nu link. */
function button(label, href, value, note, primary) {
  const bg = primary ? C.accent : C.white;
  const fg = primary ? C.white : C.ink;
  const inner = `<span class="${primary ? '' : 'm'}" style="font-size:13px;line-height:18px;color:${primary ? C.white : C.steel};">${esc(label)}${note ? ` ${esc(note)}` : ''}</span><br><strong class="${primary ? '' : 't'}" style="font-size:19px;line-height:26px;color:${fg};${WRAP}">${esc(value)}</strong>`;
  const box = 'display:block;padding:11px 18px 12px 18px;';
  const body = href ? `<a href="${esc(href)}" style="${box}color:${fg};text-decoration:none;">${inner}</a>` : `<div style="${box}">${inner}</div>`;
  return `<tr><td class="${primary ? '' : 'btn2'}" bgcolor="${bg}" style="background:${bg};border:1px solid ${primary ? C.accent : C.steel};mso-padding-alt:11px 18px 12px 18px;">${body}</td></tr>`;
}

/**
 * HTML-ul notificarii. Randurile fara valoare la serviciu si companie nu se afiseaza (in text raman cu „-”).
 * @param {object} lead cererea validata de handleLead
 * @param {{ consentVersion: string, source: string }} meta
 * @returns {string}
 */
export function buildNotifyHtml(lead, { consentVersion, source }) {
  const day = workshopDay(lead.workshop);
  const name = oneLine(lead.name);
  const email = oneLine(lead.email);
  const phone = lead.phone ? oneLine(lead.phone) : null;
  const phoneHref = telHref(phone);
  const emailHref = mailHref(email);
  const typed = phone && lead.phoneInput ? `(introdus: ${oneLine(lead.phoneInput)})` : '';

  const facts = [
    ['Interes', interestLabel(lead.interest)],
    ...(lead.service ? [['Serviciu', serviceLabel(lead.service)]] : []),
    ...(lead.workshop ? [day ? ['Workshop', roDate(day), workshopLabel(lead.workshop)] : ['Workshop', workshopLabel(lead.workshop)]] : []),
    ...(lead.company ? [['Companie', oneLine(lead.company)]] : []),
  ];
  const tech = [
    ['Pagina', lead.page ? oneLine(lead.page) : '-'],
    ['UTM', [lead.utm_source, lead.utm_medium, lead.utm_campaign].map((v) => v ?? '-').join(' / ')],
    ['Acord GDPR', `${lead.consentAt} (${consentVersion})`],
    ['Sursa', source],
    ['Limba formularului', lead.lang === 'en' ? 'EN' : 'RO'],
    ['ID', lead.id],
  ];
  const techRow = ([l, v]) =>
    `<tr><td class="m" width="128" valign="top" style="width:128px;padding:2px 8px 2px 0;font-size:12px;line-height:18px;color:${C.steel};">${esc(l)}</td><td class="m" valign="top" style="padding:2px 0;font-size:12px;line-height:18px;color:${C.steel};${WRAP}">${esc(v)}</td></tr>`;

  const rows = [
    `<tr><td class="px" style="padding:28px 40px 32px 40px;">
<p class="acc" style="margin:0 0 4px 0;font-size:14px;line-height:20px;font-weight:bold;color:${C.accent};">Cerere nouă de pe site</p>
<p class="m" style="margin:0 0 2px 0;font-size:13px;line-height:18px;color:${C.steel};">Nume</p>
<p class="t h1" style="margin:0 0 14px 0;font-family:${DISPLAY};font-size:28px;line-height:1.2;font-weight:bold;color:${C.ink};${WRAP}">${esc(name)}</p>
${TABLE}${facts.map(factRow).join('')}</table>
${TABLE}${GAP}${button('Telefon', phoneHref, phone ? showPhone(phone) : '-', typed, Boolean(phoneHref))}${GAP}${button('Email', emailHref, email, '', !phoneHref && Boolean(emailHref))}</table>
<p class="m" style="margin:26px 0 8px 0;font-size:14px;line-height:20px;color:${C.steel};">Mesajul vizitatorului:</p>
${TABLE}<tr><td class="panel t" bgcolor="${C.tint}" style="background:${C.tint};padding:18px 20px;font-size:16px;line-height:25px;color:${C.ink};${WRAP}">${lead.message ? multiline(lead.message) : '-'}</td></tr></table>
<p class="m" style="margin:16px 0 0 0;font-size:14px;line-height:22px;color:${C.steel};">Răspunde direct la acest email ca să-i scrii persoanei (Reply-To).</p>
</td></tr>`,
    `<tr><td class="px ln" style="padding:16px 40px 24px 40px;border-top:1px solid ${C.line};">${TABLE}${tech.map(techRow).join('')}</table></td></tr>`,
  ];
  const preheader = `Telefon: ${phone ? showPhone(phone) : '-'} · Mesaj: ${truncate(oneLine(lead.message), 90)}`;
  return emailShell({ lang: 'ro', title: 'Cerere nouă de pe site', preheader, rows });
}
