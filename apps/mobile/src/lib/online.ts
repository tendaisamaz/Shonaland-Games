// App connection for online play (Phase 3).
//
// Silent guest sign-in: the first online action creates a Supabase anonymous user with no form.
// Local games never call this file. Online games never use the local save file.

import { getSupabaseClient } from './supabase';
import { CURRENT_VERSIONS } from '@/engine/lexicon';
import {
  bagCountFromPayload,
  isOnlineGameId,
  isValidInviteCode,
  moveFromServerMove,
  normaliseInviteCode,
  onlineStateFromPayload,
  type OnlineGamePayload,
  type OnlineGameSummary,
  type OnlineMoveRequest,
  type OnlinePendingMove,
  type OnlinePlacementInput,
  type ServerGameJson,
  type ServerMoveJson,
  type ServerMoveRow,
  type ServerPlayerJson,
} from './online-core';
import type { GameState, Move } from '../../../../packages/engine/src/state.ts';
import type { BoostType } from '../../../../packages/engine/src/economy.ts';

export type OnlineErrorCode = string;

export interface OnlineFailure {
  ok: false;
  error: OnlineErrorCode;
  /** True when the request did not reach the server because the connection is down. */
  offline?: boolean;
  word?: string;
}

export type OnlineResult<T> = { ok: true; data: T } | OnlineFailure;

export interface OnlineUser {
  userId: string;
  isGuest: boolean;
  displayName: string | null;
}

export interface LoadedOnlineGame {
  state: GameState;
  bagCount: number;
  mySeat: number;
  myUserId: string;
  isGuest: boolean;
}

export interface OnlineSubmitData {
  payload: OnlineGamePayload;
  state: GameState;
  bagCount: number;
  mySeat: number;
  myUserId: string;
  move: Move | null;
  duplicate: boolean;
}

export interface OnlineRpcGame {
  game: ServerGameJson;
  players: ServerPlayerJson[];
}

export interface OnlineCreateResult extends OnlineRpcGame {
  inviteCode: string;
}

export interface OnlineBoostData {
  state: GameState;
  bagCount: number;
  mySeat: number;
}

export interface OnlineLobby {
  game: ServerGameJson;
  players: ServerPlayerJson[];
  myUserId: string;
  isGuest: boolean;
}

export interface InvitePreviewGame {
  id: string;
  status: string;
  seat_count: number;
  invite_code: string;
  invite_expires_at: string;
  lexicon_version: string;
  tileset_version: string;
  /** Show word validity while placing tiles. Missing on old rows reads as true. */
  show_validity?: boolean;
  /** Boosts are on for this game. Missing on old rows reads as true. */
  show_boosts?: boolean;
}

export interface InvitePreviewPlayer {
  seat: number;
  display_name: string;
  is_host: boolean;
}

export interface InvitePreview {
  game: InvitePreviewGame;
  players: InvitePreviewPlayer[];
  joined: boolean;
}

function isNetworkError(error: unknown): boolean {
  if (!error) return false;
  const item = error as { name?: string; message?: string };
  const name = item.name ?? '';
  const message = (item.message ?? '').toLowerCase();
  if (name === 'FunctionsFetchError' || name === 'AuthRetryableFetchError') return true;
  if (message.includes('failed to fetch') || message.includes('fetch failed')) return true;
  if (message.includes('load failed') || message.includes('failed to send a request')) return true;
  return message.includes('network error') || message.includes('network request failed');
}

function failure(error: string, offline = false, word?: string): OnlineFailure {
  return word === undefined ? { ok: false, error, offline } : { ok: false, error, offline, word };
}

/** Signs in as a silent guest when there is no session yet. Local play never calls this. */
export async function ensureOnlineUser(): Promise<OnlineResult<OnlineUser>> {
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  try {
    const current = await client.auth.getSession();
    let session = current.data.session;
    if (!session) {
      const anon = await client.auth.signInAnonymously();
      if (anon.error) {
        const offline = isNetworkError(anon.error);
        return failure(offline ? 'NETWORK' : 'SIGN_IN_FAILED', offline);
      }
      session = anon.data.session;
    }
    if (!session?.user) return failure('SIGN_IN_FAILED');

    let displayName: string | null = null;
    const profile = await client
      .from('profiles')
      .select('display_name')
      .eq('user_id', session.user.id)
      .maybeSingle();
    if (!profile.error && profile.data && typeof profile.data.display_name === 'string') {
      displayName = profile.data.display_name;
    }
    return {
      ok: true,
      data: {
        userId: session.user.id,
        isGuest: session.user.is_anonymous === true,
        displayName,
      },
    };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SIGN_IN_FAILED', offline);
  }
}

/** Saves the player's display name on the server. */
export async function setOnlineDisplayName(name: string): Promise<OnlineResult<string>> {
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  try {
    const { data, error } = await client.rpc('set_display_name', { p_name: name });
    if (error) {
      const offline = isNetworkError(error);
      return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
    }
    const result = data as { ok?: boolean; error?: string; display_name?: string } | null;
    if (!result || result.ok !== true) return failure(result?.error ?? 'SERVER_ERROR');
    return { ok: true, data: result.display_name ?? name };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
  }
}

async function callGameRpc(
  name: 'create_game' | 'join_game' | 'start_game',
  args: Record<string, unknown>,
): Promise<OnlineResult<OnlineRpcGame & { inviteCode?: string }>> {
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  try {
    const { data, error } = await client.rpc(name, args);
    if (error) {
      const offline = isNetworkError(error);
      return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
    }
    const result = data as { ok?: boolean; error?: string; game?: ServerGameJson; players?: ServerPlayerJson[]; invite_code?: string } | null;
    if (!result || result.ok !== true || !result.game) return failure(result?.error ?? 'SERVER_ERROR');
    return { ok: true, data: { game: result.game, players: result.players ?? [], inviteCode: result.invite_code } };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
  }
}

/** Creates a lobby game after silent guest sign-in. Used by the online setup screens (Phase 4). */
export async function createOnlineGame(
  seats: number,
  displayName?: string,
  showValidity = true,
  showBoosts = true,
): Promise<OnlineResult<OnlineCreateResult>> {
  const user = await ensureOnlineUser();
  if (!user.ok) return user;
  // Send each setting only when it is off, so older servers (default on) still make games.
  const result = await callGameRpc('create_game', {
    p_seats: seats,
    p_lexicon_version: CURRENT_VERSIONS.lexiconVersion,
    p_tileset_version: CURRENT_VERSIONS.tileSetVersion,
    p_display_name: displayName ?? null,
    ...(showValidity ? {} : { p_show_validity: false }),
    ...(showBoosts ? {} : { p_show_boosts: false }),
  });
  if (!result.ok) return result;
  return { ok: true, data: { game: result.data.game, players: result.data.players, inviteCode: result.data.inviteCode ?? result.data.game.invite_code } };
}

/** Uses one boost on your turn. The server saves the use and returns the fresh state. */
export async function useOnlineBoost(
  gameId: string,
  requestId: string,
  boost: BoostType,
  tileId?: string,
): Promise<OnlineResult<OnlineBoostData>> {
  if (!isOnlineGameId(gameId)) return failure('INVALID_REQUEST');
  const user = await ensureOnlineUser();
  if (!user.ok) return user;
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  try {
    const { data, error } = await client.rpc('use_online_boost', {
      p_game_id: gameId,
      p_request_id: requestId,
      p_boost: boost,
      p_tile_id: tileId ?? null,
    });
    if (error) {
      const offline = isNetworkError(error);
      return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
    }
    const raw = data as { ok?: boolean; error?: string } | null;
    if (!raw || raw.ok !== true) return failure(raw?.error ?? 'SERVER_ERROR');
    const payload = raw as unknown as OnlineGamePayload;
    const state = onlineStateFromPayload(payload, user.data.userId);
    return {
      ok: true,
      data: {
        state,
        bagCount: bagCountFromPayload(payload),
        mySeat: typeof payload.my_seat === 'number' ? payload.my_seat : 0,
      },
    };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
  }
}

/** Joins a lobby by invite code after silent guest sign-in. Used by the online setup screens (Phase 4). */
export async function joinOnlineGame(code: string, displayName?: string): Promise<OnlineResult<OnlineRpcGame>> {
  const user = await ensureOnlineUser();
  if (!user.ok) return user;
  const result = await callGameRpc('join_game', { p_code: code, p_display_name: displayName ?? null });
  if (!result.ok) return result;
  return { ok: true, data: { game: result.data.game, players: result.data.players } };
}

/** Starts a lobby game as host. Used by the online lobby screen (Phase 4). */
export async function startOnlineGame(gameId: string): Promise<OnlineResult<OnlineRpcGame>> {
  if (!isOnlineGameId(gameId)) return failure('INVALID_REQUEST');
  const result = await callGameRpc('start_game', { p_game_id: gameId });
  if (!result.ok) return result;
  return { ok: true, data: { game: result.data.game, players: result.data.players } };
}

/** Looks up a lobby by invite code before joining. The caller gets host name and filled seats only. */
export async function previewOnlineGame(code: string): Promise<OnlineResult<InvitePreview>> {
  const clean = normaliseInviteCode(code);
  if (!isValidInviteCode(clean)) return failure('CODE_NOT_FOUND');
  const user = await ensureOnlineUser();
  if (!user.ok) return user;
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  try {
    const { data, error } = await client.rpc('preview_game', { p_code: clean });
    if (error) {
      const offline = isNetworkError(error);
      return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
    }
    const raw = data as {
      ok?: boolean;
      error?: string;
      joined?: boolean;
      game?: InvitePreviewGame;
      players?: InvitePreviewPlayer[];
    } | null;
    if (!raw || raw.ok !== true || !raw.game) return failure(raw?.error ?? 'SERVER_ERROR');
    return {
      ok: true,
      data: { game: raw.game, players: raw.players ?? [], joined: raw.joined === true },
    };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
  }
}

/** Closes a lobby as host. The invite code stops working. */
export async function cancelOnlineGame(gameId: string): Promise<OnlineResult<true>> {
  if (!isOnlineGameId(gameId)) return failure('INVALID_REQUEST');
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  try {
    const { data, error } = await client.rpc('cancel_game', { p_game_id: gameId });
    if (error) {
      const offline = isNetworkError(error);
      return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
    }
    const raw = data as { ok?: boolean; error?: string } | null;
    if (!raw || raw.ok !== true) return failure(raw?.error ?? 'SERVER_ERROR');
    return { ok: true, data: true };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
  }
}

/** Loads a lobby game: public state, players, my user id and guest flag. No racks or bag are needed yet. */
export async function loadOnlineLobby(gameId: string): Promise<OnlineResult<OnlineLobby>> {
  if (!isOnlineGameId(gameId)) return failure('INVALID_REQUEST');
  const user = await ensureOnlineUser();
  if (!user.ok) return user;
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  try {
    const { data, error } = await client.rpc('get_online_game', { p_game_id: gameId });
    if (error) {
      const offline = isNetworkError(error);
      return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
    }
    const raw = data as { ok?: boolean; error?: string } | null;
    if (!raw || raw.ok !== true) return failure(raw?.error ?? 'SERVER_ERROR');
    const payload = raw as unknown as OnlineGamePayload;
    return {
      ok: true,
      data: {
        game: payload.game,
        players: payload.players ?? [],
        myUserId: user.data.userId,
        isGuest: user.data.isGuest,
      },
    };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
  }
}

/** Loads the public game state, my rack and my seat. Other racks and bag tiles never arrive. */
export async function loadOnlineGame(gameId: string): Promise<OnlineResult<LoadedOnlineGame>> {
  if (!isOnlineGameId(gameId)) return failure('INVALID_REQUEST');
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  const user = await ensureOnlineUser();
  if (!user.ok) return user;
  try {
    const { data, error } = await client.rpc('get_online_game', { p_game_id: gameId });
    if (error) {
      const offline = isNetworkError(error);
      return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
    }
    const raw = data as { ok?: boolean; error?: string } | null;
    if (!raw || raw.ok !== true) return failure(raw?.error ?? 'SERVER_ERROR');
    const payload = raw as unknown as OnlineGamePayload;

    let moveLog: Move[] = [];
    const moves = await client
      .from('moves')
      .select('user_id, turn_number, type, placements, words, score, exchange_count')
      .eq('game_id', gameId)
      .order('turn_number', { ascending: true });
    if (!moves.error && Array.isArray(moves.data)) {
      moveLog = (moves.data as unknown as ServerMoveRow[])
        .map((row) => moveFromServerMove(row, row.user_id ?? ''))
        .filter((move): move is Move => move !== null);
    }

    const state = onlineStateFromPayload(payload, user.data.userId, { moveLog });
    return {
      ok: true,
      data: {
        state,
        bagCount: bagCountFromPayload(payload),
        mySeat: typeof payload.my_seat === 'number' ? payload.my_seat : 0,
        myUserId: user.data.userId,
        isGuest: user.data.isGuest,
      },
    };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
  }
}

function parseFunctionBody(data: unknown): Record<string, unknown> | null {
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data);
      return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) return data as Record<string, unknown>;
  return null;
}

/** Sends one pending move to the submit-move Edge Function. Retries reuse the same pending object. */
export async function submitOnlineMoveRequest(
  gameId: string,
  pending: OnlinePendingMove,
): Promise<OnlineResult<OnlineSubmitData>> {
  if (!isOnlineGameId(gameId)) return failure('INVALID_REQUEST');
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  try {
    const { data, error } = await client.functions.invoke('submit-move', {
      body: {
        game_id: gameId,
        move_id: pending.moveId,
        expected_turn: pending.expectedTurn,
        move: pending.request,
      },
    });
    if (error) {
      const offline = isNetworkError(error);
      return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
    }
    const body = parseFunctionBody(data);
    if (!body) return failure('SERVER_ERROR');
    if (body.ok !== true) {
      const word = typeof body.word === 'string' ? body.word : undefined;
      return failure(typeof body.error === 'string' ? body.error : 'SERVER_ERROR', false, word);
    }

    const session = await client.auth.getSession();
    const myUserId = session.data.session?.user.id ?? '';
    const payload = body as unknown as OnlineGamePayload;
    const move = payload.move ? moveFromServerMove(payload.move as ServerMoveJson, myUserId) : null;
    const state = onlineStateFromPayload(payload, myUserId);
    return {
      ok: true,
      data: {
        payload,
        state,
        bagCount: bagCountFromPayload(payload),
        mySeat: typeof payload.my_seat === 'number' ? payload.my_seat : 0,
        myUserId,
        move,
        duplicate: payload.duplicate === true,
      },
    };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
  }
}

/** Lists my open lobbies and active online games for Home and Active Games. No session means no games. */
export async function listOnlineGames(): Promise<OnlineResult<OnlineGameSummary[]>> {
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  try {
    const current = await client.auth.getSession();
    if (!current.data.session) return { ok: true, data: [] };
    const { data, error } = await client.rpc('list_my_games');
    if (error) {
      const offline = isNetworkError(error);
      return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
    }
    const raw = data as { ok?: boolean; error?: string; games?: OnlineGameSummary[] } | null;
    if (!raw || raw.ok !== true) return failure(raw?.error ?? 'SERVER_ERROR');
    return { ok: true, data: Array.isArray(raw.games) ? raw.games : [] };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
  }
}

/** Saves this phone's Expo push token so turn notices reach the player. */
export async function registerPushToken(token: string, platform: 'ios' | 'android'): Promise<OnlineResult<true>> {
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  try {
    const { data, error } = await client.rpc('register_push_token', { p_token: token, p_platform: platform });
    if (error) {
      const offline = isNetworkError(error);
      return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
    }
    const raw = data as { ok?: boolean; error?: string } | null;
    if (!raw || raw.ok !== true) return failure(raw?.error ?? 'SERVER_ERROR');
    return { ok: true, data: true };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
  }
}

/** Removes this phone's push token from the signed-in account. */
export async function removePushToken(token: string): Promise<OnlineResult<true>> {
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  try {
    const { data, error } = await client.rpc('remove_push_token', { p_token: token });
    if (error) {
      const offline = isNetworkError(error);
      return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
    }
    const raw = data as { ok?: boolean; error?: string } | null;
    if (!raw || raw.ok !== true) return failure(raw?.error ?? 'SERVER_ERROR');
    return { ok: true, data: true };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
  }
}

/**
 * Deletes the signed-in account on the server (Phase 6): active games are forfeited and the login is
 * removed. Then clears the local session. Other players keep the game with the name "Deleted player".
 */
export async function deleteOnlineAccount(): Promise<OnlineResult<true>> {
  const client = getSupabaseClient();
  if (!client) return failure('ONLINE_NOT_CONFIGURED');
  try {
    const { data, error } = await client.rpc('delete_my_account');
    if (error) {
      const offline = isNetworkError(error);
      return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
    }
    const raw = data as { ok?: boolean; error?: string } | null;
    if (!raw || raw.ok !== true) return failure(raw?.error ?? 'SERVER_ERROR');
    try {
      await client.auth.signOut({ scope: 'local' });
    } catch {
      // The server login is already gone. A stale local session is harmless.
    }
    return { ok: true, data: true };
  } catch (error) {
    const offline = isNetworkError(error);
    return failure(offline ? 'NETWORK' : 'SERVER_ERROR', offline);
  }
}

/** Builds a move request from placed tiles or exchange ids. Kept here so screens do not build payloads by hand. */
export function buildOnlineMoveRequest(
  type: 'play' | 'exchange' | 'pass',
  data: { placements?: OnlinePlacementInput[]; tileIds?: string[] } = {},
): OnlineMoveRequest {
  if (type === 'play') return { type: 'play', placements: data.placements ?? [] };
  if (type === 'exchange') return { type: 'exchange', tile_ids: data.tileIds ?? [] };
  return { type: 'pass' };
}
