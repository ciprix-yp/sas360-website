import test from 'node:test';
import assert from 'node:assert/strict';
import { COOKIES_SECTIONS, PRIVACY_SECTIONS } from '../src/lib/legal-ro.js';
import { parseLegalText } from '../src/lib/legal-text.js';

/** Toate șirurile dintr-o listă de secțiuni (titluri, paragrafe, liste, celulele tabelelor). */
function allStrings(sections) {
  const out = [];
  for (const section of sections) {
    if (section.heading) out.push(section.heading);
    for (const block of section.blocks) {
      if (typeof block === 'string') out.push(block);
      else if (Array.isArray(block)) out.push(...block);
      else out.push(...block.table.head, ...block.table.rows.flat());
    }
  }
  return out;
}

test('textele legale: toate șirurile trec prin parserul de marcaje (câmpuri firmă și linkuri valide)', () => {
  for (const text of [...allStrings(PRIVACY_SECTIONS), ...allStrings(COOKIES_SECTIONS)]) {
    assert.doesNotThrow(() => parseLegalText(text), text);
  }
});

test('politica de confidențialitate: secțiunile 1-10 în ordine, datele firmei doar în secțiunea 1', () => {
  assert.deepEqual(PRIVACY_SECTIONS.map((s) => Number.parseInt(s.heading, 10)), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const [first, ...rest] = PRIVACY_SECTIONS;
  const firmMarks = (sections) => allStrings(sections).filter((t) => /\{FIRMA_/.test(t));
  const names = firmMarks([first]).join(' ').match(/\{FIRMA_[A-Z_]+\}/g);
  assert.deepEqual(names, ['{FIRMA_DENUMIRE}', '{FIRMA_SEDIU}', '{FIRMA_RC}', '{FIRMA_CUI}']);
  assert.deepEqual(firmMarks(rest), []);
});

test('varianta fără Google Analytics: niciun cuvânt despre Google, Analytics, „Setări cookies” sau banner', () => {
  const text = [...allStrings(PRIVACY_SECTIONS), ...allStrings(COOKIES_SECTIONS)].join('\n').toLowerCase();
  for (const word of ['google', 'analytics', 'setări cookies', 'banner']) assert.ok(!text.includes(word), word);
});
