// Pagina /tehnologii/: împărțirea secțiunilor, fotografiile pregătite (inactive), fișierul de conținut și cheile noi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseFrontmatter } from 'astro/markdown';
import { PHOTO_SLOTS, activePhoto, splitSection } from '../src/lib/technologies.ts';
import { parseBlocks, parsePage } from '../src/lib/md-lite.js';
import { isLive, pathFor } from '../src/i18n/routes.ts';
import { t } from '../src/lib/i18n.ts';

const FILE = new URL('../src/content/pages/technologies.ro.md', import.meta.url);
const source = readFileSync(FILE, 'utf8');
const { frontmatter, content } = parseFrontmatter(source);
const page = parsePage(content, 'technologies.ro.md');

const para = (text) => ({ type: 'p', inline: [{ type: 'text', text }] });
const lead = (label, text) => ({ type: 'p', inline: [{ type: 'strong', text: label }, { type: 'text', text: ` ${text}` }] });

test('ruta technologies e live în RO, are intrare în meniu și cheia de link de pe Acasă', () => {
  assert.ok(isLive('technologies', 'ro'));
  assert.ok(!isLive('technologies', 'en'));
  assert.equal(pathFor('technologies', 'ro'), '/tehnologii/');
  assert.equal(t('ro', 'about.techLink'), 'Vezi echipamentele cu care lucrăm');
});

test('fișierul de conținut: ciornă (de-validat, fără aprobatLa), titlul și descrierea din ciorna copywriterului', () => {
  assert.equal(frontmatter.slug, 'tehnologii');
  assert.equal(frontmatter.stare, 'de-validat');
  assert.equal(frontmatter.aprobatLa, undefined);
  assert.equal(frontmatter.title, 'Tehnologii: scaner SLAM, georadar, GNSS și robot | SAS 360');
  assert.ok(frontmatter.description.length <= 300);
});

test('corpul nu are marcaje de sursă, note de revizie, Supratitlu sau linkuri (se pun în șablon)', () => {
  assert.doesNotMatch(content, /DE CONFIRMAT|Supratitlu:|Fotografii|Notă de revizie/i);
  assert.doesNotMatch(content, /\[(?!#)[^\]]*\]/, 'niciun [ ... ] în afară de {#id}');
  assert.ok(!content.includes('](/'), 'linkurile din ciornă sunt în șablon, din cheile existente');
  assert.ok(!content.includes('http'), 'nicio adresă externă');
  assert.ok(!content.split('\n').some((l) => l.startsWith('>')), 'nicio notă de revizie');
});

test('structura: un H1, două paragrafe de introducere, patru echipamente și secțiunea finală', () => {
  assert.equal(page.h1, 'Echipamentele cu care lucrăm');
  assert.equal(page.intro.length, 2);
  assert.deepEqual(page.sections.map((s) => s.id), ['scaner-slam', 'receptor-gnss', 'georadar', 'robot-go2', 'alege-metoda']);
  for (const s of page.sections.slice(0, 4)) {
    const { facts } = splitSection(s.blocks);
    assert.deepEqual(facts.map((f) => f[0].inline[0].text), ['La ce îl folosim.', 'Cum funcționează.', 'Limite.'], s.id);
  }
});

test('splitSection: introducere, grupuri după textul îngroșat, ultimul grup ia doar paragraful lui', () => {
  const blocks = [para('intro'), lead('A.', 'a1'), lead('B.', 'b1'), para('b2'), lead('C.', 'c1'), para('final')];
  const { intro, facts, outro } = splitSection(blocks);
  assert.deepEqual(intro, [blocks[0]]);
  assert.deepEqual(facts, [[blocks[1]], [blocks[2], blocks[3]], [blocks[4]]]);
  assert.deepEqual(outro, [blocks[5]]);
  assert.deepEqual(splitSection([]), { intro: [], facts: [], outro: [] });
});

test('splitSection pe pagina reală: GNSS are două paragrafe la „Cum funcționează”, Go2 are introducere și încheiere', () => {
  const by = (id) => splitSection(page.sections.find((s) => s.id === id).blocks);
  assert.equal(by('receptor-gnss').facts[1].length, 2);
  assert.equal(by('robot-go2').intro.length, 1);
  assert.equal(by('robot-go2').outro.length, 1);
  assert.equal(by('scaner-slam').outro.length, 0);
});

test('fotografiile: toate inactive acum; secțiunile existente au text alternativ; nimic nu se randează fără imagine', () => {
  const ids = page.sections.map((s) => s.id);
  assert.deepEqual(Object.keys(PHOTO_SLOTS).sort((a, b) => a.localeCompare(b)), ['georadar', 'receptor-gnss', 'robot-go2', 'scaner-slam']);
  for (const [id, slot] of Object.entries(PHOTO_SLOTS)) {
    assert.ok(ids.includes(id), `${id}: există secțiunea`);
    assert.ok(slot.alt.length > 20, `${id}: alt`);
    assert.equal(slot.photo, null, `${id}: fără imagine până vin pozele`);
    assert.equal(activePhoto(id), null, id);
  }
  assert.equal(activePhoto('inexistent'), null);
});

test('activePhoto: activă doar cu imagine și legendă fără marcaje [..]', () => {
  const photo = { src: '/img/x.jpg', width: 800, height: 600 };
  const slots = {
    ok: { alt: 'alt', caption: 'Legendă', photo },
    fara: { alt: 'alt', caption: null, photo },
    marcaj: { alt: 'alt', caption: 'Foto de produs: [producător]', photo },
    golita: { alt: 'alt', caption: 'Legendă', photo: null },
  };
  assert.deepEqual(activePhoto('ok', slots), { ...photo, alt: 'alt', caption: 'Legendă' });
  for (const id of ['fara', 'marcaj', 'golita']) assert.equal(activePhoto(id, slots), null, id);
});

// Testul de build compară dist-ul cu fișierul, deci nu prinde o schimbare în fișierul însuși. Textul curățat din ciorna
// copywriterului (sas360-intern, continut/tehnologii.md, 18.12.2026) e înghețat aici cu amprenta lui. Când Ciprian cere
// o modificare de text, se actualizează amprenta în același commit (valoarea nouă o arată asertiunea care pică).
test('textul paginii = textul curățat din ciornă (amprentă); orice cuvânt schimbat în corp pică testul', () => {
  const sha = createHash('sha256').update(content.replace(/\s+/g, ' ').trim()).digest('hex');
  assert.equal(sha, '937e2edc08426fbf8f761db43fe935a4edd2ce31a208e304447f08bddb2f76a3');
  assert.equal(
    frontmatter.description,
    'Cu ce lucrăm la SAS 360, în Satu Mare: scaner laser SLAM, receptor GNSS RTK, georadar VIY5-300 și robotul Unitree Go2. Ce face fiecare și ce limite are.',
  );
  assert.equal(frontmatter.title.length, 58);
});

test('parseBlocks acceptă corpul întreg (nicio construcție nesuportată)', () => {
  assert.ok(parseBlocks(content, 'technologies.ro.md').length > 20);
});
