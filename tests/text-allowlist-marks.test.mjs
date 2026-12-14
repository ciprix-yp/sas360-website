// T12c, runda 1: spațiile normalizate, semnele combinate pe listă de permise, selectoarele de variație cu context,
// tonurile pielii. Caracterele speciale se scriu doar prin code points.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanText, parseMessage } from '../src/lib/lead-contract.js';

const c = (...points) => String.fromCodePoint(...points);
const text = (value, options) => {
  const r = cleanText(value, options);
  return r.ok ? r.text : null;
};
const hex = (value) => [...value].map((ch) => ch.codePointAt(0).toString(16)).join(' ');
const ok = (value) => assert.equal(text(value), value, hex(value));
const rejected = (value) => assert.equal(text(value), null, hex(value));

test('orice \\p{Zs} devine U+0020; alternanța spațiu/NBSP nu supraviețuiește', () => {
  const spaces = [0x20, 0xa0, 0x1680, 0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x202f, 0x205f, 0x3000];
  const words = ['o', 'fraza', 'cu', 'fiecare', 'spatiu', 'de', 'alt', 'tip', 'din', 'lista', 'de', 'spatii', 'unicode', 'si', 'ceva', 'in', 'plus', 'la', 'final'];
  const phrase = words.map((word, i) => word + c(spaces[i % spaces.length])).join('').trim();
  assert.equal(text(phrase), words.join(' '));
  // Alternanța spațiu / NBSP (canal ascuns de 1 bit pe spațiu) dispare.
  assert.equal(text(`a b${c(0xa0)}c d${c(0xa0)}e`), 'a b c d e');
  assert.equal(text(`${c(0xa0, 0x3000)}Ion${c(0x2003)}`), 'Ion');
  assert.equal(text(`a${c(0x2009)}b`, { allowNewline: true }), 'a b');
});

test('semne combinate: doar blocurile de diacritice, după literă sau după alt semn acceptat, cel mult 4 la rând', () => {
  rejected(`a${c(0x16fe4)}`);
  rejected(`${c(0x2764, 0xfe0f, 0x0301)}`);
  rejected(`a${c(0x0300, 0x0301, 0x0302, 0x0303, 0x20dd, 0x0304, 0x0305, 0x0306, 0x0307)}`);
  rejected(`a${c(0x0300, 0x0301, 0x0302, 0x0303, 0x20dd)}`);
  rejected(`${c(0x20dd, 0x20dd)}`);
  rejected(`${c(0x20dd)}a`);
  rejected(`1${c(0x0301)}`);
  rejected(`a ${c(0x0301)}`);
  rejected(`${c(0x0301)}a`);
  rejected(`${c(0x0903)}`); // Mc (devanagari) la început
  // Devanagari cu literă în față: trebuie respins cu `message_chars`.
  assert.deepEqual(parseMessage('नमस्ते'), { ok: false, error: 'message_chars' });
  rejected('नमस्ते');
  rejected(`a${c(0x0e31)}`); // thai: în afara blocurilor permise
  rejected(`a${c(0x05b0)}`); // ebraică cu niqqud
  rejected(`a${c(0x034f)}`);
  rejected(`a${c(0x1abe)}${c(0x180b)}`);
  ok(`a${c(0x0300, 0x0301, 0x0302, 0x0303)}`);
  ok(`a${c(0x20dd)}`);
  ok(`a${c(0x1ab0)}${c(0x1dc0)}${c(0xfe20)}`);
  // Diacriticele românești, compuse și descompuse.
  ok('ș ț ă â î Ș Ț Ă Â Î');
  ok(`s${c(0x0326)} t${c(0x0326)} a${c(0x0306)} a${c(0x0302)} i${c(0x0302)}`);
  // Keycap: după [0-9#*] sau după [0-9#*] + FE0F.
  for (const base of ['#', '*', '1', '0']) {
    ok(`${base}${c(0xfe0f, 0x20e3)}`);
    ok(`${base}${c(0x20e3)}`);
  }
  rejected(`a${c(0x20e3)}`);
  rejected(`${c(0x20e3)}`);
  rejected(`${c(0x1f600, 0x20e3)}`);
});

test('selectoare de variație: keycap doar înainte de U+20E3; altfel doar după pictogramă; FE0F înaintea tonului se scoate', () => {
  rejected(`1${c(0xfe0f)}`);
  rejected(`#${c(0xfe0e)}`);
  rejected(`a${c(0xfe0f)}`);
  rejected(`${c(0xfe0f)}`);
  rejected(`1${c(0xfe0f, 0xfe0f, 0x20e3)}`);
  for (const emoji of [c(0xa9), c(0x2122), c(0x2139), c(0x2197), c(0x263a), c(0x2764), c(0x1f3f3)]) ok(`${emoji}${c(0xfe0f)}`);
  // Emoji nou din bloc (nealocat pentru motor) + FE0F.
  ok(`${c(0x1faf8, 0xfe0f)}`);
  // `✌️🏽` -> `✌🏽` (FE0F se scoate înaintea tonului) și trece.
  assert.equal(text(c(0x270c, 0xfe0f, 0x1f3fd)), c(0x270c, 0x1f3fd));
  ok(c(0x270c, 0x1f3fd));
  ok(c(0x1f44d, 0x1f3fb));
  // Ton după emoji nou din bloc; ton fără bază sau după literă: respins.
  ok(c(0x1faf8, 0x1f3fd));
  rejected(`a${c(0x1f3fd)}`);
  rejected(c(0x1f3fd));
  rejected(`a${c(0xfe0f, 0x1f3fd)}`);
});
