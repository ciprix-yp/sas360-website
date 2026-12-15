// QA T19: textele paginilor din `src/content` sunt cele din versiunea editorială v2 (consultativă).
// Două mutații peste suita executantului au supraviețuit: un text vechi readus în pagina Servicii și un titlu pentru
// Google schimbat pe Topografie. Aici: titlul și descrierea pentru Google exact (lizibil), iar corpul paginii prin
// amprentă SHA-256 (fără liniile `stare:` și `aprobatLa:`, ca aprobarea ciornei să nu strice testul).
// O schimbare intenționată de text cere actualizarea amprentei de mai jos, împreună cu sursa editorială.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const normalized = (text) => text.replace(/\r\n/g, '\n').split('\n').filter((line) => !/^(stare|aprobatLa):/.test(line)).join('\n').trim();
// Valoarea dintre ghilimele a câmpului din frontmatter (comparație pe text, fără RegExp din șiruri interpolate).
const field = (text, name) => {
  const line = text.split('\n').find((l) => l.startsWith(`${name}: "`) && l.endsWith('"'));
  return line?.slice(name.length + 3, -1);
};

const PAGES = [
  {
    file: 'src/content/pages/home.ro.md',
    title: 'SAS 360 | Arhitectură, topografie și scanare 3D în Satu Mare',
    description: 'SAS 360 oferă servicii de arhitectură și topografie în Satu Mare: relevee prin scanare 3D, măsurători GNSS RTK și investigații cu georadarul.',
    sha256: 'bc59bd7f1d41a3b69f59253b53d56ac73855830eac09aec46347e3872412fc7e',
  },
  {
    file: 'src/content/pages/services.ro.md',
    title: 'Servicii de arhitectură și topografie în Satu Mare | SAS 360',
    description: 'Descoperă serviciile SAS 360: relevee și date pentru proiectare, ridicări topografice, măsurători GNSS RTK, scanare 3D și investigații cu georadarul.',
    sha256: '57668f3c999d2bf8503e43cfb01f7fc106790688851dafeaab2c476d8741ee58',
  },
  {
    file: 'src/content/pages/contact.ro.md',
    title: 'Contact SAS 360 | Discută cu echipa din Satu Mare',
    description: 'Contactează SAS 360 pentru servicii de arhitectură și topografie, activități educaționale sau colaborări. Sediul nostru este în Satu Mare.',
    sha256: 'fdf28fa79005fe7cb507474afc802d7bff7fd5c872f98ed8b82ba52d7f9ad6c5',
  },
  {
    file: 'src/content/pages/404.ro.md',
    title: 'Pagina nu a fost găsită | SAS 360',
    description: 'Pagina pe care o cauți nu este disponibilă pe site-ul SAS 360.',
    sha256: '18faf5d4741a4b6561d3e16508b1b82ef2144dfa43760112a3a32eae615411f1',
  },
  {
    file: 'src/content/services/arhitectura.ro.md',
    title: 'Arhitectură și relevee prin scanare 3D în Satu Mare | SAS 360',
    description: 'Documentăm clădiri existente prin scanare 3D și realizăm relevee, planuri și date pentru proiectare. Servicii de arhitectură în Satu Mare.',
    sha256: '2f303b626fd0eb4f9a0dd568d659aec3e3334ad4c1cbcf5ef78e2ae9f4ce09f1',
  },
  {
    file: 'src/content/services/topografie.ro.md',
    title: 'Ridicări topografice, GNSS și georadar în Satu Mare | SAS 360',
    description: 'Ridicări topografice, măsurători GNSS RTK, scanare 3D a terenurilor și investigații cu georadarul în Satu Mare.',
    sha256: '95f2f6e22ae40df2d610522a283878fc93bc3ed996f5d9b35c470bd589529d6e',
  },
];

for (const page of PAGES) {
  test(`conținut v2: ${page.file}: titlul și descrierea pentru Google exact ca în sursa editorială`, () => {
    const text = read(page.file);
    assert.equal(field(text, 'title'), page.title);
    assert.equal(field(text, 'description'), page.description);
  });

  test(`conținut v2: ${page.file}: corpul paginii neschimbat față de versiunea editorială v2`, () => {
    const hash = createHash('sha256').update(normalized(read(page.file))).digest('hex');
    assert.equal(hash, page.sha256, 'textul paginii diferă de versiunea editorială v2 (text vechi readus sau modificat)');
  });
}
