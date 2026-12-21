// Poarta e2e de sincronizare a mișcării (ADR-0025). Locală, nu în CI: `pnpm build && pnpm test:motion`.
// Servește `dist/` pe 127.0.0.1 (port liber ales automat), derulează cu ~500 px/s (rotiță 125 px / 250 ms), DPR 1,
// și măsoară ce vede utilizatorul. Iese cu cod 1 dacă un prag nu e respectat.
// Praguri: text înaintea H2-ului secțiunii <= 33 ms (vezi LIMITS); elemente vizibile simultan pornesc la <= 300 ms unul de altul;
// golul „în ecran, dar invizibil” <= 300 ms; reduced-motion: nimic ascuns; 0 erori JS.
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = join(ROOT, 'dist');
const PAGES = ['/', '/servicii/', '/servicii/arhitectura/', '/servicii/topografie/', '/tehnologii/', '/workshopuri/', '/implicare-sociala/'];
const VIEWPORTS = [[390, 844], [1440, 900]];
// leadMs = 2 cadre la 60 Hz. Cu 100 ms nu s-ar prinde un text pornit cu 0,2 s înaintea titlului: cu `power4.out` titlul ajunge la
// opacitate 0,5 în ~80 ms, deci diferența măsurată e 50-83 ms (mutația „text la −0,2 s”). Pe build-ul curent diferența e 0.
const LIMITS = { leadMs: 33, pairMs: 300, gapMs: 300 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : null,
    process.platform === 'linux' ? '/usr/bin/google-chrome' : null,
    process.platform === 'linux' ? '/usr/bin/google-chrome-stable' : null,
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}

const chrome = findChrome();
if (!chrome) {
  console.error('motion-sync: nu găsesc Chrome. Setează CHROME_PATH la executabilul Chrome (macOS: /Applications/Google Chrome.app/Contents/MacOS/Google Chrome; Linux: google-chrome).');
  process.exit(2);
}
if (!existsSync(join(DIST, 'index.html'))) {
  console.error('motion-sync: lipsește dist/. Rulează întâi `pnpm build`.');
  process.exit(2);
}
const { default: puppeteer } = await import('puppeteer-core');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain' };

// Server static minim, doar pe bucla locală; calea e normalizată și închisă în dist/ (fără ieșire din director).
const server = http.createServer((req, res) => {
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch { res.writeHead(400).end(); return; }
  let file = normalize(join(DIST, rel));
  if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  let status = 200;
  if (!existsSync(file)) { file = join(DIST, '404.html'); status = 404; }
  res.writeHead(status, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}`;

const errors = [];
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-first-run', '--hide-scrollbars'] });

async function open(path, [w, h], reduced = false) {
  const page = await browser.newPage();
  const tag = `${path}@${w}${reduced ? ' reduced' : ''}`;
  page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console: ${m.text()}`); });
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: w < 800, hasTouch: w < 800 });
  if (reduced) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(BASE + path, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await sleep(1500);
  return page;
}

async function scrollDown(page, [w, h]) {
  await page.mouse.move(w / 2, h / 2);
  for (let i = 0; i < 200; i++) {
    await page.mouse.wheel({ deltaY: 125 });
    await sleep(250);
    if (await page.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 2)) break;
  }
  await sleep(1800);
}

// Proba din pagină: pe fiecare cadru, pentru elementele ascunse la start, momentul intrării în ecran, al primei opacități
// vizibile (> 0,02) și al opacității >= 0,5; la fel pentru cortinele fotografiilor (scaleY < 0,98).
function probe() {
  const main = document.querySelector('main') ?? document.body;
  const secs = [...main.querySelectorAll('section')];
  const eff = (el) => { let o = 1; for (let e = el; e && e !== main.parentElement; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
  const inVp = (el) => { const b = el.getBoundingClientRect(); return b.height > 0 && b.top < innerHeight && b.bottom > 0; };
  const recs = [];
  const seen = new Set();
  const add = (el, kind) => {
    if (seen.has(el)) return;
    seen.add(el);
    recs.push({ el, kind, sec: secs.indexOf(el.closest('section')), tIn: null, tStart: null, t05: null, hid: eff(el) < 0.02, vFirst: null });
  };
  main.querySelectorAll('h1,h2').forEach((e) => add(e, e.tagName === 'H2' ? 'h2' : 'h1'));
  main.querySelectorAll('p,li,h3,h4,figcaption,dd,blockquote').forEach((e) => { if (!e.closest('nav,header,footer')) add(e, 'text'); });
  const cval = (c) => { const t = getComputedStyle(c).transform; return t === 'none' ? 0 : new DOMMatrix(t).d; };
  const curt = [...main.querySelectorAll('.photo')].map((ph) => ({ ph, c: ph.querySelector('.photo-curtain'), sec: secs.indexOf(ph.closest('section')), tIn: null, tCs: null, hid: false })).filter((x) => x.c);
  for (const c of curt) c.hid = cval(c.c) > 0.98;
  let alive = true; let tEnd = 0;
  const loop = (t) => {
    if (!alive) return;
    tEnd = t;
    const now = new Map();
    for (const r of recs) {
      if (!inVp(r.el)) continue;
      if (r.tIn === null) r.tIn = t;
      const o = eff(r.el);
      now.set(r, o);
      if (r.hid) {
        if (r.tStart === null && o > 0.02) r.tStart = t;
        if (r.t05 === null && o >= 0.5) r.t05 = t;
      }
    }
    // text vizibil (>= 0,5) cât H2-ul aceleiași secțiuni e în ecran și încă sub 0,5
    for (const h of recs) {
      if (h.kind !== 'h2' || !h.hid || h.t05 !== null || h.sec < 0 || !now.has(h)) continue;
      for (const [r, o] of now) if (r.kind === 'text' && r.sec === h.sec && o >= 0.5 && r.vFirst === null) r.vFirst = t;
    }
    for (const c of curt) {
      const b = c.ph.getBoundingClientRect();
      if (!(b.height > 0 && b.top < innerHeight && b.bottom > 0)) continue;
      if (c.tIn === null) c.tIn = t;
      if (c.hid && c.tCs === null && cval(c.c) < 0.98) c.tCs = t;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  window.__stop = () => {
    alive = false;
    return {
      tEnd,
      recs: recs.map((r) => ({ kind: r.kind, sec: r.sec, tIn: r.tIn, tStart: r.tStart, t05: r.t05, hid: r.hid, vFirst: r.vFirst, txt: r.el.textContent.trim().slice(0, 24) })),
      curt: curt.map((c) => ({ sec: c.sec, hid: c.hid, tIn: c.tIn, tCs: c.tCs })),
    };
  };
}

function analyse(d) {
  const recs = d.recs.filter((r) => r.kind !== 'h1' || r.hid);
  const started = recs.filter((r) => r.hid && r.tStart !== null);
  // golul „în ecran, dar invizibil”
  let gap = 0; let gapWho = '-';
  for (const r of started) if (r.tIn !== null && r.tStart - r.tIn > gap) { gap = r.tStart - r.tIn; gapWho = `${r.kind}:${r.txt}`; }
  for (const c of d.curt) if (c.hid && c.tCs !== null && c.tIn !== null && c.tCs - c.tIn > gap) { gap = c.tCs - c.tIn; gapWho = 'media'; }
  // text înaintea H2-ului secțiunii
  let lead = 0; let leadWho = '-';
  for (const r of recs) {
    if (r.kind !== 'text' || r.vFirst === null || !r.hid) continue;
    const h2 = recs.find((h) => h.kind === 'h2' && h.sec === r.sec && h.hid);
    const l = (h2?.t05 ?? d.tEnd) - r.vFirst;
    if (l > lead) { lead = l; leadWho = r.txt; }
  }
  // perechi: e era deja în ecran (ascuns) când f a pornit; e pornește cel mult pairMs după f
  const all = [
    ...started.map((r) => ({ tIn: r.tIn, tS: r.tStart, k: `${r.kind}:${r.txt}` })),
    ...d.curt.filter((c) => c.hid && c.tCs !== null).map((c) => ({ tIn: c.tIn, tS: c.tCs, k: `media(s${c.sec})` })),
  ];
  let pair = 0; let pairWho = '-';
  for (const e of all) for (const f of all) if (e !== f && e.tIn !== null && e.tIn <= f.tS && f.tS < e.tS && e.tS - f.tS > pair) { pair = e.tS - f.tS; pairWho = `${f.k} -> ${e.k}`; }
  return { animated: started.length + d.curt.filter((c) => c.hid && c.tCs !== null).length, lead: Math.round(lead), leadWho, pair: Math.round(pair), pairWho, gap: Math.round(gap), gapWho };
}

const failures = [];
const rows = [];
for (const vp of VIEWPORTS) {
  for (const path of PAGES) {
    const page = await open(path, vp);
    await page.evaluate(probe);
    await scrollDown(page, vp);
    const m = analyse(await page.evaluate(() => window.__stop()));
    await page.close();
    rows.push({ path, w: vp[0], ...m });
    const where = `${path}@${vp[0]}`;
    if (m.lead > LIMITS.leadMs) failures.push(`${where}: text înaintea H2 cu ${m.lead} ms (> ${LIMITS.leadMs}): ${m.leadWho}`);
    if (m.pair > LIMITS.pairMs) failures.push(`${where}: pornire simultană la ${m.pair} ms (> ${LIMITS.pairMs}): ${m.pairWho}`);
    if (m.gap > LIMITS.gapMs) failures.push(`${where}: gol „în ecran, dar invizibil” ${m.gap} ms (> ${LIMITS.gapMs}): ${m.gapWho}`);
  }
}

// reduced-motion: nimic ascuns, nimic cu `js-motion`
for (const vp of VIEWPORTS) {
  for (const path of PAGES) {
    const page = await open(path, vp, true);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await sleep(1200);
    const r = await page.evaluate(() => ({
      jsMotion: document.documentElement.classList.contains('js-motion'),
      hidden: [...document.querySelectorAll('main *')].filter((e) => {
        let o = 1;
        for (let x = e; x; x = x.parentElement) o *= +getComputedStyle(x).opacity;
        return o < 0.99 && e.getBoundingClientRect().height > 0 && getComputedStyle(e).visibility !== 'hidden' && /^(H[1-6]|P|LI|FIGURE|IMG|A|UL|OL)$/.test(e.tagName);
      }).length,
      curtains: [...document.querySelectorAll('.photo-curtain')].filter((e) => { const t = getComputedStyle(e).transform; return (t === 'none' ? 1 : new DOMMatrix(t).d) > 0.01 && getComputedStyle(e).opacity !== '0'; }).length,
    }));
    await page.close();
    rows.push({ path, w: vp[0], reduced: true, ...r });
    if (r.hidden || r.curtains || r.jsMotion) failures.push(`${path}@${vp[0]} reduced-motion: ${r.hidden} elemente ascunse, ${r.curtains} cortine, js-motion=${r.jsMotion}`);
  }
}

await browser.close();
// `close()` așteaptă conexiunile keep-alive rămase deschise: se închid explicit, ca procesul să se termine singur.
server.closeAllConnections();
await new Promise((ok) => server.close(ok));

console.log('pagină | lățime | animate | text-înaintea-H2 ms | pereche ms | gol ms');
for (const r of rows.filter((x) => !x.reduced)) console.log(`${r.path} | ${r.w} | ${r.animated} | ${r.lead} (${r.leadWho}) | ${r.pair} (${r.pairWho}) | ${r.gap} (${r.gapWho})`);
for (const r of rows.filter((x) => x.reduced)) console.log(`${r.path} | ${r.w} | reduced-motion | ascunse ${r.hidden}, cortine ${r.curtains}, js-motion ${r.jsMotion}`);
console.log(`erori JS: ${errors.length}`);
for (const e of errors) { console.log(`  ${e}`); failures.push(`eroare JS: ${e}`); }
if (failures.length) {
  console.error(`\nmotion-sync: PICAT (${failures.length})`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('\nmotion-sync: OK');
// Plasă de siguranță: orice mâner rămas (proces Chrome, socket) nu mai ține procesul în viață după „OK”.
process.exit(0);
