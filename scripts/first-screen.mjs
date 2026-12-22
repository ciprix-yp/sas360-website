// Poarta e2e „hero + CTA în primul ecran” (ADR-0029): `pnpm build && pnpm test:screen`; rulează și în CI (jobul `test`).
// Argument opțional: alt director `dist/`. Servește build-ul pe 127.0.0.1 și iese cu cod 1 dacă o regulă nu e respectată.
// Reguli sub 60rem: baza CTA principal (la Contact, telefonul) <= înălțime − 12; scrollX = 0; CLS <= 0,01 pe Acasă;
// tabla machetei nu iese sub hero (și fără `cqh`/`cqw`, ca în Safari 15); firimitura are ținta >= 44 px.
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = resolve(process.argv[2] ?? join(ROOT, 'dist'));
const PAGES = ['/', '/servicii/', '/servicii/arhitectura/', '/servicii/topografie/', '/tehnologii/', '/workshopuri/', '/implicare-sociala/', '/contact/'];
// Plaja susținută (ADR-0029), lățime sub 960: portret de la 320 lățime și 480 înălțime; orizontală: 480–567 de la 360
// înălțime, 568–739 de la 320, 740–959 de la 300. Ce e în afara ei lipsește intenționat de aici (limitele cunoscute, cu
// cifre, sunt în ADR): 480–567 sub 360 înălțime și, pe unele subpagini, 480×360, 568–639×320 și 480×300.
// BANDS: mărimile dintre pragurile CSS, unde o regulă greșită nu se vede la mărimile uzuale.
const BANDS = '740x321 740x354 740x360 740x361 844x330 844x331 568x321 568x335 320x500 320x533 320x544 320x545 360x481 568x320 360x500 720x330';
const SIZES = `360x560 375x553 393x659 440x800 768x950 844x340 667x325 320x568 412x732 959x600 ${BANDS}`;
const HOME_SIZES = '740x300 720x360 932x430 956x390 375x481 375x600';
const CLS_SIZES = { '/': '320x568 344x700 360x560 375x553 390x664 393x659 412x732', '/workshopuri/': '360x553 360x560' };
// Acasă: butonul și linkul din hero stau pe același rând
const SAME_ROW = ['360x560', '375x553'];
// Acasă fără `cqh`: baza butonului rămâne în primul ecran și în browserele fără unități de container
const BARE_CTA = ['320x568', '375x553', '375x667', '414x720'];
const list = (s) => s.split(' ').map((v) => v.split('x').map(Number));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = [
  process.env.CHROME_PATH,
  process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : null,
  process.platform === 'linux' ? '/usr/bin/google-chrome' : null,
  process.platform === 'linux' ? '/usr/bin/google-chrome-stable' : null,
].filter(Boolean).find((p) => existsSync(p));
if (!chrome || !existsSync(join(DIST, 'index.html'))) {
  console.error(chrome ? 'first-screen: lipsește dist/. Rulează întâi `pnpm build`.' : 'first-screen: nu găsesc Chrome. Setează CHROME_PATH.');
  process.exit(2);
}
const { default: puppeteer } = await import('puppeteer-core');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2' };
// Calea e normalizată și închisă în dist/. La măsurarea CLS fonturile întârzie 2 s: Chrome ține prima pictare după fonturile
// preîncărcate, iar sub acest prag schimbarea font de rezervă → font web nu se vede.
let fontDelay = 0;
const server = http.createServer(async (req, res) => {
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch { res.writeHead(400).end(); return; }
  let file = normalize(join(DIST, rel));
  if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { res.writeHead(404).end(); return; }
  if (extname(file) === '.woff2' && fontDelay) await sleep(fontDelay);
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-first-run', '--hide-scrollbars'] });
const failures = [];
let checks = 0;
const check = (ok, message) => { checks++; if (!ok) failures.push(message); };

async function open(path, width, height) {
  const page = await browser.newPage();
  await page.setCacheEnabled(false);
  await page.setViewport({ width, height, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument(() => {
    globalThis.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) globalThis.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto(BASE + path, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  // `innerWidth` se actualizează înaintea regulilor media: se așteaptă confirmarea matchMedia și 3 cadre, altfel se citește mărimea veche
  await page.waitForFunction((w, h) => matchMedia(`(width: ${w}px) and (height: ${h}px)`).matches, {}, width, height);
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok)))));
  await sleep(150);
  return page;
}

const measure = (page) => page.evaluate(() => {
  const cta = location.pathname === '/contact/'
    ? document.querySelector('.svc-hero a[href^="tel:"]')
    : (document.querySelector('[data-cta-loc="hero"]') ?? document.querySelector('.svc-hero .svc-actions .btn'));
  const bottom = cta ? cta.getBoundingClientRect().bottom : null;
  scrollTo(500, 0);
  // Pe mobil emulat, `scrollX` rămâne 0 (fereastra se lărgește după conținut): se compară și lățimea documentului.
  const x = Math.max(scrollX, document.documentElement.scrollWidth - document.documentElement.clientWidth, innerWidth - visualViewport.width);
  scrollTo(0, 0);
  const stage = document.querySelector('.hero .macheta-stage')?.getBoundingClientRect();
  const hero = document.querySelector('.hero')?.getBoundingClientRect();
  const crumb = document.querySelector('.svc-crumb');
  let crumbOk = null;
  if (crumb) {
    const b = crumb.getBoundingClientRect();
    const cx = b.left + b.width / 2;
    const cy = b.top + b.height / 2;
    crumbOk = [-21.5, 21.5].every((dy) => crumb.contains(document.elementFromPoint(cx, cy + dy)));
  }
  const [first, second] = [...(document.querySelector('.hero .hero-cta')?.children ?? [])].map((el) => el.getBoundingClientRect());
  const sameRow = Boolean(first && second && second.top < first.bottom && first.top < second.bottom);
  return { bottom, x, overflow: stage ? stage.bottom - hero.bottom : null, crumbOk, sameRow, cls: globalThis.__cls };
});

/** Șterge regulile care depind de `cqh`/`cqw`, ca un browser fără unități de container. */
const dropContainerRules = (page) => page.evaluate(() => {
  let n = 0;
  const walk = (owner) => {
    for (let i = owner.cssRules.length - 1; i >= 0; i--) {
      const rule = owner.cssRules[i];
      if (/cq[hw]/.test(rule.conditionText ?? '')) { owner.deleteRule(i); n++; } else if (rule.cssRules?.length) walk(rule);
    }
  };
  for (const sheet of document.styleSheets) walk(sheet);
  return n;
});

try {
  for (const path of PAGES) {
    const extra = { '/': HOME_SIZES, '/servicii/arhitectura/': '740x300', '/servicii/topografie/': '740x300' }[path];
    const sizes = `${SIZES} ${extra ?? ''} ${path === '/' ? BARE_CTA.join(' ') : ''}`.trim().split(/\s+/);
    for (const [w, h] of list([...new Set(sizes)].join(' '))) {
      const page = await open(path, w, h);
      const m = await measure(page);
      const at = `${path} ${w}x${h}`;
      check(m.bottom !== null && m.bottom <= h - 12, `${at}: baza CTA ${m.bottom === null ? 'lipsește' : Math.round(m.bottom)} > ${h - 12}`);
      check(m.x === 0, `${at}: scrollX ${m.x}`);
      if (m.crumbOk !== null) check(m.crumbOk, `${at}: ținta .svc-crumb sub 44 px`);
      if (path === '/') {
        check(m.overflow !== null && m.overflow <= 1, `${at}: tabla iese ${Math.round(m.overflow)} px sub .hero`);
        check((await dropContainerRules(page)) > 0, `${at}: nicio regulă cqh de dezactivat`);
        await sleep(100);
        const bare = await measure(page);
        check(bare.overflow !== null && bare.overflow <= 1, `${at} fără cqh: tabla iese ${Math.round(bare.overflow)} px sub .hero`);
        if (BARE_CTA.includes(`${w}x${h}`)) check(bare.bottom !== null && bare.bottom <= h - 12, `${at} fără cqh: baza CTA ${Math.round(bare.bottom)} > ${h - 12}`);
        if (SAME_ROW.includes(`${w}x${h}`)) check(m.sameRow, `${at}: butonul și linkul nu sunt pe același rând`);
      }
      await page.close();
    }
  }
  fontDelay = 2000;
  for (const [path, sizes] of Object.entries(CLS_SIZES)) {
    for (const [w, h] of list(sizes)) {
      const page = await open(path, w, h);
      const { cls } = await measure(page);
      check(cls <= 0.01, `${path} ${w}x${h}: CLS ${cls.toFixed(4)}`);
      await page.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}

for (const f of failures) console.error(`PICĂ ${f}`);
console.log(`first-screen: ${checks} verificări, ${failures.length} căderi`);
process.exitCode = failures.length ? 1 : 0;
