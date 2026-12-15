// Acces la colecții cu validarea încrucișată (chei în ambele limbi, slug-uri unice, slug-uri din harta de rute).
// Paginile de conținut trebuie să folosească `getContent`, nu `getCollection` direct.
// Garda D9 trece prin `selectContent` (content-gate.ts, testată direct): în producție, ciornele `services`/`projects`
// nu se întorc (nu se listează și nu se generează), iar o stare nepotrivită oprește build-ul (a doua plasă, după
// scripts/check-content.mjs).
import { getCollection } from 'astro:content';
import { assertValidContent, keyFromFilePath, langFromFilePath, type ContentLang } from './content-validate.ts';
import { COLLECTIONS, type CollectionName } from './content-schemas.ts';
import { selectContent } from './content-gate.ts';
import { resolveTarget } from './site-stage.js';

/**
 * Titlul, descrierea și `noindex` ale unei pagini din `pages/<cheie>.<lang>.md` (cheia = cheia rutei din harta de
 * rute), pentru `BaseLayout`. Fără fișier (ex. EN, încă planned) întoarce un obiect gol: layout-ul folosește atunci
 * `meta.title` și `meta.description` din ro.json ca rezervă. `image` nu e conectat încă (imaginea Open Graph vine
 * odată cu fotografiile).
 */
export async function pageMeta(key: string, lang: ContentLang): Promise<{ title?: string; description?: string; noindex?: boolean }> {
  const page = (await getContent('pages', lang)).find((p) => p.key === key);
  if (!page) return {};
  const { title, description, noindex } = page.entry.data;
  return { title, description, noindex };
}

/** Intrările unei colecții într-o limbă, cu `key` derivat din fișier; aruncă dacă conținutul nu e coerent. */
export async function getContent<C extends CollectionName>(name: C, lang: ContentLang) {
  const target = resolveTarget(process.env);
  const all = [];
  for (const c of COLLECTIONS) {
    for (const entry of await getCollection(c)) {
      const filePath = entry.filePath;
      if (filePath === undefined) throw new Error(`Intrarea „${entry.id}” din colecția „${c}” nu are filePath (loader fără fișiere?)`);
      all.push({ collection: c, key: keyFromFilePath(filePath), lang: langFromFilePath(filePath), slug: entry.data.slug, stare: entry.data.stare, grupa: 'grupa' in entry.data ? entry.data.grupa : undefined, ordine: 'ordine' in entry.data ? entry.data.ordine : undefined, entry });
    }
  }
  assertValidContent(all);
  const mine = selectContent(all, name, lang, target);
  return mine.map(({ key, entry }) => ({ key, lang, entry })) as { key: string; lang: ContentLang; entry: Awaited<ReturnType<typeof getCollection<C>>>[number] }[];
}
