// Corpul paginilor de servicii (Markdown din src/content) -> blocuri și segmente, pentru șabloanele Astro. Fără
// `set:html`: textul rămâne text (un `<` din ciornă nu devine marcaj). Subsetul acceptat e cel din ciornele clientului:
// `# titlu`, `## secțiune`, paragrafe, liste `- ` și `1. `, `**îngroșat**` și `[text](href)`. Nimic altceva nu se
// interpretează. Un href în afara `/cale` (cale internă) și `https://` aruncă eroare la build.

/**
 * @typedef {{ type: 'text', text: string } | { type: 'strong', text: string } | { type: 'link', text: string, href: string }} Inline
 * @typedef {{ type: 'h1' | 'h2', text: string } | { type: 'p', inline: Inline[] } | { type: 'ul' | 'ol', items: Inline[][] }} Block
 * @typedef {{ id: string, title: string, blocks: Block[] }} Section
 */

const TOKEN = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
const INTERNAL_OR_HTTPS = /^(\/(?!\/)[^\s()]*|https:\/\/[^\s()]+)$/;

/** @param {string} source @returns {Inline[]} */
export function parseInline(source) {
  /** @type {Inline[]} */
  const out = [];
  let last = 0;
  for (const m of source.matchAll(TOKEN)) {
    const index = m.index ?? 0;
    if (index > last) out.push({ type: 'text', text: source.slice(last, index) });
    if (m[1] !== undefined) {
      out.push({ type: 'strong', text: m[1] });
    } else {
      const href = m[3] ?? '';
      if (!INTERNAL_OR_HTTPS.test(href)) throw new Error(`md-lite: href nepermis „${href}”`);
      out.push({ type: 'link', text: m[2] ?? '', href });
    }
    last = index + m[0].length;
  }
  if (last < source.length) out.push({ type: 'text', text: source.slice(last) });
  return out;
}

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
      blocks.push({ type: heading[1] === '#' ? 'h1' : 'h2', text: heading[2] ?? '' });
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
  for (const block of blocks) {
    if (block.type === 'h1') continue;
    if (block.type === 'h2') {
      sections.push({ id: slugify(block.text), title: block.text, blocks: [] });
    } else {
      (sections.at(-1)?.blocks ?? intro).push(block);
    }
  }
  return { h1: h1s[0]?.type === 'h1' ? h1s[0].text : '', intro, sections };
}
