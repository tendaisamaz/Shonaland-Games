// Supabase Edge Function: submit-move (online play Phase 2).
//
// The app calls this with the signed-in user's token and a move request:
//   POST /functions/v1/submit-move
//   { "game_id": "...", "move_id": "...", "expected_turn": 1, "move": { "type": "play", ... } }
//
// This function checks the caller's login, loads the game snapshot with the service role, runs the
// shared rules (supabase/functions/_shared/online-move.ts), then calls the service-role-only
// commit_move database function, which locks the game row and rechecks the move id and turn.
// No Supabase secrets are ever sent to the app.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { expoMessagesFor, sendExpoPush } from '../_shared/turn-push.ts';
import {
  isUuid,
  submitOnlineMove,
  type CommitMovePayload,
  type MoveIO,
  type OnlineContextRows,
  type SubmitMoveInput,
} from '../_shared/online-move.ts';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface TurnPushGame {
  id?: unknown;
  status?: unknown;
  current_seat?: unknown;
}

interface TurnPushPlayer {
  seat?: unknown;
  user_id?: unknown;
}

/**
 * Sends a "Your turn" notice to the next player after a move is saved.
 * Best effort only: a push failure never fails the move reply.
 */
async function sendTurnPush(admin: SupabaseClient, result: Record<string, unknown>): Promise<void> {
  try {
    const game = result.game as TurnPushGame | undefined;
    const players = result.players as TurnPushPlayer[] | undefined;
    if (!game || game.status !== 'active' || typeof game.id !== 'string') return;
    if (!Array.isArray(players)) return;
    const nextPlayer = players.find((player) => player.seat === game.current_seat);
    if (!nextPlayer || typeof nextPlayer.user_id !== 'string') return;

    const { data: tokens, error } = await admin
      .from('push_tokens')
      .select('token')
      .eq('user_id', nextPlayer.user_id);
    if (error) throw error;
    const list = (tokens ?? []) as Array<{ token?: unknown }>;
    const values = list.map((row) => row.token).filter((token): token is string => typeof token === 'string');
    if (values.length === 0) return;

    const sent = await sendExpoPush(expoMessagesFor(values, game.id));
    if (sent.invalidTokens.length > 0) {
      await admin.from('push_tokens').delete().in('token', sent.invalidTokens);
    }
  } catch (pushError) {
    console.error('turn push failed', pushError instanceof Error ? pushError.message : pushError);
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ ok: false, error: 'METHOD_NOT_ALLOWED' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json({ ok: false, error: 'SERVER_NOT_CONFIGURED' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return json({ ok: false, error: 'NOT_SIGNED_IN' }, 401);

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return json({ ok: false, error: 'INVALID_REQUEST' }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: 'INVALID_REQUEST' }, 400);
  }

  if (!isUuid(body.game_id) || !isUuid(body.move_id) || typeof body.expected_turn !== 'number') {
    return json({ ok: false, error: 'INVALID_REQUEST' }, 400);
  }

  try {
    // Check who is calling. The user id comes from the verified token, never from the request body.
    const userClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ ok: false, error: 'NOT_SIGNED_IN' }, 401);

    // Service role: server-only reads of hidden racks and bag, and the commit_move call.
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Move submit limit: 30 requests per minute per account (Phase 6).
    const { data: slot, error: slotError } = await admin.rpc('claim_move_slot', {
      p_user_id: userData.user.id,
    });
    if (slotError) throw slotError;
    const slotResult = slot as { ok?: boolean; error?: string } | null;
    if (!slotResult || slotResult.ok !== true) {
      return json({ ok: false, error: slotResult?.error ?? 'MOVE_RATE_LIMITED' }, 200);
    }

    const io: MoveIO = {
      async loadContext(gameId: string): Promise<OnlineContextRows | null> {
        const { data: game, error: gameError } = await admin
          .from('games')
          .select('id, status, turn_number, current_seat, board, lexicon_version, tileset_version, rng_state, scoreless_turns, endgame')
          .eq('id', gameId)
          .maybeSingle();
        if (gameError) throw gameError;
        if (!game) return null;

        const { data: players, error: playersError } = await admin
          .from('game_players')
          .select('seat, user_id, display_name, score, forfeited_at')
          .eq('game_id', gameId)
          .order('seat', { ascending: true });
        if (playersError) throw playersError;

        const { data: racks, error: racksError } = await admin
          .from('racks')
          .select('user_id, tiles')
          .eq('game_id', gameId);
        if (racksError) throw racksError;

        const { data: bag, error: bagError } = await admin
          .from('bags')
          .select('tiles, seed')
          .eq('game_id', gameId)
          .maybeSingle();
        if (bagError) throw bagError;
        if (!bag) throw new Error('Game has no bag row');

        return { game, players: players ?? [], racks: racks ?? [], bag } as OnlineContextRows;
      },

      async lookupMove(gameId: string, moveId: string) {
        const { data, error } = await admin
          .from('moves')
          .select('user_id, type')
          .eq('game_id', gameId)
          .eq('move_id', moveId)
          .maybeSingle();
        if (error) throw error;
        return data ?? null;
      },

      async loadLexicon(version: string, keys: string[]): Promise<Set<string>> {
        if (keys.length === 0) return new Set();
        const { data, error } = await admin
          .from('lexicon_words')
          .select('token_key')
          .eq('lexicon_version', version)
          .in('token_key', keys);
        if (error) throw error;
        return new Set((data ?? []).map((row: { token_key: string }) => row.token_key));
      },

      async commit(payload: CommitMovePayload) {
        const { data, error } = await admin.rpc('commit_move', {
          p_game_id: payload.game_id,
          p_user_id: payload.user_id,
          p_move_id: payload.move_id,
          p_expected_turn: payload.expected_turn,
          p_move: payload.move,
          p_result: payload.result,
        });
        if (error) throw error;
        return data as { ok: boolean; [key: string]: unknown };
      },
    };

    const input: SubmitMoveInput = {
      user_id: userData.user.id,
      game_id: body.game_id,
      move_id: body.move_id,
      expected_turn: body.expected_turn,
      move: body.move as SubmitMoveInput['move'],
    };
    const result = await submitOnlineMove(io, input);
    // A saved new move that leaves the game running tells the next player it is their turn.
    // Retries of a saved move (duplicate) do not send another notice.
    if (result.ok === true && result.duplicate !== true) {
      await sendTurnPush(admin, result);
    }
    return json(result, 200);
  } catch (error) {
    console.error('submit-move failed', error instanceof Error ? error.message : error);
    return json({ ok: false, error: 'SERVER_ERROR' }, 500);
  }
});
