// Pagina /implicare-sociala/ pe dist-ul real: textul vizibil, câmpurile opționale goale care nu apar, linkurile, meniul și
// sitemap-ul. NU are sufixul .test.mjs: e importat din capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openBuild } from './legal-build.mjs';
import { htmlText } from './html-helpers.mjs';
import { t } from '../src/lib/i18n.ts';

const read = (dir, rel) => readFileSync(join(dir, rel), 'utf8');
const collapse = (s) => s.replace(/\s+/g, ' ').trim();
const mainOf = (html) => {
  const start = html.indexOf('<main');
  return html.slice(start, html.indexOf('</main', start));
};
/** Blocurile de proiect (`<li class="ws-item ws-project" …>…</li>`) din pagină. */
const projectBlocks = (html) => html.split('<li class="ws-item ws-project"').slice(1).map((chunk) => chunk.slice(0, chunk.indexOf('</li>')));

test('implicare-sociala: trei blocuri de proiect, în ordinea textului, cu starea ca text', { timeout: 300_000 }, () => {
  const html = read(openBuild(), 'implicare-sociala/index.html');
  const blocks = projectBlocks(html);
  assert.equal(blocks.length, 3);
  const states = blocks.map((b) => collapse(htmlText(b.slice(b.indexOf('<dd>'), b.indexOf('</dd>')), ' ')));
  assert.deepEqual(states, ['Încheiat', 'Scanare realizată', 'Planificat']);
  assert.deepEqual(blocks.map((b) => /^ data-project="([a-z-]+)"/.exec(b)?.[1]), ['incheiat', 'scanare-realizata', 'planificat']);
});

test('implicare-sociala: un câmp opțional fără valoare nu apare (nici eticheta, nici un rând gol)', { timeout: 300_000 }, () => {
  const html = read(openBuild(), 'implicare-sociala/index.html');
  const [workshop, gradinita, liceu] = projectBlocks(html);
  const labels = (block) => [...block.matchAll(/<dt>([^<]*)<\/dt>/g)].map((m) => m[1]);
  assert.deepEqual(labels(workshop), ['Stare', 'Când', 'Unde', 'Pentru cine', 'Cu sprijinul', 'Partener']);
  assert.deepEqual(labels(gradinita), ['Stare', 'Când', 'Unde']);
  assert.deepEqual(labels(liceu), ['Stare', 'Când', 'Unde']);
  for (const block of [workshop, gradinita, liceu]) {
    assert.doesNotMatch(block, /<dd>\s*<\/dd>/, 'niciun <dd> gol');
    assert.equal((block.match(/<dt>/g) ?? []).length, (block.match(/<dd>/g) ?? []).length);
  }
  assert.doesNotMatch(htmlText(mainOf(html), ' '), /Cu sprijinul[^.]{0,20}Partener[^.]{0,20}Cu sprijinul/);
});

test('implicare-sociala: hero cu cele două îndemnuri, linkul spre workshopuri, meniul cu 4 elemente și textul fără marcaje', { timeout: 300_000 }, () => {
  const dir = openBuild();
  const html = read(dir, 'implicare-sociala/index.html');
  const main = mainOf(html);
  assert.equal((main.match(/href="\/contact\/\?interes=colaborare"/g) ?? []).length, 2, 'hero și final');
  assert.ok(main.includes(`>${t('ro', 'social.ctaCollab')}</a>`));
  assert.ok((main.match(/href="\/workshopuri\/"/g) ?? []).length >= 3, 'hero, proiect, final');
  const text = collapse(htmlText(main, ' '));
  for (const needle of ['Implicare socială: tehnologie pentru oameni', 'Ce ne propunem', 'Construim împreună', 'Vezi pagina Workshopuri']) assert.ok(text.includes(needle), needle);
  assert.doesNotMatch(text, /\{#|\*\*|\[LISTA|DE CONFIRMAT/);
  // meniul: Implicare socială după Workshopuri, pagina curentă marcată
  const nav = html.slice(html.indexOf('id="nav-principal"'));
  assert.ok(nav.indexOf('/workshopuri/') < nav.indexOf('/implicare-sociala/'));
  assert.match(html, /<title>Implicare socială și educație în Satu Mare \| SAS 360<\/title>/);
  assert.match(read(dir, 'sitemap-0.xml'), /<loc>https:\/\/sas360\.ro\/implicare-sociala\/<\/loc>/);
});

test('workshopuri: textele finale ale calendarului (etichete, stare „Încheiat”, linkul spre detalii, numele accesibil)', { timeout: 300_000 }, () => {
  const html = read(openBuild(), 'workshopuri/index.html');
  const main = mainOf(html);
  const text = collapse(htmlText(main, ' '));
  for (const needle of ['Calendarul workshopurilor', 'Pentru fiecare workshop vezi data, ora, locul', 'Locul', 'Participare', 'Gratuită', 'Încheiat', 'Vezi ce am prezentat', 'printre participanți, elevi de liceu care studiază arhitectura', 'Workshopul din 11 decembrie 2026']) {
    assert.ok(text.includes(needle), needle);
  }
  assert.ok(main.includes('href="#workshop-11-decembrie-2026"'));
  assert.ok(main.includes('id="workshop-11-decembrie-2026"'));
  assert.match(html, /<title>Workshopuri de scanare 3D și robotică în Satu Mare \| SAS 360<\/title>/);
  assert.doesNotMatch(text, /Primul workshop|Academy|\[LISTA/);
});
