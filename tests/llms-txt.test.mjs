// Formatarea llms.txt (src/lib/llms-txt.ts): linia de listă și corpul; titlurile/descrierile care strică formatul opresc build-ul.
import test from 'node:test';
import assert from 'node:assert/strict';
import { listItem, llmsTxt } from '../src/lib/llms-txt.ts';

const URL_OK = 'https://sas360.ro/contact/';

test('listItem: formatul „- [titlu](url): descriere”', () => {
  assert.equal(listItem('Contact | SAS 360', URL_OK, 'Scrie-ne.'), `- [Contact | SAS 360](${URL_OK}): Scrie-ne.`);
});

for (const bad of ['Titlu [x]', 'Titlu ]', 'Titlu [', 'Titlu\nal doilea', 'Titlu\rx']) {
  test(`listItem: titlul ${JSON.stringify(bad)} aruncă eroare`, () => {
    assert.throws(() => listItem(bad, URL_OK, 'ok'), /titlul/);
  });
}

for (const bad of ['două\nrânduri', 'două\rrânduri']) {
  test(`listItem: descrierea ${JSON.stringify(bad)} aruncă eroare`, () => {
    assert.throws(() => listItem('Titlu', URL_OK, bad), /descrierea/);
  });
}

test('llmsTxt: blocuri separate prin linie goală, secțiunile goale lipsesc, un singur newline la final', () => {
  const out = llmsTxt('SAS 360', 'Descriere.', [
    { heading: 'Pagini', items: ['- [A](https://sas360.ro/): a', '- [B](https://sas360.ro/b/): b'] },
    { heading: 'Servicii', items: [] },
  ]);
  assert.equal(out, '# SAS 360\n\n> Descriere.\n\n## Pagini\n- [A](https://sas360.ro/): a\n- [B](https://sas360.ro/b/): b\n');
});
