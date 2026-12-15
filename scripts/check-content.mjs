// Garda de conținut la build: aplică validarea încrucișată (`validateContent`) pe fișierele din `src/content/<colecție>/`,
// ca o cheie fără perechea de limbă (în limbile cerute de harta de rute), un slug duplicat sau un slug care contrazice
// harta de rute să oprească build-ul chiar și când nicio pagină nu citește încă colecția.
// Schema fiecărui câmp rămâne validată de Astro la build.
// Frontmatter-ul se parsează ca YAML (același parser ca la build, `astro/markdown`), deci comentariile (`stare: aprobat # x`),
// ghilimelele și valorile multiline sunt citite ca de Astro.
// Subdirectoare: loader-ul Astro citește `**/*.{ro,en}.md`, adică și din subdirectoare, iar cheia (numele fișierului)
// nu mai e legată de cale. Un fișier din subdirector ar scăpa de verificări, deci e RESPINS explicit: fișierele de
// conținut stau direct în `src/content/<colecție>/`.
// Rulare: `node scripts/check-content.mjs [director-conținut]` (implicit `src/content`). Cod de ieșire 1 la erori.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter } from 'astro/markdown';
import { COLLECTIONS } from '../src/lib/content-schemas.ts';
import { keyFromFilePath, langFromFilePath, validateContent } from '../src/lib/content-validate.ts';
import { gateProblems } from '../src/lib/content-gate.ts';
import { resolveTarget } from '../src/lib/site-stage.js';

const root = resolve(process.argv[2] ?? fileURLToPath(new URL('../src/content/', import.meta.url)));
const CONTENT_FILE = /\.(?:ro|en)\.md$/;

/**
 * Fișierele de conținut dintr-o colecție: [{ name, nested }], `nested` = calea relativă când e într-un subdirector.
 * Aceeași mulțime ca a loader-ului (`**\/*.{ro,en}.md`), ca nimic din ce încarcă Astro să nu scape.
 */
function contentFiles(dir, prefix = '') {
  const out = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) out.push(...contentFiles(dir, rel));
    else if (CONTENT_FILE.test(entry.name)) out.push({ name: entry.name, rel, nested: prefix !== '' });
  }
  return out;
}

const errors = [];
const entries = [];
const gateEntries = [];
for (const collection of COLLECTIONS) {
  const dir = join(root, collection);
  let files;
  try {
    files = contentFiles(dir);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') continue; // colecție fără director: nimic de verificat
    throw error;
  }
  for (const { name, rel, nested } of files) {
    if (nested) {
      errors.push(`${collection}/${rel}: fișierele de conținut stau direct în src/content/${collection}/, nu în subdirectoare (garda nu le-ar mai lega de rute).`);
      continue;
    }
    try {
      const { frontmatter } = parseFrontmatter(readFileSync(join(dir, name), 'utf8'));
      const slug = frontmatter.slug;
      if (slug === undefined || slug === null) {
        errors.push(`${collection}/${name}: lipsește slug în frontmatter.`);
      } else {
        const key = keyFromFilePath(name);
        const lang = langFromFilePath(name);
        const stare = typeof frontmatter.stare === 'string' ? frontmatter.stare : undefined;
        entries.push({ collection, key, lang, slug: String(slug), grupa: frontmatter.grupa, ordine: frontmatter.ordine });
        gateEntries.push({ collection, key, lang, stare });
      }
    } catch (e) {
      errors.push(`${collection}/${name}: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`);
    }
  }
}
errors.push(...validateContent(entries));

// Garda D9 pe țintă (src/lib/content-gate.ts): în producție, pagini live nevalidate sau colecții live fără intrări
// aprobate opresc build-ul; pe preview și local nu blochează. Ținta imposibil de decis oprește și ea build-ul.
try {
  errors.push(...gateProblems(gateEntries, resolveTarget(process.env)));
} catch (e) {
  errors.push(e instanceof Error ? e.message : String(e));
}

if (errors.length > 0) {
  console.error(`check-content: conținut invalid:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
