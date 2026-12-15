// Constante comune pentru testele formularului (NU are sufixul .test.mjs: nu e rulat singur).
// Destinatarul și expeditorul sunt adrese de exemplu: serverul nu are valori implicite pentru ele (REQUIRED_ENV).

/** Originea de producție a site-ului. */
export const ORIGIN = 'https://sas360.ro';
export const PROD_HOSTNAME = 'sas360.ro';
/** Destinatarul notificărilor din teste (LEAD_NOTIFY_TO). */
export const NOTIFY_TO = 'inbox@example.org';
/** Expeditorul emailurilor din teste (LEAD_FROM). */
export const MAIL_FROM = 'Site <noreply@example.org>';
/** Secretul de test Turnstile, construit la rulare (forma `[123]x0+AA`): nicio cheie literală în repo. */
export const TEST_SECRET = `1x${'0'.repeat(31)}AA`;

/** Mediul minim valid de producție; `overrides` poate schimba sau (cu `undefined`) scoate variabile. */
export function prodEnv(overrides = {}) {
  return { TURNSTILE_SECRET_KEY: 's', RESEND_API_KEY: 'k', LEAD_NOTIFY_TO: NOTIFY_TO, LEAD_FROM: MAIL_FROM, ...overrides };
}
