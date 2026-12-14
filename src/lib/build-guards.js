// Gărzile de build legate de țintă (src/lib/site-stage.js), folosite de astro.config.mjs și de scripts/check-deploy.mjs.
//
// noindex în afara producției (CLAUDE.md §12): orice build care nu e `production` (preview pe Workers Builds, GitHub
// Actions, local) primește în dist/_headers un bloc `/*` cu `X-Robots-Tag: noindex, nofollow`, ca un preview publicat
// să nu intre în index. Build-ul `production` nu-l primește. public/_headers rămâne sursa antetelor comune; blocul se
// adaugă doar în artefact.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveTarget } from './site-stage.js';

/** Blocul adăugat în dist/_headers pe țintele care nu sunt `production`. */
export const NOINDEX_BLOCK = '/*\n  X-Robots-Tag: noindex, nofollow\n';

/**
 * Liniile de antet din `_headers`: { path, name, value } (nume cu litere mici), fără comentarii și linii goale.
 * O linie neindentată deschide un bloc de cale; o linie indentată `Nume: valoare` e un antet al blocului curent.
 * @param {string} text
 */
function headerLines(text) {
  /** @type {{ path: string, name: string, value: string }[]} */
  const out = [];
  let path = '';
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '');
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      path = trimmed;
      continue;
    }
    const colon = trimmed.indexOf(':');
    if (colon <= 0) continue;
    out.push({ path, name: trimmed.slice(0, colon).trim().toLowerCase(), value: trimmed.slice(colon + 1).trim().toLowerCase() });
  }
  return out;
}

/**
 * Are `_headers` vreo linie X-Robots-Tag (în orice bloc, indentată sau nu)? Comentariile nu contează.
 * @param {string} text
 */
export function hasRobotsTag(text) {
  return text.split('\n').some((raw) => {
    const line = raw.trim().toLowerCase();
    const colon = line.indexOf(':');
    return !line.startsWith('#') && colon > 0 && line.slice(0, colon).trim() === 'x-robots-tag';
  });
}

/**
 * Are `_headers` noindex pe toate paginile (bloc `/*` cu X-Robots-Tag care conține noindex)?
 * @param {string} text
 */
export function hasNoindexEverywhere(text) {
  return headerLines(text).some((h) => h.path === '/*' && h.name === 'x-robots-tag' && h.value.split(/[,\s]+/).includes('noindex'));
}

/**
 * Textul `_headers` cu blocul noindex adăugat la final (o singură dată).
 * @param {string | null} text conținutul existent sau `null` dacă fișierul lipsește
 * @param {string} target ținta, pentru comentariu
 */
export function withNoindex(text, target) {
  const base = text ?? '';
  if (hasNoindexEverywhere(base)) return base;
  const sep = base === '' || base.endsWith('\n') ? '' : '\n';
  return `${base}${sep}\n# Adăugat la build (ținta ${target}, nu production): preview-urile nu intră în index.\n${NOINDEX_BLOCK}`;
}

/** @param {string} path */
function readIfExists(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error)?.code === 'ENOENT') return null;
    throw error;
  }
}

/**
 * Aplică ținta pe dist-ul gata construit: în afara producției scrie blocul noindex în `_headers`.
 * @param {string} distDir
 * @param {import('./site-stage.js').SiteTarget} target
 */
export function applyTargetToDist(distDir, target) {
  if (target === 'production') return;
  const file = join(distDir, '_headers');
  writeFileSync(file, withNoindex(readIfExists(file), target));
}

/**
 * Integrarea Astro: după build, aplică ținta pe dist. Ținta se citește din `env` la final de build.
 * @param {Record<string, string | undefined>} [env]
 */
export function siteTargetIntegration(env = process.env) {
  return {
    name: 'site-target',
    hooks: {
      /** @param {{ dir: URL }} options */
      'astro:build:done': ({ dir }) => applyTargetToDist(fileURLToPath(dir), resolveTarget(env)),
    },
  };
}
