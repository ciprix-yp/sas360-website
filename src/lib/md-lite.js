// Corpul paginilor de servicii (Markdown din src/content) -> blocuri și segmente, pentru șabloanele Astro. Fără
// `set:html`: textul rămâne text (un `<` din ciornă nu devine marcaj). Subsetul acceptat e cel din ciornele clientului:
// `# titlu`, `## secțiune` (opțional `## Titlu {#id}`), paragrafe, liste `- ` și `1. `, `**îngroșat**` și `[text](cale)`.
// Nimic altceva nu se interpretează.
//
// Linkuri: doar căi interne (`/servicii/…`). Orice href se parsează cu `new URL(href, SITE_ORIGIN)`, ca `/\evil.ro` sau
// `//evil.ro` să nu scape drept „cale” (browserul le tratează ca alt domeniu); linkurile externe nu se permit deloc
// (nicio ciornă nu le folosește): una nouă cere decizie și o ramură explicită în MdInline.
// Id-urile secțiunilor: nevide, unice, nerezervate; ajung ca `id` în HTML și ca ancore.
import { SITE_ORIGIN } from './seo.ts';

/**
 * @typedef {{ type: 'text', text: string } | { type: 'strong', text: string } | { type: 'link', text: string, href: string }} Inline
 * @typedef {{ type: 'h1', text: string } | { type: 'h2', text: string, id?: string } | { type: 'p', inline: Inline[] } | { type: 'ul' | 'ol', items: Inline[][] }} Block
 * @typedef {{ id: string, title: string, blocks: Block[] }} Section
 */

/**
 * Id-uri pe care le folosesc deja layout-ul și șabloanele: o secțiune din ciornă nu le poate lua. Lista vine din cod:
 * `id="…"` static din NavBar și Footer (BaseLayout nu are), plus cele ale paginilor de servicii; cele cu
 * sufixul `-title` sunt reservate separat. Un test (md-lite.test.mjs) verifică lista față de sursele componentelor.
 */
export const RESERVED_IDS = [
  'main-content', 'contact', 'svc-title', 'ce-primesti',
  'navbar', 'nav-principal', 'nav-line', 'f-pagini', 'f-legal', 'f-social', 'finantare',
];

const TOKEN = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Calea internă normalizată (`pathname + search + hash`) sau eroare. */
function internalHref(href) {
  // `%2F`, `%5C`, `%2E` (orice majusculă): cale codată care ascunde un separator sau un punct; se refuză.
  const bad = !href.startsWith('/') || href.includes('\\') || /[()]/.test(href) || /%(2f|5c|2e)/i.test(href) || [...href].some((c) => c.codePointAt(0) <= 32 || c.codePointAt(0) === 127);
  let url = null;
  if (!bad) {
    try {
      url = new URL(href, SITE_ORIGIN);
    } catch {
      url = null;
    }
  }
  // `/.//evil.ro` se normalizează la `//evil.ro` (protocol-relativ): după normalizare calea nu începe cu două bare.
  if (url === null || url.origin !== SITE_ORIGIN || url.pathname.startsWith('//')) throw new Error(`md-lite: href nepermis „${href}”`);
  return url.pathname + url.search + url.hash;
}

/** Eroare de sintaxă nesuportată, cu fișierul și rândul (`where` = „fișier:rând”, gol în testele pe șiruri). */
const unsupported = (where, what) => new Error(`md-lite: ${where === '' ? '' : `${where}: `}${what} (nesuportat; subsetul: # titlu, ## secțiune {#id}, paragrafe, liste „- ” și „1. ”, **îngroșat**, [text](/cale))`);

/** Marcajele pe care subsetul nu le interpretează rămân în text doar dacă nu sunt marcaj: aici le oprim pe toate. */
function checkText(text, where) {
  if (/[*_`~\\]/.test(text)) throw unsupported(where, `marcaj Markdown în text („${text}”): italic, escape, cod sau tăiat`);
  if (/[[\]]/.test(text)) throw unsupported(where, `link sau referință nerecunoscută („${text}”)`);
  if (/<[A-Za-z/!]/.test(text)) throw unsupported(where, `HTML brut („${text}”)`);
}

/** @param {string} source @param {string} [where] @returns {Inline[]} */
export function parseInline(source, where = '') {
  /** @type {Inline[]} */
  const out = [];
  let last = 0;
  const text = (value) => {
    checkText(value, where);
    out.push({ type: 'text', text: value });
  };
  for (const m of source.matchAll(TOKEN)) {
    const index = m.index ?? 0;
    if (index > last) text(source.slice(last, index));
    if (m[1] !== undefined) {
      if (/[[\]()<_`\\]/.test(m[1])) throw unsupported(where, `conținut imbricat în text îngroșat („${m[1]}”)`);
      out.push({ type: 'strong', text: m[1] });
    } else {
      if (/[*_`\\<]/.test(m[2] ?? '')) throw unsupported(where, `marcaj în textul unui link („${m[2]}”)`);
      out.push({ type: 'link', text: m[2] ?? '', href: internalHref(m[3] ?? '') });
    }
    last = index + m[0].length;
  }
  if (last < source.length) text(source.slice(last));
  return out;
}

/** Începutul de rând care ar fi altă construcție Markdown (listă, citat, cod, tabel, imagine, linie, titlu adânc). */
function unsupportedLine(raw, line) {
  if (raw !== raw.trimStart()) return 'rând indentat (cod, listă imbricată sau continuare de item)';
  if (/^#{3,}(\s|$)/.test(line) || /^#(?![# ])/.test(line)) return 'titlu de nivel 3+ sau „#” fără spațiu';
  if (/^[*+] /.test(line) || /^\d+\) /.test(line)) return 'bullet „*”/„+” sau listă „1)”';
  if (line.startsWith('>')) return 'citat';
  if (line.startsWith('```') || line.startsWith('~~~')) return 'bloc de cod';
  if (line.startsWith('|') || /^[-:| ]+$/.test(line) && line.includes('|')) return 'tabel';
  if (/^(-{3,}|\*{3,}|_{3,}|=+)$/.test(line)) return 'linie orizontală sau titlu „setext”';
  if (line.startsWith('![') || line.includes('![')) return 'imagine';
  if (/<[A-Za-z/!]/.test(line)) return 'HTML brut';
  return null;
}

const H2_ID = /^(.*\S)\s+\{#([^}]*)\}$/;

/** Titlul (cu `{#id}` opțional la `##`) -> bloc; textul titlului trece prin aceleași verificări ca orice text. */
function headingBlock(level, text, where) {
  checkText(level === 2 ? (H2_ID.exec(text)?.[1] ?? text) : text, where);
  if (level === 1) return { type: 'h1', text };
  const withId = H2_ID.exec(text);
  return withId ? { type: 'h2', text: withId[1] ?? '', id: withId[2] ?? '' } : { type: 'h2', text };
}

/**
 * @param {string} markdown
 * @param {string} [file] numele fișierului, pentru mesajele de eroare („fișier:rând”)
 * @returns {Block[]}
 */
export function parseBlocks(markdown, file = '') {
  /** @type {Block[]} */
  const blocks = [];
  /** @type {string[]} */
  let para = [];
  let paraStart = '';
  /** @type {{ type: 'ul' | 'ol', items: Inline[][] } | null} */
  let list = null;
  let afterItem = false;
  const flush = () => {
    if (para.length > 0) blocks.push({ type: 'p', inline: parseInline(para.join(' '), paraStart) });
    para = [];
    list = null;
    afterItem = false;
  };
  const rows = markdown.split('\n');
  for (const [i, raw] of rows.entries()) {
    const line = raw.trim();
    const where = `${file === '' ? 'corp' : file}:${i + 1}`;
    const bad = line === '' ? null : unsupportedLine(raw, line);
    if (bad) throw unsupported(where, bad);
    const heading = /^(#{1,2}) (.+)$/.exec(line);
    const bullet = /^- (.+)$/.exec(line);
    const numbered = /^\d+\. (.+)$/.exec(line);
    if (line === '') {
      flush();
    } else if (heading) {
      flush();
      blocks.push(headingBlock(heading[1] === '#' ? 1 : 2, heading[2] ?? '', where));
    } else if (bullet || numbered) {
      const type = bullet ? 'ul' : 'ol';
      if (para.length > 0) flush();
      if (list?.type !== type) {
        list = { type, items: [] };
        blocks.push(list);
      }
      list.items.push(parseInline((bullet ?? numbered)?.[1] ?? '', where));
      afterItem = true;
    } else {
      if (afterItem) throw unsupported(where, 'rând de continuare după un item de listă');
      if (para.length === 0) paraStart = where;
      para.push(line);
    }
  }
  flush();
  return blocks;
}

/** Identificator pentru ancoră: litere mici ASCII, fără diacritice, cratimă între cuvinte. */
export function slugify(text) {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join('-');
}

/** Id-ul unei secțiuni: cel explicit `{#id}` (validat) sau derivat din titlu; aruncă la gol, duplicat, rezervat. */
function sectionId(block, seen) {
  const id = block.id ?? slugify(block.text);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error(`md-lite: id invalid sau gol pentru secțiunea „${block.text}” („${id}”)`);
  if (RESERVED_IDS.includes(id) || id.endsWith('-title')) throw new Error(`md-lite: id rezervat „${id}” (secțiunea „${block.text}”)`);
  if (seen.has(id)) throw new Error(`md-lite: id duplicat „${id}” (secțiunea „${block.text}”)`);
  seen.add(id);
  return id;
}

/**
 * Corpul unei pagini: h1, introducerea (blocurile dinaintea primului `##`) și secțiunile `##`.
 * @param {string} markdown
 * @param {string} [file] numele fișierului, pentru mesajele de eroare
 * @returns {{ h1: string, intro: Block[], sections: Section[] }}
 */
export function parsePage(markdown, file = '') {
  const blocks = parseBlocks(markdown, file);
  const h1s = blocks.filter((b) => b.type === 'h1');
  if (h1s.length !== 1) throw new Error(`md-lite: corpul trebuie să aibă exact un „# titlu” (are ${h1s.length})`);
  /** @type {Block[]} */
  const intro = [];
  /** @type {Section[]} */
  const sections = [];
  const seen = new Set();
  for (const block of blocks) {
    if (block.type === 'h1') continue;
    if (block.type === 'h2') {
      sections.push({ id: sectionId(block, seen), title: block.text, blocks: [] });
    } else {
      (sections.at(-1)?.blocks ?? intro).push(block);
    }
  }
  return { h1: h1s[0]?.type === 'h1' ? h1s[0].text : '', intro, sections };
}
