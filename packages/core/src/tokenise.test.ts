import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CANDIDATE_ALPHABET, tokenKey, normaliseWord } from './alphabet.ts';
import { tokenise } from './tokenise.ts';

const REFERENCE: Array<[string, string[]]> = [
  ['chikoro', ['ch', 'i', 'k', 'o', 'r', 'o']],
  ['ngoma', ['ng', 'o', 'm', 'a']],
  ["n'anga", ["n'", 'a', 'ng', 'a']],
  ['dzvinyu', ['dzv', 'i', 'ny', 'u']],
  ['tsvimbo', ['tsv', 'i', 'mb', 'o']],
  ['nzvimbo', ['nzv', 'i', 'mb', 'o']],
  ['ngwarati', ['ng', 'w', 'a', 'r', 'a', 't', 'i']],
  ['mwana', ['m', 'w', 'a', 'n', 'a']],
  ['kwete', ['k', 'w', 'e', 't', 'e']],
  ['tsoka', ['ts', 'o', 'k', 'a']],
  ['pfuma', ['pf', 'u', 'm', 'a']],
  ['bvumira', ['bv', 'u', 'm', 'i', 'r', 'a']],
  ['rwizi', ['rw', 'i', 'z', 'i']],
  ['njiva', ['nj', 'i', 'v', 'a']],
  ['mpeni', ['m', 'p', 'e', 'n', 'i']],
  ['nkuni', ['n', 'k', 'u', 'n', 'i']],
  ['ntene', ['n', 't', 'e', 'n', 'e']],
  ['ndyaringo', ['nd', 'y', 'a', 'r', 'i', 'ng', 'o']],
  ['tsvetsvwa', ['tsv', 'e', 'tsv', 'w', 'a']],
  ['dhuu', ['dh', 'u', 'u']],
  ['ichoo', ['i', 'ch', 'o', 'o']],
];

test('candidate alphabet has 49 units', () => {
  assert.equal(CANDIDATE_ALPHABET.size, 49);
});

for (const [word, expected] of REFERENCE) {
  test(`tokenise ${word}`, () => {
    assert.deepEqual(tokenise(word), expected);
  });
}

test('apostrophe variants normalise to n\'', () => {
  assert.deepEqual(tokenise('n\u2019anga'), ["n'", 'a', 'ng', 'a']);
  assert.deepEqual(tokenise('n`anga'), ["n'", 'a', 'ng', 'a']);
  assert.equal(normaliseWord('  N\u2019ANGA '), "n'anga");
});

test('case is ignored', () => {
  assert.deepEqual(tokenise('Chikoro'), ['ch', 'i', 'k', 'o', 'r', 'o']);
});

test('excluded letters and standalone c fail', () => {
  assert.equal(tokenise('c'), null);
  assert.equal(tokenise('l'), null);
  assert.equal(tokenise('x'), null);
  assert.equal(tokenise('q'), null);
});

test('tokenKey joins with U+001F and keeps chi+koro distinct from chik+oro', () => {
  assert.equal(tokenKey(['chi', 'koro']), 'chi\u001fkoro');
  assert.notEqual(tokenKey(['chi', 'koro']), tokenKey(['chik', 'oro']));
});
