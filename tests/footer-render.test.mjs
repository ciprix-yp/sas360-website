// Randarea subsolului (Footer.astro) cu Astro Container API, pe un server Vite în mod middleware: celula de finanțare
// apare doar cu date complete. Afirmațiile nu depind de datele reale (FUNDING poate fi null sau complet).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { getViteConfig } from 'astro/config';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';

const FUNDING = {
  program: 'Program de test',
  notice: 'Mențiune de test',
  href: 'https://exemplu.ro/program',
  logos: [{ src: '/finantare/sigla.svg', alt: 'Sigla de test', width: 120, height: 48 }],
};

let server;
let Footer;
let container;

before(async () => {
  // vite nu e dependență directă: se rezolvă prin astro (care îl aduce), fără dependențe noi
  const { createServer } = createRequire(createRequire(import.meta.url).resolve('astro/package.json'))('vite');
  // Pluginul Astro își creează aplicația de dev asincron, după pornire; testul n-o folosește și o închide imediat, ceea ce
  // ar scrie în log o eroare inofensivă. Al doilea argument pune nivelul de log al lui Astro pe „silent”.
  const config = await getViteConfig({}, { logLevel: 'silent' })({ command: 'serve', mode: 'development' });
  server = await createServer({ ...config, server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  Footer = (await server.ssrLoadModule('/src/components/Footer.astro')).default;
  container = await AstroContainer.create();
});
after(async () => {
  await server?.close();
});

const render = (props) => container.renderToString(Footer, { props });

test('subsol cu finanțare completă: #finantare, link, img cu alt, width și height', async () => {
  const html = await render({ lang: 'ro', funding: FUNDING });
  assert.ok(html.includes('id="finantare"'));
  assert.ok(html.includes('href="https://exemplu.ro/program"'));
  const img = html.match(/<img\b[^>]*>/)[0];
  assert.ok(img.includes('src="/finantare/sigla.svg"') && img.includes('alt="Sigla de test"') && img.includes('width="120"') && img.includes('height="48"'), img);
  assert.ok(html.includes('Mențiune de test'));
});

test('subsol cu funding=null: celula de finanțare lipsește; restul celulelor rămân', async () => {
  const html = await render({ lang: 'ro', funding: null });
  assert.ok(!html.includes('id="finantare"'));
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('id="firm-details"') && html.includes('mailto:'));
});
