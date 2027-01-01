// Pure helpers for online play (Phase 3). No React, Expo or network imports, so Node tests can load this file.

import type { PlacedTile, Tile } from '../../../../packages/core/src/tileset.ts';
import type { EndgameResult } from '../../../../packages/engine/src/endgame.ts';
import type { BoostUse, BoostType } from '../../../../packages/engine/src/boosts.ts';
import type { GameState, Move } from '../../../../packages/engine/src/state.ts';

export interface OnlinePlacementInput {
  row: number;
  col: number;
  tile_id: string;
  blank_token?: string;
}

export interface OnlineMoveRequest {
  type: 'play' | 'exchange' | 'pass';
  placements?: OnlinePlacementInput[];
  tile_ids?: string[];
}

export interface OnlinePendingMove {
  moveId: string;
  expectedTurn: number;
  request: OnlineMoveRequest;
}

export interface ServerGameJson {
  id: string;
  status: string;
  host_id: string | null;
  seat_count: number;
  turn_number: number;
  current_seat: number | null;
  invite_code: string;
  invite_expires_at: string;
  lexicon_version: string;
  tileset_version: string;
  board: PlacedTile[];
  scoreless_turns: number;
  bag_count: number;
  finished_reason: string | null;
  endgame: EndgameResult | null;
  /** Show word validity while placing tiles. Missing on old rows reads as true. */
  show_validity?: boolean;
  /** Boosts are on for this game. Missing on old rows reads as true. */
  show_boosts?: boolean;
  /** Boost uses in this game: who used which boost on which turn. */
  boost_uses?: Array<{ user_id?: string | null; boost?: string; turn_number?: number }> | null;
}

export interface ServerPlayerJson {
  /** Null when the player deleted their account. The seat and score stay for the game history. */
  user_id: string | null;
  seat: number;
  display_name: string;
  score: number;
  forfeited_at?: string | null;
  joined_at?: string;
}

export interface ServerMoveJson {
  move_id?: string;
  turn_number: number;
  type: string;
  score?: number;
  placements?: PlacedTile[] | null;
  words?: Array<{ text: string; axis: 'H' | 'V' }> | null;
  exchange_count?: number | null;
}

export interface OnlineGamePayload {
  ok: true;
  game: ServerGameJson;
  players: ServerPlayerJson[];
  my_rack?: Tile[];
  my_seat?: number;
  move?: ServerMoveJson;
  duplicate?: boolean;
  /** Word Spy tiles for the caller only, for the current turn. */
  spy_reveal?: { tiles?: Tile[] | null; target_user_id?: string | null; turn_number?: number | null } | null;
}

export interface OnlineGameSummaryPlayer {
  seat: number;
  display_name: string;
  score: number;
  forfeited_at?: string | null;
}

/** One row from `list_my_games`. Names, scores and turn order only; no hidden data. */
export interface OnlineGameSummary {
  id: string;
  status: string;
  seat_count: number;
  turn_number: number;
  current_seat: number | null;
  my_seat: number;
  my_turn: boolean;
  invite_code: string | null;
  invite_expires_at: string | null;
  last_move_at: string | null;
  created_at: string;
  players: OnlineGameSummaryPlayer[];
}

export interface ServerMoveRow {
  user_id: string | null;
  turn_number: number;
  type: string;
  placements?: PlacedTile[] | null;
  words?: Array<{ text: string; axis: 'H' | 'V' }> | null;
  score?: number;
  exchange_count?: number | null;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BOOST_NAMES: readonly BoostType[] = ['HINT', 'SHOW_WHERE', 'QUICK_WORD', 'WORD_SPY', 'SWAP_TILE'];

function isBoostType(value: unknown): value is BoostType {
  return typeof value === 'string' && (BOOST_NAMES as readonly string[]).includes(value);
}

export function isOnlineGameId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

const INVITE_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;

/** Cleans typed invite codes: upper case, letters and digits only, at most 6 characters. */
export function normaliseInviteCode(input: string): string {
  return String(input ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

/** True when the code is 6 easy-to-read characters (no I, O, 0 or 1). */
export function isValidInviteCode(value: unknown): value is string {
  return typeof value === 'string' && INVITE_CODE_PATTERN.test(value);
}

/** Share link for a code. Uses the web origin when given, else the app scheme link. */
export function inviteShareLink(code: string, origin?: string | null): string {
  const clean = normaliseInviteCode(code);
  if (origin && /^https?:\/\//i.test(origin)) return `${origin.replace(/\/+$/, '')}/join/${clean}`;
  return `shonawordwars://join/${clean}`;
}

/** Short line for when the lobby invite stops working. */
export function inviteExpiryText(expiresAt: string, now = Date.now()): string {
  const time = new Date(expiresAt).getTime();
  if (!Number.isFinite(time)) return '';
  const diff = time - now;
  if (diff <= 0) return 'Expired';
  if (diff >= 3600000) {
    const hours = Math.ceil(diff / 3600000);
    return `Expires in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  const minutes = Math.max(1, Math.ceil(diff / 60000));
  return `Expires in ${minutes} min`;
}

/** Sorts a game's players by seat. */
function sortedPlayers(game: OnlineGameSummary): OnlineGameSummaryPlayer[] {
  return [...(game.players ?? [])].sort((a, b) => a.seat - b.seat);
}

/** Title line for an online game card, for example "Tendai vs Rudo". */
export function onlineGameTitle(game: OnlineGameSummary): string {
  const names = sortedPlayers(game).map((player) => player.display_name);
  return names.length > 0 ? names.join(' vs ') : 'Online game';
}

/** Score line for an online game card, for example "Tendai 14 · Rudo 0". */
export function onlineGameScoreLine(game: OnlineGameSummary): string {
  return sortedPlayers(game)
    .map((player) => `${player.display_name} ${player.score}`)
    .join(' · ');
}

export interface OnlineGameSections {
  yourTurn: OnlineGameSummary[];
  waiting: OnlineGameSummary[];
  lobbies: OnlineGameSummary[];
}

/** Splits online games for Home: your turn, waiting for others, and open lobbies. */
export function splitOnlineGames(games: readonly OnlineGameSummary[]): OnlineGameSections {
  const yourTurn: OnlineGameSummary[] = [];
  const waiting: OnlineGameSummary[] = [];
  const lobbies: OnlineGameSummary[] = [];
  for (const game of games) {
    if (game.status === 'lobby') lobbies.push(game);
    else if (game.status === 'active' && game.my_turn) yourTurn.push(game);
    else if (game.status === 'active') waiting.push(game);
  }
  return { yourTurn, waiting, lobbies };
}

/** Short badge text for an online game card. */
export function turnBadgeLabel(game: OnlineGameSummary): string {
  if (game.status === 'lobby') return 'Lobby';
  if (game.status === 'active') return game.my_turn ? 'Your turn' : 'Waiting';
  return 'Ended';
}

/** App link that opens one online game. Push notices carry the same id. */
export function pushGameLink(gameId: string): string {
  return `shonawordwars://game?gameId=${gameId}`;
}

/** Copy for a request that could not reach the server (not a move retry). */
export const OFFLINE_ACTION_COPY = 'You are offline. Check your connection and try again.';

/** Makes a new move id. The same id is reused for every retry of one move. */
export function newMoveId(): string {
  const cryptoApi = (globalThis as {
    crypto?: { randomUUID?: () => string; getRandomValues?: (arr: Uint8Array) => Uint8Array };
  }).crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  if (cryptoApi?.getRandomValues) cryptoApi.getRandomValues(bytes);
  else for (let index = 0; index < 16; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Turns placed tiles into the placement list the server expects. */
export function placementsFromPending(pending: readonly PlacedTile[]): OnlinePlacementInput[] {
  return pending.map((tile) => ({
    row: tile.row,
    col: tile.col,
    tile_id: tile.tileId ?? '',
    ...(tile.isBlank && tile.token ? { blank_token: tile.token } : {}),
  }));
}

export function moveRequestFromPending(pending: readonly PlacedTile[], tileIds: readonly string[] = []): OnlineMoveRequest {
  if (pending.length > 0) return { type: 'play', placements: placementsFromPending(pending) };
  if (tileIds.length > 0) return { type: 'exchange', tile_ids: [...tileIds] };
  return { type: 'pass' };
}

export function moveFromServerMove(raw: ServerMoveJson | ServerMoveRow | null | undefined, playerId: string): Move | null {
  if (!raw || typeof raw.type !== 'string') return null;
  const turnNumber = Number(raw.turn_number);
  if (!Number.isInteger(turnNumber) || turnNumber < 1) return null;
  if (raw.type === 'play') {
    const placed = Array.isArray(raw.placements) ? raw.placements.map((tile) => ({ ...tile })) : [];
    const words = Array.isArray(raw.words) ? raw.words.map((word) => ({ text: word.text, axis: word.axis })) : [];
    return {
      type: 'PLAY',
      playerId,
      turnNumber,
      placed,
      words,
      score: typeof raw.score === 'number' ? raw.score : 0,
      bingo: placed.length === 7,
    };
  }
  if (raw.type === 'exchange') {
    return {
      type: 'EXCHANGE',
      playerId,
      turnNumber,
      tileIds: [],
      count: typeof raw.exchange_count === 'number' ? raw.exchange_count : 0,
    };
  }
  if (raw.type === 'pass') return { type: 'PASS', playerId, turnNumber };
  return null;
}

/** Adds a move to the log once. Move rows are unique per turn in a game. */
export function appendMove(log: readonly Move[], move: Move | null | undefined): Move[] {
  if (!move) return [...log];
  if (log.some((item) => item.turnNumber === move.turnNumber)) return [...log];
  return [...log, move].sort((a, b) => a.turnNumber - b.turnNumber);
}

export interface OnlineStateOptions {
  moveLog?: Move[];
}

/**
 * Builds the local view of a server game payload.
 * Other players' racks stay empty and the bag stays empty: the app never receives them.
 * The UI tracks the bag count separately from `game.bag_count`.
 */
export function onlineStateFromPayload(
  payload: OnlineGamePayload,
  myUserId: string,
  options: OnlineStateOptions = {},
): GameState {
  const players = [...(payload.players ?? [])].sort((a, b) => a.seat - b.seat);
  const myRack = Array.isArray(payload.my_rack) ? payload.my_rack.map((tile) => ({ ...tile })) : [];
  const currentSeat = payload.game.current_seat;
  let currentPlayerIndex = players.findIndex((player) => player.seat === currentSeat);
  if (currentPlayerIndex < 0) currentPlayerIndex = 0;

  const boostsUsed: BoostUse[] = [];
  for (const use of payload.game.boost_uses ?? []) {
    if (!use || typeof use.user_id !== 'string' || !isBoostType(use.boost)) continue;
    boostsUsed.push({
      boost: use.boost,
      playerId: use.user_id,
      turnNumber: typeof use.turn_number === 'number' ? use.turn_number : payload.game.turn_number,
    });
  }

  const spyPayload = payload.spy_reveal;
  const spyTileList = spyPayload && Array.isArray(spyPayload.tiles)
    ? spyPayload.tiles.filter((tile) => tile && typeof tile.id === 'string').map((tile) => ({ ...tile }))
    : [];
  const spyOpponent = players.find((player) => player.user_id && player.user_id !== myUserId);
  const spyReveal = spyTileList.length > 0
    ? {
        playerId: myUserId,
        targetPlayerId: typeof spyPayload?.target_user_id === 'string'
          ? spyPayload.target_user_id
          : spyOpponent?.user_id ?? '',
        turnNumber: payload.game.turn_number,
        tiles: spyTileList,
      }
    : null;

  return {
    gameId: payload.game.id,
    seed: 0,
    rngState: 0,
    players: players.map((player) => ({
      // A deleted player keeps the seat with a stable stand-in id.
      id: player.user_id ?? `deleted-seat-${player.seat}`,
      name: player.display_name,
      rack: player.user_id === myUserId ? myRack.map((tile) => ({ ...tile })) : [],
      score: player.score,
      isBot: false,
    })),
    board: Array.isArray(payload.game.board) ? payload.game.board.map((tile) => ({ ...tile })) : [],
    pending: [],
    bag: [],
    currentPlayerIndex,
    turnNumber: payload.game.turn_number,
    consecutiveScorelessTurns: payload.game.scoreless_turns ?? 0,
    status: payload.game.status === 'finished' ? 'FINISHED' : 'IN_PROGRESS',
    lexiconVersion: payload.game.lexicon_version,
    tileSetVersion: payload.game.tileset_version,
    moveLog: options.moveLog ? [...options.moveLog] : [],
    endgame: payload.game.endgame ?? null,
    boostsUsed,
    spyReveal,
    showValidity: payload.game.show_validity !== false,
    showBoosts: payload.game.show_boosts !== false,
  };
}

export function bagCountFromPayload(payload: OnlineGamePayload): number {
  return typeof payload.game.bag_count === 'number' ? payload.game.bag_count : 0;
}

function rejectionText(reason?: string, word?: string): string | null {
  switch (reason) {
    case 'NOT_IN_LEXICON':
      return `'${word ?? ''}' is an invalid word`;
    case 'NOT_IN_LINE':
      return 'Tiles must be in one row or column';
    case 'GAP':
      return "There's a gap between your tiles";
    case 'OFF_CENTRE':
      return 'The first word must cover the centre star';
    case 'DISCONNECTED':
      return 'Your word must connect to tiles on the board';
    case 'TOO_SHORT':
      return 'Words need at least 2 tiles';
    case 'NO_TILES':
      return 'Place at least one tile first';
    default:
      return null;
  }
}

/** Plain message for an online result code. */
export function onlineErrorCopy(code?: string, word?: string): string {
  const rejection = rejectionText(code, word);
  if (rejection) return rejection;
  switch (code) {
    case 'ONLINE_NOT_CONFIGURED':
      return 'Online play is not set up in this build.';
    case 'NOT_SIGNED_IN':
    case 'SIGN_IN_FAILED':
      return 'Could not sign in for online play. Check your connection and try again.';
    case 'NETWORK':
      return 'You are offline. Your move is kept and will be sent when you are back online.';
    case 'GAME_NOT_FOUND':
      return 'This game was not found.';
    case 'NOT_A_PLAYER':
      return 'You are not a player in this game.';
    case 'GAME_NOT_ACTIVE':
      return 'This game has not started or has ended.';
    case 'FORFEITED':
      return 'You have forfeited this game.';
    case 'MOVE_RATE_LIMITED':
      return 'Too many moves at once. Wait a minute, then try again.';
    case 'GAME_STARTED':
      return 'This game has already started.';
    case 'NOT_YOUR_TURN':
      return 'Wait for the other player to move.';
    case 'TURN_CONFLICT':
      return 'Updating game…';
    case 'TILESET_UNSUPPORTED':
      return 'This game uses a different tile set. Update the app to play it.';
    case 'TILES_PLACED':
      return 'Recall your placed tiles first.';
    case 'GAME_FINISHED':
      return 'This game has ended.';
    case 'CELL_OCCUPIED':
      return 'That square already has a tile.';
    case 'TILE_NOT_IN_RACK':
      return 'That tile is not in the rack.';
    case 'BAG_TOO_SMALL':
      return 'The bag does not have enough tiles.';
    case 'BLANK_NEEDS_TOKEN':
      return 'Choose a unit for the blank tile.';
    case 'INVALID_BLANK_TOKEN':
      return 'Choose a unit from the list.';
    case 'NO_TILES_SELECTED':
      return 'Choose at least one tile to exchange.';
    case 'MOVE_ID_CONFLICT':
      return 'That move id belongs to another move. Try again.';
    case 'BOOSTS_OFF':
      return 'Boosts are off in this game.';
    case 'BOOST_CAP_REACHED':
      return 'No uses of this boost left in this game.';
    case 'BOOST_UNKNOWN':
      return 'That boost is not available.';
    case 'BAG_EMPTY':
      return 'The bag is empty.';
    case 'NO_OPPONENT_RACK':
      return 'There are no opponent tiles to reveal.';
    case 'CODE_NOT_FOUND':
      return 'No game found with that code. Check the code and try again.';
    case 'GAME_FULL':
      return 'This game is full.';
    case 'INVITE_EXPIRED':
      return 'This invite has expired.';
    case 'INVITE_CANCELLED':
      return 'The host cancelled this game.';
    case 'RATE_LIMITED':
      return 'Too many tries. Wait 15 minutes, then try again.';
    case 'NOT_HOST':
      return 'Only the host can do that.';
    case 'NEED_MORE_PLAYERS':
      return 'At least 2 players are needed to start.';
    case 'BAD_NAME':
      return 'Choose a name with 1 to 24 characters.';
    case 'BAD_SEATS':
      return 'Choose 2 to 4 seats.';
    case 'BAD_VERSIONS':
      return 'The app versions could not be read. Update the app and try again.';
    case 'BAD_TOKEN':
      return 'This phone cannot get turn notices.';
    case 'BAD_PLATFORM':
      return 'Turn notices are only for phones.';
    default:
      return 'The server could not take that move. Try again.';
  }
}
