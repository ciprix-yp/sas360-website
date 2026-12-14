/// <reference types="astro/client" />

interface ImportMetaEnv {
  /** Cheia publică a widgetului Cloudflare Turnstile (la build; local de test: 1x00000000000000000000AA). */
  readonly PUBLIC_TURNSTILE_SITE_KEY?: string;
  // Ținta build-ului (WORKERS_CI, WORKERS_CI_BRANCH, SITE_TARGET) nu e aici: se citește doar din `process.env`,
  // în src/lib/site-stage.js.
}
