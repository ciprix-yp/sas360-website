// Teste pentru url-host-check-by-string-prefix. Rulare (din rădăcina repo-ului):
//   semgrep --test --config .semgrep/url-host-substring.yaml .semgrep/url-host-substring.js
// (`semgrep --test .semgrep/` nu găsește testele: directorul cu punct în față e sărit la descoperire;
// `cd .semgrep && semgrep --test .` merge.) Regula exclude `.semgrep/` prin `paths.exclude`, deci exemplele
// `ruleid` de mai jos nu apar ca findings în scanările obișnuite.

function cases(x, refs, href) {
  // ruleid: url-host-check-by-string-prefix
  x.startsWith('https://sas360.ro');
  // ruleid: url-host-check-by-string-prefix
  x.startsWith("http://sas360.ro");
  // ruleid: url-host-check-by-string-prefix
  x.includes('https://sas360.ro');
  // ruleid: url-host-check-by-string-prefix
  x.indexOf('https://sas360.ro') === 0;
  // ruleid: url-host-check-by-string-prefix
  x.startsWith('https://localhost:8787');
  // ruleid: url-host-check-by-string-prefix
  refs.some((r) => r.value.startsWith('https://sas360.ro'));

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
}
