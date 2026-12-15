// Ținta build-ului (production | preview | local), dedusă din mediul de build. JS pur, fără dependențe: se importă din
// astro.config.mjs, src/lib/firm.js și scripts/ (guard-build, check-deploy). E singurul loc care citește variabilele CI.
//
// Detecția (CLAUDE.md §12, ADR-0002):
// - Cloudflare Workers Builds (publicarea): WORKERS_CI=1 și WORKERS_CI_BRANCH = branch-ul din push.
//   Branch-ul `main` => production; orice alt branch => preview.
//   https://developers.cloudflare.com/workers/ci-cd/builds/configuration (secțiunea „Default variables”)
// - Cloudflare Pages (fallback-ul din ADR-0002): CF_PAGES=1 și CF_PAGES_BRANCH; aceeași regulă pe branch.
// - GitHub Actions (GITHUB_ACTIONS=true) => preview: CI-ul verifică, nu publică.
// - Nicio variabilă de CI => local.
//
// Fail-closed: un CI necunoscut (CI setat fără o platformă cunoscută), două platforme deodată, o valoare neașteptată
// a marcajului de platformă sau un branch lipsă pe o platformă cunoscută aruncă o eroare, iar build-ul pică.
// SITE_TARGET (opțional) poate doar să facă ținta MAI strictă (local < preview < production): o valoare mai
// permisivă decât ținta detectată sau o valoare necunoscută aruncă. Mesajele nu afișează valorile din mediu.

/** @typedef {'production'|'preview'|'local'} SiteTarget */

/** Țintele, de la cea mai permisivă la cea mai strictă (indicele = strictețea). */
export const TARGETS = Object.freeze(/** @type {SiteTarget[]} */ (['local', 'preview', 'production']));

/** Branch-ul care publică în producție. */
export const PRODUCTION_BRANCH = 'main';

/**
 * @typedef {Record<string, string | undefined>} BuildEnv
 */

/** @param {string | undefined} value */
const isSet = (value) => value !== undefined && value.trim() !== '';

/**
 * Ținta după branch, pe o platformă Cloudflare. Branch lipsă sau gol aruncă.
 * @param {string} platform numele platformei (pentru mesaj)
 * @param {string} branchVar numele variabilei cu branch-ul
 * @param {string | undefined} branch
 * @returns {SiteTarget}
 */
function targetFromBranch(platform, branchVar, branch) {
  if (!isSet(branch)) {
    throw new Error(`site-target: ${platform} detectat, dar ${branchVar} lipsește sau e gol; ținta nu se poate decide.`);
  }
  return branch === PRODUCTION_BRANCH ? 'production' : 'preview';
}

/**
 * Ținta detectată din variabilele platformei, fără SITE_TARGET (noindex se decide din ea, nu din ținta finală).
 * @param {BuildEnv} env
 * @returns {SiteTarget}
 */
export function detectTarget(env) {
  const markers = [
    ['WORKERS_CI', '1'],
    ['CF_PAGES', '1'],
    ['GITHUB_ACTIONS', 'true'],
  ].filter(([name]) => isSet(env[name]));
  for (const [name, expected] of markers) {
    if (env[name] !== expected) {
      throw new Error(`site-target: ${name} are o valoare neașteptată (se așteaptă ${expected}).`);
    }
  }
  if (markers.length > 1) {
    throw new Error(`site-target: mai multe platforme de CI deodată (${markers.map(([name]) => name).join(', ')}).`);
  }
  const platform = markers[0]?.[0];
  if (platform === 'WORKERS_CI') return targetFromBranch('Workers Builds', 'WORKERS_CI_BRANCH', env.WORKERS_CI_BRANCH);
  if (platform === 'CF_PAGES') return targetFromBranch('Cloudflare Pages', 'CF_PAGES_BRANCH', env.CF_PAGES_BRANCH);
  if (platform === 'GITHUB_ACTIONS') return 'preview';
  if (isSet(env.CI)) {
    throw new Error('site-target: CI necunoscut (CI e setat, dar nu WORKERS_CI, CF_PAGES sau GITHUB_ACTIONS).');
  }
  return 'local';
}

/**
 * Ținta build-ului. SITE_TARGET, dacă e setat, trebuie să fie una din TARGETS și cel puțin la fel de strictă ca
 * ținta detectată; altfel aruncă.
 * @param {BuildEnv | null | undefined} env de regulă `process.env`
 * @returns {SiteTarget}
 */
export function resolveTarget(env) {
  const vars = env ?? {};
  const detected = detectTarget(vars);
  const override = vars.SITE_TARGET;
  if (override === undefined || override === '') return detected;
  const wanted = /** @type {SiteTarget} */ (override);
  if (!TARGETS.includes(wanted)) {
    throw new Error(`site-target: SITE_TARGET are o valoare necunoscută; valorile valide sunt: ${TARGETS.join(', ')}.`);
  }
  if (TARGETS.indexOf(wanted) < TARGETS.indexOf(detected)) {
    throw new Error(`site-target: SITE_TARGET poate doar să facă ținta mai strictă; aici ținta detectată e ${detected}.`);
  }
  return wanted;
}

/** Cheia publică de test Cloudflare Turnstile (trece mereu; documentată). Singurul loc din codul care rulează (src/, scripts/, server/) în care e scrisă. */
export const TEST_SITE_KEY = '1x00000000000000000000AA';

/**
 * Cheia publică Turnstile pe care o încorporează build-ul. Pe `preview` și `local` e MEREU cheia de test, oricare ar fi
 * variabila (serverul de preview acceptă doar secretul de test; un preview cu cheia reală ar avea formularul stricat).
 * Pe `production` e valoarea variabilei (fără spații); garda de build o cere reală. Workers Builds nu documentează o
 * separare a variabilelor de build între producție și preview, de aceea decide ținta, nu variabila.
 * @param {SiteTarget} target
 * @param {BuildEnv | null | undefined} env
 * @returns {string}
 */
export function turnstileSiteKey(target, env) {
  if (target !== 'production') return TEST_SITE_KEY;
  return (env?.PUBLIC_TURNSTILE_SITE_KEY ?? '').trim();
}
