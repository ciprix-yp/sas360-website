// Verificare de tip pentru `astro check` (fără efect la runtime, nu e importat de nicio pagină):
// fiecare colecție trebuie să aibă tipul propriei scheme, nu uniunea tuturor.
import type { CollectionEntry } from 'astro:content';

export function contentTypesCheck(page: CollectionEntry<'pages'>): unknown[] {
  // @ts-expect-error `price` nu există în schema `pages`
  const wrong = page.data.price;
  return [page.data.noindex, page.data.slug, wrong];
}
