// Turn machine actions (spec §7, §8, §9, §10).

import { cellKey, inBounds } from '../../core/src/board.ts';
import { computeScore } from '../../core/src/score.ts';
import { validatePlacement, type LexiconLookup } from '../../core/src/validate.ts';
import type { ExtractedWord } from '../../core/src/words.ts';
import type { PlacedTile, Tile, TileSet } from '../../core/src/tileset.ts';
import { drawFromBag, fillRack, shuffleWithRng } from './bag.ts';
import { applyEndgame } from './endgame.ts';
import {
  cloneGameState,
  type ActionResult,
  type GameAction,
  type GameState,
  type Move,
  type Player,
} from './state.ts';

export interface EngineContext {
  lexicon: LexiconLookup;
  tileSet: TileSet;
}

function fail(state: GameState, error: string, extra: Partial<ActionResult> = {}): ActionResult {
  return { ok: false, state, error, ...extra };
}

function shuffleRack(player: Player, rngState: number): number {
  const shuffled = shuffleWithRng(player.rack, rngState);
  player.rack = shuffled.items;
  return shuffled.rngState;
}

function currentPlayer(state: GameState): Player {
  return state.players[state.currentPlayerIndex];
}

function advanceTurn(state: GameState): void {
  state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
  state.turnNumber += 1;
}

function finishIfNeeded(state: GameState, tileSet: TileSet, rackOut: boolean): void {
  if (rackOut) {
    applyEndgame(state, 'RACK_OUT', tileSet);
  } else if (state.consecutiveScorelessTurns >= 6) {
    applyEndgame(state, 'SCORELESS_TURNS', tileSet);
  }
}

export function applyAction(state: GameState, action: GameAction, ctx: EngineContext): ActionResult {
  if (state.status === 'FINISHED') {
    return fail(state, 'GAME_FINISHED');
  }

  switch (action.type) {
    case 'PLACE_TILE': {
      if (!inBounds(action.row, action.col)) return fail(state, 'OUT_OF_BOUNDS');
      const next = cloneGameState(state);
      const player = currentPlayer(next);
      const tileIndex = player.rack.findIndex((tile) => tile.id === action.tileId);
      if (tileIndex < 0) return fail(state, 'TILE_NOT_IN_RACK');
      const tile = player.rack[tileIndex];

      const occupied = new Set<string>([
        ...next.board.map((t) => cellKey(t.row, t.col)),
        ...next.pending.map((t) => cellKey(t.row, t.col)),
      ]);
      if (occupied.has(cellKey(action.row, action.col))) return fail(state, 'CELL_OCCUPIED');

      let token: string;
      if (tile.isBlank) {
        if (!action.blankToken) return fail(state, 'BLANK_NEEDS_TOKEN');
        token = action.blankToken;
        if (!Object.prototype.hasOwnProperty.call(ctx.tileSet.points, token)) {
          return fail(state, 'INVALID_BLANK_TOKEN');
        }
      } else {
        if (tile.token === null) return fail(state, 'INVALID_TILE');
        token = tile.token;
      }

      player.rack.splice(tileIndex, 1);
      next.pending.push({
        row: action.row,
        col: action.col,
        token,
        isBlank: tile.isBlank,
        tileId: tile.id,
        placedOnTurn: next.turnNumber,
      });
      return { ok: true, state: next };
    }

    case 'RECALL_TILES': {
      if (state.pending.length === 0) return { ok: true, state };
      const next = cloneGameState(state);
      const player = currentPlayer(next);
      for (const placed of next.pending) {
        player.rack.push({
          id: placed.tileId,
          token: placed.isBlank ? null : placed.token,
          isBlank: placed.isBlank,
        });
      }
      next.pending = [];
      return { ok: true, state: next };
    }

    case 'SHUFFLE_RACK': {
      const next = cloneGameState(state);
      const player = currentPlayer(next);
      next.rngState = shuffleRack(player, next.rngState);
      return { ok: true, state: next };
    }

    case 'SUBMIT': {
      if (state.pending.length === 0) return fail(state, 'NO_TILES');
      const validation = validatePlacement(state.pending, state.board, ctx.lexicon);
      if (!validation.valid) {
        return fail(state, validation.reason, {
          word: validation.word,
          validation,
        });
      }

      const score = computeScore(validation.words, state.pending, ctx.tileSet);
      const next = cloneGameState(state);
      const player = currentPlayer(next);
      const placed: PlacedTile[] = next.pending.map((tile) => ({ ...tile }));
      next.board.push(...placed);
      next.pending = [];
      player.score += score;

      const filled = fillRack(player.rack, next.bag);
      player.rack = filled.rack;
      next.bag = filled.bag;

      const move: Move = {
        type: 'PLAY',
        playerId: player.id,
        turnNumber: next.turnNumber,
        placed,
        words: validation.words.map((word: ExtractedWord) => ({ text: word.text, axis: word.axis })),
        score,
        bingo: placed.length === 7,
      };
      next.moveLog.push(move);
      next.consecutiveScorelessTurns = 0;

      const rackOut = next.bag.length === 0 && player.rack.length === 0;
      advanceTurn(next);
      finishIfNeeded(next, ctx.tileSet, rackOut);
      return { ok: true, state: next, move, validation };
    }

    case 'EXCHANGE': {
      if (state.pending.length > 0) return fail(state, 'TILES_PLACED');
      if (action.tileIds.length === 0) return fail(state, 'NO_TILES_SELECTED');
      if (new Set(action.tileIds).size !== action.tileIds.length) return fail(state, 'DUPLICATE_TILE');

      const playerBefore = currentPlayer(state);
      const rackIds = new Set(playerBefore.rack.map((tile) => tile.id));
      if (action.tileIds.some((id) => !rackIds.has(id))) return fail(state, 'TILE_NOT_IN_RACK');
      if (state.bag.length < action.tileIds.length) return fail(state, 'BAG_TOO_SMALL');

      const next = cloneGameState(state);
      const player = currentPlayer(next);
      const selectedIds = new Set(action.tileIds);
      const selected: Tile[] = [];
      const kept: Tile[] = [];
      for (const tile of player.rack) {
        if (selectedIds.has(tile.id)) selected.push(tile);
        else kept.push(tile);
      }

      // Draw from the existing bag first, so exchanged tiles cannot come straight back.
      // Then mix the returned tiles into the remaining bag and reshuffle for the next draw.
      const drawn = drawFromBag(next.bag, action.tileIds.length);
      const shuffled = shuffleWithRng([...drawn.bag, ...selected], next.rngState);
      next.rngState = shuffled.rngState;
      next.bag = shuffled.items;
      player.rack = [...kept, ...drawn.drawn];

      const move: Move = {
        type: 'EXCHANGE',
        playerId: player.id,
        turnNumber: next.turnNumber,
        tileIds: [...action.tileIds],
        count: action.tileIds.length,
      };
      next.moveLog.push(move);
      // An exchange scores no points, so it counts toward the six scoreless turns (WF-9).
      next.consecutiveScorelessTurns += 1;
      advanceTurn(next);
      finishIfNeeded(next, ctx.tileSet, false);
      return { ok: true, state: next, move };
    }

    case 'PASS': {
      if (state.pending.length > 0) return fail(state, 'TILES_PLACED');
      const next = cloneGameState(state);
      const player = currentPlayer(next);
      const move: Move = {
        type: 'PASS',
        playerId: player.id,
        turnNumber: next.turnNumber,
      };
      next.moveLog.push(move);
      next.consecutiveScorelessTurns += 1;
      advanceTurn(next);
      finishIfNeeded(next, ctx.tileSet, false);
      return { ok: true, state: next, move };
    }

    case 'USE_BOOST':
      return fail(state, 'NOT_IMPLEMENTED');

    default:
      return fail(state, 'UNKNOWN_ACTION');
  }
}
