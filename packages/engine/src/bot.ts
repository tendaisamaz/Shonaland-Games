// Bot opponent: token-level prefix trie and anchor-based move generation (spec §13).

import { BOARD_SIZE, inBounds } from '../../core/src/board.ts';
import type { LexiconLookup } from '../../core/src/validate.ts';
import { validatePlacement } from '../../core/src/validate.ts';
import { computeScore } from '../../core/src/score.ts';
import type { PlacedTile, Tile } from '../../core/src/tileset.ts';
import { tokenKey } from '../../core/src/alphabet.ts';
import { tokenise } from '../../core/src/tokenise.ts';
import type { GameState } from './state.ts';
import type { EngineContext } from './turn.ts';

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export interface BotTrieNode {
  children: Map<string, BotTrieNode>;
  word?: { display: string; tokenKey: string };
}

export interface BotTrie {
  root: BotTrieNode;
  wordCount: number;
  maxWordLength: number;
}

export interface BotPlacement {
  tileId: string;
  row: number;
  col: number;
  blankToken?: string;
}

export interface BotMove {
  placements: BotPlacement[];
  score: number;
  words: Array<{ text: string; axis: 'H' | 'V' }>;
  mainWord: string;
  mainTokenKey: string;
  frequencyRank: number | null;
}

export interface EnumerateOptions {
  maxMs?: number;
  limit?: number;
}

export interface ChooseActionOptions {
  random?: () => number;
  maxMs?: number;
}

function createNode(): BotTrieNode {
  return { children: new Map() };
}

/** Build a token-level prefix trie from display words. Words that do not tokenise are skipped. */
export function buildTrieFromWords(words: readonly string[]): BotTrie {
  const root = createNode();
  let wordCount = 0;
  let maxWordLength = 0;
  for (const display of words) {
    const tokens = tokenise(display);
    if (!tokens || tokens.length < 2) continue;
    let node = root;
    for (const token of tokens) {
      let child = node.children.get(token);
      if (!child) {
        child = createNode();
        node.children.set(token, child);
      }
      node = child;
    }
    if (!node.word) {
      node.word = { display, tokenKey: tokenKey(tokens) };
      wordCount += 1;
      if (tokens.length > maxWordLength) maxWordLength = tokens.length;
    }
  }
  return { root, wordCount, maxWordLength };
}

interface LineCell {
  row: number;
  col: number;
  existing: string | null;
}

function moveKey(placements: readonly BotPlacement[], tokensByTile: Map<string, string>): string {
  return placements
    .map((placement) => `${placement.row},${placement.col}:${tokensByTile.get(placement.tileId) ?? placement.blankToken ?? ''}`)
    .sort()
    .join('|');
}

interface RackState {
  /** Token used for each tile id in the current move. */
  tokensByTile: Map<string, string>;
  /** Tile id per non-blank token (FIFO). */
  normalIds: Map<string, string[]>;
  normalUsed: Map<string, number>;
  blankIds: string[];
  blankUsed: number;
}

function createRackState(rack: readonly Tile[]): RackState {
  const normalIds = new Map<string, string[]>();
  const blankIds: string[] = [];
  for (const tile of rack) {
    if (tile.isBlank || tile.token === null) {
      blankIds.push(tile.id);
    } else {
      const list = normalIds.get(tile.token) ?? [];
      list.push(tile.id);
      normalIds.set(tile.token, list);
    }
  }
  return {
    tokensByTile: new Map(),
    normalIds,
    normalUsed: new Map(),
    blankIds,
    blankUsed: 0,
  };
}

function takeNormalTile(rack: RackState, token: string): string | null {
  const ids = rack.normalIds.get(token);
  const used = rack.normalUsed.get(token) ?? 0;
  if (!ids || used >= ids.length) return null;
  rack.normalUsed.set(token, used + 1);
  rack.tokensByTile.set(ids[used], token);
  return ids[used];
}

function takeBlankTile(rack: RackState, token: string): string | null {
  if (rack.blankUsed >= rack.blankIds.length) return null;
  const id = rack.blankIds[rack.blankUsed];
  rack.blankUsed += 1;
  rack.tokensByTile.set(id, token);
  return id;
}

export function enumeratePlays(
  state: GameState,
  rack: readonly Tile[],
  ctx: EngineContext,
  trie: BotTrie,
  options: EnumerateOptions = {},
): BotMove[] {
  if (state.status !== 'IN_PROGRESS' || rack.length === 0) return [];
  const maxMs = options.maxMs ?? 500;
  const limit = options.limit ?? 1500;
  // Leave a small margin so candidate validation and sorting finish inside the cap.
  const deadline = Date.now() + Math.max(25, maxMs - 30);
  const existing = new Map<number, string>();
  for (const tile of [...state.board, ...state.pending]) {
    if (inBounds(tile.row, tile.col)) existing.set(tile.row * 16 + tile.col, tile.token);
  }
  const lexEntry = (key: string): { frequencyRank?: number } | undefined =>
    ctx.lexicon.getByKey(key) as { frequencyRank?: number } | undefined;

  // Candidate anchor cells: centre on an empty board, otherwise empty cells next to a board tile.
  const anchors: Array<{ row: number; col: number }> = [];
  if (existing.size === 0) {
    anchors.push({ row: 8, col: 8 });
  } else {
    for (let row = 1; row <= BOARD_SIZE; row++) {
      for (let col = 1; col <= BOARD_SIZE; col++) {
        if (existing.has(row * 16 + col)) continue;
        if (
          existing.has((row - 1) * 16 + col) ||
          existing.has((row + 1) * 16 + col) ||
          existing.has(row * 16 + col - 1) ||
          existing.has(row * 16 + col + 1)
        ) {
          anchors.push({ row, col });
        }
      }
    }
  }

  const results = new Map<string, BotMove>();
  let stopped = false;
  let nodeVisits = 0;

  const recordCandidate = (placements: BotPlacement[], rackState: RackState): void => {
    if (stopped || placements.length === 0) return;
    if (Date.now() > deadline) {
      stopped = true;
      return;
    }
    const key = moveKey(placements, rackState.tokensByTile);
    if (results.has(key)) return;
    const placed: PlacedTile[] = placements.map((placement) => ({
      row: placement.row,
      col: placement.col,
      token: rackState.tokensByTile.get(placement.tileId) ?? placement.blankToken ?? '',
      isBlank: placement.blankToken !== undefined,
      tileId: placement.tileId,
      placedOnTurn: state.turnNumber,
    }));
    const validation = validatePlacement(placed, state.board, ctx.lexicon as LexiconLookup);
    if (!validation.valid) return;
    const score = computeScore(validation.words, placed, ctx.tileSet);
    const mainWordObj = validation.words[0];
    if (!mainWordObj) return;
    const entry = lexEntry(mainWordObj.tokenKey);
    const move: BotMove = {
      placements: placements.map((placement) => ({ ...placement })),
      score,
      words: validation.words.map((word) => ({ text: word.text, axis: word.axis })),
      mainWord: mainWordObj.text,
      mainTokenKey: mainWordObj.tokenKey,
      frequencyRank: typeof entry?.frequencyRank === 'number' ? entry.frequencyRank : null,
    };
    results.set(key, move);
    if (results.size >= limit) stopped = true;
  };

  const generateForAnchor = (anchor: { row: number; col: number }, axis: 'H' | 'V'): void => {
    if (stopped) return;
    const anchorIndex = axis === 'H' ? anchor.col : anchor.row;
    const lineCells: LineCell[] = [];
    for (let index = 1; index <= BOARD_SIZE; index++) {
      const row = axis === 'H' ? anchor.row : index;
      const col = axis === 'H' ? index : anchor.col;
      lineCells.push({ row, col, existing: existing.get(row * 16 + col) ?? null });
    }

    // How many existing tiles sit directly before the anchor along this line.
    let leftRun = 0;
    for (let index = anchorIndex - 2; index >= 0; index--) {
      if (lineCells[index].existing !== null) leftRun += 1;
      else break;
    }
    const minStart = Math.max(1, anchorIndex - 7 - leftRun);
    const maxStart = anchorIndex;

    for (let start = minStart; start <= maxStart; start++) {
      if (stopped) return;
      // A word cannot start in the middle of an existing run.
      if (start > 1 && lineCells[start - 2].existing !== null) continue;
      const rackState = createRackState(rack);
      const placements: BotPlacement[] = [];

      const visit = (index: number, node: BotTrieNode, coveredAnchor: boolean, placedCount: number): void => {
        if (stopped) return;
        nodeVisits += 1;
        if ((nodeVisits & 15) === 0 && Date.now() > deadline) {
          stopped = true;
          return;
        }
        if (index > BOARD_SIZE) {
          if (node.word && coveredAnchor && placedCount > 0) {
            recordCandidate(placements, rackState);
          }
          return;
        }
        const cell = lineCells[index - 1];
        const isAnchorCell = index === anchorIndex;
        if (cell.existing !== null) {
          const child = node.children.get(cell.existing);
          if (!child) return;
          visit(index + 1, child, coveredAnchor, placedCount);
          return;
        }

        // We are on an empty cell. The word may end here if it already covers the anchor
        // and contains at least one newly placed tile.
        if (node.word && coveredAnchor && placedCount > 0) {
          recordCandidate(placements, rackState);
          if (stopped) return;
        }

        if (placedCount >= rack.length) return;

        for (const [token, child] of node.children) {
          // Normal tile first.
          const usedNormal = rackState.normalUsed.get(token) ?? 0;
          const ids = rackState.normalIds.get(token);
          if (ids && usedNormal < ids.length) {
            const tileId = takeNormalTile(rackState, token)!;
            placements.push({ tileId, row: cell.row, col: cell.col });
            visit(index + 1, child, coveredAnchor || isAnchorCell, placedCount + 1);
            placements.pop();
            rackState.normalUsed.set(token, usedNormal);
            rackState.tokensByTile.delete(tileId);
            if (stopped) return;
          }
          // Blank tile can stand for any child token.
          if (rackState.blankUsed < rackState.blankIds.length) {
            const blankBefore = rackState.blankUsed;
            const blankId = takeBlankTile(rackState, token)!;
            placements.push({ tileId: blankId, row: cell.row, col: cell.col, blankToken: token });
            visit(index + 1, child, coveredAnchor || isAnchorCell, placedCount + 1);
            placements.pop();
            rackState.tokensByTile.delete(blankId);
            rackState.blankUsed = blankBefore;
            if (stopped) return;
          }
        }
      };

      visit(start, trie.root, false, 0);
      if (stopped) return;
    }
  };

  for (const anchor of anchors) {
    if (stopped) break;
    generateForAnchor(anchor, 'H');
    if (stopped) break;
    generateForAnchor(anchor, 'V');
  }

  return Array.from(results.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const rankA = a.frequencyRank ?? Number.MAX_SAFE_INTEGER;
    const rankB = b.frequencyRank ?? Number.MAX_SAFE_INTEGER;
    if (rankA !== rankB) return rankA - rankB;
    return b.mainWord.length - a.mainWord.length;
  });
}

function sortByScore(candidates: readonly BotMove[]): BotMove[] {
  return [...candidates].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const rankA = a.frequencyRank ?? Number.MAX_SAFE_INTEGER;
    const rankB = b.frequencyRank ?? Number.MAX_SAFE_INTEGER;
    return rankA - rankB;
  });
}

export function chooseBotMove(
  candidates: readonly BotMove[],
  difficulty: BotDifficulty,
  random: () => number = Math.random,
): BotMove | null {
  if (candidates.length === 0) return null;
  const sorted = sortByScore(candidates);

  if (difficulty === 'easy') {
    if (random() < 0.2) return null; // 20% pass chance.
    const pool = sorted.slice(0, Math.min(5, sorted.length));
    return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))] ?? null;
  }

  if (difficulty === 'medium') {
    const ranked = sorted
      .filter((move) => move.frequencyRank !== null)
      .sort((a, b) => (a.frequencyRank ?? Number.MAX_SAFE_INTEGER) - (b.frequencyRank ?? Number.MAX_SAFE_INTEGER));
    if (ranked.length > 0) {
      const poolSize = Math.max(1, Math.ceil(ranked.length * 0.3));
      const pool = ranked.slice(0, poolSize);
      return sortByScore(pool)[0] ?? null;
    }
    return sorted[0];
  }

  return sorted[0] ?? null;
}

function highestValueTiles(rack: readonly Tile[], tileSet: EngineContext['tileSet'], count: number): string[] {
  return [...rack]
    .sort((a, b) => {
      const valueA = a.isBlank || a.token === null ? 0 : (tileSet.points[a.token] ?? 0);
      const valueB = b.isBlank || b.token === null ? 0 : (tileSet.points[b.token] ?? 0);
      return valueB - valueA;
    })
    .slice(0, count)
    .map((tile) => tile.id);
}

export type BotActionPlan =
  | { type: 'PLAY'; move: BotMove }
  | { type: 'EXCHANGE'; tileIds: string[] }
  | { type: 'PASS' };

/** Pick a bot action without changing state. The caller applies it through the normal turn machine. */
export function chooseBotAction(
  state: GameState,
  rack: readonly Tile[],
  ctx: EngineContext,
  trie: BotTrie,
  difficulty: BotDifficulty,
  options: ChooseActionOptions = {},
): BotActionPlan {
  const random = options.random ?? Math.random;
  const candidates = enumeratePlays(state, rack, ctx, trie, { maxMs: options.maxMs });
  if (candidates.length > 0) {
    const move = chooseBotMove(candidates, difficulty, random);
    if (move) return { type: 'PLAY', move };
    // Only Easy's deliberate 20% pass roll reaches here when moves exist.
    return { type: 'PASS' };
  }

  if (state.bag.length >= 3 && rack.length > 0) {
    return { type: 'EXCHANGE', tileIds: highestValueTiles(rack, ctx.tileSet, Math.min(3, rack.length)) };
  }
  return { type: 'PASS' };
}

