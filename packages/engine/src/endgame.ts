// Endgame conditions and final rack scoring (spec §7.2).

import type { Tile, TileSet } from '../../core/src/tileset.ts';
import type { GameState } from './state.ts';

export type EndReason = 'RACK_OUT' | 'SCORELESS_TURNS' | 'FORFEIT';

export interface PlayerBreakdown {
  playerId: string;
  name: string;
  gameScore: number;
  rackValue: number;
  rackBonus: number;
  finalScore: number;
}

export interface EndgameResult {
  reason: EndReason;
  endedByPlayerId: string | null;
  breakdown: PlayerBreakdown[];
  winnerIds: string[];
  penaltiesApplied: boolean;
}

function tileValue(tile: Tile, tileSet: TileSet): number {
  if (tile.isBlank || tile.token === null) return 0;
  const value = tileSet.points[tile.token];
  if (value === undefined) throw new Error(`No point value for unit: ${tile.token}`);
  return value;
}

export function rackValue(rack: readonly Tile[], tileSet: TileSet): number {
  return rack.reduce((sum, tile) => sum + tileValue(tile, tileSet), 0);
}

export function computeEndgame(
  state: GameState,
  reason: EndReason,
  tileSet: TileSet,
  opts: { applyPenalties?: boolean } = {},
): EndgameResult {
  const penaltiesApplied = opts.applyPenalties !== false;
  const values = new Map<string, number>();
  for (const player of state.players) values.set(player.id, rackValue(player.rack, tileSet));

  const endedByPlayerId =
    reason === 'RACK_OUT' ? state.players.find((player) => player.rack.length === 0)?.id ?? null : null;
  const opponentsRackValue =
    endedByPlayerId === null
      ? 0
      : state.players
          .filter((player) => player.id !== endedByPlayerId)
          .reduce((sum, player) => sum + (values.get(player.id) ?? 0), 0);

  const breakdown: PlayerBreakdown[] = state.players.map((player) => {
    const value = values.get(player.id) ?? 0;
    const bonus = penaltiesApplied && endedByPlayerId === player.id ? opponentsRackValue : 0;
    const finalScore = penaltiesApplied ? player.score - value + bonus : player.score;
    return {
      playerId: player.id,
      name: player.name,
      gameScore: player.score,
      rackValue: value,
      rackBonus: bonus,
      finalScore,
    };
  });

  const highScore = Math.max(...breakdown.map((entry) => entry.finalScore));
  return {
    reason,
    endedByPlayerId,
    breakdown,
    winnerIds: breakdown.filter((entry) => entry.finalScore === highScore).map((entry) => entry.playerId),
    penaltiesApplied,
  };
}

/** Apply final scoring to a cloned state: update scores, status and endgame breakdown. */
export function applyEndgame(state: GameState, reason: EndReason, tileSet: TileSet): EndgameResult {
  const result = computeEndgame(state, reason, tileSet);
  state.status = 'FINISHED';
  state.endgame = result;
  for (const player of state.players) {
    const entry = result.breakdown.find((item) => item.playerId === player.id);
    if (entry) player.score = entry.finalScore;
  }
  return result;
}
