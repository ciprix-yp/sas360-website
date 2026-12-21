// Sablonul HTML comun al emailurilor SAS 360 (confirmarea catre vizitator si notificarea catre echipa), ADR-0028.
// Fara dependente si fara date personale: ruleaza in Worker si in `node --test`. Regulile de siguranta sunt AICI:
//  - orice valoare care vine de la vizitator trece prin `esc` (UN singur helper, valabil si pentru atribute);
//  - `mailto:` / `tel:` se construiesc doar din valori validate (`mailHref`, `telHref`), altfel valoarea ramane text;
//  - singura imagine permisa e antetul de pe domeniul propriu (`EMAIL_HEADER_IMG`); fara fonturi, pixeli sau parametri.
import { isValidEmail } from '../src/lib/email.js';

/** Adresa site-ului: singura constanta pentru linkuri si imagini in emailuri (aceeasi valoare ca SITE_ORIGIN din src/lib/seo.ts; un test o verifica). */
export const SITE_URL = 'https://sas360.ro/';
/** Antetul grafit (PNG 1200x256, afisat la 600x128), versionat in nume: o schimbare de imagine = fisier nou `.v2.png`. */
export const EMAIL_HEADER_IMG = `${SITE_URL}img/email/email-antet-grafit.v1.png`;
/** Lista fixa de imagini permise in emailuri. */
export const EMAIL_IMAGES = Object.freeze([EMAIL_HEADER_IMG]);

/** Paleta emailurilor (aceleasi valori ca in manualul de brand; mod intunecat pentru clientii care citesc prefers-color-scheme). */
export const EMAIL_COLORS = Object.freeze({
  ink: '#101820', steel: '#263746', accent: '#006D78', line: '#A4B3BF', surface: '#F5F7FA', tint: '#E5E9EE', white: '#FFFFFF',
  onInk: '#F5F7FA', onInkMuted: '#A4B3BF', inkLine: '#3A4F61',
  dPage: '#0B1117', dCard: '#16202A', dPanel: '#1E2B37', dText: '#F5F7FA', dMuted: '#A4B3BF', dLink: '#00D4E8', dLine: '#3A4F61',
});
const C = EMAIL_COLORS;
export const FONT = "Inter,'Helvetica Neue',Arial,Helvetica,sans-serif";
export const DISPLAY = "'Space Grotesk','Helvetica Neue',Arial,Helvetica,sans-serif";
/** Un cuvant lung fara spatii nu are voie sa largeasca emailul. */
export const WRAP = 'word-break:break-word;overflow-wrap:anywhere;';

// Caractere care nu au loc intr-un text afisat: control (fara \t \n), zero-width, marci si suprascrieri bidi, BOM.
// U+200D (ZWJ) e scos INTENTIONAT (intra in \u200b-\u200f): in HTML nu avem nevoie de el, iar fara el un emoji compus
// (familie, profesie) se afiseaza ca emoji separate, nu ascunde text. Validarea din src/lib/lead-contract.js
// decide ce ZWJ trece la formular; aici e doar plasa de siguranta, deci alegem varianta stricta.
const INVISIBLE = /[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;
const ENTITY = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

/** SINGURUL helper de escapare: text si atribute (inclusiv ghilimele simple si duble). Scoate si caracterele invizibile. */
export const esc = (value) => String(value ?? '').replace(INVISIBLE, '').replace(/[&<>"'`]/g, (c) => ENTITY[c]);

/** Taie la cel mult `max` code points (nu unitati UTF-16): un emoji nu se rupe in doua si nu lasa un surogat izolat. */
export const truncate = (value, max) => [...String(value ?? '')].slice(0, max).join('');

/** Un singur rand, fara CR/LF si fara caractere de control (subiecte de email, valori scurte). */
export const oneLine = (value) => String(value ?? '').replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim();

/** `mailto:` doar pentru o adresa validata; partea locala se codifica (un `%0A` din adresa ramane litere, nu devine rand nou). */
export function mailHref(value) {
  if (!isValidEmail(value)) return null;
  const at = value.lastIndexOf('@');
  return `mailto:${encodeURIComponent(value.slice(0, at))}@${value.slice(at + 1)}`;
}

/** `tel:` doar pentru un numar normalizat (+ optional, 6-15 cifre). Fara numar valid nu exista link. */
export function telHref(value) {
  return typeof value === 'string' && /^\+?[0-9]{6,15}$/.test(value) ? `tel:${value}` : null;
}

/** Linkul din text: `href` trebuie sa fie deja construit din valori validate. */
export const link = (href, label, style = '', cls = 'lnk') =>
  `<a href="${esc(href)}" class="${cls}" style="color:${C.accent};text-decoration:underline;${style}">${esc(label)}</a>`;

/** Randurile de text ale unui mesaj: `\r\n`, `\r` si `\n` devin `<br>`; fiecare rand escapat. */
export const multiline = (text) => String(text).split(/\r\n|\r|\n/).map(esc).join('<br>');

/**
 * Cadrul comun: antetul cu logo, cardul de 600 px, modul intunecat, preheader ascuns.
 * @param {{ lang: string, title: string, preheader: string, rows: string[] }} p `rows` sunt `<tr>` deja escapate de apelant
 */
export function emailShell({ lang, title, preheader, rows }) {
  return `<!doctype html>
<html lang="${esc(lang)}" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(title)}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><style>table{border-collapse:collapse}td,p,a,span,strong{font-family:Arial,sans-serif !important}</style><![endif]-->
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
a[x-apple-data-detectors]{color:inherit !important;text-decoration:none !important}
@media (max-width:480px){.px{padding-left:24px !important;padding-right:24px !important}.out{padding:0 !important}.h1{font-size:25px !important}.lg{text-indent:24px !important}.cell{padding-left:16px !important;padding-right:8px !important}.cell1{padding-left:24px !important}}
@media (prefers-color-scheme:dark){.page{background:${C.dPage} !important}.card{background:${C.dCard} !important}.panel{background:${C.dPanel} !important}.t{color:${C.dText} !important}.m{color:${C.dMuted} !important}.lnk,.acc{color:${C.dLink} !important}.ln{border-color:${C.dLine} !important}.bar{background:${C.dLink} !important}.btn2{background:${C.dPanel} !important;border-color:${C.dMuted} !important}}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:${C.tint};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${C.tint};mso-hide:all;">${esc(preheader)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.tint}" style="background:${C.tint};">
<tr><td class="out" align="center" style="padding:24px 0;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.white}" style="max-width:600px;background:${C.white};font-family:${FONT};">
<tr><td bgcolor="${C.ink}" style="background:${C.ink};font-size:0;line-height:0;"><img src="${EMAIL_HEADER_IMG}" width="600" height="128" alt="SAS 360" class="lg" style="display:block;width:100%;max-width:600px;height:auto;border:0;font-family:${DISPLAY};font-size:26px;line-height:72px;font-weight:bold;color:${C.onInk};text-indent:40px;"></td></tr>
${rows.join('\n')}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
}

/** Rularea unui generator de HTML cu plasa de siguranta: la orice eroare intoarce `undefined` (emailul pleaca ca text simplu) si loga doar numele erorii. */
export function safeHtml(label, render) {
  try {
    // toWellFormed: plasa de siguranta, un surogat izolat in corpul JSON ar putea fi respins de Resend.
    return render().toWellFormed();
  } catch (error) {
    console.error(`lead: HTML-ul ${label} nu s-a generat (${error?.name ?? 'eroare'}); emailul pleaca ca text simplu`);
    return undefined;
  }
}
