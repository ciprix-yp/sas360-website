// SVG-urile de brand (src/assets/brand/) intră inline în pagini (Logo.astro) și sunt servite ca fișiere: trebuie să conțină
// doar forme și titlu. Lista de elemente e o listă de permise (nu de interzise): orice element nou pică testul până e
// hotărât explicit. Atributele sunt verificate la fel: fără `on*`, `href`, `style`, culori fixe (culoarea vine din `currentColor`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const DIR = new URL('../src/assets/brand/', import.meta.url);
const ALLOWED_ELEMENTS = new Set(['svg', 'g', 'path', 'circle', 'title']);
const ALLOWED_ATTRIBUTES = new Set([
  'xmlns', 'viewBox', 'width', 'height', 'role', 'id', 'transform', 'd', 'cx', 'cy', 'r', 'fill', 'fill-rule',
]);

/** Probleme de siguranță într-un SVG (listă goală = curat). Funcție pură, ca self-testul să o poată hrăni cu SVG-uri rele. */
export function svgProblems(svg) {
  const problems = [];
  if (/<!(?:DOCTYPE|ENTITY)|<\?|<!\[CDATA\[|<!--/i.test(svg)) problems.push('DOCTYPE, ENTITY, instrucțiune, CDATA sau comentariu');
  for (const [, closing, name, rest] of svg.matchAll(/<(\/?)([a-zA-Z][\w:.-]*)([^>]*)>/g)) {
    if (!ALLOWED_ELEMENTS.has(name)) problems.push(`element nepermis <${name}>`);
    if (closing) continue;
    for (const [, attr, value] of rest.matchAll(/([^\s=/"']+)\s*=\s*"([^"]*)"/g)) {
      if (!ALLOWED_ATTRIBUTES.has(attr)) problems.push(`atribut nepermis ${attr} pe <${name}>`);
      if (attr === 'fill' && value !== 'currentColor') problems.push(`fill="${value}": doar currentColor`);
      if (/url\s*\(|javascript:|data:/i.test(value)) problems.push(`valoare periculoasă în ${attr}`);
    }
    // Atribute fără ghilimele duble (ghilimele simple sau fără ghilimele) scapă regexului de mai sus.
    const leftover = rest.replace(/([^\s=/"']+)\s*=\s*"[^"]*"/g, '').replace(/[\s/]+/g, '');
    if (leftover !== '') problems.push(`atribut în formă neașteptată pe <${name}>: ${leftover}`);
  }
  return problems;
}

const files = readdirSync(DIR).filter((f) => f.endsWith('.svg'));

test('SVG-uri de brand: există cele 4 variante, cu nume versionat', () => {
  assert.deepEqual(files.sort((a, b) => a.localeCompare(b)), [
    'sas360-logo-orizontal.v1.svg', 'sas360-logo-vertical.v1.svg', 'sas360-simbol.v1.svg', 'sas360-wordmark.v1.svg',
  ]);
});

for (const file of files) {
  test(`SVG de brand ${file}: doar svg/g/path/circle/title, fără script, href, on*, style, culori fixe`, () => {
    const svg = readFileSync(new URL(file, DIR), 'utf8');
    assert.deepEqual(svgProblems(svg), []);
    assert.match(svg, /fill="currentColor"/, 'culoarea vine din text');
    assert.ok(!/Master candidate|provisional/i.test(svg), 'fără <desc> de lucru');
  });
}

test('self-test: testul de siguranță pică pe un SVG cu <script>, foreignObject, href, on*, style și culoare fixă', () => {
  const evil = [
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div/></foreignObject></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0" xlink:href="https://x.example/a"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0" href="#a"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><path d="M0 0"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0" style="fill:red"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><style>path{fill:red}</style></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0" fill="#000000"/></svg>',
    "<svg xmlns='http://www.w3.org/2000/svg'><path d='M0 0' onclick='x()'/></svg>",
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://x.example/a.png"/></svg>',
    '<!DOCTYPE x><svg xmlns="http://www.w3.org/2000/svg"/>',
    '<svg xmlns="http://www.w3.org/2000/svg"><g transform="url(#a)"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><g id="javascript:alert(1)"/></svg>',
  ];
  for (const svg of evil) assert.notDeepEqual(svgProblems(svg), [], svg);
  // Control: un SVG curat nu are probleme.
  assert.deepEqual(svgProblems('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><title>x</title><path d="M0 0" fill="currentColor"/></svg>'), []);
});

test('favicon.svg: forma e simbolul din fișierul de brand (aceleași căi), scalat uniform și încadrat în pătratul 48 x 48', () => {
  const brand = readFileSync(new URL('sas360-simbol.v1.svg', DIR), 'utf8');
  const favicon = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
  const pathOf = (s) => /<path\b[^>]*\sd="([^"]+)"/.exec(s)?.[1];
  const circleOf = (s) => /<circle\b[^>]*\scx="([^"]+)"[^>]*\scy="([^"]+)"[^>]*\sr="([^"]+)"/.exec(s)?.slice(1).join(' ');
  assert.ok(pathOf(brand) && pathOf(brand).length > 500);
  assert.equal(pathOf(favicon), pathOf(brand));
  assert.equal(circleOf(favicon), circleOf(brand));
  // Scalarea: `translate(tx ty) scale(s)` pe grupul simbolului, cu simbolul (x 3–240, y 3–159 în viewBox-ul 243 x 162) în pătrat.
  const [, tx, ty, s] = /<g transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)"/.exec(favicon) ?? [];
  assert.ok(s, 'grupul simbolului are translate + scale');
  const [x0, x1, y0, y1] = [3 * s + +tx, 240 * s + +tx, 3 * s + +ty, 159 * s + +ty];
  for (const v of [x0, x1, y0, y1]) assert.ok(v >= 2 && v <= 46, `simbolul iese din pătratul 48 x 48 (${v})`);
  assert.ok(x1 - x0 >= 34, `simbolul e prea mic pentru 16 px (${x1 - x0} din 48)`);
  assert.ok(Math.abs((x0 + x1) / 2 - 24) < 1 && Math.abs((y0 + y1) / 2 - 24) < 1, 'simbolul e centrat');
});
