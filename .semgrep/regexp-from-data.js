// Teste pentru regulile din regexp-from-data.yaml. Rulare (din rădăcina repo-ului):
//   semgrep --test --config .semgrep/regexp-from-data.yaml .semgrep/regexp-from-data.js

function cases(name, pattern, text, parts) {
  // ruleid: regexp-from-non-literal
  new RegExp(pattern); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei
  // ruleid: regexp-from-non-literal
  new RegExp(pattern, 'g'); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei
  // ruleid: regexp-from-non-literal
  new RegExp('^' + name + '$'); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei
  // ruleid: regexp-from-non-literal
  new RegExp(parts.join('|')); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei
  // ruleid: regexp-from-non-literal, regexp-escape-class-without-backslash
  new RegExp(name.replace(/[./]/g, '\\$&')); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei
  // ruleid: regexp-from-non-literal
  RegExp(pattern); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei

  // ok: regexp-from-non-literal
  new RegExp('^abc$');
  // ok: regexp-from-non-literal
  new RegExp('a\\.b', 'g');
  // ok: regexp-from-non-literal
  new RegExp(`^abc$`);
  // ok: regexp-from-non-literal
  new RegExp(escapeRegExp(name)); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu corect pentru testul regulii casei; regula de registru nu distinge escapeRegExp
  // ok: regexp-from-non-literal
  new RegExp(escapeRegExp(name), 'g'); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu corect pentru testul regulii casei; regula de registru nu distinge escapeRegExp
  // ok: regexp-from-non-literal
  /^abc$/.test(text);

  // ruleid: regexp-template-unescaped-interpolation
  new RegExp(`^${name}$`); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei
  // ruleid: regexp-template-unescaped-interpolation
  new RegExp(`pages/${escapeRegExp(name)}\\.md: ${name}`); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei
  // ruleid: regexp-template-unescaped-interpolation
  new RegExp(`\\b${name}\\s*=`, 'g'); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei
  // ok: regexp-template-unescaped-interpolation
  new RegExp(`^${escapeRegExp(name)}$`); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu corect pentru testul regulii casei; regula de registru nu distinge escapeRegExp
  // ok: regexp-template-unescaped-interpolation
  new RegExp(`pages/${escapeRegExp(name)}\\.md: ${escapeRegExp(text)}`); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu corect pentru testul regulii casei; regula de registru nu distinge escapeRegExp
  // ok: regexp-template-unescaped-interpolation
  new RegExp(`^abc$`);
  // ok: regexp-template-unescaped-interpolation
  new RegExp('^abc$');

  // ruleid: regexp-escape-class-without-backslash
  name.replace(/[./]/g, '\\$&');
  // ruleid: regexp-escape-class-without-backslash
  name.replace(/[.*+?^${}()|[\]]/g, '\\$&');
  // ruleid: regexp-escape-class-without-backslash
  name.replace(/[.*+?]/g, "\\$&");
  // ok: regexp-escape-class-without-backslash
  name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // ok: regexp-escape-class-without-backslash
  name.replace(/[./]/g, '-');
  // ok: regexp-escape-class-without-backslash
  name.replace(/\s+/g, ' ');

  // --- orice flaguri și replaceAll
  // ruleid: regexp-escape-class-without-backslash
  name.replace(/[.*+?]/gu, '\\$&');
  // ruleid: regexp-escape-class-without-backslash
  name.replace(/[.*+?]/gi, '\\$&');
  // ruleid: regexp-escape-class-without-backslash
  name.replaceAll(/[.*+?]/g, '\\$&');
  // ruleid: regexp-escape-class-without-backslash
  name.replaceAll(/[.*+?]/g, "\\$&");
  // ok: regexp-escape-class-without-backslash
  name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  // ok: regexp-escape-class-without-backslash
  name.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // --- interpolarea trebuie să fie EXACT escapeRegExp(<expresie>)
  // ruleid: regexp-template-unescaped-interpolation
  new RegExp(`^${escapeRegExp(name) + text}$`); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei
  // ruleid: regexp-template-unescaped-interpolation
  new RegExp(`^${text + escapeRegExp(name)}$`); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei
  // ruleid: regexp-template-unescaped-interpolation
  new RegExp(`^${escapeRegExp(name)}${text}$`); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei
  // ruleid: regexp-template-unescaped-interpolation
  new RegExp(`^${escapeRegExp(name) || text}$`); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu intenționat greșit pentru testul regulii casei
  // ok: regexp-template-unescaped-interpolation
  new RegExp(`^${escapeRegExp(parts.join('(a)'))}$`); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu corect pentru testul regulii casei; regula de registru nu distinge escapeRegExp
  // ok: regexp-template-unescaped-interpolation
  new RegExp(`^${ escapeRegExp(name) }-${escapeRegExp(fn(name, (text)))}$`); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp — exemplu corect pentru testul regulii casei; regula de registru nu distinge escapeRegExp
}
