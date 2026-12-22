// Logica formularului de contact (POST /api/lead), apelata de Worker-ul site-ului.
// Fara dependente externe: ruleaza in Cloudflare Workers si in `node --test`.
// Tot ce tine de runtime (fetch, ceas, waitUntil, pauze) intra prin parametri, ca sa poata fi inlocuit in teste.
// Nu stocam nimic: cererea ajunge doar pe email (notificare catre firma, apoi confirmare catre vizitator).

import { isValidEmail } from '../src/lib/email.js';
import { parsePhone, assumedRomanianPrefix } from '../src/lib/phone.js';
import { buildConfirmEmail, confirmIdempotencyKey } from './confirm-email.js';
import { oneLine, truncate, safeHtml } from './email-html.js';
import { buildNotifyHtml, workshopLabel } from './notify-email.js';
import { INTERESTS, SERVICES, NAME_MAX_CHARS, COMPANY_MAX_CHARS, cleanText, parseMessage, sanitizePage, parseWorkshop, workshopDay, WORKSHOP_NEXT, WORKSHOP_UNRECOGNIZED } from '../src/lib/lead-contract.js';

// 16 KB: un mesaj de 2000 de caractere poate ajunge la 8000 de octeți (4 octeți pe caracter) înainte de JSON și celelalte câmpuri.
export const MAX_BODY_BYTES = 16 * 1024;
// Data publicarii politicii de confidentialitate = DATA_PUBLICARII din src/lib/firm.js. Se tine in pas cu ea;
// tests/legal-consistency.test.mjs pica daca difera. Nu importam firm.js aici: serverul ruleaza in Worker,
// separat de build-ul site-ului.
export const CONSENT_VERSION = 'confidentialitate-2026-12-22';
export const SOURCE = 'site';
// ADR-0013: contractul câmpurilor are o singură sursă, partajată cu formularul (src/lib/lead-contract.js).
export { INTERESTS, SERVICES, MESSAGE_MAX_CHARS, sanitizePage, parseWorkshop } from '../src/lib/lead-contract.js';
/** Limbile formularului (azi doar `ro`; `en` e pregatit in harta de rute). */
const FORM_LANGS = ['ro', 'en'];

/** Variabilele de mediu fara valoare implicita: lipsa oricareia opreste cererea cu o eroare care le numeste. */
export const REQUIRED_ENV = Object.freeze(['TURNSTILE_SECRET_KEY', 'LEAD_NOTIFY_TO', 'LEAD_FROM']);
/** In plus, doar in productie (acolo pleaca emailuri reale). */
export const REQUIRED_ENV_PRODUCTION = Object.freeze(['RESEND_API_KEY']);

/** Numele binding-ului Workers Rate Limiting din wrangler.jsonc (`ratelimits`); scripts/check-deploy.mjs il cere in productie. */
export const RATE_LIMIT_BINDING = 'LEAD_RATE_LIMITER';
/** Perioada limitei din wrangler.jsonc (secunde); valoarea din `Retry-After` la 429. Binding-ul accepta doar 10 sau 60. */
export const RATE_LIMIT_PERIOD_SECONDS = 60;
/** Cheia comuna a cererilor fara IP valid (CF-Connecting-IP lipseste doar in afara Cloudflare): un singur cos, strict, nu fara limita. */
const NO_IP_KEY = 'no-ip';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const RESEND_URL = 'https://api.resend.com/emails';
const PRODUCTION_HOSTS = ['sas360.ro', 'www.sas360.ro'];
// Mediul se decide pe hostul cererii, parsat cu `new URL` (ADR-0002/ADR-0003):
// - preview: `env.SITE_ENV === 'preview'` (setat doar in `previews.vars` din wrangler.jsonc) SI hostul
//   `<prefix>-sas360-site.<eticheta>.workers.dev`: https, fara port, patru etichete exact; subdomeniul contului nu se verifica
//   (pe Cloudflare o cerere ajunge la acest Worker doar pe hosturile lui);
// - productie: https, fara port, exact sas360.ro sau www.sas360.ro, si SITE_ENV diferit de `preview`;
// - local: localhost, 127.0.0.1, [::1] (tratat ca preview, indiferent de SITE_ENV);
// - orice alt host sau combinatie (de ex. flag de preview pe host de productie): refuzat (403 `origin`).
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
/** Numele Worker-ului (wrangler.jsonc `name`): eticheta de preview se termina cu `-<WORKER_NAME>`. */
export const WORKER_NAME = 'sas360-site';
const PREVIEW_LABEL_SUFFIX = `-${WORKER_NAME}`;
const DNS_LABEL_MAX = 63;
const PREVIEW_PREFIX = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
// Eticheta DNS: 1-63 de caractere, fara cratima la capete.
const DNS_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
/** Valoarea lui `env.SITE_ENV` in blocul `previews` din wrangler.jsonc. */
const SITE_ENV_PREVIEW = 'preview';
// Cheile de test Cloudflare (Turnstile): secretul are forma asta; siteverify raspunde cu acest hostname.
const TEST_SECRET_KEY = /^[123]x0+AA$/;
const TEST_HOSTNAME = 'example.com';
const FETCH_TIMEOUT_MS = 8000;
const RETRY_DELAY_MS = 1000;
// Numele campului-capcana: identic in CaptureForm.astro si CaptureFormScript.astro (test de contract).
// Neutru, ca managerii de parole sa nu-l completeze; vechiul `website` se ignora (pagini din cache).
export const HONEYPOT_FIELD = 'hp_x7';
const UTM_REGEX = /^[\w.-]{1,100}$/;
const TOKEN_MAX_LENGTH = 2048;

export function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    // `_headers` nu se aplica raspunsurilor Worker-ului: HSTS si nosniff se pun aici (aceeasi valoare ca in public/_headers).
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      ...extraHeaders,
    },
  });
}

/** Raspuns de eroare JSON `{ ok: false, error }` cu aceleasi antete ca jsonResponse (folosit si de worker/index.js). */
export const fail = (error, status, extraHeaders = {}) => jsonResponse({ ok: false, error }, status, extraHeaders);

/** Calea exacta a endpointului. */
export const LEAD_PATH = '/api/lead';

/**
 * Orice cale diferita de LEAD_PATH (ex. cu slash final sau cu alta litera) primeste 404 JSON (aceleasi antete),
 * inainte de orice altceva: o regula WAF pe cale exacta nu se poate ocoli cu variante ale caii.
 * @param {Request} request
 * @returns {Response | null} 404 daca pathname nu e exact LEAD_PATH, altfel null
 */
export function rejectOtherPaths(request) {
  let pathname;
  try {
    pathname = new URL(request.url).pathname;
  } catch (_error) {
    return fail('not_found', 404);
  }
  return pathname === LEAD_PATH ? null : fail('not_found', 404);
}

// `oneLine` (un singur rand, fara CR/LF si fara caractere de control) traieste in server/email-html.js, langa restul
// ajutoarelor de email; se reexporta de aici ca sa nu se schimbe importurile existente.
export { oneLine };

/**
 * Mediul cererii, dupa URL-ul ei parsat (nu dupa prefixe/sufixe de sir).
 * @param {URL | string} urlOrString  URL-ul cererii
 * @param {{ SITE_ENV?: string }} [env]  SITE_ENV = `preview` doar in previews.vars; lipsa lui inseamna productie
 * @returns {'production' | 'preview' | null}  null = host necunoscut sau combinatie interzisa, cererea se refuza
 */
export function environmentOf(urlOrString, env = {}) {
  let url;
  try {
    url = urlOrString instanceof URL ? urlOrString : new URL(String(urlOrString));
  } catch (_error) {
    return null;
  }
  if (LOCAL_HOSTS.includes(url.hostname)) return url.protocol === 'http:' || url.protocol === 'https:' ? 'preview' : null;
  if (url.protocol !== 'https:' || url.port !== '') return null;
  const previewFlag = env?.SITE_ENV === SITE_ENV_PREVIEW;
  if (PRODUCTION_HOSTS.includes(url.hostname)) return previewFlag ? null : 'production';
  if (!previewFlag) return null;
  const labels = url.hostname.split('.');
  if (labels.length !== 4 || !DNS_LABEL.test(labels[1]) || labels[2] !== 'workers' || labels[3] !== 'dev') return null;
  const first = labels[0];
  if (first.length > DNS_LABEL_MAX || !first.endsWith(PREVIEW_LABEL_SUFFIX)) return null;
  const prefix = first.slice(0, -PREVIEW_LABEL_SUFFIX.length);
  // Prefixul gol = URL-ul de productie workers.dev (`sas360-site.<sub>.workers.dev`): nu e preview, se refuza.
  return PREVIEW_PREFIX.test(prefix) ? 'preview' : null;
}

const isTestSecret = (secret) => typeof secret === 'string' && TEST_SECRET_KEY.test(secret);

/**
 * Citeste corpul cu limita reala: numara octetii pe masura ce vin si renunta la depasire.
 * @returns {Promise<string | null>} textul, sau null daca a depasit limita
 */
async function readBodyLimited(request, maxBytes) {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(all);
}

/**
 * Browserul trimite Origin la orice POST facut cu fetch; un script fara Origin sau de pe alt site e refuzat.
 * Mereu cu Origin == originea cererii, iar hostul trebuie sa fie cunoscut (environmentOf): productia (sas360.ro,
 * www.sas360.ro), previewul Worker-ului (`<prefix>-sas360-site.<eticheta>.workers.dev`, cu SITE_ENV=preview) sau localhost.
 * @param {Request} request
 * @param {{ SITE_ENV?: string }} [env]
 */
export function isSameOrigin(request, env = {}) {
  const origin = request.headers.get('Origin');
  if (origin === null) return false;
  let url;
  try {
    url = new URL(request.url);
  } catch (_error) {
    return false;
  }
  return origin === url.origin && environmentOf(url, env) !== null;
}

function trimmed(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Valideaza corpul cererii si intoarce doar campurile cunoscute; orice altceva trimis de browser se ignora
 * (momentul acordului, sursa si versiunea consimtamantului le pune serverul).
 * @returns {{ ok: true, lead: object } | { ok: false, error: 'name'|'email'|'phone'|'interest'|'message'|'gdpr'|'invalid' }}
 */
export function parseLead(payload) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return { ok: false, error: 'invalid' };
  // Regula de text din src/lib/lead-contract.js (aceeași la client): invizibilele de copy-paste se scot, restul interzis se respinge.
  const cleanName = cleanText(payload.name);
  const name = cleanName.ok ? cleanName.text : '';
  if (!cleanName.ok || name.length < 1 || name.length > NAME_MAX_CHARS) return { ok: false, error: 'name' };
  const email = trimmed(payload.email);
  if (!isValidEmail(email)) return { ok: false, error: 'email' };
  // Telefon optional (src/lib/phone.js, aceleasi reguli ca la client): lipsa/null/gol => null; format gresit sau
  // non-string => 'phone'. Valoarea e normalizata (+40..., cifre). Nu se stocheaza: ajunge doar in notificare.
  const parsedPhone = parsePhone(payload.phone);
  if (!parsedPhone.ok) return { ok: false, error: 'phone' };
  // Cand normalizarea a adaugat +40 (0 + 9 cifre sau 9 cifre cu 7), pastram si textul introdus (doar [0-9 +().-], max 30, un rand):
  // un numar strain in format national nu se pierde. Ajunge doar in randul „Telefon” al notificarii.
  const phoneInput = parsedPhone.value !== null && assumedRomanianPrefix(payload.phone) ? payload.phone.trim() : null;
  if (typeof payload.interest !== 'string' || !INTERESTS.includes(payload.interest)) return { ok: false, error: 'interest' };
  const parsedMessage = parseMessage(payload.message);
  if (!parsedMessage.ok) return { ok: false, error: parsedMessage.error };
  const message = parsedMessage.text;
  if (payload.gdpr !== true) return { ok: false, error: 'gdpr' };
  // Serviciul: doar la ofertă și doar cu o valoare din listă; altfel se ignoră.
  const service = payload.interest === 'oferta' && typeof payload.service === 'string' && SERVICES.includes(payload.service) ? payload.service : null;
  // Workshopul: ca serviciul, doar la `educatie` și doar cu o valoare valida (parseWorkshop); altfel se ignora, nu se respinge.
  // Serverul nu are lista workshopurilor: valoarea e o eticheta pentru notificare, nu dovada ca workshopul exista.
  // Trimis, dar invalid: cererea se acceptă, iar notificarea spune doar că valoarea nu e recunoscută (valoarea nu se păstrează, nu se loghează).
  const workshopValid = payload.interest === 'educatie' ? parseWorkshop(payload.workshop) : null;
  const workshopSent = payload.interest === 'educatie' && payload.workshop !== undefined && payload.workshop !== null;
  const workshop = workshopValid ?? (workshopSent ? WORKSHOP_UNRECOGNIZED : null);

  let company = null;
  if (payload.company !== undefined && payload.company !== null) {
    if (typeof payload.company !== 'string') return { ok: false, error: 'invalid' };
    const cleanCompany = cleanText(payload.company);
    if (!cleanCompany.ok) return { ok: false, error: 'company' };
    company = cleanCompany.text || null;
    if (company !== null && company.length > COMPANY_MAX_CHARS) return { ok: false, error: 'company' };
  }
  // Limba formularului: optionala, doar 'ro' sau 'en' (sensibil la majuscule); lipsa sau null => 'ro'; orice altceva => invalid.
  let lang = 'ro';
  if (payload.lang !== undefined && payload.lang !== null) {
    if (typeof payload.lang !== 'string' || !FORM_LANGS.includes(payload.lang)) return { ok: false, error: 'invalid' };
    lang = payload.lang;
  }
  // Valorile UTM care nu respecta formatul se arunca (nu pierdem o cerere din cauza unei campanii cu caractere ciudate).
  const utm = (value) => (typeof value === 'string' && UTM_REGEX.test(value) ? value : null);
  return {
    ok: true,
    lead: {
      name,
      email,
      phone: parsedPhone.value,
      phoneInput,
      interest: payload.interest,
      service,
      workshop,
      message,
      page: sanitizePage(payload.page),
      company,
      lang,
      utm_source: utm(payload.utm_source),
      utm_medium: utm(payload.utm_medium),
      utm_campaign: utm(payload.utm_campaign),
    },
  };
}

/**
 * Emailul pentru echipa: text simplu (neschimbat) + HTML (server/notify-email.js), subiect pe un singur rand.
 * Daca HTML-ul nu se poate genera, intoarce doar textul: cererea ajunge oricum la echipa.
 * @param {object} lead
 * @param {(lead: object, meta: { consentVersion: string, source: string }) => string} [renderHtml] doar pentru teste
 */
export function notifyEmail(lead, renderHtml = buildNotifyHtml) {
  // Previewul nu trimite niciodata email (poarta din sendEmail), deci nu exista variante de test.
  // Workshop: subiect propriu (ziua vine din id-ul deja validat, nu din text liber); numele trece prin oneLine ca la celelalte.
  const day = workshopDay(lead.workshop);
  const heading =
    lead.workshop === WORKSHOP_NEXT
      ? `[sas360] Interes workshop, fără dată: ${lead.name}`
      : day !== null
        ? `[sas360] Înscriere workshop (${day}): ${lead.name}`
        : `[sas360] Cerere nouă (${lead.interest}): ${lead.name}`;
  const subject = truncate(oneLine(heading), 180); // pe code points: un emoji nu se rupe (surogat izolat = corp respins)
  // Telefon normalizat; daca normalizarea a presupus +40, si textul introdus (un numar strain in format national nu se pierde).
  const introdus = lead.phone && lead.phoneInput ? ` (introdus: ${oneLine(lead.phoneInput)})` : '';
  const phoneLine = lead.phone ? `${oneLine(lead.phone)}${introdus}` : '-';
  const lines = [
    'Cerere nouă de pe site',
    '',
    `Nume: ${oneLine(lead.name)}`,
    `Email: ${oneLine(lead.email)}`,
    `Telefon: ${phoneLine}`,
    `Companie: ${lead.company ? oneLine(lead.company) : '-'}`,
    `Interes: ${lead.interest}`,
    `Serviciu: ${lead.service ?? '-'}`,
    ...(lead.workshop ? [`Workshop: ${workshopLabel(lead.workshop)}`] : []),
    // `page` a trecut prin sanitizePage (cale pe site) sau lipsește; oneLine pentru cazul în care lead-ul vine din altă parte.
    `Pagina: ${lead.page ? oneLine(lead.page) : '-'}`,
    `UTM: ${[lead.utm_source, lead.utm_medium, lead.utm_campaign].map((v) => v ?? '-').join(' / ')}`,
    `Acord GDPR: ${lead.consentAt} (${CONSENT_VERSION})`,
    `Sursa: ${SOURCE}`,
    `Limba formularului: ${lead.lang === 'en' ? 'EN' : 'RO'}`, // notificarea ramane in romana, indiferent de limba formularului
    `ID: ${lead.id}`,
    '',
    // Textul simplu al mesajului (varianta HTML, separat, îl pune într-un panou escapat); fiecare rând începe cu `> `, ca un rând al vizitatorului să nu
    // poată imita un rând al notificării (de ex. „Email: …”). Nu ajunge în niciun header.
    'Mesaj:',
    ...(lead.message ? lead.message.split('\n').map((line) => `> ${line}`) : ['-']),
    '',
    'Răspunde direct la acest email ca să-i scrii persoanei (Reply-To).',
  ];
  const html = safeHtml('notificarii', () => renderHtml(lead, { consentVersion: CONSENT_VERSION, source: SOURCE }));
  return { subject, text: lines.join('\n'), ...(html ? { html } : {}) };
}

/** Confirmarea catre vizitator: text fix (RO/EN dupa `lang`), fara campurile lui. Continutul e in server/confirm-email.js. */
export function confirmEmail(lang = 'ro', replyTo, renderHtml) {
  return buildConfirmEmail(lang, replyTo, renderHtml);
}

const addressList = (value) => String(value || '').split(',').map((s) => s.trim()).filter(Boolean);

/** Lista de destinatari din LEAD_NOTIFY_TO (separati prin virgula); goala daca variabila lipseste. */
export const recipients = (value) => addressList(value);

/** Numele variabilelor obligatorii care lipsesc sau sunt goale (doar numele, niciodata valorile). */
export function missingEnv(env, environment) {
  const required = environment === 'production' ? [...REQUIRED_ENV, ...REQUIRED_ENV_PRODUCTION] : REQUIRED_ENV;
  return required.filter((name) => {
    const value = env?.[name];
    if (typeof value !== 'string' || value.trim() === '') return true;
    return name === 'LEAD_NOTIFY_TO' && recipients(value).length === 0;
  });
}

/** IP-ul clientului din `CF-Connecting-IP`, sau `null` daca lipseste ori nu are forma unui IP. */
function clientIp(request) {
  const rawIp = (request.headers.get('CF-Connecting-IP') || '').trim();
  return rawIp.length <= 64 && /^[0-9a-f:.]+$/i.test(rawIp) ? rawIp : null;
}

/** Cele 8 grupuri (siruri hex 1-4 cifre) ale unei adrese IPv6, sau `null` daca forma nu e valida. Fara exceptii. */
function ipv6Groups(address) {
  let text = address;
  // Coada IPv4 incorporata (`::1.2.3.4`) = doua grupuri.
  const v4 = /^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  if (v4) {
    const octets = v4.slice(2).map(Number);
    if (octets.some((n) => n > 255)) return null;
    text = `${v4[1]}${((octets[0] << 8) | octets[1]).toString(16)}:${((octets[2] << 8) | octets[3]).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] === '' ? [] : halves[0].split(':');
  const tail = halves.length === 2 && halves[1] !== '' ? halves[1].split(':') : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 1 ? fill !== 0 : fill < 1) return null;
  const groups = [...head, ...Array.from({ length: halves.length === 2 ? fill : 0 }, () => '0'), ...tail];
  return groups.every((group) => /^[0-9a-f]{1,4}$/.test(group)) ? groups : null;
}

/**
 * Cheia limitei de rata pentru o adresa: IPv4 neschimbat; IPv4-mapped (`::ffff:a.b.c.d`) devine IPv4; IPv6 = prefixul /64
 * (primele 4 grupuri, minuscule, fara zerouri in fata), fiindca un client are de obicei un /64 intreg si altfel ar roti
 * adresa; IPv6 care nu se poate parsa (sau lipsa) = cheia comuna `no-ip`. Nu arunca. `ip` (adresa completa) ramane
 * cel trimis la siteverify.
 * @param {string | null} ip
 */
export function rateKey(ip) {
  if (ip === null) return NO_IP_KEY;
  if (!ip.includes(':')) return ip;
  const lower = ip.toLowerCase();
  const groups = ipv6Groups(lower);
  if (groups === null) return NO_IP_KEY;
  // IPv4-mapped in orice forma (`::ffff:1.2.3.4`, `0:0:0:0:0:ffff:102:304`, ...): grupurile 0-4 sunt 0, al 6-lea e ffff.
  if (groups.slice(0, 5).every((group) => Number.parseInt(group, 16) === 0) && Number.parseInt(groups[5], 16) === 0xffff) {
    const [high, low] = [Number.parseInt(groups[6], 16), Number.parseInt(groups[7], 16)];
    return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
  }
  return `v6:${groups.slice(0, 4).map((group) => Number.parseInt(group, 16).toString(16)).join(':')}::/64`;
}

/**
 * Limita de rata per IPv4 / per prefix IPv6 /64 (Workers Rate Limiting). Ruleaza dupa verificarea originii si INAINTE de citirea corpului,
 * Turnstile si Resend. Nu logheaza IP-ul.
 * - binding lipsa in productie: eroare de configurare (500 `server`, logata); check:deploy o prinde inainte de lansare;
 * - binding lipsa in preview/local: fara limita (previewul nu trimite emailuri si nu consuma cota Resend);
 * - `limit()` care arunca: cererea trece (Turnstile ramane), cu eroare in log.
 * @returns {Promise<Response | null>} raspunsul 429/500, sau `null` daca cererea poate continua
 */
async function enforceRateLimit(request, env, environment) {
  const limiter = env?.[RATE_LIMIT_BINDING];
  if (typeof limiter?.limit !== 'function') {
    if (environment !== 'production') return null;
    console.error(`lead: binding-ul ${RATE_LIMIT_BINDING} lipseste din configuratia productiei; cererea e refuzata`);
    return fail('server', 500);
  }
  try {
    const { success } = await limiter.limit({ key: rateKey(clientIp(request)) });
    if (success === false) return fail('rate', 429, { 'Retry-After': String(RATE_LIMIT_PERIOD_SECONDS) });
  } catch (error) {
    // Doar numele erorii (diagnoza), nu obiectul si nu mesajul: pot contine date din cerere.
    const errorKind = typeof error?.name === 'string' ? error.name.replace(/[^\w.-]/g, '').slice(0, 40) : '';
    const suffix = errorKind ? ` (${errorKind})` : '';
    console.error(`lead: limita de rata nu a raspuns${suffix}; cererea continua`);
  }
  return null;
}

/**
 * Erorile 409 Resend tratate silentios DOAR pe confirmare (mesaje fixe, fara date personale):
 * `invalid_idempotent_request` = cheia (aceeasi casuta) a fost folosita in 24 h cu alt corp => deja confirmat;
 * `concurrent_idempotent_requests` = o cerere cu aceeasi cheie e in curs => stare necunoscuta (poate a plecat, poate nu).
 * Orice alt 409 sau alt status ramane eroare.
 */
const IDEMPOTENCY_CONFLICTS = new Map([
  ['invalid_idempotent_request', 'lead: confirmare omisa, casuta a primit deja una in ultimele 24 h'],
  ['concurrent_idempotent_requests', 'lead: confirmare omisa, stare necunoscuta (o cerere cu aceeasi cheie e in curs)'],
]);

/** Valorile LEAD_CONFIRM care opresc confirmarea (dupa trim + litere mici): tolerant la scriere in dashboard. */
const CONFIRM_OFF_VALUES = new Set(['off', 'false', '0', 'no']);

/**
 * Confirmarea se trimite doar daca nu e oprita (LEAD_CONFIRM) si adresa nu e din domeniul firmei
 * (domeniul primului destinatar din LEAD_NOTIFY_TO): fara bucle si zgomot.
 */
function confirmWanted(env, lead) {
  if (CONFIRM_OFF_VALUES.has(String(env.LEAD_CONFIRM ?? '').trim().toLowerCase())) return false;
  const own = recipients(env.LEAD_NOTIFY_TO)[0] ?? '';
  const ownDomain = own.slice(own.lastIndexOf('@') + 1).toLowerCase();
  return lead.emailKey.slice(lead.emailKey.lastIndexOf('@') + 1) !== ownDomain;
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Numele erorii Resend (ex. `daily_quota_exceeded`), doar daca are forma asteptata: niciodata mesajul (poate contine adrese). */
async function resendErrorName(response) {
  try {
    const name = (await response.json())?.name;
    return typeof name === 'string' && /^[a-z_]{1,50}$/.test(name) ? name : '';
  } catch (_error) {
    return '';
  }
}

/**
 * Trimite un email prin Resend. In afara productiei NU trimite niciodata (nici cu RESEND_API_KEY setat): doar logheaza,
 * fara date personale. Poarta e prima instructiune, inaintea citirii cheii.
 * Cel mult `maxAttempts` incercari (implicit 2: o singura reincercare dupa ~1 s, acelasi corp si aceeasi cheie de
 * idempotenta, la timeout, eroare de retea sau 5xx; niciodata pe 4xx (401/403/409/422/429)).
 * Buget per email cu 2 incercari: FETCH_TIMEOUT_MS + RETRY_DELAY_MS + FETCH_TIMEOUT_MS = 8 + 1 + 8 = 17 s; cu 1 incercare: 8 s.
 * Notificarea ruleaza sincron, dupa siteverify (8 s); vezi `sendNotify` pentru totalul ei (cel mult 8 + 17 = 25 s din
 * cele 30 s ale clientului, inclusiv retrimiterea ca text).
 * 409 la reincercare: daca primul apel a expirat la noi dar Resend il mai proceseaza, a doua cerere cu aceeasi cheie
 * poate primi 409. Pe NOTIFICARE e o eroare vizibila (cererea esueaza), niciodata succes fals. Doar confirmarea
 * (`dedupe409`) trateaza silentios cele doua 409 din IDEMPOTENCY_CONFLICTS.
 * @returns {Promise<boolean>} true daca a plecat efectiv; false daca a fost doar logat
 */
async function sendEmail(
  env,
  fetchFn,
  { id, kind, to, replyTo, subject, text, html, mailHeaders, idempotencyKey, dedupe409 },
  environment,
  sleep = defaultSleep,
  maxAttempts = 2,
) {
  if (environment !== 'production') {
    console.log(`lead: email ${kind} simulat (preview), nu a plecat nimic, id=${id}`);
    return false;
  }
  if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY lipseste');
  // Corpul se serializeaza O data: reincercarea trimite exact aceiasi octeti.
  const body = JSON.stringify({
    from: env.LEAD_FROM,
    to,
    ...(replyTo ? { reply_to: replyTo } : {}),
    subject,
    text,
    ...(html ? { html } : {}),
    ...(mailHeaders ? { headers: mailHeaders } : {}),
  });
  const headers = {
    Authorization: `Bearer ${env.RESEND_API_KEY}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': idempotencyKey ?? `lead-${kind}-${id}`,
  };
  for (let attempt = 1; ; attempt += 1) {
    let response;
    try {
      response = await fetchFn(RESEND_URL, { method: 'POST', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers, body });
    } catch (error) {
      if (attempt >= maxAttempts) throw error;
      console.warn(`lead: Resend ${kind} fara raspuns (${error?.name ?? 'eroare'}), reincerc o data`);
      await sleep(RETRY_DELAY_MS);
      continue;
    }
    if (response.ok) return true;
    const name = await resendErrorName(response);
    // Confirmarea: aceeasi cheie (aceeasi casuta) in 24 h => Resend raspunde 409. Nu e eroare: casuta a primit
    // deja confirmarea (payload diferit, `invalid_idempotent_request`) sau una e in curs (`concurrent_idempotent_requests`).
    const conflictNote = dedupe409 && response.status === 409 ? IDEMPOTENCY_CONFLICTS.get(name) : undefined;
    if (conflictNote) {
      console.log(conflictNote);
      return false;
    }
    console.error(['lead: Resend', kind, 'a raspuns', response.status, name].filter(Boolean).join(' '));
    // `attempt` pe eroare: sendNotify decide cu el daca mai are voie la o retrimitere fara html (doar daca a fost prima incercare).
    if (response.status < 500 || attempt >= maxAttempts) throw Object.assign(new Error(`Resend HTTP ${response.status}`), { attempt, status: response.status });
    await sleep(RETRY_DELAY_MS);
  }
}

/** Statusurile prin care Resend respinge SIGUR un corp (nu a plecat nimic): singurele la care se retrimite fara html. */
const HTML_REJECTED_STATUSES = new Set([400, 422]);

/**
 * Notificarea: HTML + text. Daca Resend o respinge cu 400/422 chiar de la prima incercare (deci nu a plecat nimic, fara
 * dublura), se retrimite O SINGURA data doar ca text, cu cheie de idempotenta proprie (aceeasi cheie cu alt corp ar da 409).
 * Niciodata la timeout, 5xx, 401/403/409/429. Retrimiterea ca text are O SINGURA incercare (`maxAttempts` 1), fara
 * reincercare interna: cel mult 2 trimiteri ale notificarii. Timpul maxim, din constantele de mai sus:
 *   siteverify (8 s) + max(prima trimitere cu 2 incercari: 8 + 1 + 8 = 17 s,
 *                          prima incercare 8 s + retrimitere text 8 s = 16 s) = 8 + 17 = 25 s < 30 s (clientul renunta).
 * Retrimiterea exista doar daca prima incercare a primit raspuns 400/422 (cel mult 8 s), deci nu se aduna cu pauza si
 * cu a doua incercare a primei trimiteri. Compromis: daca varianta text da 5xx sau expira, cererea esueaza vizibil (500),
 * fara a treia incercare. Se loghează doar statusul.
 */
async function sendNotify(env, fetchFn, lead, sleep, renderHtml) {
  const mail = { id: lead.id, kind: 'notify', to: recipients(env.LEAD_NOTIFY_TO), replyTo: lead.email, ...notifyEmail(lead, renderHtml) };
  try {
    return await sendEmail(env, fetchFn, mail, lead.environment, sleep);
  } catch (error) {
    if (!mail.html || error?.attempt !== 1 || !HTML_REJECTED_STATUSES.has(error?.status)) throw error;
    console.warn(`lead: Resend a respins notificarea cu HTML (${error.status}); retrimit o data ca text simplu`);
    const { html, ...textOnly } = mail;
    return sendEmail(env, fetchFn, { ...textOnly, idempotencyKey: `lead-notify-${lead.id}-text` }, lead.environment, sleep, 1);
  }
}

/** Doar numele/mesajul erorilor proprii; nimic din raspunsuri sau din obiecte care ar putea contine adrese. */
const safeErrorLabel = (error) => {
  const message = String(error?.message ?? '');
  return /^(Resend HTTP \d{3}|RESEND_API_KEY lipseste)$/.test(message) ? message : (error?.name ?? 'eroare');
};

/**
 * Confirmarea catre vizitator: best-effort, dupa ce notificarea a reusit. Dedupe prin cheia de idempotenta
 * Resend derivata din emailul normalizat (24 h). Nu arunca niciodata si nu logheaza adrese.
 */
async function sendConfirm(env, fetchFn, lead, sleep, renderHtml) {
  try {
    const replyTo = recipients(env.LEAD_NOTIFY_TO)[0];
    const { headers, ...mail } = confirmEmail(lead.lang, replyTo, renderHtml);
    await sendEmail(
      env,
      fetchFn,
      {
        id: lead.id,
        kind: 'confirm',
        to: [lead.email],
        replyTo,
        mailHeaders: headers,
        idempotencyKey: await confirmIdempotencyKey(lead.emailKey),
        dedupe409: true,
        ...mail,
      },
      lead.environment,
      sleep,
    );
  } catch (error) {
    console.error(`lead: confirmarea catre vizitator a esuat (${safeErrorLabel(error)}); notificarea a plecat`);
  }
}

// Coduri siteverify care tin de configuratie sau de serviciu (500), nu de vizitator (403).
const TURNSTILE_SERVER_CODES = new Set(['missing-input-secret', 'invalid-input-secret', 'bad-request', 'internal-error']);
const TURNSTILE_CODE_FORMAT = /^[a-z-]{1,40}$/;

/** Cel mult 5 coduri `error-codes`, doar sirurile cu forma asteptata (nu se logheaza nimic altceva din raspuns). */
function turnstileCodes(result) {
  const list = Array.isArray(result?.['error-codes']) ? result['error-codes'] : [];
  return list.filter((code) => typeof code === 'string' && TURNSTILE_CODE_FORMAT.test(code)).slice(0, 5);
}

/** Verifica tokenul Turnstile. @returns {'ok'|'invalid'|'error'} */
async function verifyTurnstile(env, fetchFn, token, ip, requestHostname, environment) {
  const production = environment === 'production';
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token });
  if (ip) body.set('remoteip', ip);
  let response;
  let result;
  try {
    response = await fetchFn(TURNSTILE_VERIFY_URL, { method: 'POST', body, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    // JSON-ul se citeste INAINTE de response.ok: Cloudflare explica respingerea in `error-codes`, uneori cu status non-2xx.
    result = await response.json();
  } catch (error) {
    console.error(`lead: siteverify a esuat (retea sau raspuns non-JSON): ${error?.name ?? 'eroare'}`);
    return 'error';
  }
  if (result?.success !== true) {
    const codes = turnstileCodes(result);
    console.warn(`lead: siteverify respins (HTTP ${response.status}): ${codes.join(',') || '-'}`);
    if (codes.some((code) => TURNSTILE_SERVER_CODES.has(code))) return 'error';
    // Fara niciun cod si cu status non-2xx e o cadere a serviciului, nu un token gresit.
    if (!response.ok && codes.length === 0) return 'error';
    return 'invalid';
  }
  if (!response.ok) return 'error';
  if (production) {
    // Productia: hostname-ul tokenului == hostul cererii (www nu valideaza apex si invers); cheia de test e respinsa.
    if (result.metadata?.result_with_testing_key === true) return 'invalid';
    return result.hostname === requestHostname ? 'ok' : 'invalid';
  }
  // Preview: doar cheia de test Cloudflare, care raspunde cu hostname "example.com".
  return result.hostname === TEST_HOSTNAME ? 'ok' : 'invalid';
}

/** Secretul Turnstile potrivit mediului, verificat INAINTE de siteverify (tokenul e de unica folosinta). */
function secretMatchesEnvironment(env, environment) {
  // Productia nu accepta secretul de test; previewul accepta DOAR secretul de test (un secret real aici ar
  // insemna ca deploymentul de productie raspunde pe un host de preview).
  return environment === 'production' ? !isTestSecret(env.TURNSTILE_SECRET_KEY) : isTestSecret(env.TURNSTILE_SECRET_KEY);
}

/**
 * Cheia de deduplicare a emailului: litere mici, fara punctul final al domeniului, fara sufixul +tag;
 * pentru gmail.com/googlemail.com: fara puncte in partea locala si domeniu unificat gmail.com.
 */
export function normalizeEmail(email) {
  const text = String(email).trim().toLowerCase();
  const at = text.lastIndexOf('@');
  if (at < 1) return text;
  let local = text.slice(0, at);
  let domain = text.slice(at + 1).replace(/\.+$/, '');
  const plus = local.indexOf('+');
  if (plus > 0) local = local.slice(0, plus);
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    local = local.replaceAll('.', '');
    domain = 'gmail.com';
  }
  return `${local}@${domain}`;
}

/**
 * Procesarea unei cereri POST /api/lead.
 * @param {Request} request
 * @param {Record<string, any>} env  TURNSTILE_SECRET_KEY, LEAD_NOTIFY_TO, LEAD_FROM (obligatorii), RESEND_API_KEY (obligatoriu in productie), LEAD_CONFIRM (optional), SITE_ENV (`preview` doar in previews.vars; in productie lipseste)
 * @param {{ waitUntil?: (p: Promise<unknown>) => void, fetchFn?: typeof fetch, now?: () => Date, randomId?: () => string, sleep?: (ms: number) => Promise<void>, renderNotifyHtml?: (lead: object, meta: object) => string, renderConfirmHtml?: (...args: any[]) => string }} [deps] `render*Html`: doar pentru teste
 * @returns {Promise<Response>}
 */
export async function handleLead(request, env, deps = {}) {
  const wrongPath = rejectOtherPaths(request);
  if (wrongPath) return wrongPath;
  const fetchFn = deps.fetchFn ?? fetch;
  const now = deps.now ?? (() => new Date());
  const randomId = deps.randomId ?? (() => crypto.randomUUID());
  const waitUntil = deps.waitUntil ?? ((promise) => void promise.catch(() => {}));
  const sleep = deps.sleep ?? defaultSleep;
  const url = new URL(request.url);
  // null = host necunoscut: refuzat mai jos, inainte de orice altceva.
  const environment = environmentOf(url, env);
  // Preview: raspunsul spune explicit ca nimic nu a plecat; productia raspunde exact { ok: true }.
  const okResponse = () => jsonResponse(environment === 'production' ? { ok: true } : { ok: true, simulated: true });

  // 1. Host + Origin (inainte de citirea corpului)
  if (environment === null || !isSameOrigin(request, env)) return fail('origin', 403);

  // 1b. Limita de rata per IP, inaintea oricarei prelucrari costisitoare (corp, Turnstile, Resend)
  const limited = await enforceRateLimit(request, env, environment);
  if (limited) return limited;

  // 2. Content-Type, dimensiune, JSON
  if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) return fail('invalid', 400);
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY_BYTES) return fail('invalid', 413);
  let payload;
  try {
    const raw = await readBodyLimited(request, MAX_BODY_BYTES);
    if (raw === null) return fail('invalid', 413);
    payload = JSON.parse(raw);
  } catch (_error) {
    return fail('invalid', 400);
  }
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return fail('invalid', 400);

  // 3. Honeypot: 400 invalid (nu succes fals: un om caruia managerul de parole i-a completat campul trebuie sa vada
  // mesajul cu contactele). Inainte de siteverify, deci tokenul nu se consuma. Vechiul `website` se ignora.
  const trap = payload[HONEYPOT_FIELD];
  if (trap !== undefined && trap !== null && (typeof trap !== 'string' || trap.trim() !== '')) {
    console.warn('lead: honeypot completat, cerere respinsa');
    return fail('invalid', 400);
  }

  // 4. Validarea campurilor, inaintea Turnstile (tokenul e de unica folosinta)
  const parsed = parseLead(payload);
  if (!parsed.ok) return fail(parsed.error, 400);

  // 5. Configuratia, apoi Turnstile
  const ip = clientIp(request);
  const token = typeof payload.turnstileToken === 'string' ? payload.turnstileToken : '';
  if (token === '' || token.length > TOKEN_MAX_LENGTH) return fail('captcha', 403);
  const missing = missingEnv(env, environment);
  if (missing.length > 0) {
    console.error(`lead: variabile de mediu lipsa pentru mediul ${environment}: ${missing.join(', ')}; cererea nu ajunge la siteverify`);
    return fail('server', 500);
  }
  if (!secretMatchesEnvironment(env, environment)) {
    console.error(`lead: secretul Turnstile nu se potriveste mediului ${environment}, cererea nu ajunge la siteverify`);
    return fail('server', 500);
  }
  const captcha = await verifyTurnstile(env, fetchFn, token, ip, url.hostname, environment);
  if (captcha === 'invalid') return fail('captcha', 403);
  if (captcha === 'error') return fail('server', 500);

  // 6. Notificarea catre firma, sincron: e singura urma a cererii, deci daca pica, cererea esueaza.
  const createdAt = now().toISOString();
  const lead = {
    ...parsed.lead,
    id: randomId(),
    consentAt: createdAt,
    environment,
    emailKey: normalizeEmail(parsed.lead.email),
  };
  try {
    await sendNotify(env, fetchFn, lead, sleep, deps.renderNotifyHtml);
  } catch (error) {
    console.error(`lead: notificarea a esuat (${safeErrorLabel(error)})`);
    return fail('server', 500);
  }
  // 7. Confirmarea catre vizitator pleaca DOAR dupa o notificare reusita, in fundal (nu intarzie si nu schimba raspunsul).
  // Dedupe-ul e cheia de idempotenta Resend (max. o confirmare / 24 h / casuta). Oprire: LEAD_CONFIRM (vezi confirmWanted).
  if (confirmWanted(env, lead)) waitUntil(sendConfirm(env, fetchFn, lead, sleep, deps.renderConfirmHtml));
  return okResponse();
}
