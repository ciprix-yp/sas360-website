// Ajutoare pentru garda WCAG 2.2.2 (ADR-0014) și pentru blocul `prefers-reduced-motion` din CSS-ul construit.
// Fără sufixul .test.mjs: se importă din motion-system.test.mjs (pe fișierele reale), din motion-guard.test.mjs (pe fixture-uri
// în memorie) și din dist-styles-build.mjs. Toate expresiile regulate sunt literale (niciun RegExp din șiruri dinamice).

// `infinite` ca cuvânt întreg, dar și lipit de `_` (clase arbitrare Tailwind: `animate-[spin_1s_linear_infinite]`): se cer doar
// litere în jur, nu `\b` (care consideră `_` literă).
const INFINITE_WORD = /(?<![A-Za-z])infinite(?![A-Za-z])/i;
const hasInfiniteWord = (text) => INFINITE_WORD.test(text);

/**
 * Clasele Tailwind care repetă o animație la nesfârșit, ca tokenuri întregi: `animate-spin|ping|pulse|bounce` (cu sau fără
 * variante: `hover:animate-spin`, `!animate-ping`) și clasele arbitrare `animate-[… infinite]`, `[animation:… infinite]`,
 * `[animation-iteration-count:infinite]`. `animate-spinner`, `no-animate-spin` sau textul paginii nu se raportează.
 * @param {string} text
 * @returns {string[]}
 */
export function tailwindInfiniteClasses(text) {
  const found = [];
  for (const m of text.matchAll(/(?<![\w-])animate-(?:spin|ping|pulse|bounce)(?![\w-])/g)) found.push(m[0]);
  for (const m of text.matchAll(/(?<![\w-])animate-\[[^\]\s]*(?<![A-Za-z])infinite(?![A-Za-z])[^\]\s]*\]/gi)) found.push(m[0]);
  for (const m of text.matchAll(/(?<![\w-])\[animation(?:-iteration-count)?:[^\]\s]*(?<![A-Za-z])infinite(?![A-Za-z])[^\]\s]*\]/gi)) found.push(m[0]);
  return found;
}

/**
 * `infinite` în CSS: pe tot textul, fără comentariile de bloc. În CSS nu există text de pagină, deci orice `infinite`
 * (în `animation`, `animation-iteration-count`, o variabilă `--iter: infinite` sau o temă `--animate-*`) e o încălcare.
 * @param {string} css
 */
export const cssHasInfinite = (css) => hasInfiniteWord(css.replace(/\/\*[\s\S]*?\*\//g, ''));

/**
 * `infinite` în cod JS/TS: `iterations: Infinity` (Web Animations API) sau `animation = "… infinite"`,
 * `animationIterationCount = "infinite"` (sau `:` în obiect).
 * Limite acceptate (nu se prind): `setProperty('animation…', '…infinite')` și `Number.POSITIVE_INFINITY`.
 * @param {string} js
 */
export const jsHasInfinite = (js) =>
  /iterations\s*:\s*Infinity/.test(js) || /animation(?:IterationCount)?\s*[=:]\s*['"`][^'"`]*(?<![A-Za-z])infinite(?![A-Za-z])/i.test(js);

/** Textul dintre acolade echilibrate, începând cu `{` de la `openIdx`. */
function braced(text, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return text.slice(openIdx + 1, i);
  }
  return text.slice(openIdx + 1);
}

/**
 * Contextele dintr-o sursă `.astro`, separate după limbaj. Textul paginii (inclusiv cuvântul „infinite”) nu intră.
 * - `css`: corpurile `<style>`, valorile `style="…"` / `style='…'` și expresiile `style={…}`;
 * - `js`: corpurile `<script>`.
 * @param {string} astro
 * @returns {{ css: string[], js: string[] }}
 */
export function astroContexts(astro) {
  const css = [];
  const js = [];
  // Frontmatter-ul (între `---`) se scanează ca JS: `const s = { animation: "x 1s infinite" }; … <div style={s}>`.
  // Pe lângă regulile din `jsHasInfinite`, un literal de șir din frontmatter se semnalează când are `infinite` ca cuvânt
  // întreg ȘI o durată de animație: numerică (`1s`, `.3s`, `200ms`) sau token CSS (`var(--t-base)`, `calc(var(--t-base) * 2)`):
  // forma `const anim = "x 1s infinite"; … style={anim}`. Textul românesc fără durată („Posibilități infinite”) nu se semnalează.
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(astro);
  if (fm) {
    js.push(fm[1]);
    for (const lit of fm[1].matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)) {
      const hasDuration = /(?<![\w.])(?:\d+\.?\d*|\.\d+)m?s(?![A-Za-z])/.test(lit[2]) || lit[2].includes('var(--');
      if (hasInfiniteWord(lit[2]) && hasDuration) css.push(lit[2]);
    }
  }
  // Tagul de final acceptă spații sau atribute înainte de `>` (`</script >`), ca la parserul HTML.
  for (const m of astro.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\b[^>]*>/gi)) css.push(m[1]);
  for (const m of astro.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)) js.push(m[1]);
  for (const m of astro.matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) css.push(m[1] ?? m[2]);
  for (const m of astro.matchAll(/\sstyle\s*=\s*\{/gi)) css.push(braced(astro, m.index + m[0].length - 1));
  return { css, js };
}

/**
 * Încălcările gărzii „fără animații infinite” pentru un fișier (`src/**` sau `public/js/**`).
 * @param {string} file calea (extensia hotărăște contextul)
 * @param {string} text conținutul
 * @returns {string[]}
 */
export function infiniteOffenders(file, text) {
  const offenders = tailwindInfiniteClasses(text).map((cls) => `${file}: ${cls}`);
  const bad = () => offenders.push(`${file}: infinite`);
  if (file.endsWith('.css') && cssHasInfinite(text)) bad();
  if (file.endsWith('.ts') || file.endsWith('.js')) {
    if (jsHasInfinite(text)) bad();
  }
  if (file.endsWith('.astro')) {
    const { css, js } = astroContexts(text);
    if (css.some(cssHasInfinite) || js.some(jsHasInfinite)) bad();
  }
  return offenders;
}

/**
 * Corpurile (între acolade, echilibrate) blocurilor @media ale căror condiții se potrivesc cu `headPattern`
 * (fără flag `g`/`y`; potrivirea e fără stare).
 * @param {string} css
 * @param {RegExp} headPattern aplicat pe textul dintre `@media` și `{`
 * @returns {string[]}
 */
export function mediaBodies(css, headPattern) {
  const bodies = [];
  for (const head of css.matchAll(/@media([^{]*)\{/g)) {
    if (head[1].search(headPattern) === -1) continue;
    let depth = 1;
    let i = head.index + head[0].length;
    const start = i;
    for (; i < css.length && depth > 0; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') depth--;
    }
    bodies.push(css.slice(start, i - 1));
  }
  return bodies;
}

/**
 * Sistemul de mișcare v2: în afara lui `@theme`, CSS-ul nu are `cubic-bezier(` și nicio durată/întârziere literală în
 * `transition` / `animation` (nici `*-duration`, `*-delay`, `*-timing-function`), nicio durată nenulă într-o proprietate custom
 * (`--x: 380ms`) și nicio curbă-cuvânt (`ease`, `ease-in`, `ease-out`, `ease-in-out`); în .astro, nici clasele Tailwind
 * `duration-N`, `delay-N`, `ease-in|out|in-out`. Se folosesc tokenii (`var(--t-base)`, `var(--ease-signature)`).
 * Acceptat: `0s` / `0ms`, `0.01ms` (reduced-motion), `linear` și valori `var(...)`. Fără excepție pentru `animation-timeline`
 * (nimic din src/ nu o folosește).
 * `css` e CSS pur sau sursa .astro (se verifică tot textul fără comentarii: textul paginii nu conține proprietăți CSS).
 * @param {string} where  eticheta fișierului, pentru mesaj
 * @param {string} css
 * @returns {string[]}  `fișier: declarație` pentru fiecare încălcare
 */
export function literalMotionOffenders(where, css) {
  let text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const isAstro = where.endsWith('.astro');
  // În .astro: comentariile HTML și cele `//` (JS din frontmatter / <script>) nu sunt cod; `(?<!:)` lasă în pace `https://`.
  if (isAstro) {
    // Repetat până la stabilizare: `<!<!-- x -->-- y -->` nu lasă un comentariu nou după o trecere (CodeQL js/incomplete-multi-character-sanitization).
    for (let prev = ''; prev !== text; ) {
      prev = text;
      text = text.replace(/<!--[\s\S]*?-->/g, '');
    }
    // `//` e comentariu doar în frontmatter și în <script>; în <style> (CSS) NU: `url(//x.test/a.png);transition:opacity .3s` pe un
    // rând ar ascunde încălcarea (review MINOR 4). Se taie numai în cele două contexte JS.
    const stripSlashes = (code) => code.replace(/(?<!:)\/\/.*/g, '');
    text = text.replace(/^---\r?\n[\s\S]*?\r?\n---/, stripSlashes).replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script\b[^>]*>)/gi, (_, open, body, close) => open + stripSlashes(body) + close);
  }
  // scoate blocurile @theme (sursa tokenilor)
  for (let at = text.indexOf('@theme'); at !== -1; at = text.indexOf('@theme')) {
    const open = text.indexOf('{', at);
    if (open === -1) break;
    text = text.slice(0, at) + text.slice(open + 1 + braced(text, open).length + 1);
  }
  const found = [];
  const TIME = /(?<![\w.-])(?:\d+\.?\d*|\.\d+)m?s(?![\w-])/g;
  const nonZeroTimes = (value) => (value.match(TIME) ?? []).filter((t) => !/^0*\.?0+m?s$/.test(t) && t !== '0.01ms' && t !== '.01ms');
  // Curbele-cuvânt (`ease`, `ease-in`, …) sunt curbe literale: se folosește `var(--ease-signature)` / `var(--ease-exit)`.
  // `--ease-signature` nu se prinde (precedat de `-`); `linear` și `steps()` rămân permise.
  const KEYWORD_CURVE = /(?<![\w-])ease(?:-in-out|-in|-out)?(?![\w-])/;
  for (const m of text.matchAll(/(?<![\w-])(transition|animation)(-duration|-delay|-timing-function)?\s*:\s*([^;}]+)/g)) {
    const value = m[3];
    if (m[2] !== '-timing-function' && nonZeroTimes(value).length > 0) found.push(`${where}: ${m[0].trim()}`);
    else if (m[2] !== '-duration' && m[2] !== '-delay' && KEYWORD_CURVE.test(value)) found.push(`${where}: ${m[0].trim()}`);
  }
  // Durate literale puse în proprietăți custom (`.p{--menu-in: 380ms; transition: transform var(--menu-in)}`): tokenii stau în @theme.
  for (const m of text.matchAll(/(?<![\w-])--[\w-]+\s*:\s*([^;}]+)/g)) {
    if (nonZeroTimes(m[1]).length > 0) found.push(`${where}: ${m[0].trim()}`);
  }
  for (const m of text.matchAll(/cubic-bezier\(/g)) found.push(`${where}: cubic-bezier( literal la ${m.index}`);
  // Clasele Tailwind de mișcare din atributele `class` (`duration-300`, `delay-150`, `ease-in-out`, cu variante `md:`/`!`).
  if (isAstro) {
    for (const attr of text.matchAll(/\sclass(?::list)?\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/g)) {
      for (const raw of (attr[1] ?? attr[2] ?? attr[3]).split(/\s+/)) {
        const tok = raw.replace(/^[\s'"`[{,]+|[\s'"`\]},]+$/g, '');
        const cls = tok.slice(tok.lastIndexOf(':') + 1);
        // `duration-[300ms]` / `delay-[.2s]` (valoare arbitrară; parantezea de final a fost tăiată mai sus); `duration-[var(--t-base)]` e token, deci permis.
        if (/^!?(?:duration-\d+|delay-\d+|ease-(?:in|out|in-out))$/.test(cls) || /^!?(?:duration|delay)-\[(?!.*var\()/.test(cls)) found.push(`${where}: class ${tok}`);
      }
    }
  }
  // Durate GSAP literale în cod: `duration: 0.7`, `delay: 0.2`, `stagger: 0.08` în loc de REVEAL/MEDIA/MOTION. Doar în .ts/.js și în
  // blocurile <script> din .astro; fișierele machetei (`macheta-*.js`, ADR-0014/0021) și obiectele MOTION/CHOREO/REVEAL/MEDIA (sursa) sunt excepții.
  const codeBlocks = isAstro ? [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => m[1]) : /\.(?:ts|js)$/.test(where) && !/(?:^|\/)macheta-[^/]*\.js$/.test(where) ? [text.replace(/(?<!:)\/\/.*/g, '')] : [];
  for (const block of codeBlocks) {
    let code = block;
    // Excepțiile sunt legate de fișier: obiectele sursă doar în src/lib/motion-system.ts; `new Lenis({ duration })` (inerția
    // scroll-ului, nu o animație de element, fără token) doar în src/layouts/BaseLayout.astro. În altă parte rămân încălcări.
    const exempt = [];
    if (/(?:^|\/)src\/lib\/motion-system\.ts$/.test(where)) exempt.push(/\bconst (?:MOTION|CHOREO|REVEAL|MEDIA)\s*=\s*\{/);
    if (/(?:^|\/)src\/layouts\/BaseLayout\.astro$/.test(where)) exempt.push(/\bnew Lenis\(\s*\{/);
    for (const pattern of exempt) {
      for (let at = code.search(pattern); at !== -1; at = code.search(pattern)) {
        const open = code.indexOf('{', at);
        code = code.slice(0, at) + code.slice(open + 1 + braced(code, open).length + 1);
      }
    }
    for (const m of code.matchAll(/(?<![\w$.-])(?:duration|delay|stagger)\s*:\s*(?:\d+\.?\d*|\.\d+)(?![\w.])/g)) {
      if (Number(m[0].split(':')[1]) !== 0) found.push(`${where}: ${m[0]}`);
    }
  }
  return found;
}

// `::before` / `::after` devin `:before` / `:after`, ca testul să nu pice dacă minificatorul schimbă forma.
const normalizeSelector = (s) =>
  s.replace(/\[data-astro-cid-[a-z0-9]+\]/g, '').replace(/\s+/g, ' ').trim().replace(/^::(before|after)$/, ':$1');

/**
 * Declarațiile primei reguli (fără imbricări) din `body` a cărei listă de selectori, despărțită la virgulă, le conține pe toate
 * cele din `required` (`a, b { … }` se recunoaște). `null` dacă nicio regulă nu se potrivește.
 * Nu e suportat `:is(a, b)` (virgula dinăuntru ar rupe lista); selectorii ceruți trebuie să fie simpli.
 * @param {string} body
 * @param {string[]} required
 * @returns {string | null}
 */
export function declsForSelectors(body, required) {
  const wanted = required.map(normalizeSelector);
  for (const rule of body.split('}')) {
    const brace = rule.indexOf('{');
    if (brace === -1) continue;
    const list = rule.slice(0, brace).split(',').map(normalizeSelector);
    if (wanted.every((s) => list.includes(s))) return rule.slice(brace + 1);
  }
  return null;
}

/**
 * Declarațiile regulii de sub `@media (prefers-reduced-motion: reduce)` care acoperă toți selectorii ceruți, indiferent dacă
 * stau într-o regulă cu virgulă (`*, :before, :after { … }`) sau într-una singură. Merge și cu `reduce), print`.
 * @param {string} css
 * @param {string[]} required
 * @returns {string | null}
 */
export function reducedMotionDecls(css, required) {
  for (const body of mediaBodies(css, /prefers-reduced-motion:\s*reduce/)) {
    const decls = declsForSelectors(body, required);
    if (decls !== null) return decls;
  }
  return null;
}
