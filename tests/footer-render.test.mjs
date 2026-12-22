// Randarea subsolului (Footer.astro) cu Astro Container API, pe un server Vite în mod middleware: celula de finanțare
// (titlul proiectului și codul SMIS, ADR-0016), creditul Deep Logic și lipsa rândului cu datele firmei.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { getViteConfig } from 'astro/config';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { FUNDING } from '../src/lib/funding.js';
import ro from '../src/i18n/ro.json' with { type: 'json' };
import { FIRMA_STRADA_NUME } from '../src/lib/firm.js';
import { SOCIAL_LINKS } from '../src/lib/social.ts';
import { attrValues, hasLink, htmlText } from './html-helpers.mjs';

const TEST_FUNDING = { project: 'Proiect de test', smis: '123456' };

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
const text = (html) => htmlText(html, ' ').replace(/\s+/g, ' ');
/** Textul fiecărui <p> din fragment (tag de final tolerant: `</p\b…>`). */
const paragraphs = (html) => [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p\b[^>]*>/gi)].map(([, inner]) => text(inner).trim());

/** Elementul cu id-ul dat, ca fragment de HTML (de la `<div … id="…">` până la `</div>` de final al celulei). */
const cell = (html, id) => {
  const at = html.indexOf(`id="${id}"`);
  assert.ok(at !== -1, `lipsește #${id}`);
  const start = html.lastIndexOf('<div', at);
  return html.slice(start, html.indexOf('</div>', at) + 6);
};

test('finanțarea (valorile reale): celula are titlul „Finanțare” și exact două rânduri, fără link, sigle sau mențiune', async () => {
  const html = await render({ lang: 'ro' });
  const c = cell(html, 'finantare');
  assert.ok(c.includes('aria-labelledby="finantare-title"'));
  assert.equal(text(cell(html, 'finantare-title').replace(/<\/h2>[\s\S]*/, '</h2>')).trim(), ro['footer.fundingTitle']);
  const rows = paragraphs(c);
  assert.deepEqual(rows, [
    `${ro['footer.fundingProjectLabel']} ${FUNDING.project}`,
    `${ro['footer.fundingSmisLabel']} ${FUNDING.smis}`,
  ]);
  assert.equal(rows[0], 'Titlul proiectului: RISE UP - Revigorarea comunităților urbane prin implicare socială');
  assert.equal(rows[1], 'Cod SMIS: 308922');
  assert.ok(!c.includes('<a ') && !c.includes('<img') && !c.includes('<ul'), 'fără link, sigle sau listă');
});

test('finanțarea cu date de test: apar exact valorile date; cu funding=null celula lipsește', async () => {
  const html = await render({ lang: 'ro', funding: TEST_FUNDING });
  assert.deepEqual(paragraphs(cell(html, 'finantare')), ['Titlul proiectului: Proiect de test', 'Cod SMIS: 123456']);
  const none = await render({ lang: 'ro', funding: null });
  // singura imagine din subsol e pictograma ANPC SAL (tests/anpc-build.mjs); finanțarea nu are sigle
  assert.ok(!none.includes('id="finantare"'));
  assert.deepEqual(attrValues(none.slice(none.indexOf('<img')), 'src').slice(0, 1), ['/img/anpc/sal-pictograma.v1.png']);
  assert.equal([...none.matchAll(/<img\b/g)].length, 1, 'o singură imagine în subsol');
  assert.ok(none.includes('mailto:'), 'restul celulelor rămân');
});

test('creditul: ultima celulă, după copyright, cu link spre deeplogic.ro în același tab', async () => {
  const html = await render({ lang: 'ro' });
  const last = html.slice(html.lastIndexOf('cell-colophon'));
  assert.ok(last.indexOf('Toate drepturile rezervate') < last.indexOf('Site gândit și construit de'), 'creditul vine după copyright');
  assert.ok(text(last).includes('Site gândit și construit de Deep Logic'));
  assert.ok(hasLink(last, 'href', 'https://deeplogic.ro', '/'), 'link spre deeplogic.ro');
  const credit = last.slice(last.indexOf('cell-credit'));
  const anchor = credit.slice(credit.indexOf('<a '), credit.indexOf('</a>'));
  assert.ok(!anchor.includes('target=') && !anchor.includes('cell-link'), 'același tab, fără cell-link');
  assert.deepEqual(attrValues(credit, 'href'), ['https://deeplogic.ro/']);
});

test('tap-link: fiecare <a> din subsol îl are, în afară de linkul inline al creditului (exceptat de WCAG 2.5.8)', async () => {
  const html = await render({ lang: 'ro' });
  const anchors = [...html.matchAll(/<a\b[^>]*>/gi)].map(([tag]) => tag);
  const without = anchors.filter((tag) => !tag.includes('tap-link'));
  assert.deepEqual(without.map((tag) => attrValues(tag, 'href')[0]), ['https://deeplogic.ro/'], 'doar creditul e fără tap-link');
  assert.ok(anchors.length > 3);
});

test('rândul cu datele firmei lipsește: nici denumire, sediu, Reg. Com., CUI, capital, nici strada', async () => {
  for (const funding of [undefined, null]) {
    const html = await render({ lang: 'ro', ...(funding === undefined ? {} : { funding }) });
    assert.ok(!html.includes('firm-details'));
    const t = text(html);
    for (const needle of ['Sediu', 'Registrul Comerțului', 'CUI', 'Capital social', 'S.R.L.', FIRMA_STRADA_NUME]) assert.ok(!t.includes(needle), needle);
  }
});

test('rețelele sociale: în celula Contact, după telefon; exact trei linkuri text, în ordine, în același tab', async () => {
  for (const funding of [undefined, null]) {
    const html = await render({ lang: 'ro', ...(funding === undefined ? {} : { funding }) });
    const contact = html.slice(html.indexOf('cell cell-contact'), html.indexOf('cell cell-legal'));
    const social = contact.slice(contact.indexOf('cell-social'));
    assert.ok(contact.indexOf('tel:') !== -1 && contact.indexOf('tel:') < contact.indexOf('cell-social'), 'după telefon');
    assert.ok(text(social).includes('Rețele sociale'));
    assert.match(social, /<ul\b[^>]*aria-labelledby="f-social"/);
    const anchors = [...social.matchAll(/<a\b([^>]*)>([^<]*)<\/a>/g)];
    assert.deepEqual(anchors.map(([tag, , label]) => [label, attrValues(tag, 'href')[0]]), [
      ['Facebook', 'https://www.facebook.com/sas360.sm'],
      ['Instagram', 'https://www.instagram.com/sas360.sm/'],
      ['LinkedIn', 'https://www.linkedin.com/company/sas-360'],
    ]);
    for (const [tag] of anchors) assert.ok(tag.includes('cell-link tap-link') && !/target=|aria-label=/.test(tag), tag);
    assert.ok(!/<(?:img|svg|script|iframe)\b/.test(social), 'doar text');
  }
  assert.equal(SOCIAL_LINKS.length, 3);
});
