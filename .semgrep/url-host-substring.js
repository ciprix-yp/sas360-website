// Teste pentru url-host-check-by-string-prefix (+ varianta -template). Rulare (din rădăcina repo-ului):
//   semgrep --test --config .semgrep/url-host-substring.yaml .semgrep/url-host-substring.js
// (`semgrep --test .semgrep/` nu găsește testele: directorul cu punct în față e sărit la descoperire;
// `cd .semgrep && semgrep --test .` merge.) Regulile exclud `.semgrep/` prin `paths.exclude`, deci exemplele
// `ruleid` de mai jos nu apar ca findings în scanările obișnuite.

function cases(x, refs, href, host, ALLOWED) {
  // --- adresă cu schemă
  // ruleid: url-host-check-by-string-prefix
  x.startsWith('https://sas360.ro');
  // ruleid: url-host-check-by-string-prefix
  x.startsWith("http://sas360.ro");
  // ruleid: url-host-check-by-string-prefix
  x.includes('https://sas360.ro');
  // ruleid: url-host-check-by-string-prefix
  x.indexOf('https://sas360.ro') === 0;
  // ruleid: url-host-check-by-string-prefix
  x.lastIndexOf('https://sas360.ro') === 0;
  // ruleid: url-host-check-by-string-prefix
  x.startsWith('https://localhost:8787');
  // ruleid: url-host-check-by-string-prefix
  x.startsWith('https://xn--sas-360.ro');
  // ruleid: url-host-check-by-string-prefix
  refs.some((r) => r.value.startsWith('https://sas360.ro'));

  // --- fără diferență de majuscule
  // ruleid: url-host-check-by-string-prefix
  x.startsWith('HTTPS://SAS360.RO');
  // ruleid: url-host-check-by-string-prefix
  x.includes('Sas360.Ro');

  // --- template literal fără interpolare
  // ruleid: url-host-check-by-string-prefix-template
  x.startsWith(`https://sas360.ro`);
  // ruleid: url-host-check-by-string-prefix-template
  x.includes(`sas360.ro`);
  // ruleid: url-host-check-by-string-prefix-template
  x.endsWith(`.sas360.ro`);
  // ok: url-host-check-by-string-prefix-template
  x.startsWith(`https://${host}`);
  // ok: url-host-check-by-string-prefix-template
  x.endsWith(`index.html`);

  // --- gazdă fără schemă, cu TLD cunoscut
  // ruleid: url-host-check-by-string-prefix
  x.includes('sas360.ro');
  // ruleid: url-host-check-by-string-prefix
  x.includes('sas360.com');
  // ruleid: url-host-check-by-string-prefix
  x.startsWith('www.sas360.eu');
  // ok: url-host-check-by-string-prefix
  x.endsWith('index.html');
  // ok: url-host-check-by-string-prefix
  x.endsWith('.astro');
  // ok: url-host-check-by-string-prefix
  x.endsWith('.md');
  // ok: url-host-check-by-string-prefix
  x.includes('package.json');

  // --- endsWith pe gazdă
  // ruleid: url-host-check-by-string-prefix
  new URL(x).hostname.endsWith('sas360.ro');
  // ruleid: url-host-check-by-string-prefix
  new URL(x).hostname.endsWith('.sas360.ro');
  // ruleid: url-host-check-by-string-prefix
  new URL(x).hostname.endsWith('sas360.io');

  // --- literal-listă: căutare exactă, nu verificare de șir
  // ok: url-host-check-by-string-prefix
  ['https://sas360.ro', 'https://www.sas360.ro'].includes(x);
  // ok: url-host-check-by-string-prefix-template
  [`https://sas360.ro`].includes(x);

  // --- ID-uri de conținut, nu adrese
  // ok: url-host-check-by-string-prefix
  entry.id.endsWith('acasa.ro');
  // ok: url-host-check-by-string-prefix
  entry.id.includes('contact.ro');
  // ok: url-host-check-by-string-prefix-template
  entry.id.endsWith(`acasa.ro`);
  // ruleid: url-host-check-by-string-prefix
  entry.url.endsWith('acasa.ro');

  // --- doar schema sau o cale
  // ok: url-host-check-by-string-prefix
  href.startsWith('https://');
  // ok: url-host-check-by-string-prefix
  href.startsWith('http://');
  // ok: url-host-check-by-string-prefix
  x.startsWith('https://sas360.ro/');
  // ok: url-host-check-by-string-prefix
  x.startsWith('https://sas360.ro/legal/');
  // ok: url-host-check-by-string-prefix
  x.startsWith('/legal/');
  // ok: url-host-check-by-string-prefix
  new URL(x).origin === 'https://sas360.ro';
  // ok: url-host-check-by-string-prefix
  x.startsWith(prefix);
  // ok: url-host-check-by-string-prefix
  new URL(x).hostname === 'sas360.ro';
}
