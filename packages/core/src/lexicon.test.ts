import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LexiconIndex, wordKey } from './lexicon.ts';

test('wordKey builds the token_key lookup', () => {
  assert.equal(wordKey('Gore'), 'g\u001fo\u001fr\u001fe');
  assert.equal(wordKey('n\u2019anga'), "n'\u001fa\u001fng\u001fa");
});

test('wordKey rejects unplayable and single-token words', () => {
  assert.equal(wordKey('logo'), null);
  assert.equal(wordKey('a'), null);
});

test('LexiconIndex finds words by display and by key', () => {
  const lexicon = new LexiconIndex([
    { display: 'gore', definitionEnglish: 'year', partOfSpeech: 'noun' },
    { display: 'bhachi', definitionEnglish: 'jacket', partOfSpeech: 'noun' },
  ]);
  assert.equal(lexicon.size, 2);
  assert.equal(lexicon.has('Gore'), true);
  assert.equal(lexicon.has('bhachi'), true);
  assert.equal(lexicon.get('gore')?.definitionEnglish, 'year');
  assert.equal(lexicon.getByKey('g\u001fo\u001fr\u001fe')?.display, 'gore');
  assert.equal(lexicon.has('memo'), false);
});

test('LexiconIndex rejects duplicate token_key and bad words', () => {
  assert.throws(
    () => new LexiconIndex([{ display: 'gore' }, { display: 'GORE' }]),
    /Duplicate token_key/,
  );
  assert.throws(() => new LexiconIndex([{ display: 'logo' }]), /not playable/);
  assert.throws(() => new LexiconIndex([{ display: 'a' }]), /not playable/);
});
