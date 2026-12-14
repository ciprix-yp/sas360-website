// Teste pentru regulile din regexp-from-data.yaml. Rulare (din rădăcina repo-ului):
//   semgrep --test --config .semgrep/regexp-from-data.yaml .semgrep/regexp-from-data.js

function cases(name, pattern, text, parts) {
  // ruleid: regexp-from-non-literal
  new RegExp(pattern);
  // ruleid: regexp-from-non-literal
  new RegExp(pattern, 'g');
  // ruleid: regexp-from-non-literal
  new RegExp('^' + name + '$');
  // ruleid: regexp-from-non-literal
  new RegExp(parts.join('|'));
  // ruleid: regexp-from-non-literal, regexp-escape-class-without-backslash
  new RegExp(name.replace(/[./]/g, '\\$&'));
  // ruleid: regexp-from-non-literal
  RegExp(pattern);

  // ok: regexp-from-non-literal
  new RegExp('^abc$');
  // ok: regexp-from-non-literal
  new RegExp('a\\.b', 'g');
  // ok: regexp-from-non-literal
  new RegExp(`^abc$`);
  // ok: regexp-from-non-literal
  new RegExp(escapeRegExp(name));
  // ok: regexp-from-non-literal
  new RegExp(escapeRegExp(name), 'g');
  // ok: regexp-from-non-literal
  /^abc$/.test(text);

  // ruleid: regexp-template-unescaped-interpolation
  new RegExp(`^${name}$`);
  // ruleid: regexp-template-unescaped-interpolation
  new RegExp(`pages/${escapeRegExp(name)}\\.md: ${name}`);
  // ruleid: regexp-template-unescaped-interpolation
  new RegExp(`\\b${name}\\s*=`, 'g');
  // ok: regexp-template-unescaped-interpolation
  new RegExp(`^${escapeRegExp(name)}$`);
  // ok: regexp-template-unescaped-interpolation
  new RegExp(`pages/${escapeRegExp(name)}\\.md: ${escapeRegExp(text)}`);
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
}
