// QA T19: textele paginilor din `src/content` sunt cele din versiunea editorială v2 (consultativă).
// Două mutații peste suita executantului au supraviețuit: un text vechi readus în pagina Servicii și un titlu pentru
// Google schimbat pe Topografie. Aici, în clar și pe fiecare pagină: titlul și descrierea pentru Google, H1,
// titlurile `##` (în ordine) și primul paragraf; pentru paginile cu proces, cei cinci pași. O editare aprobată a unui
// text cere actualizarea literalului de mai jos, împreună cu sursa editorială; testul arată exact ce s-a schimbat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
// Valoarea dintre ghilimele a câmpului din frontmatter (comparație pe text, fără RegExp din șiruri interpolate).
const field = (text, name) => {
  const line = text.split('\n').find((l) => l.startsWith(`${name}: "`) && l.endsWith('"'));
  return line?.slice(name.length + 3, -1);
};
/** Corpul de după frontmatter: liniile de după al doilea `---`. */
const bodyLines = (text) => {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const end = lines.indexOf('---', lines.indexOf('---') + 1);
  return lines.slice(end + 1);
};
/** Titlul unei linii `## Titlu {#id}` fără cheia explicită. */
const h2 = (line) => line.slice(3).replace(/ \{#[a-z-]+\}$/, '');

const STEPS = [
  '1. **Înțelegem proiectul.**',
  '2. **Definim soluția și propunerea comercială.**',
  '3. **Măsurăm și prelucrăm datele.**',
  '4. **Verificăm rezultatul.**',
  '5. **Livrăm și explicăm.**',
];

const PAGES = [
  {
    file: 'src/content/pages/home.ro.md',
    title: 'SAS 360 | Arhitectură, topografie și scanare 3D în Satu Mare',
    description: 'Relevee și scanare 3D pentru clădiri, măsurători topografice și investigații cu georadarul în Satu Mare. Discută cu echipa SAS 360 despre proiectul tău.',
  },
  {
    file: 'src/content/pages/404.ro.md',
    title: 'Pagina nu a fost găsită | SAS 360',
    description: 'Pagina pe care o cauți nu este disponibilă pe site-ul SAS 360.',
  },
  {
    file: 'src/content/pages/services.ro.md',
    title: 'Servicii de arhitectură și topografie în Satu Mare | SAS 360',
    description: 'Releveu de clădire, măsurători topografice sau investigații cu georadarul? Descoperă serviciile SAS 360 din Satu Mare și ce poți primi.',
    h1: 'Servicii de arhitectură și topografie în Satu Mare',
    h2s: ['Arhitectură: planuri și date despre clădire', 'Topografie: date pentru teren și intervenții', 'Cum lucrăm', 'Spune-ne ce vrei să realizezi'],
    firstParagraph: 'Renovezi o clădire, pregătești o construcție sau ai nevoie de informații înaintea unei săpături? La SAS 360, în Satu Mare, documentăm clădiri și terenuri, realizăm măsurători și investigăm subsolul. Pregătim planuri, date și interpretări în funcție de ce îți trebuie pentru proiect.',
    steps: true,
  },
  {
    file: 'src/content/pages/contact.ro.md',
    title: 'Contact SAS 360 | Discută cu echipa din Satu Mare',
    description: 'Contactează SAS 360 din Satu Mare pentru arhitectură și topografie, activități educaționale sau colaborări. Spune-ne ce vrei să realizezi.',
    h1: 'Contact',
    h2s: [],
    firstParagraph: 'Spune-ne ce vrei să realizezi sau ce ai nevoie să afli. Poți porni de la o întrebare, de la un proiect în lucru ori de la cerințe tehnice deja pregătite.',
  },
  {
    file: 'src/content/services/arhitectura.ro.md',
    title: 'Releveu și arhitectură în Satu Mare, cu scanare 3D | SAS 360',
    description: 'Releveu pentru casa sau clădirea ta, prin scanare 3D, în Satu Mare: planuri, secțiuni și fațade pentru renovare, extindere sau proiectare.',
    h1: 'Releveu și servicii de arhitectură în Satu Mare',
    h2s: [
      'De la clădirea existentă la date pentru proiectare',
      'Releveu și documentarea clădirilor prin scanare 3D',
      'Date pentru proiectare',
      'Proiectare de arhitectură',
      'De ce depinde costul unui releveu?',
      'Cum lucrăm',
      'Ce poate arăta scanarea 3D și care sunt limitele ei',
      'Pentru cine lucrăm',
      'Hai să înțelegem proiectul tău',
    ],
    firstParagraph: 'Vrei să renovezi o casă, să extinzi o clădire sau să pregătești un proiect de arhitectură? Releveul casei sau al clădirii îți arată, în planuri, secțiuni și fațade, cum este construcția azi și ce dimensiuni are.',
    steps: true,
  },
  {
    file: 'src/content/services/topografie.ro.md',
    title: 'Topografie în Satu Mare: ridicări și georadar | SAS 360',
    description: 'Cauți un topograf în Satu Mare? Realizăm ridicări topografice, măsurători GNSS RTK și investigații cu georadarul, pentru proiectare și construcții.',
    h1: 'Servicii de topografie în Satu Mare',
    h2s: [
      'Cunoaște terenul înainte de a interveni',
      'Ridicări topografice și poziționare cu GNSS RTK',
      'Când ai nevoie de o ridicare topografică?',
      'Investigarea subsolului cu georadarul',
      'Scanarea 3D a terenurilor și construcțiilor',
      'Cadastru',
      'De ce depinde costul unei ridicări topografice?',
      'Cum lucrăm',
      'Limitele metodelor de măsurare și investigare',
      'Hai să înțelegem proiectul tău',
    ],
    firstParagraph: 'Cauți un topograf în Satu Mare pentru un proiect de construcție sau ai nevoie de informații despre un teren înainte să intervii? Te ajutăm să obții măsurătorile topografice și datele necesare pentru a pregăti lucrările.',
    steps: true,
  },
];

for (const page of PAGES) {
  test(`conținut v2: ${page.file}: titlul și descrierea pentru Google exact ca în sursa editorială`, () => {
    const text = read(page.file);
    assert.equal(field(text, 'title'), page.title);
    assert.equal(field(text, 'description'), page.description);
  });

  if (page.h1 === undefined) continue;

  test(`conținut v2: ${page.file}: H1, titlurile de secțiune și primul paragraf în clar`, () => {
    const lines = bodyLines(read(page.file));
    const h1s = lines.filter((l) => l.startsWith('# ')).map((l) => l.slice(2));
    assert.deepEqual(h1s, [page.h1]);
    assert.deepEqual(lines.filter((l) => l.startsWith('## ')).map(h2), page.h2s);
    const first = lines.find((l) => l.trim() !== '' && !l.startsWith('#'));
    assert.equal(first, page.firstParagraph);
  });

  if (page.steps) {
    test(`conținut v2: ${page.file}: cei cinci pași ai procesului consultativ, în ordine`, () => {
      const lines = bodyLines(read(page.file));
      const found = lines.filter((l) => STEPS.some((step) => l.startsWith(step)));
      assert.equal(found.length, 5);
      STEPS.forEach((step, i) => assert.ok(found[i].startsWith(step), `pasul ${i + 1}: ${found[i]}`));
    });
  }
}
