// Ancorele de secțiune nu trebuie să rămână sub antetul fix (NavBar.astro, hide-on-scroll: la scroll în sus reapare).
// Contract pe sursă: regula `section[id]` din global.css scade un offset din --nav-h, iar fiecare secțiune cu id are
// padding sus suficient ca titlul să rămână sub antet la cele patru intervale de lățime (nav-h și padding se schimbă la
// 640 px, iar padding-ul și la 720 px și 960 px). Măsurătoarea reală în browser (antet vs --nav-h): tests/nav-height-browser.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const CSS = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
const COMP_DIR = new URL('../src/components/', import.meta.url);
const SRC_FILES = readdirSync(COMP_DIR).filter((f) => f.endsWith('.astro')).map((f) => [f, readFileSync(new URL(f, COMP_DIR), 'utf8')]);

const REM = 16;
const MIN_GAP = 4; // px între partea de jos a antetului și începutul conținutului secțiunii

function navHeights() {
  const base = CSS.match(/:root\s*{\s*--nav-h:\s*(\d+)px;\s*}/);
  const wide = CSS.match(/@media \(min-width: 640px\)\s*{\s*:root\s*{\s*--nav-h:\s*(\d+)px;/);
  assert.ok(base && wide, '--nav-h trebuie definit în global.css (sub 640 px și de la 640 px)');
  return { narrow: Number(base[1]), wide: Number(wide[1]) };
}

function anchorOffsetPx() {
  const rule = CSS.match(/section\[id\]\s*{\s*scroll-margin-top:\s*max\(0px,\s*calc\(var\(--nav-h\)\s*-\s*([\d.]+)rem\)\);\s*}/);
  assert.ok(rule, 'global.css: lipsește regula `section[id] { scroll-margin-top: max(0px, calc(var(--nav-h) - Xrem)); }`');
  return Number(rule[1]) * REM;
}

/** `--section-lg` din global.css, în px: padding-ul secțiunilor de la 60rem. */
function sectionLgPx() {
  const rule = CSS.match(/--section-lg:\s*([\d.]+)rem/);
  assert.ok(rule, '--section-lg trebuie definit în global.css');
  return Number(rule[1]) * REM;
}

/** Secțiunile cu id din componente: { id, file, py (px, sub md), mdPy (px, de la md), lgPy (px, de la lg) }. */
function sections() {
  const out = [];
  for (const [file, src] of SRC_FILES) {
    for (const m of src.matchAll(/<section\b[^>]*\bid="([\w-]+)"[^>]*>/g)) {
      // #hero e prima secțiune din pagină (la scroll 0 marginea nu contează) și își ia singură padding din --nav-h
      if (m[1] === 'hero') continue;
      const tag = m[0];
      const last = (hit) => (hit.length ? Number(hit[hit.length - 1][1]) * 4 : undefined);
      const base = last([...tag.matchAll(/(?:^|[\s"'])(?:py|pt)-(\d+)(?=[\s"'])/g)]);
      const md = last([...tag.matchAll(/(?:^|[\s"'])md:(?:py|pt)-(\d+)(?=[\s"'])/g)]);
      const py = base;
      assert.ok(py !== undefined, `${file} #${m[1]}: secțiunea trebuie să aibă py-N sau pt-N (padding sus cunoscut)`);
      // Singura formă `lg:` cunoscută e tokenul de secțiune; alta ar trece neverificată, deci pică.
      const lg = [...tag.matchAll(/(?:^|[\s"'])lg:(?:py|pt)-(\S+?)(?=[\s"'])/g)].map((hit) => hit[1]);
      for (const value of lg) assert.equal(value, '(--section-lg)', `${file} #${m[1]}: padding lg: necunoscut`);
      out.push({ id: m[1], file, py, mdPy: md ?? py, lgPy: lg.length ? sectionLgPx() : md ?? py });
    }
  }
  return out;
}

test('ancore: regula section[id] există o singură dată și folosește --nav-h', () => {
  anchorOffsetPx();
  assert.equal([...CSS.matchAll(/section\[id\]\s*{/g)].length, 1);
});

test('ancore: nu se adună dublu (fără scroll-padding-top și fără scroll-margin/scroll-mt pe secțiuni)', () => {
  assert.doesNotMatch(CSS.replace(/\/\*[\s\S]*?\*\//g, ''), /scroll-padding/, 'global.css: scroll-padding (comentariile nu contează)');
  for (const [file, src] of SRC_FILES) {
    assert.doesNotMatch(src, /<section\b[^>]*(?:scroll-mt|scroll-margin|scroll-padding)/, `${file}: scroll-margin pe secțiune`);
    assert.doesNotMatch(src, /scroll-padding/, `${file}: scroll-padding`);
  }
});

test('ancore: titlul fiecărei secțiuni cu id rămâne sub antet la toate lățimile (antet vizibil, deci ambele direcții de scroll)', () => {
  const { narrow, wide } = navHeights();
  const offset = anchorOffsetPx();
  const secs = sections();
  // țintele cunoscute de pe pagina principală și din antet trebuie să fie secțiuni cu id
  for (const id of ['contact']) {
    assert.ok(secs.some((s) => s.id === id), `lipsește <section id="${id}">`);
  }
  for (const s of secs.filter((x) => x.id === 'contact')) {
    assert.equal(s.lgPy, sectionLgPx(), `${s.file} #contact: de la 60rem padding-ul e --section-lg (lg:py-(--section-lg))`);
  }
  const bands = [
    ['sub 640 px', narrow, (s) => s.py, 4 * REM],
    ['640–719 px', wide, (s) => s.py, 4 * REM],
    ['720–959 px (pragul `md` din @theme)', wide, (s) => s.mdPy, 4 * REM],
    // De la 60rem, secțiunile au --section-lg (8,5 rem), ca restul paginii: golul crește cu aceeași diferență.
    ['de la 960 px (pragul `lg`)', wide, (s) => s.lgPy, 5 * REM],
  ];
  for (const s of secs) {
    for (const [label, nav, pad, maxGap] of bands) {
      const margin = Math.max(0, nav - offset);
      const gap = margin + pad(s) - nav; // distanța dintre antet și conținutul secțiunii după salt
      assert.ok(gap >= MIN_GAP, `${s.file} #${s.id} ${label}: doar ${gap}px sub antet (cer ${MIN_GAP}px)`);
      // și fără gol exagerat sub antet (padding-ul propriu al secțiunii e deja 4–8,5 rem)
      assert.ok(gap <= maxGap,`${s.file} #${s.id} ${label}: gol de ${gap}px sub antet`);
    }
  }
});

test('ancore: butonul din antet duce la #contact, care e o secțiune', () => {
  const nav = SRC_FILES.find(([f]) => f === 'NavBar.astro')[1];
  assert.match(nav, /`\$\{homePath\(lang\)\}#contact`/);
  assert.ok(sections().some((s) => s.id === 'contact'));
});
