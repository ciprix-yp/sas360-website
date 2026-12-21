import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { t, segments, tSegments, alternateUrl, parseEnEnabled, legalLink, homePath, EN_ENABLED, fillFirmTokens, buildYear, resolveText } from '../src/lib/i18n.ts';
import { NUME_SITE, FIRMA_LOCALITATE } from '../src/lib/firm.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const RO = JSON.parse(read('src/i18n/ro.json'));

function walk(dir, out = []) {
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = join(dir, name);
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out);
    else if (/\.(astro|ts)$/.test(name)) out.push(rel);
  }
  return out;
}
const SOURCES = walk('src').filter((f) => f !== 'src/lib/i18n.ts');

// Chei folosite în cod: t(lang, 'cheie'), tf(lang, 'cheie', {…}), k="cheie" (RichText).
const KEY_PATTERNS = [/\bt\(\s*(?:lang|'ro'|'en')\s*,\s*'([^']+)'\s*\)/g, /\btf\(\s*lang\s*,\s*'([^']+)'/g, /\bk="([^"]+)"/g];
function usedKeys() {
  const used = new Map();
  for (const f of SOURCES) {
    const src = read(f);
    for (const re of KEY_PATTERNS) for (const m of src.matchAll(re)) used.set(m[1], [...(used.get(m[1]) ?? []), f]);
  }
  return used;
}

test('i18n: toate cheile folosite în cod există în ro.json', () => {
  const used = usedKeys();
  assert.ok(used.size > 30, `prea puține chei găsite (${used.size})`);
  for (const [key, files] of used) assert.ok(key in RO, `„${key}” (${files[0]}) lipsește din ro.json`);
});

test('i18n: nicio cheie din ro.json nu e nefolosită', () => {
  const used = usedKeys();
  const unused = Object.keys(RO).filter((k) => !used.has(k));
  assert.deepEqual(unused, [], `chei nefolosite: ${unused.join(', ')}`);
});

// Fraze-sentinelă: textele românești de la care s-a plecat; nu mai au ce căuta în componentele extrase.
const SENTINELS = {
  'src/layouts/BaseLayout.astro': ['Sari la conținut', 'ro_RO'],
  'src/components/NavBar.astro': ['Navigare principală'],
  'src/components/Footer.astro': ['Politica de', 'Sediu:', 'Registrul Comerțului', 'Capital social', 'Toate drepturile', 'Titlul proiectului', 'Cod SMIS', 'Site gândit'],
  'src/components/CaptureForm.astro': [
    'Lasă-ne datele', 'Scrie-ne', 'Formular de contact', 'Prenume și Nume', 'Ion Popescu', 'ion@exemplu.ro', 'Mă interesează',
    'Companie / Firmă', '>(opțional)<', 'Numele firmei', 'Sunt de acord', 'Cum folosim', 'Politica de confidențialitate', 'Mulțumim', 'Am primit datele',
    'Ca să-ți putem răspunde', 'Mesajul a fost trimis', 'Trimite mesajul', 'Activități educaționale',
  ],
  'src/components/CaptureFormScript.astro': [
    "'Trimite", "'Trimitere…'", "'Verificare anti-spam", 'Verificarea anti-spam nu a reușit', 'A apărut o eroare', 'Am primit deja', 'TEST: nimic', 'Te rugăm să', "'Este necesar acordul",
  ],
  'src/components/NotFoundPage.astro': ['Pagina nu există', 'Adresa e greșită', 'Înapoi la pagina'],
  'src/components/LegalDoc.astro': ['Ultima actualizare', 'Înapoi la pagina'],
  'src/pages/404.astro': ['Pagina nu există', 'Adresa e greșită', 'Înapoi la pagina'],
  'src/pages/index.astro': ['{{TITLU_PAGINA}}', '{{TEXT_PAGINA}}'],
};

test('i18n: niciun text românesc hardcodat în componentele extrase', () => {
  for (const [file, phrases] of Object.entries(SENTINELS)) {
    const src = read(file);
    for (const p of phrases) assert.ok(!src.includes(p), `${file} conține încă „${p}”`);
  }
});

// {firm}: denumirea legală a firmei; {mail}: linkul construit în scriptul formularului sau parametrul din componentă.
// {title}, {date}: numele accesibil al butonului „Înscrie-te” din calendarul workshopurilor.
const PARAMS = ['firm', 'mail', 'title', 'date'];

test('i18n: marcajele {link}/{strong} sunt echilibrate în fiecare valoare, iar parametrii sunt cei cunoscuți', () => {
  for (const [key, value] of Object.entries(RO)) {
    assert.equal(typeof value, 'string', `${key} nu e șir`);
    // Marcajele {{NUME}} (câmpuri de completat) nu sunt parametri: se folosesc doar în chei simple, prin t().
    const plain = value.replace(/\{\{[A-Z_]+\}\}/g, '');
    for (const tag of ['link', 'strong']) {
      const open = plain.split(`{${tag}}`).length - 1;
      const close = plain.split(`{/${tag}}`).length - 1;
      assert.equal(open, close, `${key}: {${tag}} dezechilibrat`);
    }
    const params = [...plain.matchAll(/\{(?!\/?(?:link|strong)\})([^}]*)\}/g)].map((m) => m[1]);
    for (const p of params) assert.ok(PARAMS.includes(p), `${key}: parametru necunoscut {${p}}`);
    if (plain === value) assert.doesNotThrow(() => segments(value, { firm: 'x', mail: 'x', title: 'x', date: 'x' }), key);
  }
});

test('i18n: cheile cu marcaje {{CÂMP}} nu au și marcaje {link}/{strong}/parametri (fill() ar arunca)', () => {
  for (const [key, value] of Object.entries(RO)) {
    if (!/\{\{[A-Z_]+\}\}/.test(value)) continue;
    assert.ok(!/\{\/?(?:link|strong)\}/.test(value), `${key}: {{CÂMP}} împreună cu {link}/{strong}`);
    assert.ok(!RENDERED_RICH.has(key), `${key}: cheie randată prin segmente/tf conține {{CÂMP}}`);
    // În t() simplu cheia se întoarce cu marcajele de firmă completate; celelalte marcaje rămân.
    assert.equal(t('ro', key), fillFirmTokens(value));
  }
});

test('i18n: marcajele cu date de firmă vin din sursa unică; cele de conținut și juridice rămân marcaje', () => {
  const year = buildYear(new Date());
  assert.equal(fillFirmTokens('{{NUME_SITE}}'), NUME_SITE);
  assert.equal(NUME_SITE, 'SAS 360');
  assert.equal(fillFirmTokens('{{STRADA}}'), '{{STRADA}}', 'adresa nu mai e un marcaj de site (ADR-0016)');
  assert.equal(fillFirmTokens('{{LOCALITATE}}'), FIRMA_LOCALITATE);
  assert.equal(fillFirmTokens('{{AN_BUILD}}'), year);
  assert.equal(t('ro', 'footer.copyright'), `© ${year} · SAS 360 · Toate drepturile rezervate`);
  for (const keep of ['NUME_AFACERE', 'AN', 'TITLU_SITE', 'DESCRIERE_SITE', 'DESCRIERE_AFACERE', 'TEXT_PAGINA', 'TEXT_JURIDIC', 'TITLU_PAGINA', 'TITLU_SOCIAL', 'DATA_PUBLICARII', 'NECUNOSCUT']) {
    assert.equal(fillFirmTokens(`{{${keep}}}`), `{{${keep}}}`, keep);
  }
});
test('i18n: AN_BUILD e anul în fusul Europe/Bucharest, nu pe ora mașinii', () => {
  // 31.12.2026, 23:30 UTC = 1.01.2027, 01:30 la București (UTC+2 iarna).
  assert.equal(buildYear(new Date('2026-12-31T23:30:00Z')), '2027');
  assert.equal(fillFirmTokens('© {{AN_BUILD}}', new Date('2026-12-31T23:30:00Z')), '© 2027');
  // 31.12.2026, 21:30 UTC = 31.12, 23:30 la București: încă 2026.
  assert.equal(buildYear(new Date('2026-12-31T21:30:00Z')), '2026');
  // vara (UTC+3): 31.12 nu se aplică, dar 30.06 23:59 UTC rămâne în același an
  assert.equal(buildYear(new Date('2026-06-30T23:59:00Z')), '2026');
});

test('i18n: valoare goală pentru un marcaj de firmă = marcajul rămâne (fail-closed, îl prinde garda {{…}})', () => {
  assert.equal(fillFirmTokens('{{NU_EXISTA}} x'), '{{NU_EXISTA}} x');
  const now = new Date();
  assert.equal(fillFirmTokens('a {{X}} b', now, { X: () => '' }), 'a {{X}} b', 'valoare goală');
  assert.equal(fillFirmTokens('a {{X}} b', now, { X: () => '  ' }), 'a {{X}} b', 'doar spații');
  assert.equal(fillFirmTokens('a {{X}} b', now, { X: () => 'v' }), 'a v b', 'valoare nevidă');
});

test('i18n: ramura EN trece și ea prin fillFirmTokens (dicționar EN sintetic)', () => {
  const dicts = {
    ro: { a: 'RO {{NUME_SITE}}', b: '© {{AN_BUILD}}' },
    en: { a: 'EN {{NUME_SITE}} {{TITLU_SITE}}', b: '' },
    enEnabled: true,
  };
  const now = new Date('2026-12-31T23:30:00Z');
  assert.equal(resolveText('en', 'a', dicts, now), 'EN SAS 360 {{TITLU_SITE}}', 'marcajele de firmă se completează, cele de conținut rămân');
  assert.equal(resolveText('ro', 'a', dicts, now), 'RO SAS 360');
  assert.throws(() => resolveText('en', 'b', dicts, now), /en\.json/);
  assert.equal(resolveText('en', 'b', { ...dicts, enEnabled: false }, now), '© 2027', 'EN închis cade pe română, completată');
  assert.throws(() => resolveText('ro', 'lipsa', dicts, now), /lipsește/);
});

// Chei randate prin segmente (RichText / tSegments / tf): acolo {{CÂMP}} ar face fill() să arunce.
const RENDERED_RICH = new Set(
  SOURCES.flatMap((f) => [...read(f).matchAll(/\bk="([^"]+)"|\btSegments\(\s*\w+\s*,\s*'([^']+)'|\btf\(\s*\w+\s*,\s*'([^']+)'/g)].map((m) => m[1] ?? m[2] ?? m[3])),
);

test('i18n: engleza e planned: EN_ENABLED fals, iar t("en", …) cade pe română pentru orice cheie', () => {
  assert.equal(EN_ENABLED, false, 'nicio rută EN nu e live (ADR-0010)');
  for (const key of Object.keys(RO)) assert.equal(t('en', key), fillFirmTokens(RO[key]), key);
});

test('i18n: regulile de text românesc (ghilimele „ ”, diacritice cu virgulă, fără „...”, NBSP între număr și monedă)', () => {
  for (const [key, value] of Object.entries(RO)) {
    assert.ok(!/["]/.test(value), `${key}: ghilimele drepte în RO`);
    assert.equal((value.match(/„/g) ?? []).length, (value.match(/”/g) ?? []).length, `${key}: ghilimele „ ” nepereche`);
    assert.ok(!/[şţŞŢ]/.test(value), `${key}: diacritice cu sedilă`);
    assert.ok(!value.includes('...'), `${key}: „...” în loc de „…”`);
    assert.ok(!/\d €/.test(value), `${key}: spațiu obișnuit între număr și €`);
  }
});

test('i18n: t() și helperii de marcaje', () => {
  assert.equal(t('ro', 'form.submit'), 'Trimite mesajul');
  assert.throws(() => t('ro', 'nu.exista'), /lipsește din ro\.json/);
  assert.deepEqual(segments('a {link}b{/link} c {strong}d{/strong} {n}\ne', { n: 3 }), [
    { type: 'text', text: 'a ' },
    { type: 'link', text: 'b' },
    { type: 'text', text: ' c ' },
    { type: 'strong', text: 'd' },
    { type: 'text', text: ' 3' },
    { type: 'br', text: '' },
    { type: 'text', text: 'e' },
  ]);
  assert.deepEqual(tSegments('ro', 'form.messageHelpEducation').map((s) => s.type), ['text', 'strong']);
  assert.throws(() => segments('x {n}'), /parametrul/);
  assert.throws(() => segments('x {link}y'), /dezechilibrat/);
  // {{CÂMP}} într-o cheie randată prin segmente aruncă: de aceea câmpurile stau doar în chei simple.
  assert.throws(() => segments('x {{CAMP}}'), /parametrul/);
});

test('i18n: fără EN live, alternateUrl e null pentru orice cale (comutator și hreflang absente)', () => {
  for (const [lang, path] of [['ro', '/'], ['en', '/en/'], ['ro', '/legal/confidentialitate/'], ['ro', '/legal/cookies'], ['en', '/en/legal/privacy/'], ['ro', '/404'], ['ro', '/en/']]) {
    assert.equal(alternateUrl(lang, path), null, `${lang} ${path}`);
  }
});

test('i18n: PUBLIC_EN_ENABLED — implicit deschis; 0/false/off/no (fără majuscule, cu spații) îl închid', () => {
  for (const v of [undefined, '', '1', 'true', 'on', 'yes', 'altceva', ' 1 ']) assert.equal(parseEnEnabled(v), true, `„${v}”`);
  for (const v of ['0', 'false', 'FALSE', 'off', 'Off', 'no', 'NO', ' 0 ', '\tfalse\n']) assert.equal(parseEnEnabled(v), false, `„${v}”`);
});

test('i18n: legalLink — RO duce la paginile românești; EN (planned) cade pe cele românești, marcate', () => {
  assert.deepEqual(legalLink('ro', 'privacy'), { href: '/legal/confidentialitate/', romanian: false });
  assert.deepEqual(legalLink('ro', 'cookies'), { href: '/legal/cookies/', romanian: false });
  assert.deepEqual(legalLink('en', 'privacy'), { href: '/legal/confidentialitate/', romanian: true });
  assert.deepEqual(legalLink('en', 'cookies'), { href: '/legal/cookies/', romanian: true });
  assert.equal(homePath('en'), '/en/');
  assert.equal(homePath('ro'), '/');
});
