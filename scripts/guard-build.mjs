// Garda de build, rulată de `pnpm build` înaintea lui `astro build`.
//
// Ținta vine din src/lib/site-stage.js (resolveTarget): o detecție imposibilă (CI necunoscut, branch lipsă,
// SITE_TARGET invalid sau mai permisiv) oprește build-ul oriunde rulează garda (fail-closed).
// Doar pe ținta `production`, build-ul pică (iar versiunea live rămâne neschimbată) dacă:
// - PUBLIC_TURNSTILE_SITE_KEY lipsește sau e cheia de test (formularul ar eșua mereu);
// - PUBLIC_CF_WEB_ANALYTICS_TOKEN lipsește (statisticile sunt decise pentru lansare); un token prezent dar invalid
//   oprește build-ul pe orice țintă (src/lib/web-analytics.js);
// - codul din server/ conține marcaje {{…}} (de ex. CONSENT_VERSION din server/lead.js), CLAUDE.md §11;
// - versiunea de consimțământ nu e gata: DATA_PUBLICARII (src/lib/firm.js) în format greșit sau nesincronizată cu
//   CONSENT_VERSION (consentProblems);
// - FUNDING (src/lib/funding.js) e null sau incomplet (fundingProblems): vizibilitatea finanțării e obligatorie.
// Marcajele din dist/ le prinde integrarea site-target la finalul lui `astro build` (src/lib/build-guards.js).
// Local, în GitHub Actions și pe preview garda nu cere nimic în plus: acolo cheia Turnstile e mereu cea de test
// (turnstileSiteKey, src/lib/site-stage.js; astro.config.mjs o pune în build), oricare ar fi variabila. Nu afișează valori de chei.
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { consentProblems, scanPlaceholders } from '../src/lib/build-guards.js';
import { resolveTarget, TEST_SITE_KEY } from '../src/lib/site-stage.js';
import { INVALID_TOKEN_MESSAGE, parseWebAnalyticsToken, TOKEN_VAR } from '../src/lib/web-analytics.js';

const SERVER_DIR = fileURLToPath(new URL('../server/', import.meta.url));

/** Fișier obișnuit (nu director); lipsa => false. @param {string} path */
const isFile = (path) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

/** @param {string} message */
const fail = (message) => {
  console.error(`guard-build: ${message}\nBuild oprit.`);
  process.exit(1);
};

let target;
try {
  target = resolveTarget(process.env);
} catch (error) {
  fail(error.message);
}

// Un token prezent dar invalid oprește build-ul pe orice țintă (mesajul nu afișează valoarea).
if (parseWebAnalyticsToken(process.env[TOKEN_VAR]).state === 'invalid') fail(INVALID_TOKEN_MESSAGE);

if (target === 'production') {
  const problems = [];
  const key = (process.env.PUBLIC_TURNSTILE_SITE_KEY ?? '').trim();
  if (key === '') {
    problems.push('PUBLIC_TURNSTILE_SITE_KEY lipsește din variabilele de build ale producției (Workers Builds: Settings → Build → Build variables and secrets).');
  } else if (key === TEST_SITE_KEY) {
    problems.push('PUBLIC_TURNSTILE_SITE_KEY este cheia de test Cloudflare; pune cheia reală în variabilele de build ale producției.');
  }
  // Statisticile sunt decise pentru lansare: fără token, build-ul de producție nu pornește (nu le uităm).
  if (parseWebAnalyticsToken(process.env[TOKEN_VAR]).state === 'absent') {
    problems.push(`${TOKEN_VAR} lipsește din variabilele de build ale producției (Workers Builds: Settings → Build → Build variables and secrets); fără el nu apar statisticile Cloudflare Web Analytics.`);
  }
  const unfilled = scanPlaceholders(SERVER_DIR, /\.js$/);
  if (unfilled.length > 0) {
    problems.push(`server/ conține marcaje {{…}} necompletate (build de producție):\n  ${unfilled.join('\n  ')}`);
  }
  const { CONSENT_VERSION } = await import('../server/lead.js');
  const { DATA_PUBLICARII } = await import('../src/lib/firm.js');
  problems.push(...consentProblems({ consentVersion: CONSENT_VERSION, dataPublicarii: DATA_PUBLICARII }));
  // Finanțarea e obligatorie în producție: fără date complete (src/lib/funding.js) subsolul ar apărea fără mențiuni.
  const { FUNDING, fundingProblems, fundingAssetProblems } = await import('../src/lib/funding.js');
  problems.push(...fundingProblems(FUNDING));
  const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
  problems.push(...fundingAssetProblems(FUNDING, (rel) => isFile(join(publicDir, rel))));
  if (problems.length > 0) fail(problems.join('\n'));
}
