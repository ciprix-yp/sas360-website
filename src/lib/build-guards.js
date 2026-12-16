// Gărzile de build legate de țintă (src/lib/site-stage.js), folosite de astro.config.mjs și de scripts/check-deploy.mjs.
//
// noindex în afara producției (CLAUDE.md §12): orice build care nu e `production` (preview pe Workers Builds, GitHub
// Actions, local) primește în dist/_headers un bloc `/*` cu `X-Robots-Tag: noindex, nofollow`, ca un preview publicat
// să nu intre în index. Build-ul `production` nu-l primește. public/_headers rămâne sursa antetelor comune; blocul se
// adaugă doar în artefact.
//
// Marcaje în producție (CLAUDE.md §11): build-ul `production` pică pe orice `{{…}}` rămas în dist/ (aici, la
// astro:build:done) și în server/ (scripts/guard-build.mjs, înainte de build); guard-build și check:deploy verifică
// și CONSENT_VERSION / DATA_PUBLICARII (consentProblems). noindex urmează ținta detectată, nu SITE_TARGET.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectTarget, resolveTarget } from './site-stage.js';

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

/** Marcajele de conținut necompletat: `{{NUME_CÂMP}}` (litere mari și `_`). */
export const PLACEHOLDER = /\{\{[A-Z_]+\}\}/g;

/**
 * Marcajele distincte dintr-un text, în ordinea apariției.
 * @param {string} text
 * @returns {string[]}
 */
export function findPlaceholders(text) {
  return [...new Set(text.match(PLACEHOLDER) ?? [])];
}

/**
 * Fișierele (recursiv) din `dir` al căror nume se potrivește cu `include`, care conțin marcaje:
 * [`<cale>: {{A}} {{B}}`]. Directorul lipsă => listă goală.
 * @param {string} dir
 * @param {RegExp} include
 * @returns {string[]}
 */
export function scanPlaceholders(dir, include) {
  return filesMatching(dir, include).flatMap((full) => {
    const found = findPlaceholders(readFileSync(full, 'utf8'));
    return found.length > 0 ? [`${full}: ${found.join(' ')}`] : [];
  });
}

/**
 * Căile fișierelor (recursiv) din `dir` al căror nume se potrivește cu `include`. Directorul lipsă => listă goală.
 * @param {string} dir
 * @param {RegExp} include
 * @returns {string[]}
 */
export function filesMatching(dir, include) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error)?.code === 'ENOENT') return [];
    throw error;
  }
  return entries.flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return filesMatching(full, include);
    return include.test(entry.name) ? [full] : [];
  });
}

/**
 * Scoate comentariile HTML (`<!-- … -->`) repetat, până nu mai rămâne niciunul: o singură trecere ar lăsa `<!--`
 * în `<!<!-- x -->--`. Un comentariu nesfârșit se taie până la capăt, ca în browser. Sursa unică (și pentru teste).
 * @param {string} text
 * @returns {string}
 */
export function stripHtmlComments(text) {
  let current = text;
  for (;;) {
    let out = '';
    let from = 0;
    for (;;) {
      const open = current.indexOf('<!--', from);
      if (open === -1) {
        out += current.slice(from);
        break;
      }
      out += current.slice(from, open);
      const close = current.indexOf('-->', open + 4);
      if (close === -1) break;
      from = close + 3;
    }
    if (out === current) return out;
    current = out;
  }
}

/** Indexul lui `prefix` (`<name` sau `</name`, litere mici) urmat de un caracter care nu continuă numele de etichetă. */
function indexOfTag(lower, prefix, from) {
  for (let i = lower.indexOf(prefix, from); i !== -1; i = lower.indexOf(prefix, i + 1)) {
    const next = lower[i + prefix.length];
    if (next === undefined || !/[a-z0-9_-]/.test(next)) return i;
  }
  return -1;
}

/** Politica de confidențialitate: singura pagină care poate purta identificarea firmei (ADR-0016). Doar RO: EN e `planned` (ADR-0010). */
export const POLICY_PAGE = 'legal/confidentialitate/index.html';
/** Paginile politicii (RO și, când devine `live`, EN), ca să nu fie tratate ca scurgeri de adresă. */
export const POLICY_PAGES = new Set([POLICY_PAGE, 'en/legal/privacy/index.html']);

/** Entitățile cu nume (cheile în litere mici; căutarea ignoră majusculele): uzuale și literele românești. Obiect fără prototip. */
const NAMED_ENTITIES = Object.assign(Object.create(null), {
  amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ',
  abreve: 'ă', acirc: 'â', icirc: 'î', scedil: 'ş', tcedil: 'ţ',
});

/** Paginile fără politica de confidențialitate: cele în care adresa sediului nu are voie să apară (ADR-0016). Funcție pură. */
export function pagesWithoutSeat(pages) {
  return pages.filter((page) => !POLICY_PAGES.has(page));
}

/**
 * Forma de comparat a unui text, ca o valoare să fie găsită oricum ar fi scrisă: decodează escape-urile `\uXXXX` și
 * entitățile (uzuale, zecimale, hex), aplică NFD și scoate semnele combinate (ă/a, ș și ş/s, ț și ţ/t), trece la litere mici
 * și strânge orice spațiu (și NBSP) la un singur spațiu. Scoate și caracterele de format invizibile (`\p{Cf}`: cratima
 * moale U+00AD, ZWSP U+200B). Fără regex dinamic. Limită acceptată: formele abreviate („G. Lazăr…”) nu sunt prinse.
 * @param {string} s
 * @returns {string}
 */
export function normalizeForMatch(s) {
  const unescaped = s.replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
  const decoded = unescaped.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]+));/g, (m, dec, hex, name) => {
    if (name !== undefined) return NAMED_ENTITIES[name.toLowerCase()] ?? m;
    // (NAMED_ENTITIES nu are prototip: `&constructor;` rămâne text)
    const code = dec === undefined ? Number.parseInt(hex, 16) : Number.parseInt(dec, 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
  });
  return decoded.normalize('NFD').replace(/[\p{M}\p{Cf}]/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Textul vizibil dintr-un HTML, fără regex pe etichete: scoate comentariile și elementele `script`/`style` cu tot
 * conținutul, apoi etichetele (fiecare devine un spațiu). Entitățile rămân nedecodate (Astro escapează & < > " ').
 * Un element neînchis se taie până la capăt. Conținutul din `title`, `noscript` și `template` se numără ca text vizibil
 * (alegere conservatoare: garda nu ratează o valoare pusă acolo). Numele de etichetă se potrivește întreg: `<scripts>` nu e `<script>`.
 * @param {string} html
 * @returns {string}
 */
export function visibleText(html) {
  let text = stripHtmlComments(html);
  for (const name of ['script', 'style']) {
    for (;;) {
      const lower = text.toLowerCase();
      const open = indexOfTag(lower, `<${name}`, 0);
      if (open === -1) break;
      const close = indexOfTag(lower, `</${name}`, open);
      const closeEnd = close === -1 ? -1 : text.indexOf('>', close);
      text = `${text.slice(0, open)} ${closeEnd === -1 ? '' : text.slice(closeEnd + 1)}`;
    }
  }
  return text
    .split('<')
    .map((part, i) => (i === 0 ? part : part.slice(part.indexOf('>') + 1)))
    .join(' ');
}

/**
 * Fișierele text din dist/ verificate pentru marcaje (CLAUDE.md §11: „orice `{{…}}`”): pagini, scripturi, stiluri,
 * sitemap, robots.txt, llms.txt, manifeste și antetele/redirecturile Cloudflare. Fonturile și imaginile raster nu.
 */
export const DIST_SCANNED = /\.(html|js|mjs|css|xml|txt|json|webmanifest|svg)$|^_(headers|redirects)$/;

/**
 * Este `value` o dată calendaristică reală în forma YYYY-MM-DD?
 * @param {string} value
 */
export function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Problemele versiunii de consimțământ pentru producție: CONSENT_VERSION (server/lead.js) fără marcaje,
 * DATA_PUBLICARII (src/lib/firm.js) în forma YYYY-MM-DD și cele două în pas. Mesajele nu conțin valorile.
 * @param {{ consentVersion: string, dataPublicarii: string }} values
 * @returns {string[]}
 */
export function consentProblems({ consentVersion, dataPublicarii }) {
  const problems = [];
  if (findPlaceholders(consentVersion).length > 0) {
    problems.push('CONSENT_VERSION din server/lead.js conține un marcaj {{…}}; completează data publicării politicii.');
  }
  if (!isIsoDate(dataPublicarii)) {
    problems.push('DATA_PUBLICARII din src/lib/firm.js nu e o dată YYYY-MM-DD.');
  }
  if (consentVersion !== `confidentialitate-${dataPublicarii}`) {
    problems.push("CONSENT_VERSION din server/lead.js nu e 'confidentialitate-' + DATA_PUBLICARII din src/lib/firm.js.");
  }
  return problems;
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
 * Aplică ținta pe dist-ul gata construit: în ținta finală `production`, orice marcaj {{…}} din dist/ oprește build-ul
 * (CLAUDE.md §11). noindex se decide din ținta DETECTATĂ: un build care nu e detectat ca producție (preview, local)
 * primește blocul noindex în `_headers`, chiar dacă SITE_TARGET i-a înăsprit gărzile la `production`.
 * @param {string} distDir
 * @param {import('./site-stage.js').SiteTarget} target ținta finală (după SITE_TARGET)
 * @param {import('./site-stage.js').SiteTarget} [detected] ținta detectată; implicit `target`
 */
export function applyTargetToDist(distDir, target, detected = target) {
  if (target === 'production') {
    const unfilled = scanPlaceholders(distDir, DIST_SCANNED);
    if (unfilled.length > 0) {
      throw new Error(`site-target: build de producție oprit, dist/ conține marcaje {{…}} necompletate:\n  ${unfilled.join('\n  ')}`);
    }
  }
  if (detected === 'production') return;
  const file = join(distDir, '_headers');
  writeFileSync(file, withNoindex(readIfExists(file), detected));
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
      'astro:build:done': ({ dir }) => applyTargetToDist(fileURLToPath(dir), resolveTarget(env), detectTarget(env)),
    },
  };
}
