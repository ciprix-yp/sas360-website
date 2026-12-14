import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeRegExp } from './regex-helpers.mjs';

test('escapeRegExp: caracterele speciale, inclusiv backslash, se potrivesc literal', () => {
  for (const text of ['a.b', 'a\\b', '\\.', '(x)|[y]{2}', '^$*+?', 'hp_x7', 'a/b-c']) {
    assert.ok(new RegExp(`^${escapeRegExp(text)}$`).test(text), text);
  }
  assert.ok(!new RegExp(`^${escapeRegExp('a.b')}$`).test('axb'), 'punctul nu e metacaracter');
  assert.ok(!new RegExp(`^${escapeRegExp('a\\.b')}$`).test('a.b'), 'backslash-ul rămâne literal');
});
