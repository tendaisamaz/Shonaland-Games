import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validatePlacement, type ReasonCode, type ValidationResult } from './validate.ts';
import { makeLexicon, makeTile, wordTiles } from './test-utils.ts';

const LEXICON = makeLexicon(['gore', 'gores', 'amai', 'rudo', 'mpeni', 'nkuni', 'ntene', 'chai', 'chikoro']);

function expectInvalid(result: ValidationResult, reason: ReasonCode, word?: string): void {
  assert.equal(result.valid, false);
  if (result.valid) throw new Error('Expected an invalid placement');
  assert.equal(result.reason, reason);
  if (word !== undefined) assert.equal(result.word, word);
}

test('R1 NO_TILES with an empty board and with an existing board', () => {
  expectInvalid(validatePlacement([], [], LEXICON), 'NO_TILES');
  const board = wordTiles('gore', 8, 8, { placedOnTurn: 1 });
  expectInvalid(validatePlacement([], board, LEXICON), 'NO_TILES');
});

test('R2 NOT_IN_LINE for a diagonal and for a bent line', () => {
  const diagonal = [makeTile(8, 8, 'g'), makeTile(9, 9, 'o')];
  expectInvalid(validatePlacement(diagonal, [], LEXICON), 'NOT_IN_LINE');

  const bent = [makeTile(7, 8, 'g'), makeTile(8, 8, 'o'), makeTile(8, 9, 'r')];
  expectInvalid(validatePlacement(bent, [], LEXICON), 'NOT_IN_LINE');
});

test('R3 GAP for a row gap and for a column gap', () => {
  const rowGap = [makeTile(8, 8, 'g'), makeTile(8, 10, 'r')];
  expectInvalid(validatePlacement(rowGap, [], LEXICON), 'GAP');

  const columnGap = [makeTile(7, 8, 'g'), makeTile(9, 8, 'r')];
  expectInvalid(validatePlacement(columnGap, [], LEXICON), 'GAP');
});

test('R4 OFF_CENTRE for two first moves that miss (8,8)', () => {
  expectInvalid(validatePlacement(wordTiles('gore', 8, 9), [], LEXICON), 'OFF_CENTRE');
  expectInvalid(validatePlacement(wordTiles('gore', 1, 1), [], LEXICON), 'OFF_CENTRE');
});

test('R4 DISCONNECTED for a far play and for a diagonal-only touch', () => {
  const board = wordTiles('gore', 8, 8, { placedOnTurn: 1 });
  expectInvalid(validatePlacement(wordTiles('amai', 1, 1, { placedOnTurn: 2 }), board, LEXICON), 'DISCONNECTED');
  expectInvalid(validatePlacement([makeTile(7, 7, 'a', { placedOnTurn: 2 })], board, LEXICON), 'DISCONNECTED');
});

test('R6 TOO_SHORT for a one-tile first play on the centre', () => {
  expectInvalid(validatePlacement([makeTile(8, 8, 'g')], [], LEXICON), 'TOO_SHORT');
  expectInvalid(validatePlacement([makeTile(8, 8, 'a', { isBlank: true })], [], LEXICON), 'TOO_SHORT');
});

test('R7 NOT_IN_LEXICON returns the failing word', () => {
  expectInvalid(validatePlacement(wordTiles('baba', 8, 7), [], LEXICON), 'NOT_IN_LEXICON', 'baba');
});

test('R7 checks cross-words when the main word is valid', () => {
  const board = wordTiles('gore', 8, 8, { placedOnTurn: 1 });
  const placed = wordTiles('amai', 7, 8, { placedOnTurn: 2 });
  expectInvalid(validatePlacement(placed, board, LEXICON), 'NOT_IN_LEXICON', 'ag');
});

test('single-tile extension of an existing word is valid', () => {
  const board = wordTiles('gore', 8, 8, { placedOnTurn: 1 });
  const placed = [makeTile(8, 12, 's', { placedOnTurn: 2 })];
  const result = validatePlacement(placed, board, LEXICON);

  assert.equal(result.valid, true);
  if (!result.valid) return;
  assert.equal(result.words.length, 1);
  assert.equal(result.words[0].text, 'gores');
  assert.equal(result.words[0].cells[0].isNewlyPlaced, false);
  assert.equal(result.words[0].cells[4].isNewlyPlaced, true);
});

test('bridging play across an existing tile is valid', () => {
  const board = [makeTile(8, 9, 'o', { placedOnTurn: 1 })];
  const placed = [
    makeTile(8, 8, 'g', { placedOnTurn: 2 }),
    makeTile(8, 10, 'r', { placedOnTurn: 2 }),
    makeTile(8, 11, 'e', { placedOnTurn: 2 }),
  ];
  const result = validatePlacement(placed, board, LEXICON);

  assert.equal(result.valid, true);
  if (!result.valid) return;
  assert.equal(result.words.length, 1);
  assert.equal(result.words[0].text, 'gore');
});

test('multi-word play with a main word and two cross-words is valid', () => {
  const board = [
    makeTile(9, 8, 'o', { placedOnTurn: 1 }), makeTile(10, 8, 'r', { placedOnTurn: 1 }), makeTile(11, 8, 'e', { placedOnTurn: 1 }),
    makeTile(9, 10, 'u', { placedOnTurn: 1 }), makeTile(10, 10, 'd', { placedOnTurn: 1 }), makeTile(11, 10, 'o', { placedOnTurn: 1 }),
  ];
  const placed = wordTiles('gore', 8, 8, { placedOnTurn: 2 });
  const result = validatePlacement(placed, board, LEXICON);

  assert.equal(result.valid, true);
  if (!result.valid) return;
  assert.deepEqual(
    result.words.map((word) => `${word.axis}:${word.text}`),
    ['H:gore', 'V:gore', 'V:rudo'],
  );
});

for (const word of ['mpeni', 'nkuni', 'ntene']) {
  test(`${word} validates as a five-token word`, () => {
    const placed = wordTiles(word, 8, 6);
    assert.equal(placed.length, 5);
    const result = validatePlacement(placed, [], LEXICON);
    assert.equal(result.valid, true);
    if (!result.valid) return;
    assert.equal(result.words.length, 1);
    assert.equal(result.words[0].text, word);
    assert.equal(result.words[0].cells.length, 5);
  });
}
