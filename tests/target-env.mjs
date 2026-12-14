// Mediile de build folosite de teste. NU are sufixul .test.mjs: e un modul ajutător.
// Testele care pornesc build-uri sau scripturi scot întâi variabilele CI moștenite (în GitHub Actions procesul are
// CI=true și GITHUB_ACTIONS=true), ca ținta să fie exact cea cerută de test (src/lib/site-stage.js).

/** Toate variabilele din care se deduce ținta. */
export const TARGET_VARS = Object.freeze([
  'CI',
  'GITHUB_ACTIONS',
  'WORKERS_CI',
  'WORKERS_CI_BRANCH',
  'WORKERS_CI_BUILD_UUID',
  'WORKERS_CI_COMMIT_SHA',
  'CF_PAGES',
  'CF_PAGES_BRANCH',
  'SITE_TARGET',
]);

/** Workers Builds pe branch-ul de producție (variabilele implicite documentate de Cloudflare). */
export const WORKERS_PRODUCTION = Object.freeze({ CI: 'true', WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' });
/** Workers Builds pe un branch de lucru. */
export const WORKERS_PREVIEW = Object.freeze({ CI: 'true', WORKERS_CI: '1', WORKERS_CI_BRANCH: 'feat/exemplu' });

/**
 * Copia lui `env` fără variabilele de țintă, cu `extra` peste.
 * @param {Record<string, string | undefined>} env
 * @param {Record<string, string>} [extra]
 */
export function targetEnv(env, extra = {}) {
  const out = { ...env };
  for (const name of TARGET_VARS) delete out[name];
  return Object.assign(out, extra);
}
