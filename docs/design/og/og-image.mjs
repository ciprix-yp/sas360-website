// Generează imaginea de distribuire, sigla pătrată (JSON-LD) și pictogramele din șablonul og.html, din src/assets/brand/ și din public/favicon.svg.
// Rulare: node docs/design/og/og-image.mjs   (CHROME_PATH = binarul Chrome, implicit Chrome din macOS)
// puppeteer-core vine tranzitiv (nu e dependență directă); îl găsim în magazinul pnpm. Nu e rulat de build.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const pnpmStore = join(ROOT, 'node_modules', '.pnpm');
const folders = readdirSync(pnpmStore).filter((name) => name.startsWith('puppeteer-core@'));
if (folders.length !== 1) throw new Error(`se aștepta exact un puppeteer-core în ${pnpmStore}, găsite: ${folders.length} (${folders.join(', ')})`);
const pkgDir = join(pnpmStore, folders[0], 'node_modules', 'puppeteer-core');
const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
const entry = typeof pkg.exports?.['.'] === 'string' ? pkg.exports['.'] : (pkg.exports?.['.']?.import ?? pkg.main);
if (typeof entry !== 'string') throw new Error('puppeteer-core: nu găsesc intrarea în package.json (main/exports)');
const pptr = await import(pathToFileURL(join(pkgDir, entry)).href);
const puppeteer = pptr.default ?? pptr;

const chrome = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const slogan = JSON.parse(readFileSync(join(ROOT, 'src/i18n/ro.json'), 'utf8'))['footer.slogan'];
const faviconSvg = readFileSync(join(ROOT, 'public/favicon.svg'), 'utf8');
/** Fișierul de brand fără <title> (decorativ când e inline). */
const brandSvg = (name) => readFileSync(join(ROOT, 'src/assets/brand', name), 'utf8').replace(/<title\b[^>]*>[^<]*<\/title\s*>\s*/, '');

const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
try {
  const page = await browser.newPage();

  // 1. Imaginea de distribuire, 1200 x 630.
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(join(ROOT, 'docs/design/og/og.html')).href, { waitUntil: 'networkidle0' });
  await page.evaluate((s) => { document.getElementById('slogan').textContent = s; }, slogan);
  // Sigla vine din fișierul de brand (aceeași sursă ca antetul); inline, ca `currentColor` să ia culoarea din șablon.
  await page.evaluate((markup) => { document.getElementById('logo').innerHTML = markup; }, brandSvg('sas360-logo-orizontal.v1.svg'));
  await page.evaluate(() => document.fonts.ready);
  mkdirSync(join(ROOT, 'public/img/og'), { recursive: true });
  const og = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1200, height: 630 } });
  writeFileSync(join(ROOT, 'public/img/og/sas360-og.v3.png'), og);

  // 1b. Sigla pătrată pentru JSON-LD (`logo`): simbolul grafit pe White, 512 x 512, cu margine.
  await page.setViewport({ width: 512, height: 512, deviceScaleFactor: 1 });
  await page.setContent(`<body style="margin:0;width:512px;height:512px;display:flex;align-items:center;justify-content:center;background:#F5F7FA;color:#101820">${brandSvg('sas360-simbol.v1.svg').replace('<svg ', '<svg style="display:block;width:368px;height:auto" ')}</body>`);
  mkdirSync(join(ROOT, 'public/img/brand'), { recursive: true });
  writeFileSync(join(ROOT, 'public/img/brand/sas360-logo-512.v1.png'), await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 512, height: 512 } }));

  // 2. Pictograma: PNG-uri randate din favicon.svg. Pentru apple-touch-icon colțurile rămân pătrate (iOS aplică masca).
  const icon = async (svg, size) => {
    await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
    await page.setContent(`<body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg style="display:block;width:${size}px;height:${size}px" `)}</body>`);
    return page.screenshot({ type: 'png', omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  };
  writeFileSync(join(ROOT, 'public/favicon-96x96.png'), await icon(faviconSvg, 96));
  const squareSvg = faviconSvg.replace(' rx="8"', '');
  if (squareSvg === faviconSvg) throw new Error('favicon.svg nu conține rx="8": colțurile pătrate pentru apple-touch-icon nu s-au aplicat');
  writeFileSync(join(ROOT, 'public/apple-touch-icon.png'), await icon(squareSvg, 180));

  // 3. favicon.ico (PNG-uri de 16, 32, 48 în container ICO): doar ca /favicon.ico să nu fie 404 la crawlerele care îl cer.
  const sizes = [16, 32, 48];
  const pngs = [];
  for (const size of sizes) pngs.push(await icon(faviconSvg, size));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((size, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(pngs[i].length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += pngs[i].length;
  });
  writeFileSync(join(ROOT, 'public/favicon.ico'), Buffer.concat([head, ...pngs]));
} finally {
  await browser.close();
}
