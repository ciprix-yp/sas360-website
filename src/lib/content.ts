// Acces la colecții cu validarea încrucișată (chei în ambele limbi, slug-uri unice, slug-uri din harta de rute).
// Paginile de conținut trebuie să folosească `getContent`, nu `getCollection` direct.
// Garda D9 (content-gate.ts) se aplică aici pe ținta build-ului: în producție, ciornele `services`/`projects` nu se
// întorc (nu se listează și nu se generează), iar o stare nepotrivită oprește build-ul (a doua plasă, după
// scripts/check-content.mjs).
import { getCollection } from 'astro:content';
import { assertValidContent, keyFromFilePath, langFromFilePath, type ContentLang } from './content-validate.ts';
import { COLLECTIONS, type CollectionName } from './content-schemas.ts';
import { assertGate, isPublishable } from './content-gate.ts';
import { resolveTarget } from './site-stage.js';

/** Intrările unei colecții într-o limbă, cu `key` derivat din fișier; aruncă dacă conținutul nu e coerent. */
export async function getContent<C extends CollectionName>(name: C, lang: ContentLang) {
  const target = resolveTarget(process.env);
  const infos = [];
  const gateInfos = [];
  const mine = [];
  for (const c of COLLECTIONS) {
    for (const entry of await getCollection(c)) {
      const filePath = entry.filePath;
      if (filePath === undefined) throw new Error(`Intrarea „${entry.id}” din colecția „${c}” nu are filePath (loader fără fișiere?)`);
      const info = { collection: c, key: keyFromFilePath(filePath), lang: langFromFilePath(filePath), slug: entry.data.slug };
      const gateInfo = { collection: c, key: info.key, lang: info.lang, stare: entry.data.stare };
      infos.push(info);
      gateInfos.push(gateInfo);
      if (c === name && info.lang === lang && isPublishable(gateInfo, target)) mine.push({ key: info.key, lang, entry });
    }
  }
  assertValidContent(infos);
  assertGate(gateInfos, target);
  return mine as { key: string; lang: ContentLang; entry: Awaited<ReturnType<typeof getCollection<C>>>[number] }[];
}
