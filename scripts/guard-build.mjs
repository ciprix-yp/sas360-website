// Garda de build, rulată de `pnpm build` înaintea lui `astro build`.
//
// Ținta vine din src/lib/site-stage.js (resolveTarget): o detecție imposibilă (CI necunoscut, branch lipsă,
// SITE_TARGET invalid sau mai permisiv) oprește build-ul oriunde rulează garda (fail-closed).
// Doar pe ținta `production`: PUBLIC_TURNSTILE_SITE_KEY trebuie să fie cheia reală (o variabilă de build lipsă ar
// livra un formular care eșuează mereu); build-ul pică intenționat, iar versiunea live rămâne neschimbată.
// Local, în GitHub Actions și pe preview garda nu cere cheie. Nu afișează valori de chei.
import { resolveTarget } from '../src/lib/site-stage.js';

const TEST_SITE_KEY = '1x00000000000000000000AA';

/** @param {string} message */
const fail = (message) => {
  console.error(`guard-build: ${message} Build oprit.`);
  process.exit(1);
};

let target;
try {
  target = resolveTarget(process.env);
} catch (error) {
  fail(error.message);
}

if (target === 'production') {
  const key = (process.env.PUBLIC_TURNSTILE_SITE_KEY ?? '').trim();
  if (key === '') {
    fail('PUBLIC_TURNSTILE_SITE_KEY lipsește din variabilele de build ale producției (Workers Builds: Settings → Build → Build variables and secrets).');
  }
  if (key === TEST_SITE_KEY) {
    fail('PUBLIC_TURNSTILE_SITE_KEY este cheia de test Cloudflare; pune cheia reală în variabilele de build ale producției.');
  }
}
