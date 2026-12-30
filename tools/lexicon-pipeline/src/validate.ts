// Phase 3 validation: invariants T1-T3 (spec §3.3, §5.4) and lexicon data checks.

import { normaliseWord, tokenKey } from '../../../packages/core/src/alphabet.ts';
import { tokenise } from '../../../packages/core/src/tokenise.ts';
import { MAX_TOKENS, MIN_TOKENS } from './clean.ts';
import { POS_VOCAB } from './enrich.ts';
import type { EnrichedWord } from './types.ts';
import {
  BLANK_COUNT,
  MAX_UNIT_TILES,
  MIN_UNIT_TILES,
  MIN_VOWELS_PER_RACK,
  RACK_SIZE,
  TOTAL_TILES,
  TOTAL_UNIT_TILES,
  VOWELS,
  VOWEL_SHARE_MAX,
  VOWEL_SHARE_MIN,
  type GeneratedTileset,
} from './tileset.ts';

export interface BuildValidationResult {
  ok: boolean;
  t1: string[];
  t2: string[];
  t3: string[];
  lexicon: string[];
  all: string[];
}

/** T1: every word tokenises with units in the alphabet and join(tokens) is the word. */
export function validateT1(words: readonly EnrichedWord[], alphabet: readonly string[]): string[] {
  const errors: string[] = [];
  const allowed = new Set(alphabet);

  for (const word of words) {
    const normalised = normaliseWord(word.word);
    if (normalised !== word.word) errors.push(`T1: word "${word.word}" is not normalised`);
    const tokens = tokenise(normalised);
    if (tokens === null) {
      errors.push(`T1: word "${word.word}" cannot be tokenised`);
      continue;
    }
    if (tokens.join('') !== normalised) errors.push(`T1: tokens of "${word.word}" do not join back to the word`);
    if (tokens.length < MIN_TOKENS || tokens.length > MAX_TOKENS) {
      errors.push(`T1: word "${word.word}" has ${tokens.length} tokens; allowed ${MIN_TOKENS}-${MAX_TOKENS}`);
    }
    if (word.tokens.length !== tokens.length || word.tokens.some((token, i) => token !== tokens[i])) {
      errors.push(`T1: stored tokens for "${word.word}" do not match the tokeniser`);
    }
    if (tokenKey(tokens) !== word.tokenKey) {
      errors.push(`T1: token_key for "${word.word}" does not match its tokens`);
    }
    for (const token of tokens) {
      if (!allowed.has(token)) errors.push(`T1: word "${word.word}" uses unit "${token}" not in the derived alphabet`);
    }
  }
  return errors;
}

/** T2: every unit in the derived alphabet has at least one tile in the bag. */
export function validateT2(tileset: GeneratedTileset): string[] {
  const errors: string[] = [];
  for (const unit of tileset.alphabet) {
    const count = tileset.counts[unit];
    if (count === undefined) {
      errors.push(`T2: unit "${unit}" has no tile count`);
    } else if (!Number.isInteger(count) || count < MIN_UNIT_TILES) {
      errors.push(`T2: unit "${unit}" has ${count} tiles; need at least ${MIN_UNIT_TILES}`);
    }
  }
  return errors;
}

/** T3: bag gates from spec §5.4. */
export function validateT3(tileset: GeneratedTileset): string[] {
  const errors: string[] = [];
  const alphabet = tileset.alphabet;
  const counts = tileset.counts;

  if (new Set(alphabet).size !== alphabet.length) errors.push('T3: alphabet has duplicate units');
  if (tileset.blankCount !== BLANK_COUNT) {
    errors.push(`T3: blank count is ${tileset.blankCount}; expected ${BLANK_COUNT}`);
  }

  const countKeys = Object.keys(counts);
  const extraUnits = countKeys.filter((unit) => !alphabet.includes(unit));
  if (extraUnits.length > 0) {
    errors.push(`T3: counts have units not in the alphabet: ${extraUnits.sort().join(', ')}`);
  }
  const distinctUnits = new Set(countKeys).size;
  if (distinctUnits !== alphabet.length) {
    errors.push(`T3: distinct units is ${distinctUnits}; alphabet size is ${alphabet.length}`);
  }

  let unitTiles = 0;
  let vowelTiles = 0;
  for (const unit of alphabet) {
    const count = counts[unit];
    if (count === undefined) continue; // T2 reports the missing count
    if (!Number.isInteger(count)) {
      errors.push(`T3: tile count for "${unit}" is not an integer`);
      continue;
    }
    if (count < MIN_UNIT_TILES) errors.push(`T3: unit "${unit}" has ${count} tiles; minimum is ${MIN_UNIT_TILES}`);
    if (count > MAX_UNIT_TILES) errors.push(`T3: unit "${unit}" has ${count} tiles; maximum is ${MAX_UNIT_TILES}`);
    unitTiles += count;
    if (VOWELS.has(unit)) vowelTiles += count;
  }

  if (unitTiles !== TOTAL_UNIT_TILES) {
    errors.push(`T3: unit tiles is ${unitTiles}; expected ${TOTAL_UNIT_TILES}`);
  }
  const totalTiles = unitTiles + tileset.blankCount;
  if (totalTiles !== TOTAL_TILES) {
    errors.push(`T3: total tiles is ${totalTiles}; expected ${TOTAL_TILES}`);
  }

  const vowelShare = vowelTiles / TOTAL_TILES;
  if (vowelShare < VOWEL_SHARE_MIN || vowelShare > VOWEL_SHARE_MAX) {
    errors.push(
      `T3: vowel share ${(vowelShare * 100).toFixed(2)}% is outside ${VOWEL_SHARE_MIN * 100}-${VOWEL_SHARE_MAX * 100}%`,
    );
  }
  const vowelsPerRack = vowelShare * RACK_SIZE;
  if (vowelsPerRack < MIN_VOWELS_PER_RACK) {
    errors.push(`T3: vowels per rack is ${vowelsPerRack.toFixed(2)}; minimum is ${MIN_VOWELS_PER_RACK}`);
  }
  return errors;
}

export interface LexiconValidationOptions {
  /** When true, every word needs an English gloss and a part of speech (v1 gate). */
  requireGloss?: boolean;
}

/** Automated lexicon checks from spec §12.2. */
export function validateLexicon(words: readonly EnrichedWord[], opts: LexiconValidationOptions = {}): string[] {
  const errors: string[] = [];
  if (words.length === 0) errors.push('Lexicon has no words');
  const seenKeys = new Map<string, string>();
  for (const word of words) {
    const previous = seenKeys.get(word.tokenKey);
    if (previous !== undefined) {
      errors.push(`Duplicate token_key for words "${previous}" and "${word.word}"`);
    } else {
      seenKeys.set(word.tokenKey, word.word);
    }
    const hasGloss = word.gloss.trim() !== '';
    const hasPos = word.pos.trim() !== '';
    if (!['reviewed', 'unreviewed', 'needs_gloss'].includes(word.reviewStatus)) {
      errors.push(`Unknown review status "${word.reviewStatus}" for word "${word.word}"`);
    }
    if (opts.requireGloss) {
      if (!hasGloss) errors.push(`Missing English gloss for word "${word.word}"`);
      if (!hasPos) errors.push(`Missing part of speech for word "${word.word}"`);
    } else if (!hasGloss && word.reviewStatus !== 'needs_gloss') {
      errors.push(`Missing English gloss for word "${word.word}" (only needs_gloss words may lack a gloss in a draft)`);
    }
    for (const part of word.partsOfSpeech) {
      if (!POS_VOCAB.includes(part)) errors.push(`Unknown part of speech "${part}" for word "${word.word}"`);
    }
    if (!Number.isInteger(word.frequencyRank) || word.frequencyRank < 1) {
      errors.push(`Bad frequency rank for word "${word.word}"`);
    }
    if (word.tokens.length < MIN_TOKENS || word.tokens.length > MAX_TOKENS) {
      errors.push(`Word "${word.word}" has ${word.tokens.length} tokens; allowed ${MIN_TOKENS}-${MAX_TOKENS}`);
    }
  }
  return errors;
}

export function validateBuild(
  words: readonly EnrichedWord[],
  tileset: GeneratedTileset,
  derivedUnits?: readonly string[],
  opts: LexiconValidationOptions = {},
): BuildValidationResult {
  const t1 = validateT1(words, tileset.alphabet);
  const t2 = validateT2(tileset);
  const t3 = validateT3(tileset);
  if (derivedUnits) {
    const alphabetSet = new Set(tileset.alphabet);
    const derivedSet = new Set(derivedUnits);
    if (derivedUnits.length !== tileset.alphabet.length || derivedUnits.some((u) => !alphabetSet.has(u))) {
      t3.push(`T3: derived alphabet (${derivedUnits.length} units) does not match tileset alphabet (${tileset.alphabet.length} units)`);
    }
    for (const unit of tileset.alphabet) {
      if (!derivedSet.has(unit)) t3.push(`T3: tileset has unit "${unit}" that is not in the derived alphabet`);
    }
  }
  const lexicon = validateLexicon(words, opts);
  const all = [...lexicon, ...t1, ...t2, ...t3];
  return { ok: all.length === 0, t1, t2, t3, lexicon, all };
}
