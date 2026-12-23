// Teste de build pe dist/ pentru stiluri și fonturi (docs/design/implementare-B.md §4.6, §1.3). NU are sufixul
// .test.mjs: e importat din capture-form.test.mjs, ca build-urile `astro build` să ruleze în serie.
//
// CSP-ul din public/_headers are `style-src 'self'`: un element <style> în pagină e blocat în producție, fără nicio
// eroare de build. Cu `build.inlineStylesheets: 'never'` toate stilurile ies în fișiere; testul pică dacă vreo pagină
// HTML conține un element <style>. Atributele `style=` NU se testează: `style-src-attr 'unsafe-inline'` le permite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, openBuild, PAGES, textFiles, read } from './legal-build.mjs';
import { decodeEntities, htmlText, stripElements, stripHtmlComments } from './html-helpers.mjs';
import { CTA_IDS, CTA_LOCS } from '../src/lib/cta-track.js';
import { buildingSvg } from '../src/lib/macheta-building.js';
import { inlineFromWidth } from '../src/lib/nav-layout.js';
import { declsForSelectors, mediaBodies, reducedMotionDecls } from './motion-guard-helpers.mjs';
import { menuItems } from '../src/i18n/menu.ts';
import { ROUTES } from '../src/i18n/routes.ts';
import { INTERESTS, SERVICES } from '../src/lib/lead-contract.js';

/** Există un element <style> (început de tag, nu text) într-un HTML, fără comentarii? */
export function hasStyleElement(html) {
  const text = stripHtmlComments(html).toLowerCase();
  for (let i = text.indexOf('<style'); i !== -1; i = text.indexOf('<style', i + 1)) {
    const next = text[i + 6];
    if (next === undefined || next === '>' || next === '/' || /\s/.test(next)) return true;
  }
  return false;
}

/**
 * Elementele <script> fără `src` care NU sunt permise: orice script executabil inline e blocat de CSP (`script-src 'self'`).
 * Permise: `type="application/ld+json"` (date, nu cod) și `type="application/json"` cu id-ul `form-texts` (textele formularului).
 * @param {string} html
 * @returns {string[]} etichetele de deschidere nepermise
 */
export function disallowedInlineScripts(html) {
  const text = stripHtmlComments(html);
  const out = [];
  for (const m of text.matchAll(/<script\b([^>]*)>/gi)) {
    const attrs = m[1];
    // `(?:^|\s)`, nu `\b`: `data-src=` și `data-type=` nu sunt `src=` și `type=`.
    if (/(?:^|\s)src\s*=/i.test(attrs)) continue;
    const type = /(?:^|\s)type\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1]?.toLowerCase();
    const id = /(?:^|\s)id\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1];
    if (type === 'application/ld+json') continue;
    if (type === 'application/json' && id === 'form-texts') continue;
    out.push(m[0]);
  }
  return out;
}

test('dist: niciun <script> fără src în pagini, în afara JSON-LD și a #form-texts (CSP script-src \'self\')', () => {
  const dir = openBuild();
  const pages = textFiles(dir).filter((p) => p.endsWith('.html'));
  assert.ok(pages.length >= 4, `doar ${pages.length} pagini în dist`);
  const bad = pages.flatMap((p) => disallowedInlineScripts(readFileSync(p, 'utf8')).map((tag) => `${p}: ${tag}`));
  assert.deepEqual(bad, [], `script inline nepermis:\n${bad.join('\n')}`);
});

/** Elementele cu `data-cta-id` dintr-un HTML, cu atributele lor (ordinea atributelor nu contează). */
export function ctaElements(html) {
  return [...stripHtmlComments(html).matchAll(/<[a-z][^<>]*\sdata-cta-id\b[^<>]*>/gi)].map((m) => ({
    id: m[0].match(/\sdata-cta-id="([^"]*)"/)?.[1] ?? null,
    loc: m[0].match(/\sdata-cta-loc="([^"]*)"/)?.[1] ?? null,
  }));
}

test('dist: fiecare element cu data-cta-id are un data-cta-loc valid, iar numărul lor e cel din Acasă (ADR-0013)', () => {
  const dir = openBuild();
  const home = ctaElements(readFileSync(join(dir, 'index.html'), 'utf8'));
  assert.deepEqual(home, [
    { id: 'solicita_oferta', loc: 'hero' },
    { id: 'participa_educatie', loc: 'impact' },
  ]);
  for (const page of textFiles(dir).filter((p) => p.endsWith('.html'))) {
    const html = readFileSync(page, 'utf8');
    const found = ctaElements(html);
    assert.equal(found.length, (html.match(/data-cta-id/g) ?? []).length, `${page}: data-cta-id în afara unui element`);
    for (const { id, loc } of found) assert.ok(CTA_IDS.includes(id) && CTA_LOCS.includes(loc), `${page}: ${id}/${loc}`);
  }
});

test('dist: titlul și descrierea din <head> ale paginii Acasă sunt cele din src/content/pages/home.ro.md (nu rezerva din ro.json)', () => {
  const md = readFileSync(new URL('../src/content/pages/home.ro.md', import.meta.url), 'utf8');
  const field = (name) => md.split('\n').find((l) => l.startsWith(`${name}: `))?.slice(name.length + 2).trim().replace(/^"|"$/g, '');
  const html = readFileSync(join(openBuild(), 'index.html'), 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));
  assert.ok(field('title') && field('description'), 'home.ro.md are title și description');
  assert.equal(decodeEntities(head.match(/<title>([^<]*)<\/title>/)?.[1] ?? ''), field('title'));
  assert.equal(decodeEntities(head.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? ''), field('description'));
  assert.equal(decodeEntities(head.match(/property="og:title" content="([^"]*)"/)?.[1] ?? ''), field('title'));
});

const SERVICE_PAGES = [
  ['servicii/index.html', 'pages/services.ro.md', ['hero', 'final']],
  ['servicii/arhitectura/index.html', 'services/arhitectura.ro.md', ['hero', 'final']],
  ['servicii/topografie/index.html', 'services/topografie.ro.md', ['hero', 'final']],
];

test('dist: paginile de servicii au un singur h1, meta din fișierele de conținut, CTA cu serviciu și niciun link spre rute planned', () => {
  const dir = openBuild();
  const planned = Object.values(ROUTES).filter((r) => r.ro.status === 'planned').map((r) => r.ro.path);
  for (const [page, source, locs] of SERVICE_PAGES) {
    const html = readFileSync(join(dir, page), 'utf8');
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${page}: un singur h1`);
    const md = readFileSync(new URL(`../src/content/${source}`, import.meta.url), 'utf8');
    const field = (name) => md.split('\n').find((l) => l.startsWith(`${name}: `))?.slice(name.length + 2).trim().replace(/^"|"$/g, '');
    const head = html.slice(0, html.indexOf('</head>'));
    assert.equal(decodeEntities(head.match(/<title>([^<]*)<\/title>/)?.[1] ?? ''), field('title'), `${page}: title`);
    assert.equal(decodeEntities(head.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? ''), field('description'), `${page}: description`);
    const ctas = ctaElements(html);
    assert.ok(ctas.length >= 1 && ctas.every((c) => c.id === 'solicita_oferta' && locs.includes(c.loc)), `${page}: cta`);
    const hrefs = [...html.matchAll(/<a\s[^>]*href="([^"]*)"/g)].map((m) => decodeEntities(m[1]));
    assert.ok(hrefs.some((h) => h.includes('serviciu=')), `${page}: href-ul CTA conține serviciu`);
    for (const href of hrefs) {
      const path = href.split(/[?#]/)[0];
      assert.ok(!planned.includes(path), `${page}: link spre ruta planned ${href}`);
    }
  }
  // QA T14a ciclul 2: `cta_loc` exact (hero la începutul paginii, final la capăt), nu doar „una dintre valorile permise”.
  for (const slug of ['arhitectura', 'topografie']) {
    const locs = ctaElements(readFileSync(join(dir, `servicii/${slug}/index.html`), 'utf8')).map((c) => c.loc);
    assert.deepEqual(locs, ['hero', 'final'], `${slug}: cta_loc în ordinea din pagină`);
    // QA T14 ciclul 3: ordinea secțiunilor e Ce primești → cost → Cum lucrăm, iar butonul final vine înaintea trimiterii
    // spre celălalt serviciu (ca în ciornă); mutațiile care schimbau poziția supraviețuiau.
    const page = readFileSync(join(dir, `servicii/${slug}/index.html`), 'utf8');
    const h2s = [...page.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => decodeEntities(m[1]));
    // Lotul 1 (predarea copywriterului): „Ce primești” stă imediat înaintea secțiunii de cost, care precede „Cum lucrăm”.
    const cost = slug === 'arhitectura' ? 'De ce depinde costul unui releveu?' : 'De ce depinde costul unei ridicări topografice?';
    assert.equal(h2s.indexOf('Ce primești') + 1, h2s.indexOf(cost), `${slug}: Ce primești înaintea secțiunii de cost`);
    assert.equal(h2s.indexOf(cost) + 1, h2s.indexOf('Cum lucrăm'), `${slug}: costul înaintea lui Cum lucrăm`);
    assert.ok(h2s.indexOf('Ce primești') > 0, `${slug}: Ce primești există`);
    const other = slug === 'arhitectura' ? 'topografie' : 'arhitectura';
    // ultima apariție: trimiterea de la sfârșit (pe Arhitectură, corpul are și un link spre Topografie, în secțiunea Releveu)
    const cross = page.lastIndexOf(`href="/servicii/${other}/"`);
    assert.ok(cross > page.indexOf('data-cta-loc="final"') && page.indexOf('data-cta-loc="final"') > 0, `${slug}: butonul final înaintea trimiterii spre ${other}`);
  }
  assert.deepEqual(ctaElements(readFileSync(join(dir, 'servicii/index.html'), 'utf8')).map((c) => c.loc), ['hero', 'final'], 'hub: CTA în hero (primul ecran pe mobil) și CTA final; cardurile păstrează numai „Vezi serviciile de …”');
  // Ordinea din ciornă: butonul final „Discută cu noi” vine înaintea trimiterii „Ai nevoie și de…”.
  for (const [slug, crossText] of [['arhitectura', 'Ai nevoie și de măsurători'], ['topografie', 'Ai nevoie de un releveu']]) {
    const page = readFileSync(join(dir, `servicii/${slug}/index.html`), 'utf8');
    const button = page.lastIndexOf('data-cta-loc="final"');
    const cross = page.indexOf(crossText);
    assert.ok(button > 0 && cross > button, `${slug}: butonul final înaintea trimiterii spre celălalt serviciu`);
  }
  assert.match(readFileSync(join(dir, '404.html'), 'utf8'), /<meta name="robots" content="noindex"/, '404: noindex');
  const hub = readFileSync(join(dir, 'servicii/index.html'), 'utf8');
  for (const slug of ['arhitectura', 'topografie']) {
    assert.ok(hub.includes(`href="/servicii/${slug}/"`), `hub: link spre ${slug}`);
    assert.ok(hub.includes(`id="${slug}"`), `hub: ancora #${slug}`);
  }
  assert.ok(hub.indexOf('id="arhitectura"') < hub.indexOf('id="topografie"'), 'hub: ordinea după `ordine`');
  const home = readFileSync(join(dir, 'index.html'), 'utf8');
  assert.ok(home.includes('href="/servicii/arhitectura/"') && home.includes('href="/servicii/topografie/"'), 'Acasă: linkurile spre servicii');
  assert.ok(home.includes('href="/servicii/"'), 'Acasă/meniu: link spre hub');
  assert.ok(readFileSync(join(dir, 'servicii/index.html'), 'utf8').includes('>Servicii</a>'), 'meniul conține Servicii');
});

// QA T14a: serviciul din href-ul CTA trebuie să fie cel al paginii (o mutație care punea `nu-stiu` pe paginile de
// serviciu, sau arhitectura în locul lui nu-stiu pe hub, supraviețuia: testul de mai sus cere doar `serviciu=`).
test('dist: fiecare CTA „Discută cu noi” are serviciul potrivit paginii (maparea CTA → destinație)', () => {
  const dir = openBuild();
  const anchors = (page) => [...readFileSync(join(dir, page), 'utf8').matchAll(/<a\s([^>]*data-cta-id[^>]*)>([^<]*)<\/a>/g)]
    .map((m) => ({ href: decodeEntities(/href="([^"]*)"/.exec(m[1])?.[1] ?? ''), text: m[2].trim() }));
  const href = (service) => `/contact/?interes=oferta&serviciu=${service}`;
  for (const [page, service] of [['servicii/arhitectura/index.html', 'arhitectura'], ['servicii/topografie/index.html', 'topografie']]) {
    const found = anchors(page);
    assert.ok(found.length >= 2, `${page}: CTA în hero și la final`);
    for (const a of found) assert.equal(a.href, href(service), `${page}: ${a.text}`);
  }
  for (const a of anchors('servicii/arhitectura/index.html').concat(anchors('servicii/topografie/index.html'))) assert.equal(a.text, 'Discută cu noi');
  // Hub: unul în hero (D1) și unul la final, cu aceeași destinație.
  assert.deepEqual(anchors('servicii/index.html').map((a) => [a.text, a.href]), [['Discută cu noi', href('nu-stiu')], ['Discută cu noi', href('nu-stiu')]]);
  // Acasă: „Discută cu noi” → oferta cu serviciul `nu-stiu` (lotul copywriterului T23); linkul educațional → interes=educatie.
  assert.deepEqual(anchors('index.html').map((a) => [a.text, a.href]), [
    ['Discută cu noi', href('nu-stiu')],
    ['Discută cu noi despre activitățile educaționale', '/contact/?interes=educatie'],
  ]);
});

// QA T14a: poarta de aprobare pe șabloane. În producție, o grupare `de-validat` nu are voie să apară nicăieri (nici
// pagină, nici ancoră/linkuri în hub, nici link pe Acasă, nici în sitemap) cât timp cealaltă e aprobată. Mutațiile care
// făceau șabloanele să ocolească `getContent` supraviețuiau: build-urile de test aprobau ambele servicii sau niciunul.
// Decizia clientului (16.12): fără buton „Pauză animații”. Macheta rămâne pe Acasă; „Reia demonstrația” a ieșit (ADR-0021: bucla).
test('dist: nicio pagină nu are butonul „Pauză animații” (motion-toggle); Acasă păstrează macheta, fără buton de reluare', () => {
  const dir = openBuild();
  for (const page of ['index.html', 'servicii/index.html', 'servicii/arhitectura/index.html', 'servicii/topografie/index.html', 'legal/confidentialitate/index.html', 'legal/cookies/index.html', '404.html']) {
    const html = readFileSync(join(dir, page), 'utf8');
    assert.ok(!html.includes('motion-toggle'), `${page}: motion-toggle`);
    assert.ok(!htmlText(html).includes('Pauză animații'), `${page}: text „Pauză animații”`);
  }
  const home = readFileSync(join(dir, 'index.html'), 'utf8');
  assert.ok(home.includes('data-scene="macheta"'), 'macheta');
  assert.ok(!home.includes('data-replay'), 'niciun data-replay');
  assert.ok(!htmlText(home).includes('Reia demonstrația'), 'fără butonul „Reia demonstrația”');
});

// ADR-0021: scena curată. Singurul text din scenă e descrierea din figcaption, ascunsă vizual (sr-only); fără etichete, notă,
// legendă sau buton vizibile; un singur H1 pe Acasă (pe mobil macheta vine întâi doar vizual, H1 rămâne primul titlu în DOM).
test('dist Acasă: scena nu are text vizibil, figcaption-ul e sr-only, un singur H1, fără etichete/legendă/buton', () => {
  const home = readFileSync(join(openBuild(), 'index.html'), 'utf8');
  const figure = /<figure\b[^>]*data-scene="macheta"[^>]*>[\s\S]*?<\/figure>/.exec(home)?.[0];
  assert.ok(figure, 'figure[data-scene=macheta]');
  const caption = /<figcaption\b([^>]*)>([\s\S]*?)<\/figcaption>/.exec(figure);
  assert.ok(caption, 'figcaption');
  assert.match(caption[1], /\bclass="[^"]*\bsr-only\b/, 'figcaption sr-only');
  assert.ok(caption[2].trim().length > 20, 'descrierea pentru cititoarele de ecran');
  const visible = htmlText(figure.replace(caption[0], '').replace(/<svg\b[\s\S]*?<\/svg>/g, '').replace(/<img\b[^>]*>/g, '')).trim();
  assert.equal(visible, '', `text vizibil în scenă: „${visible}”`);
  for (const gone of ['tag-volum', 'tag-teren', 'class="tags"', 'legend', 'figure-foot', 'figure-note', 'replay', '<button']) {
    assert.ok(!figure.includes(gone), `în scenă a rămas: ${gone}`);
  }
  assert.equal([...home.matchAll(/<h1\b/g)].length, 1, 'un singur H1');
  assert.ok(home.indexOf('<h1') < home.indexOf('data-scene="macheta"'), 'în DOM, H1 vine înaintea scenei (ordinea de citire)');
});

// Runda 1, punctul 4: o secțiune de hub lipsă sau redenumită (fără `{#grupa}`) pentru un serviciu publicabil oprește build-ul.
test('dist producție: hub fără secțiunea cu id = grupa pentru un serviciu publicabil pică cu mesaj clar', { timeout: 300_000 }, () => {
  const hubFile = (copy) => join(copy, 'src', 'content', 'pages', 'services.ro.md');
  const r = build({
    production: true,
    filled: true,
    mutate: (copy) => writeFileSync(hubFile(copy), readFileSync(hubFile(copy), 'utf8').replace('## Topografie: date pentru teren și intervenții {#topografie}', '## Topografie și cadastru')),
  });
  try {
    assert.notEqual(r.status, 0);
    assert.match(r.output, /serviciul „topografie” e publicabil, dar hub-ul nu are secțiunea/);
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

// `{#cum-lucram}` e obligatoriu; fără el build-ul pică.
test('dist producție: pagina de serviciu fără secțiunea „Cum lucrăm {#cum-lucram}” pică cu mesaj clar', { timeout: 300_000 }, () => {
  const file = (copy) => join(copy, 'src', 'content', 'services', 'arhitectura.ro.md');
  const r = build({
    production: true,
    filled: true,
    mutate: (copy) => writeFileSync(file(copy), readFileSync(file(copy), 'utf8').replace('## Cum lucrăm {#cum-lucram}', '## Cum lucrăm noi')),
  });
  try {
    assert.notEqual(r.status, 0);
    assert.match(r.output, /lipsește secțiunea „## Cum lucrăm \{#cum-lucram\}”/);
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

// Garda de ordine: secțiunea de cost trebuie să stea înaintea lui „Cum lucrăm”; mutată după el, build-ul pică cu mesaj clar.
test('dist producție: secțiunea de cost după „Cum lucrăm” pică cu mesaj clar', { timeout: 300_000 }, () => {
  const file = (copy) => join(copy, 'src', 'content', 'services', 'arhitectura.ro.md');
  // fără regex: secțiunile `## …` se despart după liniile care încep cu „## ”; cea de cost trece la sfârșit
  const costLa = (md) => {
    const [head, ...sections] = md.split('\n## ');
    const cost = sections.filter((s) => s.startsWith('De ce depinde costul'));
    assert.equal(cost.length, 1, 'o singură secțiune de cost');
    return [head, ...sections.filter((s) => !s.startsWith('De ce depinde costul')), ...cost].join('\n## ');
  };
  const r = build({
    production: true,
    filled: true,
    mutate: (copy) => writeFileSync(file(copy), costLa(readFileSync(file(copy), 'utf8'))),
  });
  try {
    assert.notEqual(r.status, 0);
    assert.match(r.output, /„\{#de-ce-depinde-costul\}” trebuie să stea înaintea lui „\{#cum-lucram\}”/);
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

// QA T21 ciclul 2: linkul din corpul Arhitecturii spre Topografie (paragraful despre cadastru și intabulare).
const PARAGRAF_CADASTRU = 'Dacă renovezi un apartament, realizăm releveul necesar proiectării. Documentația pentru cadastru și intabulare este o lucrare diferită: pentru ea colaborăm cu un specialist autorizat ANCPI, ca parte din serviciile de topografie.';
/** Paragraful cu cadastru din pagina Arhitectură: { html, text }, ca să se verifice și textul, și etichetele. */
function paragrafCadastru(html) {
  const start = html.indexOf('Dacă renovezi un apartament');
  assert.ok(start >= 0, 'paragraful despre cadastru există');
  const end = html.indexOf('</p>', start);
  const inner = html.slice(start, end);
  return { html: inner, text: htmlText(inner, '') };
}

test('dist: linkul din corp spre Topografie e <a href> real când Topografie e publicabilă; Topografie păstrează trimiterea spre Arhitectură', () => {
  const dir = openBuild();
  const arh = paragrafCadastru(readFileSync(join(dir, 'servicii/arhitectura/index.html'), 'utf8'));
  assert.equal(arh.text, PARAGRAF_CADASTRU);
  assert.ok(arh.html.endsWith('<a href="/servicii/topografie/">serviciile de topografie</a>.'), `linkul la capătul paragrafului: ${arh.html}`);
  const topo = readFileSync(join(dir, 'servicii/topografie/index.html'), 'utf8');
  assert.equal(topo.split('href="/servicii/arhitectura/"').length - 1, 1, 'Topografie: o singură trimitere spre Arhitectură (cea de la sfârșit)');
});

test('dist producție: cu Topografie ciornă, linkul din corpul Arhitecturii devine text, paragraful rămâne întreg', { timeout: 300_000 }, () => {
  const r = build({ production: true, filled: true, keepDraft: ['services/topografie.ro.md'] });
  try {
    const arh = paragrafCadastru(readFileSync(join(r.dir, 'servicii/arhitectura/index.html'), 'utf8'));
    assert.equal(arh.text, PARAGRAF_CADASTRU, 'textul paragrafului rămâne întreg');
    assert.ok(!arh.html.includes('<a'), `fără <a> în paragraf: ${arh.html}`);
    assert.ok(!existsSync(join(r.dir, 'servicii/topografie/index.html')), 'ciorna nu se generează');
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

// QA T21: calea de rezervă din `[slug].astro`. Ambele pagini au acum secțiunea `{#de-ce-depinde-costul}`, deci ramura
// fără cost nu mai rulează în build-ul obișnuit. Pe o copie fără secțiunea de cost, „Ce primești” trebuie să stea
// imediat înaintea lui „Cum lucrăm”, o singură dată (o mutație care ar scoate fallback-ul supraviețuia altfel).
test('dist producție: fără secțiunea de cost, „Ce primești” rămâne imediat înaintea lui „Cum lucrăm”', { timeout: 300_000 }, () => {
  for (const slug of ['arhitectura', 'topografie']) {
    const file = (copy) => join(copy, 'src', 'content', 'services', `${slug}.ro.md`);
    // fără regex: secțiunile `## …` se despart după liniile care încep cu „## ”, apoi cea de cost se scoate
    const withoutCost = (md) => {
      const [head, ...sections] = md.split('\n## ');
      const kept = sections.filter((s) => !s.startsWith('De ce depinde costul'));
      assert.equal(kept.length, sections.length - 1, `${slug}: o singură secțiune de cost scoasă din copie`);
      return [head, ...kept].join('\n## ');
    };
    const r = build({
      production: true,
      filled: true,
      mutate: (copy) => writeFileSync(file(copy), withoutCost(readFileSync(file(copy), 'utf8'))),
    });
    try {
      // Build-ul de producție se oprește oricum la marcajele din paginile legale (hook-ul site-target, după generarea
      // paginilor): contează că pagina de serviciu s-a generat și că nicio eroare nu vine din ea.
      assert.doesNotMatch(r.output, /lipsește secțiunea|Cannot read|is not defined/, `${slug}: eroare din pagina de serviciu`);
      assert.ok(existsSync(join(r.dir, `servicii/${slug}/index.html`)), `${slug}: pagina se generează fără secțiunea de cost`);
      const page = readFileSync(join(r.dir, `servicii/${slug}/index.html`), 'utf8');
      const h2s = [...page.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => decodeEntities(m[1]));
      assert.equal(h2s.filter((t) => t === 'Ce primești').length, 1, `${slug}: „Ce primești” apare o singură dată`);
      assert.ok(!h2s.some((t) => t.startsWith('De ce depinde costul')), `${slug}: secțiunea de cost lipsește din copie`);
      assert.equal(h2s.indexOf('Ce primești') + 1, h2s.indexOf('Cum lucrăm'), `${slug}: Ce primești imediat înaintea lui Cum lucrăm`);
    } finally {
      rmSync(r.dir, { recursive: true, force: true });
    }
  }
});

// QA T21: testul de conținut verifică doar titlurile și primul paragraf; un cuvânt schimbat în corpul secțiunilor noi
// (costul pe ambele pagini, „Când ai nevoie…” pe Topografie) supraviețuia. Textul de mai jos e cel aprobat
// (predarea copywriterului, lotul 1, cu modificările aprobate pe 15.12), iar în `dist/` se citește textul vizibil al fiecărei secțiuni, rând cu rând.
const SECTIUNI_NOI = [
  // QA T21 ciclul 2: „Ce primești” (din `livrabile`) și „Date pentru proiectare” (BIM) nu erau verificate în corp
  {
    page: 'servicii/arhitectura/index.html',
    id: 'ce-primesti',
    lines: [
      'Ce primești',
      'În funcție de rezultatele stabilite pentru proiect:',
      'Nor de puncte al clădirii sau al spațiului scanat.',
      'Releveu: planuri, secțiuni și fațade realizate pe baza scanării.',
      'Date pentru proiectare, inclusiv model BIM dacă a fost contractat.',
      'Proiect de arhitectură, realizat în colaborare cu un arhitect cu drept de semnătură, dacă serviciul a fost contractat.',
      'Notă tehnică despre metoda, condițiile și limitele măsurătorilor.',
    ],
  },
  {
    page: 'servicii/arhitectura/index.html',
    id: 'date-pentru-proiectare',
    lines: [
      'Date pentru proiectare',
      'Pregătim informațiile obținute prin scanare în forma stabilită împreună cu proiectantul, astfel încât acesta să lucreze pe geometria măsurată, nu pe estimări.',
      'Dacă proiectul necesită modelare BIM (modelarea informațională a construcției), aceasta poate fi inclusă în lucrare, dacă o stabilim împreună și o prevedem în contract.',
    ],
  },
  {
    page: 'servicii/topografie/index.html',
    id: 'ce-primesti',
    lines: [
      'Ce primești',
      'În funcție de rezultatele stabilite pentru proiect:',
      'Ridicare topografică: coordonate și cote ale punctelor măsurate și, dacă e stabilit, planul topografic.',
      'Profile georadar și interpretarea acestora, cu limitele investigației.',
      'Nor de puncte al terenului sau al construcției scanate.',
      'Lucrări de cadastru, în colaborare cu un specialist autorizat ANCPI, dacă au fost contractate.',
      'Notă tehnică despre metoda, condițiile și limitele măsurătorilor.',
    ],
  },
  {
    page: 'servicii/arhitectura/index.html',
    id: 'de-ce-depinde-costul',
    lines: [
      'De ce depinde costul unui releveu?',
      'Prețul unui releveu depinde de suprafața clădirii, numărul de niveluri, accesul în spații și nivelul de detaliu necesar. Contează și ce ai nevoie să primești la final: planuri, secțiuni, fațade sau alte date pentru proiectare.',
      'Spune-ne ce vrei să realizezi și, dacă le cunoști, suprafața aproximativă și documentele de care ai nevoie. Clarificăm împreună ce trebuie măsurat și ce rezultate îți sunt utile, apoi îți putem pregăti o propunere comercială adaptată proiectului.',
    ],
  },
  {
    page: 'servicii/topografie/index.html',
    id: 'de-ce-depinde-costul',
    lines: [
      'De ce depinde costul unei ridicări topografice?',
      'Prețul unei ridicări topografice depinde de suprafața terenului, de vegetație și de accesul în zonă, de distanța de deplasare și de scopul lucrării. Contează ce trebuie măsurat și ce rezultate sunt necesare pentru proiectare sau pentru intervenția pe teren.',
      'Pentru a stabili costul, ne ajută localitatea, suprafața aproximativă și o descriere a proiectului. Discutăm ce informații îți sunt necesare, clarificăm metoda de lucru și documentația, apoi pregătim propunerea comercială în funcție de cerințele stabilite.',
    ],
  },
  {
    page: 'servicii/topografie/index.html',
    id: 'cand-ai-nevoie-de-o-ridicare-topografica',
    lines: [
      'Când ai nevoie de o ridicare topografică?',
      'Ai nevoie de o ridicare topografică atunci când proiectul sau lucrarea depinde de date măsurate despre teren. Cele mai frecvente situații:',
      'Pentru proiectare: când proiectantul are nevoie de date despre configurația terenului și elementele existente.',
      'Pentru autorizația de construire: când este necesară o documentație topografică pentru proiectul tău. Îți spunem ce trebuie pregătit în situația ta, inclusiv dacă documentația trebuie recepționată de OCPI.',
      'Pentru lucrări pe teren: când ai nevoie de poziții, cote sau informații măsurate pentru a pregăti o intervenție.',
    ],
  },
];

test('dist: textul secțiunilor noi din lotul 1 (cost, „Când ai nevoie…”) e exact cel din predarea copywriterului', () => {
  const dir = openBuild();
  for (const { page, id, lines } of SECTIUNI_NOI) {
    const html = readFileSync(join(dir, page), 'utf8');
    const start = html.indexOf(`<section id="${id}"`);
    assert.ok(start >= 0, `${page}: secțiunea ${id} există`);
    const section = html.slice(start, html.indexOf('</section>', start));
    // <strong> nu rupe rândul: se scoate înainte, ca textul fiecărui <p> / <li> să rămână într-o singură linie
    const flat = section.split('<strong>').join('').split('</strong>').join('');
    const got = htmlText(flat, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
    assert.deepEqual(got, lines, `${page}: ${id}`);
  }
});

// Corectura juridică T22: SAS 360 nu e persoană juridică autorizată ANCPI; semnătura ridicărilor și recepția OCPI se
// formulează exact, iar vechea frază fără precizarea OCPI nu mai există.
test('dist: Topografie, paragraful despre semnătura ridicărilor și recepția OCPI e exact textul aprobat', () => {
  const html = readFileSync(join(openBuild(), 'servicii/topografie/index.html'), 'utf8');
  const lines = htmlText(html, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
  const nou = 'Ridicările topografice pe care le realizăm sunt semnate de un specialist din echipa SAS 360, care deține certificatele necesare. Când lucrarea trebuie recepționată de oficiul de cadastru (OCPI), o întocmește și o semnează un specialist autorizat ANCPI.';
  const vechi = 'Ridicările topografice sunt semnate de un specialist din echipa SAS 360, care deține certificatele necesare.';
  assert.equal(lines.filter((l) => l === nou).length, 1, 'paragraful nou apare o singură dată');
  assert.equal(lines.filter((l) => l.includes(vechi)).length, 0, 'fraza veche a dispărut');
});

// Runda 3 (securitate, MINOR A): niciun HTML generat nu are două elemente cu același id.
test('dist: fiecare HTML generat are id-uri unice', () => {
  const dir = openBuild();
  const pages = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.html')) pages.push(full);
    }
  };
  walk(dir);
  assert.ok(pages.length >= 7, 'pagini găsite');
  for (const page of pages) {
    const ids = [...stripHtmlComments(readFileSync(page, 'utf8')).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    const duplicated = ids.filter((id, i) => ids.indexOf(id) !== i);
    assert.deepEqual(duplicated, [], `${page.slice(dir.length)}: id-uri duplicate`);
  }
});

test('dist producție: serviciul rămas de-validat nu apare nicăieri, cel aprobat apare', { timeout: 300_000 }, () => {
  const r = build({ production: true, filled: true, keepDraft: ['services/topografie.ro.md'] });
  try {
    // Pică la integrarea site-target (marcajele rămase), nu la poartă: nicio plângere despre conținut.
    assert.doesNotMatch(r.output, /de-validat|nu există nicio intrare aprobată|colecția „services”/);
    assert.ok(existsSync(join(r.dir, 'servicii/arhitectura/index.html')), 'pagina aprobată se generează');
    assert.ok(!existsSync(join(r.dir, 'servicii/topografie/index.html')), 'ciorna nu se generează');
    const hub = readFileSync(join(r.dir, 'servicii/index.html'), 'utf8');
    assert.ok(hub.includes('id="arhitectura"') && hub.includes('href="/servicii/arhitectura/"'), 'hub: grupa aprobată');
    assert.ok(!/id="topografie"|\/servicii\/topografie\/|serviciu=topografie/.test(hub), 'hub: nicio urmă din grupa nepublicabilă');
    const home = readFileSync(join(r.dir, 'index.html'), 'utf8');
    assert.ok(home.includes('href="/servicii/arhitectura/"'), 'Acasă: linkul spre serviciul aprobat');
    assert.ok(!home.includes('/servicii/topografie/'), 'Acasă: niciun link spre ciornă');
    assert.ok(!readFileSync(join(r.dir, 'sitemap-0.xml'), 'utf8').includes('/servicii/topografie/'), 'sitemap: fără ciornă');
    // Trimiterea dintre servicii vine din șablon: spre o ciornă negenerată nu apare niciun link (punctul 3, runda 1).
    const arhitectura = readFileSync(join(r.dir, 'servicii/arhitectura/index.html'), 'utf8');
    assert.ok(!arhitectura.includes('/servicii/topografie/'), 'pagina aprobată: niciun link spre ciorna topografie');
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

// Linkurile din introducere și din corp spre un serviciu negenerat (ciornă în producție) devin text, cu textul păstrat;
// și varianta cu ancoră (`#…`) se prinde, nu doar calea exactă.
test('dist producție: linkurile din introducere și din corp spre o ciornă (și cu ancoră) devin text', { timeout: 300_000 }, () => {
  const file = (copy) => join(copy, 'src', 'content', 'services', 'arhitectura.ro.md');
  const r = build({
    production: true,
    filled: true,
    keepDraft: ['services/topografie.ro.md'],
    mutate: (copy) => {
      const md = readFileSync(file(copy), 'utf8');
      const intro = md.replace('Releveul casei', '[Releveul intro](/servicii/topografie/) casei');
      const body = intro.replace('nu pe estimări.', 'nu pe [estimări corp](/servicii/topografie/#ceva).');
      assert.notEqual(intro, md, 'mutația din introducere se aplică');
      assert.notEqual(body, intro, 'mutația din corp se aplică');
      writeFileSync(file(copy), body);
    },
  });
  try {
    const arhitectura = readFileSync(join(r.dir, 'servicii/arhitectura/index.html'), 'utf8');
    assert.ok(!arhitectura.includes('/servicii/topografie/'), 'niciun link spre ciorna topografie');
    assert.ok(arhitectura.includes('Releveul intro casei'), 'introducerea: textul linkului rămâne');
    assert.ok(arhitectura.includes('nu pe estimări corp.'), 'corpul: textul linkului rămâne');
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

// QA T21 ciclul 3: ramurile de listă (`ul`, `ol`) ale transformării nu erau atinse de niciun test, iar „doar rutele de
// serviciu negenerate” nu era verificat: hub-ul `/servicii/` și Contact trebuie să rămână linkuri chiar cu Topografie ciornă.
test('dist producție: cu Topografie ciornă, linkurile din liste (ul, ol) devin text, iar hub-ul și Contact rămân linkuri', { timeout: 300_000 }, () => {
  const file = (copy) => join(copy, 'src', 'content', 'services', 'arhitectura.ro.md');
  const swaps = [
    ['ai nevoie de dimensiuni și suprafețe', 'ai nevoie de [dimensiuni](/servicii/topografie/) și suprafețe'], // item de listă cu `-`
    ['Discutăm scopul intervenției', '[Discutăm](/servicii/topografie/) scopul intervenției'], // item de listă numerotată
    ['Releveul casei', '[Releveul](/servicii/) casei'], // hub, în introducere
    ['nu pe estimări.', 'nu pe [estimări](/contact/).'], // Contact, în corp
  ];
  const r = build({
    production: true,
    filled: true,
    keepDraft: ['services/topografie.ro.md'],
    mutate: (copy) => {
      let md = readFileSync(file(copy), 'utf8');
      for (const [from, to] of swaps) {
        assert.notEqual(md.indexOf(from), -1, `în fișier: ${from}`);
        md = md.replace(from, to);
      }
      writeFileSync(file(copy), md);
    },
  });
  try {
    const html = readFileSync(join(r.dir, 'servicii/arhitectura/index.html'), 'utf8');
    assert.ok(!html.includes('/servicii/topografie/'), 'niciun link spre ciorna topografie');
    assert.ok(html.includes('ai nevoie de dimensiuni și suprafețe măsurate'), 'lista cu `-`: textul linkului rămâne');
    assert.ok(html.includes('Discutăm scopul intervenției'), 'lista numerotată: textul linkului rămâne');
    assert.ok(html.includes('<a href="/servicii/">Releveul</a>'), 'hub-ul rămâne link');
    assert.ok(html.includes('<a href="/contact/">estimări</a>'), 'Contact rămâne link');
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

test('dist: clădirea „Bucla” din Acasă (stratul `.bld`) e exact `buildingSvg()`; nicio clasă `box-` sau `f-*` în HTML și CSS', () => {
  const dir = openBuild();
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  const open = '<svg class="bld" viewBox="0 0 1000 900" aria-hidden="true" focusable="false">';
  const at = html.indexOf(open);
  assert.ok(at >= 0, 'stratul `.bld` lipsește din HTML-ul Acasă');
  const inner = html.slice(at + open.length, html.indexOf('</svg>', at));
  assert.equal(inner, buildingSvg(), 'conținutul `.bld` din dist ≠ buildingSvg()');
  assert.ok(html.includes('src="/img/macheta.v3.svg"'), 'posterul trece la v3');
  assert.doesNotMatch(html, /macheta\.v[12]\.svg/, 'posterele vechi nu mai sunt referite');
  for (const [label, text] of [['HTML', html], ['CSS', builtCss(dir)]]) {
    assert.doesNotMatch(text, /\bbox-(?:main|wing)\b|\bclass="f f-|\.f-(?:top|n|e|s|w)\b/, `${label}: rămășițe ale corpurilor vechi`);
  }
});

// Ajutorul de build de producție lucrează pe o copie `.test-build-*` în rădăcina proiectului: copia trebuie ștearsă și
// când copierea eșuează la jumătate (altfel rămâne în repo). Aici, nu într-un fișier separat: importul lui
// legal-build.mjs înregistrează și testele lui, iar build-urile astro nu au voie să ruleze în paralel.
test('legal-build: copia .test-build-* se șterge și când copierea eșuează (rădăcină fără src/)', () => {
  const root = mkdtempSync(join(tmpdir(), 'legal-build-root-'));
  try {
    assert.throws(() => build({ production: true, root }), /ENOENT/);
    assert.deepEqual(readdirSync(root).filter((name) => name.startsWith('.test-build-')), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ajutor: ctaElements nu depinde de ordinea atributelor și prinde un CTA fără data-cta-loc', () => {
  assert.deepEqual(ctaElements('<a data-cta-loc="hero" href="/" data-cta-id="solicita_oferta">x</a>'), [{ id: 'solicita_oferta', loc: 'hero' }]);
  assert.deepEqual(ctaElements('<a href="/" data-cta-id="solicita_oferta">x</a>'), [{ id: 'solicita_oferta', loc: null }]);
});

test('ajutor: disallowedInlineScripts permite src, JSON-LD și #form-texts; prinde is:inline, module inline și alt JSON', () => {
  assert.deepEqual(disallowedInlineScripts('<script type="module" src="/_astro/a.js"></script><script src="/x.js" defer></script>'), []);
  assert.deepEqual(disallowedInlineScripts('<script type="application/ld+json">{}</script><script type="application/json" id="form-texts">{}</script>'), []);
  assert.deepEqual(disallowedInlineScripts('<script>alert(1)</script>'), ['<script>']);
  assert.deepEqual(disallowedInlineScripts('<SCRIPT type="module">x</SCRIPT>'), ['<SCRIPT type="module">']);
  assert.deepEqual(disallowedInlineScripts('<script is:inline>x</script>'), ['<script is:inline>']);
  assert.deepEqual(disallowedInlineScripts('<script type="application/json" id="altceva">{}</script>'), ['<script type="application/json" id="altceva">']);
  assert.deepEqual(disallowedInlineScripts('<script type="text/javascript">x</script>'), ['<script type="text/javascript">']);
  assert.deepEqual(disallowedInlineScripts('<script data-src="/x.js">x</script>'), ['<script data-src="/x.js">'], 'data-src nu e src');
  assert.deepEqual(disallowedInlineScripts('<script data-type="application/ld+json">x</script>'), ['<script data-type="application/ld+json">'], 'data-type nu e type');
  assert.deepEqual(disallowedInlineScripts('<!-- <script>x</script> --><p>script</p>'), [], 'comentariile se ignoră');
});

test('dist: niciun element <style> în nicio pagină HTML (CSP style-src \'self\')', () => {
  const dir = openBuild();
  const pages = textFiles(dir).filter((p) => p.endsWith('.html'));
  assert.ok(pages.length >= 4, `doar ${pages.length} pagini în dist`);
  const bad = pages.filter((p) => hasStyleElement(readFileSync(p, 'utf8')));
  assert.deepEqual(bad, [], `<style> în: ${bad.join(', ')}`);
});

test('dist: paginile principale (Acasă, legale, 404, Contact), fiecare cu foaia de stil ca fișier din /_astro/', () => {
  const dir = openBuild();
  for (const page of PAGES) {
    assert.ok(existsSync(join(dir, page)), page);
    const html = read(dir, page);
    const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(sheets.length >= 1, `${page}: nicio foaie de stil legată`);
    for (const href of sheets) {
      assert.ok(href.startsWith('/_astro/') && href.endsWith('.css'), `${page}: ${href}`);
      assert.ok(existsSync(join(dir, href)), `${page}: lipsește ${href}`);
    }
  }
});

/**
 * Regulile din CSS-ul final, cu pragul `min-width` (px) al media query-ului în care stau (0 = fără). Parser simplu pe
 * acolade; recursează în @media, @layer și @supports.
 * @param {string} css
 * @returns {{ minPx: number, selector: string, body: string }[]}
 */
export function cssRules(css, minPx = 0, out = [], capped = false, belowPx = null) {
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) break;
    const head = css.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (depth > 0 && j < css.length) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') depth--;
      j++;
    }
    const body = css.slice(open + 1, j - 1);
    if (head.startsWith('@media')) {
      // doar `min-width` / `>=` dau un prag; `max-width` / `<=` nu (altfel 22.5rem din max-width ar fi citit ca prag minim)
      const m = /(?:min-width\s*:\s*|width\s*>=\s*)(\d+(?:\.\d+)?)rem/.exec(head);
      // regulile din blocuri `max-width` / `width<=` primesc `capped`: nu au prag minim și nu se tratează ca necondiționate
      // `width < Nrem` (sintaxa de interval, cum o scoate Lightning CSS) dă pragul superior `belowPx`, exclusiv
      const below = /(?:^|[\s(])width\s*<\s*(\d+(?:\.\d+)?)rem/.exec(head);
      cssRules(body, m ? Number(m[1]) * 16 : minPx, out, capped || /max-width|width\s*<=/.test(head), below ? Number(below[1]) * 16 : belowPx);
    } else if (head.startsWith('@layer') || head.startsWith('@supports')) cssRules(body, minPx, out, capped, belowPx);
    else if (!head.startsWith('@')) out.push({ minPx, belowPx, capped, selector: head.replace(/\[data-astro-cid-[\w-]+\]/g, ''), body: body.replace(/\s+/g, '') });
    i = j;
  }
  return out;
}

/** Pragul (px) de la care o regulă `display: <value>` se aplică lui `target` pentru `count` elemente (null = fără count). */
export function displayThresholds(rules, target, value, count) {
  return rules
    .filter((r) => !r.capped)
    .filter((r) => r.body.includes(`display:${value}`))
    .filter((r) => r.selector.split(',').some((s) => {
      if (!s.includes(target) || s.includes('.is-open') || s.includes(':not') || s.includes('[hidden]')) return false;
      const hasCount = s.includes('data-nav-count');
      return count === null ? !hasCount : s.includes(`data-nav-count="${count}"`) || s.includes(`data-nav-count=${count}`);
    }))
    .map((r) => r.minPx);
}

test('dist: CSS-ul antetului leagă fiecare data-nav-count de pragul din nav-layout.js (meniu în rând și buton „Meniu”)', () => {
  const dir = openBuild();
  const cssDir = join(dir, '_astro');
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n');
  const rules = cssRules(css);
  // 1 și 2 elemente au reguli proprii; 3–7 folosesc regula generală (fără data-nav-count), de la 1120 px
  for (const [count, scope] of [[1, 1], [2, 2], [3, null], [7, null]]) {
    const from = inlineFromWidth(count);
    assert.deepEqual(displayThresholds(rules, '.nav-panel', 'block', scope), [from], `${count} elemente: meniul în rând de la ${from}px`);
    assert.deepEqual(displayThresholds(rules, '.menu-button', 'none', scope), [from], `${count} elemente: butonul „Meniu” dispare de la ${from}px`);
  }
  // butonul „Meniu” există în HTML doar cu cel puțin 2 elemente de meniu live (azi 0, dar nu pică la a doua rută live)
  assert.equal(menuItems().length >= 2, read(dir, 'index.html').includes('data-menu-button'), 'butonul „Meniu” doar cu ≥ 2 elemente');
});

test('dist: antetul ascuns animă doar `transform`, iar meniul în rând are spațiere de 1.5rem', () => {
  const dir = openBuild();
  const cssDir = join(dir, '_astro');
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n');
  const rules = cssRules(css);
  const hidden = rules.filter((r) => r.selector === '#navbar.is-hidden' && r.body.includes('transition:'));
  assert.ok(hidden.length >= 1, 'regula #navbar.is-hidden cu transition');
  for (const r of hidden) {
    const value = /transition:([^;}]*)/.exec(r.body)[1];
    assert.ok(value.startsWith('transform') && !value.includes('background') && !value.includes(','), `doar transform: ${value}`);
  }
  assert.ok(rules.some((r) => r.selector.includes('#navbar.is-hidden:has(:focus-visible)') && r.body.includes('transform:none')), 'focus-visible oprește ascunderea');
  const gaps = rules.filter((r) => r.selector.includes('.nav-panel') && r.selector.includes(' ul') && !r.selector.includes('.is-open') && r.body.includes('gap:'));
  assert.ok(gaps.length >= 1 && gaps.every((r) => r.body.includes('gap:1.5rem')), 'spațiere 1.5rem la meniul în rând');
});

test('ajutor: cssRules și displayThresholds găsesc pragul și nu confundă contextele', () => {
  const rules = cssRules('.a{x:1}@media (min-width:30rem){[data-nav-count="2"] .nav-panel{display:block}}@media (min-width: 70rem){.nav-panel{display: block}.menu-button{display:none}}');
  assert.deepEqual(displayThresholds(rules, '.nav-panel', 'block', 2), [480]);
  assert.deepEqual(displayThresholds(rules, '.nav-panel', 'block', null), [1120]);
  assert.deepEqual(displayThresholds(rules, '.nav-panel', 'block', 1), []);
  assert.deepEqual(displayThresholds(rules, '.menu-button', 'none', null), [1120]);
});

test('dist: „Discută cu noi” iese din antet exact sub pragul butonului „Meniu” (regula din corpul CSS-ului final, `width<`)', () => {
  const dir = openBuild();
  const cssDir = join(dir, '_astro');
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n');
  const rules = cssRules(css).filter((r) => r.selector.includes('.nav-cta') && r.body.includes('display:none') && r.belowPx !== null);
  for (const count of [2, 3, 4, 5, 6, 7]) {
    const found = rules.filter((r) => r.selector.includes(`data-nav-count="${count}"`)).map((r) => r.belowPx);
    assert.deepEqual(found, [inlineFromWidth(count)], `${count} elemente: CTA-ul se ascunde sub ${inlineFromWidth(count)}px`);
  }
  assert.deepEqual(rules.filter((r) => r.selector.includes('data-nav-count="1"')), [], 'cu 1 element (fără buton „Meniu”) CTA-ul rămâne');
  // parserul citește sintaxa de interval
  assert.equal(cssRules('@media (width<30rem){[data-nav-count="2"] .nav-cta{display:none}}')[0].belowPx, 480);
});

test('dist: cortina animă doar `transform` și `opacity` (visibility comută discret), fără proprietăți de aspect', () => {
  const dir = openBuild();
  const cssDir = join(dir, '_astro');
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n');
  const rules = cssRules(css).filter((r) => /\.is-(sheet|open)/.test(r.selector) && r.body.includes('transition:'));
  assert.ok(rules.length >= 5, `reguli de tranziție ale panoului: ${rules.length}`);
  for (const r of rules) {
    const value = /transition:([^;}]*)/.exec(r.body)[1];
    // corpul are spațiile scoase („transformvar(--t-base)…”), deci proprietatea se recunoaște după prefix
    const props = value.split(/,(?![^(]*\))/);
    assert.deepEqual(props.filter((p) => !/^(transform|opacity|visibility)(?![a-z-]{4})|^none(!important)?$/.test(p)), [], `${r.selector}: ${value}`);
  }
  // linia de scanare: animația `nav-scan` mișcă doar opacitatea
  const frames = /@keyframes\s*nav-scan\s*\{([^]*?\})\s*\}/.exec(css);
  assert.ok(frames, 'keyframes nav-scan');
  assert.deepEqual([...new Set([...frames[1].matchAll(/([\w-]+):[^;}]+/g)].map((m) => m[1]))], ['opacity']);
});

test('dist: cât cortina e deschisă `html` are overflow hidden; `scrollbar-gutter: stable` pe html (ADR-0024)', () => {
  const dir = openBuild();
  const cssDir = join(dir, '_astro');
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n');
  const rules = cssRules(css);
  assert.ok(rules.some((r) => r.selector.includes('html:has(.nav-panel.is-sheet.is-open)') && r.body.includes('overflow:hidden')), 'blocarea derulării');
  assert.ok(rules.some((r) => r.selector === 'html' && r.body.includes('scrollbar-gutter:stable')), 'scrollbar-gutter pe html');
});

test('dist: `body` nu e contenitor de derulare (overflow-x: clip), altfel poza lipită sare cât cortina ține overflow hidden pe html', () => {
  const dir = openBuild();
  const cssDir = join(dir, '_astro');
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n');
  // fallback-ul pentru Safari < 16 (`@supports not (overflow: clip)`) e singurul loc unde `body` poate avea `hidden`
  const main = css.replace(/@supports\s*not\s*\(\s*overflow\s*:\s*clip\s*\)\s*\{(?:[^{}]|\{[^{}]*\})*\}/g, '');
  const body = cssRules(main).filter((r) => r.selector === 'body');
  assert.ok(body.some((r) => /overflow-x:clip(?![\w-])/.test(r.body)), 'body: overflow-x: clip');
  for (const r of body) assert.ok(!/overflow(?:-[xy])?:(?:hidden|auto|scroll)/.test(r.body), `body nu devine contenitor de derulare: ${r.body}`);
  assert.ok(/@supports\s*not\s*\(\s*overflow\s*:\s*clip\s*\)/.test(css), 'fallback pentru Safari < 16');
});

test('dist: CSS-ul final are tokenii și cele șase @font-face, fără Barlow și fără paleta veche', () => {
  const dir = openBuild();
  const cssDir = join(dir, '_astro');
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n');
  assert.ok(!css.includes('Barlow'));
  for (const name of ['--color-surface:', '--color-fg:', '--color-accent:', '--nav-h:', '--font-sans:']) assert.ok(css.includes(name), name);
  assert.equal((css.match(/@font-face\s*\{[^}]*url\(/g) ?? []).length, 6);
  for (const old of ['--color-ink', '--color-charcoal', '--color-sand', '--color-cream']) assert.ok(!css.includes(old), old);
});

test('dist: exact șase fișiere de font (4 subseturi + Plex latin și latin-ext), ≤ 110 KB, fără Barlow; preload și theme-color', () => {
  const dir = openBuild();
  const fonts = readdirSync(join(dir, 'fonts')).filter((f) => f.endsWith('.woff2'));
  assert.equal(fonts.length, 6, fonts.join(', '));
  assert.ok(fonts.every((f) => f.includes('.v1.')), 'nume cu versiune (cache de o oră)');
  assert.ok(!fonts.some((f) => f.includes('barlow')));
  const total = fonts.reduce((sum, f) => sum + statSync(join(dir, 'fonts', f)).size, 0);
  assert.ok(total <= 110 * 1024, `${total} octeți`);
  for (const page of PAGES) {
    const html = read(dir, page);
    assert.ok(html.includes('<meta name="theme-color" content="#F5F7FA"'), `${page}: theme-color`);
    for (const f of ['inter-400', 'inter-500', 'space-grotesk-700']) assert.ok(html.includes(`href="/fonts/${f}.v1.woff2"`), `${page}: preload ${f}`);
    assert.equal((html.match(/rel="preload"/g) ?? []).length, 3, `${page}: exact trei preload-uri`);
  }
});

// M1: pagina /contact/ și CTA-urile spre ea.
test('dist: /contact/ are un h1, meta din contact.ro.md, canonical fără query, datele de contact exacte și un singur formular', () => {
  const dir = openBuild();
  const html = readFileSync(join(dir, 'contact/index.html'), 'utf8');
  const md = readFileSync(new URL('../src/content/pages/contact.ro.md', import.meta.url), 'utf8');
  const field = (name) => md.split('\n').find((l) => l.startsWith(`${name}: `))?.slice(name.length + 2).trim().replace(/^"|"$/g, '');
  const head = html.slice(0, html.indexOf('</head>'));
  assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
  assert.equal(decodeEntities(head.match(/<title>([^<]*)<\/title>/)?.[1] ?? ''), field('title'));
  assert.equal(decodeEntities(head.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? ''), field('description'));
  assert.equal(head.match(/<link rel="canonical" href="([^"]*)"/)?.[1], 'https://sas360.ro/contact/');
  assert.equal((html.match(/<form[\s>]/g) ?? []).length, 1, 'un singur formular');
  assert.equal((html.match(/id="capture-form"/g) ?? []).length, 1);
  assert.ok(html.includes('data-nav-count') || html.includes('id="navbar"'), 'antet');
  const text = decodeEntities(stripElements(stripHtmlComments(html), ['script', 'style']).replace(/<wbr[^>]*>/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  assert.ok(text.includes('Spune-ne ce vrei să realizezi sau ce ai nevoie să afli. Poți porni de la o întrebare, de la un proiect în lucru ori de la cerințe tehnice deja pregătite.'));
  assert.ok(text.includes('Ne poți contacta pentru servicii de arhitectură și topografie, activități educaționale sau colaborări. Îți răspundem în cel mult două zile lucrătoare pentru a clarifica solicitarea și următorul pas.'));
  assert.ok(text.includes('E-mail: contact@sas360.ro'));
  assert.ok(text.includes('Telefon: 0744 523 220 , luni–vineri, 09:00–17:00') || text.includes('Telefon: 0744 523 220, luni–vineri, 09:00–17:00'));
  assert.ok(!/Sediu|Gavril|Purcăreți/.test(text), 'pagina de contact nu arată adresa sediului (ADR-0016)');
  assert.ok(html.includes('href="mailto:contact@sas360.ro"') && html.includes('href="tel:+40744523220"'));
  assert.ok(!/\[[^\]]*\](?!\()/.test(text.replace(/\[ ?\]/g, '')), 'nicio etichetă [...] a aprobatorului în pagină');
  // Formularul: etichetele din ciornă, butonul, textele de ajutor legate prin aria-describedby, fără handler sau stil inline.
  for (const label of ['Ce te interesează?', 'Nume și prenume', 'Un proiect sau o nevoie tehnică', 'Activități educaționale', 'Colaborare', 'Altă întrebare', 'Trimite mesajul', 'Spune-ne ce vrei să realizezi sau ce problemă întâmpini.', 'Mesajul a fost trimis.']) {
    assert.ok(text.includes(label), label);
  }
  for (const value of ['oferta', 'educatie', 'colaborare', 'altceva']) {
    assert.ok(html.includes(`aria-describedby="interest-help-${value}"`) && html.includes(`id="interest-help-${value}"`), value);
  }
  for (const value of ['arhitectura', 'topografie', 'nu-stiu']) {
    assert.ok(html.includes(`aria-describedby="service-help-${value}"`) && html.includes(`id="service-help-${value}"`), value);
  }
  assert.ok(!/\sstyle="|\son[a-z]+="/i.test(html), 'fără stil sau handler inline');
});

test('dist: toate CTA-urile și butonul Contact duc la /contact/ cu parametrii corecți (nicio ancoră #contact rămasă în linkuri)', () => {
  const dir = openBuild();
  const hrefsOf = (page) => [...readFileSync(join(dir, page), 'utf8').matchAll(/<a\s[^>]*href="([^"]*)"/g)].map((m) => decodeEntities(m[1]));
  for (const page of ['index.html', 'servicii/index.html', 'servicii/arhitectura/index.html', 'servicii/topografie/index.html', 'contact/index.html', 'legal/cookies/index.html', '404.html']) {
    const hrefs = hrefsOf(page);
    assert.ok(hrefs.includes('/contact/'), `${page}: butonul Contact`);
    assert.ok(!hrefs.some((h) => h.includes('#contact')), `${page}: ancora #contact nu mai e țintă de link`);
    for (const h of hrefs.filter((x) => x.startsWith('/contact/'))) {
      const url = new URL(h, 'https://sas360.ro');
      assert.equal(url.pathname, '/contact/');
      assert.ok([...url.searchParams.keys()].every((k) => ['interes', 'serviciu'].includes(k)), `${page}: ${h}`);
    }
  }
  const home = readFileSync(join(dir, 'index.html'), 'utf8');
  assert.deepEqual(ctaElements(home).map((c) => c.loc), ['hero', 'impact']);
  const homeHrefs = hrefsOf('index.html');
  assert.ok(homeHrefs.includes('/contact/?interes=oferta&serviciu=nu-stiu') && homeHrefs.includes('/contact/?interes=educatie'));
  // Formularul rămâne pe Acasă (secțiunea #contact), cu id-uri proprii: un singur formular pe pagină.
  assert.equal((home.match(/id="capture-form"/g) ?? []).length, 1);
  assert.ok(home.includes('<section id="contact"'));
  // Linkul spre /contact/ e în sitemap; canonical-ul Acasă nu are query.
  const locs = [...readFileSync(join(dir, 'sitemap-0.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(new Set(locs).has('https://sas360.ro/contact/'), 'sitemap: /contact/ în lista <loc>');
});

// Versiunea editorială v2 („consultativă”): textele vechi nu mai apar pe paginile publicate, cele noi cheie apar.
test('dist: textele vechi (ofertă, „Scrie-ne.”, „Ce facem”, Academy, pașii vechi) au dispărut; textele v2 apar pe fiecare pagină', () => {
  const dir = openBuild();
  const pageText = (page) => {
    const html = readFileSync(join(dir, page), 'utf8');
    // Textul vizibil + textele din JSON-ul formularului (#form-texts), unde stau erorile și stările.
    return htmlText(stripHtmlComments(html), ' ', ['style']).replace(/\s+/g, ' ');
  };
  const PAGES_V2 = {
    'index.html': ['Arhitectură și topografie', 'Dincolo de vizibil.', 'Ce vrei să realizezi?', 'Înțelegem proiectul', 'Definim soluția și propunerea comercială', 'Măsurăm și prelucrăm datele', 'Verificăm rezultatul', 'Livrăm și explicăm', 'Tehnologie pentru oameni', 'Educație și acces la tehnologie', 'Să discutăm despre proiectul tău.', 'Discută cu noi', 'Descoperă serviciile'],
    'servicii/index.html': ['Servicii de arhitectură și topografie în Satu Mare', 'Înțelegem proiectul', 'Livrăm și explicăm', 'Spune-ne ce vrei să realizezi', 'Discută cu noi'],
    'servicii/arhitectura/index.html': ['Releveu și servicii de arhitectură în Satu Mare', 'De la clădirea existentă la date pentru proiectare', 'Ce poate arăta scanarea 3D și care sunt limitele ei', 'Hai să înțelegem proiectul tău', 'Discută cu noi', 'Descoperă serviciile de topografie'],
    'servicii/topografie/index.html': ['Servicii de topografie în Satu Mare', 'Cunoaște terenul înainte de a interveni', 'Când ai nevoie de o ridicare topografică?', 'Limitele metodelor de măsurare și investigare', 'Hai să înțelegem proiectul tău', 'Discută cu noi', 'Descoperă serviciile de arhitectură'],
    'contact/index.html': ['Contact', 'Despre ce vrei să discutăm?', 'Altă întrebare', 'Domeniul proiectului', 'Verificare de securitate…'],
    '404.html': ['Pagina nu a fost găsită.', 'Înapoi la pagina principală'],
  };
  const OLD = ['Solicită o ofertă', 'Scrie-ne.', 'Ce facem', 'Impact social și Academy', 'Definirea nevoii', 'Verificare anti-spam', 'Captare', 'Livrare și interpretare', 'Nu sunt sigur'];
  for (const [page, expected] of Object.entries(PAGES_V2)) {
    const text = pageText(page);
    for (const phrase of expected) assert.ok(text.includes(phrase), `${page}: lipsește „${phrase}”`);
    for (const phrase of OLD) assert.ok(!text.includes(phrase), `${page}: a rămas textul vechi „${phrase}”`);
  }
  // Butonul din antet (toate paginile, 404 și cele legale incluse): eticheta e „Discută cu noi”, cu aceeași destinație ca înainte.
  for (const page of ['index.html', 'servicii/index.html', 'servicii/arhitectura/index.html', 'servicii/topografie/index.html', 'contact/index.html', '404.html', 'legal/confidentialitate/index.html', 'legal/cookies/index.html']) {
    const html = readFileSync(join(dir, page), 'utf8');
    assert.ok(/<a href="\/contact\/" class="nav-cta btn btn-primary btn-small"[^>]*>Discută cu noi<\/a>/.test(html), `${page}: butonul din antet`);
    const tag = html.match(/<a [^>]*class="nav-cta[^>]*>/)?.[0] ?? '';
    assert.ok(tag !== '' && !tag.includes('aria-label'), `${page}: butonul din antet nu are aria-label (numele accesibil e textul vizibil)`);
  }
  // Numele accesibile ale secțiunilor finale cu buton (anexa 11), exact.
  const finalLabel = (page) => readFileSync(join(dir, page), 'utf8').match(/<section class="svc-nu-stiu" aria-label="([^"]*)"/)?.[1];
  assert.equal(finalLabel('servicii/index.html'), 'Discută cu noi');
  assert.equal(finalLabel('servicii/arhitectura/index.html'), 'Discută cu noi despre proiectul de arhitectură');
  assert.equal(finalLabel('servicii/topografie/index.html'), 'Discută cu noi despre proiectul de topografie');
});

// QA T15: mutații care au supraviețuit testelor executantului (compact, CSS-ul textului de ajutor, adresa din pagină).
test('dist: formularul compact (/contact/) nu repetă eticheta și introducerea; pe Acasă rămân (prop-ul compact)', () => {
  const dir = openBuild();
  const ro = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));
  const formSection = (page) => {
    const html = readFileSync(join(dir, page), 'utf8');
    const start = html.indexOf('<section id="contact"');
    assert.ok(start !== -1, `${page}: secțiunea formularului`);
    return html.slice(start, html.indexOf('</section>', start));
  };
  const text = (section) => decodeEntities(stripHtmlComments(section).replace(/<[^>]+>/g, '\n')).replace(/\s+/g, ' ');
  const eyebrows = (section) => (section.match(/class="eyebrow"/g) ?? []).length;
  const contact = formSection('contact/index.html');
  const home = formSection('index.html');
  // Titlul formularului diferă pe cele două pagini; eticheta și introducerea doar pe Acasă.
  assert.ok(text(contact).includes('Despre ce vrei să discutăm?') && !text(contact).includes('Să discutăm despre proiectul tău.'));
  assert.ok(text(home).includes('Să discutăm despre proiectul tău.') && !text(home).includes('Despre ce vrei să discutăm?'));
  assert.equal(eyebrows(contact), 0, '/contact/: fără eyebrow în secțiunea formularului');
  assert.equal(eyebrows(home), 1, 'Acasă: eyebrow-ul formularului rămâne');
  assert.ok(!text(contact).includes(ro['form.intro']), '/contact/: fără paragraful de introducere al formularului');
  assert.ok(text(home).includes(ro['form.intro']), 'Acasă: paragraful de introducere rămâne');
  // Introducerea paginii vine din contact.ro.md, o singură dată.
  const page = decodeEntities(readFileSync(join(dir, 'contact/index.html'), 'utf8').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  assert.equal(page.split('Poți porni de la o întrebare, de la un proiect în lucru').length - 1, 1);
});

test('dist: textul de ajutor al unei opțiuni e ascuns implicit și apare doar pentru opțiunea aleasă (CSS :has, câte un selector pe valoare din lead-contract)', () => {
  const dir = openBuild();
  const html = readFileSync(join(dir, 'contact/index.html'), 'utf8');
  const cssDir = join(dir, '_astro');
  // Fără atributul de scop Astro (`[data-astro-cid-…]`) și fără spații, ca verificarea să nu depindă de minificare.
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n')
    .replace(/\[data-astro-cid-[a-z0-9]+\]/g, '').replace(/\s+/g, ' ');
  const values = [...INTERESTS, ...SERVICES];
  const helps = [...html.matchAll(/class="form-hint choice-help"[^>]*data-help-for="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(helps, values, 'un element de ajutor pentru fiecare valoare din INTERESTS și SERVICES');
  for (const value of values) {
    assert.ok(html.includes(`id="${INTERESTS.includes(value) ? 'interest' : 'service'}-help-${value}"`), `${value}: id-ul ajutorului`);
    assert.ok(css.includes(`:has(input[value=${value}]:checked) .choice-help[data-help-for=${value}]`), `lipsește regula :has pentru „${value}”`);
  }
  // Regula de bază ascunde ajutorul; browserele fără :has() le văd pe toate; regulile de afișare au display:block.
  assert.ok(css.includes('.choice-help{display:none}') || css.includes('.choice-help{display:none;}'), '.choice-help e display:none implicit');
  assert.ok(css.includes('@supports not selector(:has(*)){.choice-help{display:block}'), 'fallback fără :has()');
  const shown = css.slice(css.indexOf(':has(input[value=oferta]:checked)'));
  assert.ok(/\{\s*display:\s*block/.test(shown.slice(shown.lastIndexOf('data-help-for=nu-stiu]'))), 'regulile de afișare setează display:block');
});

test('contact.astro: fără adresa sediului (ADR-0016), nici în șablon, nici din contact.ts', () => {
  const src = readFileSync(new URL('../src/pages/contact.astro', import.meta.url), 'utf8');
  assert.ok(!src.includes('CONTACT_ADDRESS') && !src.includes('addressLabel'), 'pagina nu mai randează adresa');
  const template = src.split('---').slice(2).join('---');
  assert.ok(!/Gavril|Purcăreți|Satu Mare/.test(template), 'adresa nu e copiată în șablon');
  const contact = readFileSync(new URL('../src/lib/contact.ts', import.meta.url), 'utf8');
  assert.ok(!contact.includes('CONTACT_ADDRESS'), 'contact.ts nu mai exportă adresa');
});

test('dist: linkurile mailto/tel din lista de contact au ținte de 44 px (.tap-link); linkul Contact din antet are aria-current doar pe /contact/', () => {
  const dir = openBuild();
  const contact = readFileSync(join(dir, 'contact/index.html'), 'utf8');
  const list = contact.slice(contact.indexOf('class="ct-rows"'), contact.indexOf('</ul>', contact.indexOf('class="ct-rows"')));
  for (const scheme of ['mailto:', 'tel:']) {
    const tag = (list.match(/<a [^>]*>/g) ?? []).find((a) => a.includes(`href="${scheme}`)) ?? '';
    assert.ok(/class="[^"]*\btap-link\b/.test(tag), `${scheme}: tap-link`);
  }
  const cta = (html) => html.match(/<a [^>]*class="nav-cta[^>]*>/)?.[0] ?? '';
  assert.ok(cta(contact).includes('aria-current="page"'), '/contact/: aria-current pe butonul Contact');
  for (const page of ['index.html', 'servicii/index.html', '404.html']) assert.ok(!cta(readFileSync(join(dir, page), 'utf8')).includes('aria-current'), `${page}: fără aria-current`);
});

test('dist: emailul (subsol și lista de pe /contact/) se rupe doar după „@” (<wbr>); nowrap doar pe telefon', () => {
  const dir = openBuild();
  const wbr = 'contact@<wbr>sas360.ro';
  const clean = (page) => readFileSync(join(dir, page), 'utf8').replace(/ data-astro-cid-[a-z0-9]+/g, '');
  assert.equal(clean('index.html').split(wbr).length - 1, 1, 'Acasă: emailul cu wbr apare o singură dată (subsol)');
  const contact = clean('contact/index.html');
  const list = contact.slice(contact.indexOf('class="ct-rows"'), contact.indexOf('</ul>', contact.indexOf('class="ct-rows"')));
  assert.ok(list.includes(`href="mailto:contact@sas360.ro" class="tap-link"><span>${wbr}</span>`), 'lista de contact: email cu wbr');
  assert.ok(contact.slice(contact.indexOf('<footer')).includes(wbr), 'subsol: email cu wbr');
  const cssDir = join(dir, '_astro');
  const css = readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n').replace(/\s+/g, '');
  assert.ok(css.includes('.ct-valuea[href^=tel\\:]{white-space:nowrap}') || css.includes('.ct-valuea[href^=tel:]{white-space:nowrap}'), 'nowrap pe telefon');
  // QA T15: regula generală `.ct-value a` nu are voie să aibă nowrap (minificatorul reordonează proprietățile, deci se caută în corpul regulii, nu un șir fix).
  const rules = [...css.matchAll(/\.ct-valuea\{([^}]*)\}/g)].map((m) => m[1]);
  assert.ok(rules.length >= 1 && rules.some((body) => body.includes('text-decoration:underline')), 'regula `.ct-value a` există în CSS-ul construit');
  for (const body of rules) assert.ok(!body.includes('white-space'), `.ct-value a fără white-space: ${body}`);
});

// Lotul copywriterului T23 (Acasă, formular): textul vizibil din `dist`, fără scripturi și stiluri (stripElements).
const lotText = (page) => htmlText(stripElements(stripHtmlComments(readFileSync(join(openBuild(), page), 'utf8')), ['script', 'style']), ' ', ['title']).replace(/\s+/g, ' ');

test('dist T23: Acasă are explicația comercială înaintea frazei de brand și nu mai are lista echipamentelor', () => {
  const home = lotText('index.html');
  const commercial = home.indexOf('Pregătești o renovare, o construcție sau o intervenție pe teren?');
  const brand = home.indexOf('Transformăm realitatea fizică în informații utile proiectelor tale');
  assert.ok(commercial > 0 && brand > commercial, 'explicația comercială, apoi fraza de brand');
  for (const gone of ['Tehnologii din dotarea noastră', 'Scaner laser SLAM', 'GNSS RTK cu IMU', 'Robot patruped']) assert.ok(!home.includes(gone), gone);
  assert.ok(home.includes('Explorăm și aplicațiile roboticii în mediul construit, cu un robot patruped din dotare.'));
  assert.ok(home.includes('Măsurătorile încep după acceptarea propunerii comerciale.'));
});

test('dist T23: G2 în ajutorul pentru mesaj, pe Acasă și pe Contact („Dacă le cunoști”, nu „Dacă le ai”)', () => {
  for (const page of ['index.html', 'contact/index.html']) {
    const text = lotText(page);
    assert.ok(text.includes('Dacă le cunoști, menționează localitatea, documentele existente, rezultatele de care ai nevoie și termenul dorit.'), page);
    assert.ok(!text.includes('Dacă le ai'), page);
  }
});

test('dist T23: Servicii are S1 și G1, linkurile spre detalii, listele și un singur buton „Discută cu noi”', () => {
  const html = readFileSync(join(openBuild(), 'servicii/index.html'), 'utf8');
  const text = lotText('servicii/index.html');
  assert.ok(text.includes('Pregătim planuri, date și interpretări în funcție de ce îți trebuie pentru proiect.'), 'S1');
  assert.ok(!text.includes('ce ai nevoie pentru proiect'), 'S1: fără formularea veche');
  const g1 = 'Ridicările topografice pe care le realizăm sunt semnate de un specialist din echipa SAS 360, care deține certificatele necesare. Când lucrarea trebuie recepționată de oficiul de cadastru (OCPI), o întocmește și o semnează un specialist autorizat ANCPI.';
  assert.equal(text.split(g1).length - 1, 1, 'G1, un singur paragraf');
  assert.ok(html.includes(`<p data-reveal>${g1}</p>`), 'G1 e un singur <p> (cu hook de apariție)');
  const cad = text.indexOf('Cadastru: lucrări în colaborare cu un specialist autorizat ANCPI.');
  assert.ok(cad >= 0 && cad < text.indexOf(g1), 'G1 sub lista Topografie');
  const hrefs = new Set([...html.matchAll(/<a\s[^>]*href="([^"]*)"/g)].map((m) => decodeEntities(m[1])));
  for (const href of ['/servicii/arhitectura/', '/servicii/topografie/', '/contact/?interes=oferta&serviciu=nu-stiu']) assert.ok(hrefs.has(href), href);
  assert.equal((html.match(/data-cta-loc="final"/g) ?? []).length, 1, 'butonul final apare o singură dată');
  // D1 (audit 21.12): pe mobil primul ecran nu avea niciun buton („Discută cu noi” scos din antet, ADR-0024). Intenția: exact
  // două butoane de ofertă, același text și aceeași destinație: unul în hero (înaintea primei secțiuni), unul la final.
  assert.equal((html.match(/data-cta-id="solicita_oferta"/g) ?? []).length, 2, 'două butoane de ofertă: hero și final (antetul are alt id)');
  assert.equal((html.match(/data-cta-loc="hero"/g) ?? []).length, 1, 'butonul din hero apare o singură dată');
  const offerTags = (html.match(/<a [^>]*data-cta-id="solicita_oferta"[^>]*>[^<]*<\/a>/g) ?? []);
  assert.deepEqual(offerTags.map((a) => decodeEntities(a.match(/href="([^"]*)"/)?.[1] ?? '')), ['/contact/?interes=oferta&serviciu=nu-stiu', '/contact/?interes=oferta&serviciu=nu-stiu'], 'aceeași destinație');
  assert.ok(offerTags.every((a) => a.includes('class="btn btn-primary"') && a.endsWith('>Discută cu noi</a>')), 'aceeași componentă și același text');
  const heroEnd = html.indexOf('</section>', html.indexOf('class="svc-hero"'));
  assert.ok(html.indexOf('data-cta-loc="hero"') > html.indexOf('class="svc-hero"') && html.indexOf('data-cta-loc="hero"') < heroEnd, 'butonul din hero stă în secțiunea hero');
  assert.ok(html.indexOf('data-cta-loc="final"') > html.indexOf('id="arhitectura"'), 'butonul final stă după secțiunile de grupări');
  assert.equal((html.match(/<ul class="svc-rows/g) ?? []).length, 2, 'două liste cu buline (Arhitectură, Topografie)');
  assert.equal((html.match(/<ol[\s>]/g) ?? []).length, 1, 'lista cu cei cinci pași');
});

test('ajutor: hasStyleElement vede <style>, <STYLE media>, <style/>, ignoră comentarii și cuvântul „style” din text', () => {
  assert.ok(hasStyleElement('<head><style>a{}</style></head>'));
  assert.ok(hasStyleElement('<STYLE media="print">a{}</STYLE>'));
  assert.ok(hasStyleElement('<style\n>a{}</style>'));
  assert.ok(!hasStyleElement('<!-- <style>a{}</style> --><p style="color:red">stylesheet style</p>'));
  assert.ok(!hasStyleElement('<link rel="stylesheet" href="/_astro/a.css"><styles-x>'));
});

// QA T24 (scoaterea butonului „Pauză animații”): cu butonul dispare și ultima plasă de siguranță pentru cine nu vrea
// mișcare, deci `prefers-reduced-motion: reduce` și starea implicită „finală” a machetei (fără JS) trebuie păzite în dist.
// O mutație care scotea blocul reduced-motion din global.css supraviețuia: niciun test nu citea CSS-ul din build.
const builtCss = (dir) => {
  const cssDir = join(dir, '_astro');
  return readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8')).join('\n');
};

test('dist: CSS-ul are blocul prefers-reduced-motion care oprește animațiile și tranzițiile pe tot (*, :before, :after)', () => {
  // Regula se recunoaște după lista de selectori (cu virgulă sau nu), nu după un șir fix: minificatorul o poate rescrie.
  const body = reducedMotionDecls(builtCss(openBuild()), ['*', ':before', ':after']);
  assert.ok(body !== null, 'blocul reduced-motion global lipsește din CSS-ul din build');
  for (const decl of ['animation-duration:.01ms!important', 'animation-iteration-count:1!important', 'transition-duration:.01ms!important']) {
    assert.ok(body.includes(decl), decl);
  }
});

// T29: la 320 px sigla se îngusta sub lățimea textului (`min-width: 0`), iar textul ieșea din cutie și rămânea la ~2 px de
// „Servicii”. Regula nouă (sigla fără shrink, 8 px între elemente) se caută în corpul blocului media din CSS-ul din build,
// nu într-un șir fix: minificatorul poate rescrie `max-width` în `width<=` și reordonează declarațiile.
/** Corpurile tuturor blocurilor @media cu pragul de 22.5rem (360 px), ca max-width. */
export const narrowMediaBodies = (css) => mediaBodies(css, /(?:max-width:\s*22\.5rem|width\s*<=\s*22\.5rem)/);
/** Declarațiile regulii cu `selector` din oricare bloc de 22.5rem (nu doar din primul); `null` dacă nu există. */
export function narrowDecls(css, selector) {
  for (const body of narrowMediaBodies(css)) {
    const decls = declsForSelectors(body, [selector]);
    if (decls !== null) return decls;
  }
  return null;
}

test('ajutor: displayThresholds ignoră regulile din blocuri max-width / width<= (nu dau prag 0)', () => {
  const css = '@media (width<=22.5rem){.nav-panel{display:block}}@media (max-width:30rem){.nav-panel{display:block}}@media (min-width:30rem){.nav-panel{display:block}}';
  assert.deepEqual(displayThresholds(cssRules(css), '.nav-panel', 'block', null), [480]);
  assert.deepEqual(displayThresholds(cssRules('.nav-panel{display:block}'), '.nav-panel', 'block', null), [0], 'regula simplă rămâne necondiționată');
});

test('ajutor: narrowMediaBodies și narrowDecls citesc blocurile media chiar rescrise sau reordonate, în toate cele de 22.5rem', () => {
  const css = '@media (width<=22.5rem){.a[data-astro-cid-x1]{gap:1px}.b,.c{flex:none}}.d{x:y}@media (max-width:22.5rem){.e{z:1}}';
  assert.deepEqual(narrowMediaBodies(css), ['.a[data-astro-cid-x1]{gap:1px}.b,.c{flex:none}', '.e{z:1}']);
  assert.equal(narrowDecls(css, '.a'), 'gap:1px');
  assert.equal(narrowDecls(css, '.c'), 'flex:none');
  assert.equal(narrowDecls(css, '.e'), 'z:1', 'regula din al doilea bloc de 22.5rem se găsește');
  assert.equal(narrowDecls(css, '.d'), null);
  assert.deepEqual(narrowMediaBodies('@media (min-width:22.5rem){.a{gap:1px}}'), []);
});

test('dist: sigla din antet nu se îngustează la nicio lățime (regula de bază), iar la ≤ 360 px între elemente și în butonul „Discută cu noi” rămân 8 px (2 × --spacing)', () => {
  const css = builtCss(openBuild());
  assert.ok(narrowMediaBodies(css).length > 0, 'blocul media de 22.5rem al antetului lipsește din CSS-ul din build');
  assert.match(declsForSelectors(css, ['.nav-home']) ?? '', /(^|;)flex:none(;|$)/, 'sigla trebuie să aibă flex:none la orice lățime');
  assert.match(narrowDecls(css, '.nav-row') ?? '', /(^|;)column-gap:calc\(var\(--spacing\) \* 2\)(;|$)/, 'spațiu de 8 px între elemente');
  assert.match(narrowDecls(css, '.nav-cta') ?? '', /(^|;)padding-inline:calc\(var\(--spacing\) \* 2\)(;|$)/, 'butonul „Discută cu noi”: padding de 8 px');
});

// Subsolul sub 412 px: Pagini și Contact pe rânduri separate (două coloane lasă ~100 px pentru e-mail și telefon; la 390 px
// e-mailul se rupea în „contact@ / sas360.ro”). Pragul e exclusiv (`width<25.75rem`): la 412 px aspectul nu se schimbă.
// Regula se caută în corpul blocului media din build.
/** Corpurile blocurilor @media cu `width < 25.75rem` (forma `width<25.75rem` din CSS-ul minificat; regexul nu prinde alt `max-width`). */
export const footerNarrowBodies = (css) => mediaBodies(css, /(?:width\s*<\s*25\.75rem)/);

test('ajutor: footerNarrowBodies prinde doar pragul exclusiv de 25.75rem', () => {
  assert.deepEqual(footerNarrowBodies('@media (width<25.75rem){.a{x:1}}'), ['.a{x:1}']);
  assert.deepEqual(footerNarrowBodies('@media (width<=25.75rem){.a{x:1}}@media (min-width:25.75rem){.b{y:2}}'), []);
});

test('dist: sub 412 px (width<25.75rem) subsolul pune Pagini și Contact pe toată lățimea; telefonul are white-space:nowrap și aer deasupra', () => {
  const css = builtCss(openBuild());
  assert.match(declsForSelectors(css, ['.cell-contact li+li']) ?? '', /(^|;)margin-top:\.75rem(;|$)/, '„Telefon” are 12 px deasupra, sub e-mail');
  const bodies = footerNarrowBodies(css);
  assert.ok(bodies.length > 0, 'blocul media width<25.75rem al subsolului lipsește din CSS-ul din build');
  // Toate declarațiile regulilor care conțin selectorul (grupat cu altul sau singur), unite.
  const decls = (selector) =>
    bodies
      .flatMap((b) => b.split('}'))
      .map((rule) => declsForSelectors(`${rule}}`, [selector]))
      .filter((d) => d !== null)
      .join(';');
  assert.match(decls('.cell-pages'), /(^|;)grid-column:1\/-1(;|$)/, 'Pagini pe toată lățimea');
  assert.match(decls('.cell-contact'), /(^|;)grid-column:1\/-1(;|$)/, 'Contact pe toată lățimea');
  assert.match(decls('.cell-pages'), /(^|;)border-right:0(;|$)/, 'Pagini fără linia din dreapta');
  assert.match(decls('.cell-social ul'), /(^|;)display:flex(;|$)/, 'rețelele sociale pe un rând');
  assert.match(decls('.cell-social ul'), /(^|;)flex-wrap:wrap(;|$)/, 'rândul se poate rupe');
  assert.match(declsForSelectors(css, ['.cell-phone']) ?? '', /(^|;)white-space:nowrap(;|$)/, 'telefonul nu se rupe');
});

// Audit de design 21.12 (D2–D6, D9): detalii de execuție, păzite pe CSS-ul și HTML-ul din build.
test('dist D2: linkul din cardurile de servicii are lățimea textului (justify-self:start), ca linia de sub el să nu se întindă', () => {
  assert.match(declsForSelectors(builtCss(openBuild()), ['.service-row>.link']) ?? '', /(^|;)justify-self:start(;|$)/);
});

test('dist D3: textul îngroșat de pe /servicii/ și /tehnologii/ cere Inter 500 (cel încărcat), nu 600 sintetizat', () => {
  const css = builtCss(openBuild());
  for (const selector of ['.svc-rows strong', '.tech-fact strong']) {
    assert.match(declsForSelectors(css, [selector]) ?? '', /(^|;)font-weight:500(;|$)/, selector);
  }
  // Inter există doar la 400 și 500 (global.css): nicio regulă cu Inter (font-sans) nu cere mai mult.
  const faces = [...css.matchAll(/@font-face\{[^}]*\}/g)]
    .filter((m) => m[0].match(/font-family:"?([^;}"]+)/)?.[1] === 'Inter')
    .map((m) => m[0].match(/font-weight:(\d+)/)?.[1]);
  assert.deepEqual(faces.toSorted((a, b) => Number(a) - Number(b)), ['400', '500'], 'fonturile Inter încărcate');
});

test('dist D4: de la 40rem butonul „Discută cu noi” din antet are 12 px de margine în plus (24 px până la ultimul link)', () => {
  const bodies = mediaBodies(builtCss(openBuild()), /(?:min-width:\s*40rem|width\s*>=\s*40rem)/);
  const decls = bodies.map((b) => declsForSelectors(b, ['.nav-cta'])).filter((d) => d !== null).join(';');
  assert.match(decls, /(^|;)margin-inline-start:\.75rem(;|$)/);
});

test('dist D5: <legend class="form-label"> are 8 px sub el (gap nu se aplică după legend)', () => {
  assert.match(declsForSelectors(builtCss(openBuild()), ['legend.form-label']) ?? '', /(^|;)margin-bottom:8px(;|$)/);
});

test('dist D6: eticheta de deasupra titlului nu primește culoarea și lățimea paragrafului din hero (rămâne cyan)', () => {
  const css = builtCss(openBuild());
  const rule = declsForSelectors(css, ['.svc-hero-copy p:not(.eyebrow)']);
  assert.ok(rule !== null && /max-width:36em/.test(rule) && /color:var\(--color-fg-muted\)/.test(rule), 'regula paragrafelor exclude .eyebrow');
  assert.equal(declsForSelectors(css, ['.svc-hero-copy p']), null, 'fără regula veche, care bătea .eyebrow');
});

test('dist D9: „Servicii” e activ în meniu pe paginile din secțiune: page pe /servicii/, true pe /servicii/<slug>/, fără pe Acasă', () => {
  const dir = openBuild();
  const link = (page, path) => {
    const header = readFileSync(join(dir, page), 'utf8');
    const nav = header.slice(header.indexOf('<header id="navbar"'), header.indexOf('</header>'));
    return (nav.match(/<a [^>]*>/g) ?? []).find((a) => a.startsWith(`<a href="${path}"`)) ?? '';
  };
  assert.ok(link('servicii/index.html', '/servicii/').includes('aria-current="page"'));
  for (const slug of ['arhitectura', 'topografie']) assert.ok(link(`servicii/${slug}/index.html`, '/servicii/').includes('aria-current="true"'), slug);
  assert.ok(!link('index.html', '/servicii/').includes('aria-current'), 'Acasă');
  assert.ok(!link('servicii/arhitectura/index.html', '/tehnologii/').includes('aria-current'), 'Tehnologii nu e activ pe Arhitectură');
  assert.ok(link('tehnologii/index.html', '/tehnologii/').includes('aria-current="page"'));
  const css = builtCss(dir);
  assert.match(declsForSelectors(css, ['.nav-panel a[aria-current]']) ?? '', /color:var\(--color-fg\)/, 'stilul activ acoperă și aria-current="true"');
});

test('dist: starea de start a machetei (foi și clădire cu opacity 0) există doar sub .motion-ok; implicit macheta e în starea finală', () => {
  const dir = openBuild();
  const css = builtCss(dir);
  const startRules = css.split('}').filter((chunk) => chunk.includes('data-scene=macheta') && chunk.includes('opacity:0'));
  // ADR-0019, ADR-0021: foile și clădirea (`.bld`) ascunse de la început stau într-o singură regulă (minificatorul le unește).
  assert.ok(startRules.length >= 1, 'regula de start a machetei');
  const hasSelector = (chunk, selector) => chunk.split(',').some((part) => part.trim().split(/\s+/).pop().split('{')[0] === selector);
  assert.ok(startRules.some((chunk) => ['.sheet', '.bld'].every((selector) => hasSelector(chunk, selector))), 'foile și clădirea');
  for (const chunk of startRules) assert.ok(chunk.includes('.motion-ok '), `regulă de start fără .motion-ok: ${chunk}`);
  // scena curată (ADR-0021): în CSS-ul construit nu mai există etichete, legendă, notă sau buton de reluare
  for (const gone of ['.tag', '.legend', '.figure-foot', '.figure-note', '.replay']) {
    assert.ok(!css.split('}').some((chunk) => chunk.includes(`data-scene=macheta] ${gone}`)), `CSS pentru ${gone} a rămas`);
  }
  // HTML-ul servit nu poartă nicio stare de mișcare: poarta (macheta.v1.js) le pune în browser, doar fără reduced-motion
  const home = readFileSync(join(dir, 'index.html'), 'utf8');
  for (const cls of ['motion-ok', 'js-motion', 'is-playing', 'is-done']) {
    assert.ok(!stripElements(home, ['script', 'style']).includes(`class="${cls}`), `${cls} nu e în HTML-ul static`);
  }
});

test('dist: @view-transition doar în prefers-reduced-motion: no-preference, cu antetul numit; fade-ul de pagină pe toate paginile', () => {
  const css = builtCss(openBuild());
  const bodies = mediaBodies(css, /prefers-reduced-motion:\s*no-preference/);
  const withVt = bodies.filter((b) => b.includes('@view-transition'));
  assert.equal(withVt.length, 1, '@view-transition în exact un bloc no-preference');
  assert.match(withVt[0], /@view-transition\s*\{[^}]*navigation:\s*auto/, 'navigation: auto în corpul regulii');
  // nicio apariție în afara blocului: scoțând corpurile no-preference, nu mai rămâne niciuna
  const outside = bodies.reduce((text, b) => text.split(b).join(''), css);
  assert.ok(!outside.includes('@view-transition'), '@view-transition în afara blocului no-preference');
  assert.match(declsForSelectors(withVt[0], ['#navbar']) ?? '', /(^|;)view-transition-name:\s*site-header(;|$)/, 'antetul are view-transition-name');
  assert.ok(withVt[0].includes('::view-transition-old(root)') && withVt[0].includes('::view-transition-new(root)'));
  // duratele sunt tokeni din @theme: ieșirea --t-exit (160 ms), intrarea --t-base (240 ms)
  assert.match(declsForSelectors(withVt[0], ['::view-transition-old(root)']) ?? '', /var\(--t-exit\)/);
  assert.match(declsForSelectors(withVt[0], ['::view-transition-new(root)']) ?? '', /var\(--t-base\)/);
  // v2: fade-ul View Transition e intrarea paginii pe TOATE paginile; nicio regulă nu-l mai oprește (nu există pageEnter)
  assert.ok(!withVt[0].includes(':has('), 'nicio excepție :has(...) de la fade-ul de rădăcină');
  assert.ok(!css.includes('page-enter') && !css.includes('pageEnter'), 'pageEnter scos');
});

test('dist: paginile de servicii au apariții la scroll pe titluri și liste; hero-ul, H1 și formularul de contact rămân statice', () => {
  const dir = openBuild();
  const pages = ['servicii/index.html', ...readdirSync(join(dir, 'servicii'), { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(dir, 'servicii', e.name, 'index.html')))
    .map((e) => `servicii/${e.name}/index.html`)];
  assert.ok(pages.length >= 2, `hub + cel puțin un serviciu: ${pages.join(', ')}`);
  for (const page of pages) {
    const full = stripHtmlComments(readFileSync(join(dir, page), 'utf8'));
    const html = /<main\b[\s\S]*<\/main\b[^>]*>/i.exec(full)?.[0] ?? '';
    assert.ok(html.length > 0, `${page}: <main>`);
    const hero = /<section[^>]*svc-hero[^>]*>[\s\S]*?<\/section\b[^>]*>/i.exec(html);
    assert.ok(hero, `${page}: hero`);
    assert.ok(!hero[0].includes('data-reveal'), `${page}: hero-ul rămâne static (LCP)`);
    for (const h1 of html.matchAll(/<h1\b[^>]*>/gi)) assert.ok(!h1[0].includes('data-reveal'), `${page}: H1 static`);
    const rest = html.replace(hero[0], '');
    const h2s = [...rest.matchAll(/<h2\b[^>]*>/gi)].map((m) => m[0]);
    assert.ok(h2s.length > 0, `${page}: titluri de secțiune`);
    for (const tag of h2s) assert.ok(/\sdata-reveal(?=[\s>])/.test(tag), `${page}: ${tag} cu data-reveal`);
    const lists = [...rest.matchAll(/<(?:ul|ol)\b[^>]*svc-rows[^>]*>/gi)].map((m) => m[0]);
    assert.ok(lists.length > 0, `${page}: liste .svc-rows`);
    // v2: rândurile urcă 12 px (rolul „listă” din planSection), deci fără `data-reveal-y="16"`
    for (const tag of lists) assert.ok(tag.includes('data-reveal-stagger') && !tag.includes('data-reveal-y'), `${page}: ${tag} cu stagger, fără y propriu`);
  }
});

test('dist: /contact/ rămâne complet static (hero cu datele de contact și formularul, folosibile imediat)', () => {
  const html = stripHtmlComments(readFileSync(join(openBuild(), 'contact/index.html'), 'utf8'));
  assert.ok(!html.includes('data-reveal'), 'niciun atribut de apariție pe contact (nici pe formular, nici în interiorul lui)');
});

// Gardă (QA, PR #39, înlocuită în v2): `pageEnter` repornea la sfârșitul tranziției (fade dublu pe paginile legale și 404).
// Cauza dispare: nu mai există `pageEnter` / `.page-enter`; hero-ul e static și intrarea paginii e doar fade-ul View
// Transition. Garda cere: niciun keyframes de intrare de pagină, nicio regulă :active-view-transition pe elemente.
test('dist: fără pageEnter și fără reguli :active-view-transition pe hero (fade-ul View Transition e singura intrare a paginii)', () => {
  const css = builtCss(openBuild());
  for (const gone of ['pageEnter', 'pageEnterShift', 'page-enter']) assert.ok(!css.includes(gone), `${gone} a rămas în CSS-ul construit`);
  assert.ok(!css.includes('active-view-transition'), 'nicio regulă :active-view-transition');
});
