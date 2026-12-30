import {
  chooseBotAction,
  type BotActionPlan,
  type BotDifficulty,
  type BotMove,
  type BotTrie,
  type BotTrieNode,
} from '../../../../packages/engine/src/bot.ts';
import { tokenise } from '../../../../packages/core/src/tokenise.ts';
import { tokenKey } from '../../../../packages/core/src/alphabet.ts';
import words from '../data/lexicon-words.json';

export type { BotActionPlan, BotDifficulty, BotMove };
export const BOT_DIFFICULTIES: BotDifficulty[] = ['easy', 'medium', 'hard'];
export const BOT_DIFFICULTY_LABELS: Record<BotDifficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

const WORD_LIST = words as string[];
const CHUNK_SIZE = 2500;

let trie: BotTrie = { root: { children: new Map() }, wordCount: 0, maxWordLength: 0 };
let nextIndex = 0;
let building = false;
let ready = false;

function addWord(display: string): void {
  const tokens = tokenise(display);
  if (!tokens || tokens.length < 2) return;
  let node: BotTrieNode = trie.root;
  for (const token of tokens) {
    let child = node.children.get(token);
    if (!child) {
      child = { children: new Map() };
      node.children.set(token, child);
    }
    node = child;
  }
  if (!node.word) {
    node.word = { display, tokenKey: tokenKey(tokens) };
    trie.wordCount += 1;
    if (tokens.length > trie.maxWordLength) trie.maxWordLength = tokens.length;
  }
}

function finishSynchronously(): void {
  while (nextIndex < WORD_LIST.length) {
    addWord(WORD_LIST[nextIndex]);
    nextIndex += 1;
  }
  ready = true;
  building = false;
}

function processChunk(): void {
  if (ready) {
    building = false;
    return;
  }
  const end = Math.min(WORD_LIST.length, nextIndex + CHUNK_SIZE);
  while (nextIndex < end) {
    addWord(WORD_LIST[nextIndex]);
    nextIndex += 1;
  }
  if (nextIndex >= WORD_LIST.length) {
    ready = true;
    building = false;
    return;
  }
  setTimeout(processChunk, 0);
}

/** Build the token trie in short background chunks so the UI does not freeze. */
export function preloadBotTrie(): void {
  if (ready || building) return;
  building = true;
  setTimeout(processChunk, 30);
}

/** Return the trie, finishing any remaining words synchronously if a bot must move now. */
export function getBotTrie(): BotTrie {
  if (!ready) finishSynchronously();
  return trie;
}

export function isBotTrieReady(): boolean {
  return ready;
}

export function planBotAction(
  ...args: Parameters<typeof chooseBotAction>
): BotActionPlan {
  return chooseBotAction(...args);
}
