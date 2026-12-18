// Pagina /tehnologii/: împărțirea secțiunilor, fotografiile pregătite (inactive), fișierul de conținut și cheile noi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { parseFrontmatter } from 'astro/markdown';
import { STARI } from '../src/lib/content-schemas.ts';
import { FACT_LABELS, PHOTO_SIZES, PHOTO_SLOTS, activePhoto, splitSection, srcsetOf } from '../src/lib/technologies.ts';
import { ILLUSTRATION_VIEWBOX, circle3, hyperbola, limb, pointsAttr, polyPath, project } from '../src/lib/iso.ts';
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

test('fișierul de conținut: slug, titlu ≤ 60 de caractere, descriere nevidă ≤ 300 (limita schemei); aprobat cere aprobatLa valid', () => {
  assert.equal(frontmatter.slug, 'tehnologii');
  assert.ok(frontmatter.title.length > 0 && frontmatter.title.length <= 60, `titlu de ${frontmatter.title.length} caractere`);
  assert.ok(frontmatter.description.trim().length > 0 && frontmatter.description.length <= 300);
  assert.ok(STARI.includes(frontmatter.stare), frontmatter.stare);
  // YAML citește `aprobatLa: 2026-12-18` (fără ghilimele) ca Date, nu ca text: se normalizează la AAAA-LL-ZZ (UTC).
  const approvedAt = frontmatter.aprobatLa instanceof Date ? frontmatter.aprobatLa.toISOString().slice(0, 10) : String(frontmatter.aprobatLa);
  if (frontmatter.stare === 'aprobat') assert.match(approvedAt, /^\d{4}-\d{2}-\d{2}$/, 'aprobat cere aprobatLa AAAA-LL-ZZ');
  else assert.equal(frontmatter.aprobatLa, undefined, 'de-validat nu are aprobatLa');
});

test('corpul nu are marcaje de sursă, note de revizie, Supratitlu sau linkuri (se pun în șablon)', () => {
  assert.doesNotMatch(content, /DE CONFIRMAT|Supratitlu:|Fotografii|Notă de revizie/i);
  assert.doesNotMatch(content, /\[(?!#)[^\]]*\]/, 'niciun [ ... ] în afară de {#id}');
  assert.ok(!content.includes('](/'), 'linkurile din ciornă sunt în șablon, din cheile existente');
  assert.ok(!content.includes('http'), 'nicio adresă externă');
  assert.ok(!content.split('\n').some((l) => l.startsWith('>')), 'nicio notă de revizie');
});

test('structura: un H1, introducere, patru echipamente și secțiunea finală', () => {
  assert.equal(page.h1, 'Echipamentele cu care lucrăm');
  assert.ok(page.intro.length >= 1);
  assert.deepEqual(page.sections.map((s) => s.id), ['scaner-slam', 'receptor-gnss', 'georadar', 'robot-go2', 'alege-metoda']);
  for (const s of page.sections.slice(0, 4)) {
    const { facts } = splitSection(s.blocks, s.id);
    assert.deepEqual(facts.map((f) => f[0].inline[0].text), ['La ce îl folosim.', 'Cum funcționează.', 'Limite.'], s.id);
  }
});

const [L1, L2, L3] = FACT_LABELS;

test('splitSection: introducere, grupuri după etichetele exacte, un paragraf în plus după Limite merge în outro', () => {
  const blocks = [para('intro'), lead(L1, 'a1'), lead(L2, 'b1'), para('b2'), lead(L3, 'c1'), para('final')];
  const { intro, facts, outro } = splitSection(blocks);
  assert.deepEqual(intro, [blocks[0]]);
  assert.deepEqual(facts, [[blocks[1]], [blocks[2], blocks[3]], [blocks[4]]]);
  assert.deepEqual(outro, [blocks[5]]);
});

test('splitSection: etichetă lipsă, în plus, redenumită sau în altă ordine aruncă, cu fișierul și secțiunea', () => {
  const where = 'technologies.ro.md, secțiunea „x”';
  assert.throws(() => splitSection([], where), /technologies\.ro\.md, secțiunea „x”.*așteptate/);
  assert.throws(() => splitSection([lead(L1, 'a'), lead(L2, 'b')], where), /secțiunea „x”/);
  assert.throws(() => splitSection([lead(L1, 'a'), lead('Cum merge.', 'b'), lead(L3, 'c')], where), /Cum merge\./);
  assert.throws(() => splitSection([lead(L2, 'b'), lead(L1, 'a'), lead(L3, 'c')], where), /așteptate/);
  assert.throws(() => splitSection([lead(L1, 'a'), lead(L2, 'b'), lead(L3, 'c'), lead(L1, 'd')], where), /așteptate/);
});

test('splitSection pe pagina reală: fiecare secțiune de echipament are cele trei etichete, fără să fixeze numărul de paragrafe', () => {
  for (const s of page.sections.slice(0, 4)) {
    const { facts, intro, outro } = splitSection(s.blocks, s.id);
    assert.equal(facts.length, FACT_LABELS.length, s.id);
    assert.equal(intro.length + outro.length + facts.flat().length, s.blocks.length, `${s.id}: niciun bloc pierdut`);
  }
});

/** Dimensiunile (lățime, înălțime) ale unui PNG, JPEG sau WebP, citite din antet; alt format aruncă. */
function imageSize(buf) {
  if (buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf.readUInt16BE(0) === 0xffd8) {
    for (let i = 2; i + 9 < buf.length; ) {
      if (buf[i] !== 0xff) { i += 1; continue; }
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 }; }
  }
  throw new Error('format de imagine neacceptat (PNG, JPEG sau WebP)');
}

/** Un fișier de imagine: `src` sub /img/ (cale simplă), fișierul în `<root>/img/…`, dimensiunile declarate = cele reale. */
function fileProblems(id, file, root) {
  const { src, width, height } = file;
  const url = new URL(src, 'https://x.invalid');
  if (!(url.pathname === src && url.pathname.startsWith('/img/') && !src.includes('..'))) return [`${id}: src „${src}” nu începe cu /img/ sau nu e o cale simplă`];
  const path = join(root, src);
  if (!existsSync(path)) return [`${id}: fișierul ${src} nu există în public/`];
  const real = imageSize(readFileSync(path));
  return real.width === width && real.height === height ? [] : [`${id}: declarat ${width}x${height}, real ${real.width}x${real.height}`];
}

/** Problemele unui slot: la `foto` fișierele (cel mare + variantele), la `ilustratie` existența componentei. */
function slotProblems(id, slot, root, componentsRoot = COMPONENTS) {
  if (slot.kind === 'ilustratie') {
    if (slot.illustration === null) return [];
    return existsSync(join(componentsRoot, `${slot.illustration}Illustration.astro`)) ? [] : [`${id}: componenta ${slot.illustration}Illustration.astro lipsește`];
  }
  if (slot.photo === null) return [];
  const problems = [...fileProblems(id, slot.photo, root)];
  for (const v of slot.photo.variants) problems.push(...fileProblems(id, v, root));
  if (!slot.photo.variants.some((v) => v.src === slot.photo.src)) problems.push(`${id}: varianta cea mare lipsește din srcset`);
  return problems;
}

/** Un WebP fără metadate: doar chunk-ul `VP8 ` (fără EXIF, XMP, ICCP sau VP8X) și lungimea RIFF corectă. */
function webpMetadata(buf) {
  const chunks = [];
  for (let i = 12; i + 8 <= buf.length; i += 8 + buf.readUInt32LE(i + 4) + (buf.readUInt32LE(i + 4) % 2)) chunks.push(buf.toString('ascii', i, i + 4));
  return chunks.filter((c) => c !== 'VP8 ');
}

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const COMPONENTS = fileURLToPath(new URL('../src/components/illustrations', import.meta.url));

test('imaginile: fiecare slot are secțiune și alt; fotografiile au fișierele în public/img cu dimensiunile reale, ilustrațiile au componenta', () => {
  const ids = page.sections.map((s) => s.id);
  assert.deepEqual(Object.keys(PHOTO_SLOTS).sort((a, b) => a.localeCompare(b)), ['georadar', 'receptor-gnss', 'robot-go2', 'scaner-slam']);
  assert.deepEqual(Object.fromEntries(Object.entries(PHOTO_SLOTS).map(([id, s]) => [id, s.kind])), {
    'robot-go2': 'ilustratie', 'scaner-slam': 'foto', georadar: 'ilustratie', 'receptor-gnss': 'foto',
  });
  const problems = [];
  for (const [id, slot] of Object.entries(PHOTO_SLOTS)) {
    assert.ok(ids.includes(id), `${id}: există secțiunea`);
    assert.ok(slot.alt.length > 20 && !slot.alt.includes('['), `${id}: alt`);
    problems.push(...slotProblems(id, slot, PUBLIC));
    const visual = activePhoto(id);
    assert.ok(visual !== null, `${id}: activ`);
    // Legenda derivă din tip: nu există câmp de legendă în slot.
    assert.equal(visual.caption, slot.kind === 'foto' ? 'Foto: SAS 360' : 'Ilustrație: SAS 360', id);
    assert.ok(!('caption' in slot), `${id}: legenda nu se scrie de mână`);
    if (slot.kind === 'ilustratie') assert.match(slot.alt, /^Ilustrație/, `${id}: alt-ul spune că e ilustrație`);
  }
  assert.deepEqual(problems, []);
  assert.equal(activePhoto('inexistent'), null);
});

test('fotografiile WebP: 640 și 1280 de pixeli, raport 4:3, fără metadate, sub 60 KB la 1280, srcset potrivit', () => {
  for (const [id, slot] of Object.entries(PHOTO_SLOTS).filter(([, s]) => s.kind === 'foto')) {
    assert.deepEqual(slot.photo.variants.map((v) => [v.width, v.height]), [[640, 480], [1280, 960]], id);
    for (const v of slot.photo.variants) {
      const buf = readFileSync(join(PUBLIC, v.src));
      assert.deepEqual(webpMetadata(buf), [], `${id} ${v.width}: chunk-uri în afară de VP8`);
      assert.equal(buf.readUInt32LE(4) + 8, buf.length, `${id} ${v.width}: lungime RIFF`);
      if (v.width === 1280) assert.ok(buf.length < 60 * 1024, `${id}: ${buf.length} B`);
    }
    assert.match(srcsetOf(slot.photo), /^\S+\.640\.webp 640w, \S+\.1280\.webp 1280w$/);
  }
});

test('ilustrațiile: SVG-ul conține doar elemente geometrice permise, fără script, foreignObject, href, on* sau image', () => {
  const ALLOWED = new Set(['svg', 'g', 'path', 'polygon', 'polyline', 'line', 'circle', 'ellipse', 'rect']);
  const FORBIDDEN_ATTR = /\s(on\w+|href|xlink:href|src|style)\s*=/i;
  const found = [];
  for (const name of ['Georadar', 'Robot']) {
    const source = readFileSync(join(COMPONENTS, `${name}Illustration.astro`), 'utf8');
    const template = source.slice(source.indexOf('---', 3) + 3);
    assert.doesNotMatch(template, /<script\b|<style\b/i, `${name}: fără script sau style în șablon`);
    const tags = [...template.matchAll(/<\/?([A-Za-z][\w:-]*)/g)].map((m) => m[1]).filter((tag) => tag !== '');
    const svg = template.slice(template.indexOf('<svg'));
    for (const tag of new Set(tags)) if (!ALLOWED.has(tag) && tag !== 'svg') found.push(`${name}: <${tag}>`);
    assert.doesNotMatch(svg, FORBIDDEN_ATTR, `${name}: atribut interzis`);
    assert.match(svg, /<svg\b[^>]*role="img"[^>]*aria-label=\{label\}/, `${name}: role="img" și aria-label`);
    assert.match(svg, /viewBox=\{`0 0 \$\{VB\.width\} \$\{VB\.height\}`\}/, `${name}: viewBox fix`);
    assert.doesNotMatch(source, /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/, `${name}: fără culori literale`);
  }
  assert.deepEqual(found, []);
  assert.deepEqual(ILLUSTRATION_VIEWBOX, { width: 480, height: 360 });
  assert.equal(ILLUSTRATION_VIEWBOX.width / ILLUSTRATION_VIEWBOX.height, 4 / 3);
});

test('verificarea ilustrațiilor nu e goală: o componentă lipsă e prinsă (slot fals)', () => {
  const root = mkdtempSync(join(tmpdir(), 'tech-ill-'));
  try {
    writeFileSync(join(root, 'XIllustration.astro'), '');
    assert.deepEqual(slotProblems('a', { kind: 'ilustratie', alt: 'alt', illustration: 'X' }, PUBLIC, root), []);
    assert.match(slotProblems('b', { kind: 'ilustratie', alt: 'alt', illustration: 'Y' }, PUBLIC, root)[0], /YIllustration\.astro lipsește/);
    assert.deepEqual(slotProblems('c', { kind: 'ilustratie', alt: 'alt', illustration: null }, PUBLIC, root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('webpMetadata: prinde EXIF, XMP, ICCP și VP8X (WebP fals construit în memorie)', () => {
  const chunk = (name, size = 4) => Buffer.concat([Buffer.from(name, 'ascii'), Buffer.from([size, 0, 0, 0]), Buffer.alloc(size)]);
  const webp = (...chunks) => Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP', 'ascii'), ...chunks]);
  assert.deepEqual(webpMetadata(webp(chunk('VP8 '))), []);
  assert.deepEqual(webpMetadata(webp(chunk('VP8X', 10), chunk('ICCP'), chunk('VP8 '), chunk('EXIF'), chunk('XMP '))), ['VP8X', 'ICCP', 'EXIF', 'XMP ']);
});

test('verificarea sloturilor nu e vidă: prinde src greșit, fișier lipsă și dimensiuni greșite (slot fals, PNG de 3x2 în director temporar)', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tech-photos-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'img'));
  const png = Buffer.alloc(33);
  Buffer.from('89504e470d0a1a0a', 'hex').copy(png);
  png.writeUInt32BE(3, 16);
  png.writeUInt32BE(2, 20);
  writeFileSync(join(root, 'img', 'a.png'), png);
  const slot = (photo) => ({ kind: 'foto', alt: 'alt', photo: photo && { ...photo, variants: [photo] } });
  assert.deepEqual(slotProblems('ok', slot({ src: '/img/a.png', width: 3, height: 2 }), root), []);
  assert.match(slotProblems('w', slot({ src: '/img/a.png', width: 4, height: 2 }), root)[0], /declarat 4x2, real 3x2/);
  assert.match(slotProblems('h', slot({ src: '/img/a.png', width: 3, height: 9 }), root)[0], /real 3x2/);
  assert.match(slotProblems('m', slot({ src: '/img/lipsa.png', width: 3, height: 2 }), root)[0], /nu există/);
  assert.match(slotProblems('s', slot({ src: '/alt/a.png', width: 3, height: 2 }), root)[0], /nu începe cu \/img\//);
  assert.match(slotProblems('t', slot({ src: '/img/../a.png', width: 3, height: 2 }), root)[0], /nu începe cu \/img\//);
  for (const src of ['/img/a.png?x', '/img/a.png#x', '/img/%2e%2e/x.png']) {
    assert.match(slotProblems('u', slot({ src, width: 3, height: 2 }), root)[0], /nu e o cale simplă/, src);
  }
  assert.deepEqual(slotProblems('n', slot(null), root), []);
});

test('activePhoto: activă doar cu imagine sau componentă și fără marcaje [..] în alt; legenda vine din tip', () => {
  const photo = { src: '/img/x.webp', width: 800, height: 600, variants: [] };
  const slots = {
    foto: { kind: 'foto', alt: 'alt', photo },
    desen: { kind: 'ilustratie', alt: 'alt', illustration: 'Robot' },
    marcaj: { kind: 'foto', alt: 'Scaner [model]', photo },
    golita: { kind: 'foto', alt: 'alt', photo: null },
    faraDesen: { kind: 'ilustratie', alt: 'alt', illustration: null },
  };
  assert.deepEqual(activePhoto('foto', slots), { kind: 'foto', alt: 'alt', caption: 'Foto: SAS 360', photo });
  assert.deepEqual(activePhoto('desen', slots), { kind: 'ilustratie', alt: 'alt', caption: 'Ilustrație: SAS 360', illustration: 'Robot' });
  for (const id of ['marcaj', 'golita', 'faraDesen']) assert.equal(activePhoto(id, slots), null, id);
  assert.equal(PHOTO_SIZES, '(min-width: 48em) 40em, 100vw');
});

test('iso: proiecția axonometrică, linii frânte, cercuri, membre și hiperbola', () => {
  assert.deepEqual(project([0, 0, 0], [10, 20]), [10, 20]);
  assert.deepEqual(project([10, 0, 0], [0, 0]), [8.7, 5]);
  assert.deepEqual(project([0, 10, 0], [0, 0]), [-8.7, 5]);
  assert.deepEqual(project([0, 0, 10], [0, 0]), [0, -10]);
  assert.equal(pointsAttr([[1, 2], [3, 4]]), '1,2 3,4');
  assert.equal(polyPath([[1, 2], [3, 4]]), 'M1 2L3 4');
  assert.equal(polyPath([[1, 2], [3, 4]], true), 'M1 2L3 4Z');
  const ring = circle3([0, 0, 0], 10, 'y', [0, 0], 8);
  assert.equal(ring.length, 8);
  assert.deepEqual(circle3([0, 0, 0], 10, 'x', [0, 0], 4).map(([x]) => Math.abs(x)), [8.7, 0, 8.7, 0]);
  assert.equal(circle3([0, 0, 5], 10, 'z', [0, 0], 4).length, 4);
  assert.deepEqual(limb([0, 0], [10, 0], 4), [[0, 2], [10, 2], [10, -2], [0, -2]]);
  assert.equal(limb([1, 1], [1, 1], 4).length, 4);
  assert.deepEqual(project([10, 0, 0], [0, 0], 2), [17.3, 10]);
  const h = hyperbola({ xc: 50, depth: 20, spread: 10, steepness: 10 }, 0, [0, 100], -60, [0, 0]);
  assert.ok(h.length > 5);
  const [ax, ay] = project([50, 0, -20], [0, 0]);
  assert.ok(h.some(([x, y]) => x === ax && y === ay), 'vârful hiperbolei e la adâncimea cerută');
});

test('parseBlocks acceptă corpul întreg (nicio construcție nesuportată)', () => {
  assert.ok(parseBlocks(content, 'technologies.ro.md').length > 20);
});
