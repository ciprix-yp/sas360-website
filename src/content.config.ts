// Colecțiile de conținut. Fișierele: `src/content/<colecție>/<cheie>.ro.md` (și `<cheie>.en.md` când vine engleza).
// Schemele stau în `src/lib/content-schemas.ts` (testabile fără Astro); aici doar le legăm de loader.
// Fiecare colecție e un câmp explicit, ca `entry.data` să aibă tipul schemei ei (nu uniunea tuturor).
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { makeSchemas, type CollectionName } from './lib/content-schemas.ts';

/**
 * `glob` cu `generateId` explicit: altfel Astro ia `slug` din frontmatter drept id și cele două limbi s-ar suprapune.
 * Id = numele fișierului fără `.md` (ex. `acasa.ro`); cheia și limba se derivă din `entry.filePath`.
 * O colecție încă goală produce avertismentul „No files found” al loader-ului (acceptat).
 */
const contentLoader = (name: CollectionName) =>
  glob({ base: `./src/content/${name}`, pattern: '**/*.{ro,en}.md', generateId: ({ entry }) => entry.replace(/\.md$/, '') });

export const collections = {
  pages: defineCollection({ loader: contentLoader('pages'), schema: ({ image }) => makeSchemas(image).pages }),
  services: defineCollection({ loader: contentLoader('services'), schema: ({ image }) => makeSchemas(image).services }),
  projects: defineCollection({ loader: contentLoader('projects'), schema: ({ image }) => makeSchemas(image).projects }),
  workshops: defineCollection({ loader: contentLoader('workshops'), schema: ({ image }) => makeSchemas(image).workshops }),
  implicare: defineCollection({ loader: contentLoader('implicare'), schema: ({ image }) => makeSchemas(image).implicare }),
};
