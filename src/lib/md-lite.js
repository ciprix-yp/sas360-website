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

/** Id-uri pe care le folosesc deja layout-ul și șabloanele: o secțiune din ciornă nu le poate lua. */
export const RESERVED_IDS = ['main-content', 'contact', 'svc-title', 'ce-primesti'];

const TOKEN = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Calea internă normalizată (`pathname + search + hash`) sau eroare. */
function internalHref(href) {
  const bad = !href.startsWith('/') || href.includes('\\') || /[()]/.test(href) || [...href].some((c) => c.codePointAt(0) <= 32 || c.codePointAt(0) === 127);
  let url = null;
  if (!bad) {
    try {
      url = new URL(href, SITE_ORIGIN);
    } catch {
      url = null;
    }
  }
  if (url === null || url.origin !== SITE_ORIGIN) throw new Error(`md-lite: href nepermis „${href}”`);
  return url.pathname + url.search + url.hash;
}

/** @param {string} source @returns {Inline[]} */
export function parseInline(source) {
  /** @type {Inline[]} */
  const out = [];
  let last = 0;
  for (const m of source.matchAll(TOKEN)) {
    const index = m.index ?? 0;
    if (index > last) out.push({ type: 'text', text: source.slice(last, index) });
    if (m[1] !== undefined) out.push({ type: 'strong', text: m[1] });
    else out.push({ type: 'link', text: m[2] ?? '', href: internalHref(m[3] ?? '') });
    last = index + m[0].length;
  }
  if (last < source.length) out.push({ type: 'text', text: source.slice(last) });
  return out;
}

const H2_ID = /^(.*\S)\s+\{#([^}]*)\}$/;

/** @param {string} markdown @returns {Block[]} */
export function parseBlocks(markdown) {
  /** @type {Block[]} */
  const blocks = [];
  /** @type {string[]} */
  let para = [];
  /** @type {{ type: 'ul' | 'ol', items: Inline[][] } | null} */
  let list = null;
  const flush = () => {
    if (para.length > 0) blocks.push({ type: 'p', inline: parseInline(para.join(' ')) });
    para = [];
    list = null;
  };
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    const heading = /^(#{1,2}) (.+)$/.exec(line);
    const bullet = /^- (.+)$/.exec(line);
    const numbered = /^\d+\. (.+)$/.exec(line);
    if (line === '') {
      flush();
    } else if (heading) {
      flush();
      const text = heading[2] ?? '';
      const withId = heading[1] === '##' ? H2_ID.exec(text) : null;
      if (heading[1] === '#') blocks.push({ type: 'h1', text });
      else if (withId) blocks.push({ type: 'h2', text: withId[1] ?? '', id: withId[2] ?? '' });
      else blocks.push({ type: 'h2', text });
    } else if (bullet || numbered) {
      const type = bullet ? 'ul' : 'ol';
      if (para.length > 0) flush();
      if (list?.type !== type) {
        list = { type, items: [] };
        blocks.push(list);
      }
      list.items.push(parseInline((bullet ?? numbered)?.[1] ?? ''));
    } else {
      list = null;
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
 * @returns {{ h1: string, intro: Block[], sections: Section[] }}
 */
export function parsePage(markdown) {
  const blocks = parseBlocks(markdown);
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
