// .github/workflows/monitor.yml (CLAUDE.md §13): monitorizarea zilnică a producției. Fără parser YAML în proiect, deci verificări pe
// linii. Garantează invariantele de securitate și de lansare: nu rulează înainte de SITE_LIVE, fără permisiuni, fără secrete,
// fără acțiuni terțe, fără alt declanșator decât cron și rularea manuală, ținte doar pe sas360.ro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../.github/workflows/monitor.yml', import.meta.url));
const text = readFileSync(FILE, 'utf8');
/** Liniile fără comentarii întregi (un comentariu poate pomeni `uses:` sau secretele fără să le folosească). */
const code = text.split('\n').filter((l) => !l.trimStart().startsWith('#'));

test('monitor.yml: declanșatoare doar schedule și workflow_dispatch', () => {
  const on = code.slice(code.indexOf('on:') + 1, code.indexOf('permissions: {}'));
  const triggers = on.filter((l) => /^ {2}[a-z_]+:/.test(l)).map((l) => l.trim());
  assert.deepEqual(triggers, ['schedule:', 'workflow_dispatch:']);
  assert.ok(on.some((l) => /^ {4}- cron: '[^']+'$/.test(l)), 'lipsește un cron');
});

test('monitor.yml: permissions: {} la nivel de workflow (token fără drepturi)', () => {
  assert.ok(code.includes('permissions: {}'), 'lipsește `permissions: {}` la rădăcină');
  assert.ok(!code.some((l) => /^\s+permissions:/.test(l)), 'niciun job nu își redă drepturi');
});

test('monitor.yml: jobul rulează doar când variabila de repo SITE_LIVE este true', () => {
  assert.ok(code.includes("    if: ${{ vars.SITE_LIVE == 'true' }}"), 'lipsește condiția SITE_LIVE pe job');
});

test('monitor.yml: fără secrete, fără acțiuni terțe, fără checkout', () => {
  assert.ok(!code.some((l) => /\buses:/.test(l)), 'niciun `uses:` (nici checkout, nici acțiuni terțe)');
  assert.ok(!code.some((l) => /secrets\.|GITHUB_TOKEN|\benv:/.test(l)), 'fără secrete / token / env');
});

test('monitor.yml: toate adresele verificate sunt https pe sas360.ro sau www.sas360.ro (nu preview)', () => {
  const urls = code.join('\n').match(/https?:\/\/[^\s"'$)]+/g) ?? [];
  assert.ok(urls.length >= 3, `prea puține adrese: ${urls.length}`);
  for (const u of urls) {
    const url = new URL(u);
    assert.equal(url.protocol, 'https:', u);
    assert.ok(['sas360.ro', 'www.sas360.ro'].includes(url.hostname), u);
  }
  assert.ok(urls.some((u) => new URL(u).pathname === '/api/lead'), 'GET /api/lead lipsește');
});

test('monitor.yml: www/servicii/?x=1 trebuie să dea 301 către adresa de pe sas360.ro cu calea și query-ul păstrate', () => {
  const urls = code.join('\n').match(/https?:\/\/[^\s"'$)]+/g) ?? [];
  const wwwChecks = urls.filter((u) => new URL(u).hostname === 'www.sas360.ro');
  assert.ok(wwwChecks.length >= 1, 'lipsește verificarea pentru www');
  const target = new URL(wwwChecks[0]);
  assert.equal(target.pathname + target.search, '/servicii/?x=1');
  const text = code.join('\n');
  assert.ok(/\b301\b/.test(text), 'codul așteptat 301');
  const location = /location[^\n]*https:\/\/sas360\.ro\/servicii\/\?x=1/i.exec(text);
  assert.ok(location, 'verificarea `location` către adresa de pe sas360.ro');
  assert.ok(/grep -i[^\n]*location/i.test(text), 'antetul location se citește din răspuns');
});

test('monitor.yml: fiecare curl are --max-time și există o buclă de reîncercare', () => {
  const curls = code.filter((l) => /\bcurl\b/.test(l));
  assert.ok(curls.length >= 3, 'cel puțin trei verificări curl');
  for (const l of curls) assert.match(l, /--max-time\s+\d+/, `fără --max-time: ${l.trim()}`);
  assert.ok(code.some((l) => /^\s*for\s+\w+\s+in\b/.test(l)), 'lipsește bucla de reîncercare');
  assert.ok(code.some((l) => /\bsleep\s+\d+/.test(l)), 'lipsește pauza între încercări');
});

test('monitor.yml: codurile așteptate 200, 405, 301 și verificarea x-robots-tag', () => {
  const text = code.join('\n');
  for (const expected of ['200', '405', '301']) assert.ok(text.includes(`"$code" = "${expected}"`), `codul ${expected} nu e verificat`);
  assert.ok(/grep -iq '\^x-robots-tag:'/.test(text), 'absența x-robots-tag nu e verificată');
  assert.ok(!code.some((l) => /curl .*(--insecure|\s-k\s|--location|\s-L\s)/.test(l)), 'fără -k (certificat) și fără -L (redirecționări)');
});
