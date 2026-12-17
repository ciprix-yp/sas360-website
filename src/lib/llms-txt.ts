// Formatarea /llms.txt (llmstxt.org), fără `astro:*`, ca să se poată testa cu node --test. Folosită de src/pages/llms.txt.ts.
// Textele vin din conținutul aprobat; aici se verifică doar că nu strică formatul (titlul în `[ ]`, o linie pe element).

/**
 * O linie de listă: `- [titlu](url): descriere`. Aruncă dacă titlul conține `[`, `]` sau rând nou, sau dacă descrierea
 * conține rând nou (linia ar ieși din format, iar build-ul trebuie să pice, nu să publice un fișier stricat).
 */
export function listItem(title: string, url: string, description: string): string {
  if (/[[\]\r\n]/.test(title)) throw new Error(`llms.txt: titlul conține „[”, „]” sau rând nou: ${JSON.stringify(title)}`);
  if (/[\r\n]/.test(description)) throw new Error(`llms.txt: descrierea conține rând nou (${url})`);
  return `- [${title}](${url}): ${description}`;
}

/** Corpul fișierului: titlu, descriere, apoi secțiunile nevide; blocuri separate printr-o linie goală, un singur `\n` la final. */
export function llmsTxt(
  siteName: string,
  description: string,
  sections: readonly { heading: string; items: readonly string[] }[],
): string {
  const blocks = [`# ${siteName}`, `> ${description}`];
  for (const { heading, items } of sections) if (items.length > 0) blocks.push([`## ${heading}`, ...items].join('\n'));
  return `${blocks.join('\n\n')}\n`;
}
