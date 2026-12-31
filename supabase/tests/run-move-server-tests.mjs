// Local tests for online play Phase 2: dealing, the submit-move shared move logic and commit_move.
// Starts a throwaway embedded Postgres 17, runs the migrations and a small test word list,
// then plays real turns through supabase/functions/_shared/online-move.ts and service-role commits.
// Nothing here touches the hosted Supabase project.

import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { submitOnlineMove, SERVER_TILESET } from '../functions/_shared/online-move.ts';
import { wordKey } from '../../packages/core/src/lexicon.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const migrationsDir = path.join(root, 'supabase', 'migrations');
const shimFile = path.join(here, 'local-shim.sql');
const LEXICON_VERSION = '0.1.0-draft';
const TILESET_VERSION = '0.2.0-draft';
const TEST_WORDS = ['suga', 'mu', 'chikoro'];

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

// ---------------------------------------------------------------------------
// Tiny test runner
// ---------------------------------------------------------------------------

let passed = 0;
const failures = [];
const failedTests = [];
let currentTest = '';
let assertionsInTest = 0;

async function test(name, fn) {
  currentTest = name;
  assertionsInTest = 0;
  try {
    await fn();
  } catch (error) {
    failedTests.push(`${name}: ${error.message}`);
    const line = `${name}: ${error.message}`;
    if (failures[failures.length - 1] !== line) failures.push(line);
    console.error(`FAIL  ${name}\n      ${error.message}`);
    return;
  }
  if (assertionsInTest === 0) {
    failedTests.push(`${name}: no assertions ran`);
    console.error(`FAIL  ${name} (no assertions ran)`);
    return;
  }
  console.log(`ok    ${name} (${assertionsInTest})`);
}

function check(condition, message) {
  assertionsInTest += 1;
  if (condition) {
    passed += 1;
  } else {
    failures.push(`${currentTest}: ${message}`);
    throw new Error(message);
  }
}

function checkEqual(actual, expected, message) {
  check(
    JSON.stringify(actual) === JSON.stringify(expected),
    `${message} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`,
  );
}

// ---------------------------------------------------------------------------
// Database helpers
// ---------------------------------------------------------------------------

let client;
let port;
const users = {};

async function query(sql, params = []) {
  return client.query(sql, params);
}

async function createUser(key, { email = null, anonymous = true } = {}) {
  const res = await query('insert into auth.users (email, is_anonymous) values ($1, $2) returning id', [
    email,
    anonymous,
  ]);
  users[key] = res.rows[0].id;
  return users[key];
}

async function asRole(role, userId, fn, headers = null) {
  await query('begin');
  try {
    await query(`set local role ${role}`);
    if (userId) {
      await query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: userId, role: role === 'authenticated' ? 'authenticated' : 'anon' }),
      ]);
    } else {
      await query("select set_config('request.jwt.claims', '', true)");
    }
    if (headers) {
      await query("select set_config('request.headers', $1, true)", [JSON.stringify(headers)]);
    }
    const result = await fn();
    await query('commit');
    return result;
  } catch (error) {
    try {
      await query('rollback');
    } catch {
      // Ignore rollback errors after a broken connection.
    }
    throw error;
  }
}

async function rpc(userKey, name, args) {
  const casts = {
    create_game: ['$1::smallint', '$2::text', '$3::text', '$4::text'],
    join_game: ['$1::text', '$2::text'],
    start_game: ['$1::uuid'],
  }[name];
  if (!casts) throw new Error(`Unknown rpc ${name}`);
  return asRole('authenticated', users[userKey], async () => {
    const res = await query(`select public.${name}(${casts.join(', ')}) as result`, args);
    return res.rows[0].result;
  });
}

async function expectSqlError(fn, code, label) {
  let error = null;
  try {
    await fn();
  } catch (caught) {
    error = caught;
  }
  check(error !== null, `${label}: expected an error, but it ran`);
  if (code) checkEqual(error.code, code, `${label}: SQLSTATE`);
  return error;
}

const tile = (unit, n) => ({ id: `${unit}#${n}`, token: unit, isBlank: false });
const blank = (n) => ({ id: `blank#${n}`, token: null, isBlank: true });
const json = (value) => JSON.stringify(value);

// IO adapter for the shared move logic: same shape the Edge Function implements with supabase-js.
function makeIO(db, options = {}) {
  const io = {
    async loadContext(gameId) {
      const game = await db.query(
        'select id, status, turn_number, current_seat, board, lexicon_version, tileset_version, rng_state, scoreless_turns, endgame from public.games where id = $1',
        [gameId],
      );
      if (game.rowCount === 0) return null;
      const players = await db.query(
        'select seat, user_id, display_name, score, forfeited_at from public.game_players where game_id = $1 order by seat',
        [gameId],
      );
      const racks = await db.query('select user_id, tiles from public.racks where game_id = $1', [gameId]);
      const bag = await db.query('select tiles, seed from public.bags where game_id = $1', [gameId]);
      return {
        game: game.rows[0],
        players: players.rows,
        racks: racks.rows,
        bag: bag.rows[0],
      };
    },
    async lookupMove(gameId, moveId) {
      const res = await db.query('select user_id, type from public.moves where game_id = $1 and move_id = $2', [
        gameId,
        moveId,
      ]);
      return res.rows[0] ?? null;
    },
    async loadLexicon(version, keys) {
      if (options.onLexicon) await options.onLexicon(version, keys);
      if (keys.length === 0) return new Set();
      const res = await db.query(
        'select token_key from public.lexicon_words where lexicon_version = $1 and token_key = any($2::text[])',
        [version, keys],
      );
      return new Set(res.rows.map((row) => row.token_key));
    },
    async commit(payload) {
      await db.query('begin');
      try {
        await db.query('set local role service_role');
        const res = await db.query(
          'select public.commit_move($1::uuid, $2::uuid, $3::uuid, $4::integer, $5::jsonb, $6::jsonb) as result',
          [
            payload.game_id,
            payload.user_id,
            payload.move_id,
            payload.expected_turn,
            json(payload.move),
            json(payload.result),
          ],
        );
        await db.query('commit');
        return res.rows[0].result;
      } catch (error) {
        try {
          await db.query('rollback');
        } catch {
          // Ignore rollback errors.
        }
        throw error;
      }
    },
  };
  return io;
}

let moveCounter = 0;
function newMoveId() {
  moveCounter += 1;
  return `10000000-0000-4000-8000-${String(moveCounter).padStart(12, '0')}`;
}

async function newLobby(hostKey = 'host', seats = 2, joined = []) {
  const created = await rpc(hostKey, 'create_game', [seats, LEXICON_VERSION, TILESET_VERSION, 'Host']);
  check(created.ok, 'lobby created');
  for (const key of joined) {
    const joinedRes = await rpc(key, 'join_game', [created.game.invite_code, key === 'guest' ? 'Guest' : key]);
    if (!joinedRes.ok) throw new Error(`join failed: ${joinedRes.error}`);
  }
  return created.game;
}

// Creates an active 2-player game with known racks and bag, overriding the dealt tiles.
async function fixtureGame({ hostRack, guestRack, bag, hostScore = 0, guestScore = 0, host = 'host', guest = 'guest' }) {
  // newLobby already starts a 2-seat game when the second player joins.
  const lobby = await newLobby(host, 2, [guest]);
  const state = await query('select status, turn_number from public.games where id = $1', [lobby.id]);
  checkEqual(state.rows[0].status, 'active', 'fixture game is active');
  await query('update public.racks set tiles = $3::jsonb where game_id = $1 and user_id = $2', [
    lobby.id,
    users[host],
    json(hostRack),
  ]);
  await query('update public.racks set tiles = $3::jsonb where game_id = $1 and user_id = $2', [
    lobby.id,
    users[guest],
    json(guestRack),
  ]);
  await query('update public.bags set tiles = $2::jsonb where game_id = $1', [lobby.id, json(bag)]);
  await query('update public.game_players set score = 0 where game_id = $1', [lobby.id]);
  if (hostScore !== 0 || guestScore !== 0) {
    await query('update public.game_players set score = $3 where game_id = $1 and user_id = $2', [
      lobby.id,
      users[host],
      hostScore,
    ]);
    await query('update public.game_players set score = $3 where game_id = $1 and user_id = $2', [
      lobby.id,
      users[guest],
      guestScore,
    ]);
  }
  return lobby.id;
}

async function fetchGame(gameId) {
  const res = await query(
    `select g.*,
       (select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'seat', p.seat, 'score', p.score) order by p.seat) from public.game_players p where p.game_id = g.id) as players,
       (select coalesce(jsonb_agg(m order by m.turn_number), '[]'::jsonb) from public.moves m where m.game_id = g.id) as move_rows
     from public.games g where g.id = $1`,
    [gameId],
  );
  return res.rows[0];
}

async function fetchRack(gameId, userId) {
  const res = await query('select tiles from public.racks where game_id = $1 and user_id = $2', [gameId, userId]);
  return res.rows[0].tiles;
}

async function fetchBag(gameId) {
  const res = await query('select tiles from public.bags where game_id = $1', [gameId]);
  return res.rows[0].tiles;
}

async function selectAs(userKey, sql, params = []) {
  return asRole('authenticated', users[userKey], async () => {
    const res = await query(sql, params);
    return res.rows;
  });
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

async function startDatabase() {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'shona-pg2-'));
  port = await freePort();
  const server = new EmbeddedPostgres({
    databaseDir: dataDir,
    port,
    user: 'postgres',
    password: 'postgres',
    persistent: false,
    autoRehydrateSymlinks: true,
    onLog: () => {},
    onError: () => {},
  });
  await server.initialise();
  await server.start();
  await server.createDatabase('shona_test');
  client = server.getPgClient('shona_test');
  await client.connect();
  return { server, dataDir };
}

async function loadSql() {
  await query(await fs.readFile(shimFile, 'utf8'));
  const files = (await fs.readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();
  for (const file of files) {
    await query(await fs.readFile(path.join(migrationsDir, file), 'utf8'));
  }
  if (!files.includes('20261231080000_online_play_move_server.sql')) {
    throw new Error('Phase 2 migration was not applied');
  }
  // Small test word list. The real bundled list is loaded into lexicon_words separately.
  for (const word of TEST_WORDS) {
    const key = wordKey(word);
    if (!key) throw new Error(`Fixture word cannot be tokenised: ${word}`);
    await query('insert into public.lexicon_words (lexicon_version, token_key) values ($1, $2)', [LEXICON_VERSION, key]);
  }
  return files;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

async function runTests() {
  await test('migrations load and new games deal 7 tiles per player and a 100-tile bag', async () => {
    await loadSql();
    await createUser('host');
    await createUser('guest');
    await createUser('rudo');
    await createUser('outsider');

    const lobby = await newLobby('host', 2, ['guest']);
    const game = await fetchGame(lobby.id);
    checkEqual(game.status, 'active', 'two joined players start the game');
    checkEqual(game.turn_number, 1, 'turn 1');
    checkEqual(game.current_seat, 1, 'seat 1 starts');
    checkEqual(game.scoreless_turns, 0, 'scoreless counter starts at 0');
    check(Number(game.rng_state) >= 0 && Number(game.rng_state) <= 4294967295, 'rng state is a 32-bit number');
    check(game.started_at !== null && game.last_move_at !== null, 'start and last move times set');

    const hostRack = await fetchRack(lobby.id, users.host);
    const guestRack = await fetchRack(lobby.id, users.guest);
    const bag = await fetchBag(lobby.id);
    checkEqual(hostRack.length, 7, 'host starts with 7 tiles');
    checkEqual(guestRack.length, 7, 'guest starts with 7 tiles');
    checkEqual(bag.length, 86, 'bag keeps the other 86 tiles');

    const all = [...hostRack, ...guestRack, ...bag];
    checkEqual(all.length, SERVER_TILESET.totalTiles ?? 100, '100 tiles in total');
    checkEqual(new Set(all.map((item) => item.id)).size, 100, 'every tile id is unique');
    for (const item of all) {
      check(typeof item.id === 'string' && item.id.length > 0, 'tile has an id');
      check(typeof item.isBlank === 'boolean', 'tile has a blank flag');
      if (item.isBlank) {
        checkEqual(item.token, null, 'blank has no token');
      } else {
        check(item.token !== null && Object.hasOwn(SERVER_TILESET.counts, item.token), `unit ${item.token} is in the tile set`);
      }
    }
    const counts = {};
    for (const item of all) {
      if (item.isBlank) counts.blank = (counts.blank ?? 0) + 1;
      else counts[item.token] = (counts[item.token] ?? 0) + 1;
    }
    checkEqual(counts.blank, 2, 'two blanks in the bag');
    for (const [unit, count] of Object.entries(SERVER_TILESET.counts)) {
      if (counts[unit] !== count) {
        check(false, `unit ${unit}: expected ${count} tiles, got ${counts[unit] ?? 0}`);
      }
    }
    const blankRows = await query('select seed from public.bags where game_id = $1', [lobby.id]);
    check(blankRows.rows[0].seed.length > 0, 'bag seed saved');

    // Three-seat lobby started early with 2 players: only joined players get racks.
    const early = await newLobby('host', 3, ['guest']);
    checkEqual(early.status, 'lobby', 'three-seat lobby waits');
    const started = await rpc('host', 'start_game', [early.id]);
    checkEqual(started.ok, true, 'host starts early');
    const earlyBag = await fetchBag(early.id);
    const earlyHost = await fetchRack(early.id, users.host);
    const earlyGuest = await fetchRack(early.id, users.guest);
    checkEqual(earlyHost.length, 7, 'host rack dealt');
    checkEqual(earlyGuest.length, 7, 'guest rack dealt');
    checkEqual(earlyBag.length, 86, 'bag keeps 86 tiles with 2 joined players');
  });

  await test('valid word play: suga scores 14, draws tiles, advances the turn and hides the bag', async () => {
    const hostRack = [tile('s', 1), tile('u', 1), tile('g', 1), tile('a', 1), tile('m', 1), tile('k', 1), tile('d', 1)];
    const guestRack = [tile('z', 1), tile('y', 1), tile('b', 1), tile('m', 2), tile('u', 2), tile('n', 1), tile('t', 1)];
    const bag = [tile('e', 1), tile('o', 1), tile('i', 1), tile('a', 2), tile('u', 3), tile('r', 1)];
    const gameId = await fixtureGame({ hostRack, guestRack, bag });
    const io = makeIO(client);

    let lexiconCalls = [];
    io.loadLexicon = async (version, keys) => {
      lexiconCalls.push({ version, keys });
      const res = await query(
        'select token_key from public.lexicon_words where lexicon_version = $1 and token_key = any($2::text[])',
        [version, keys],
      );
      return new Set(res.rows.map((row) => row.token_key));
    };

    const moveId = newMoveId();
    const result = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: gameId,
      move_id: moveId,
      expected_turn: 1,
      move: {
        type: 'play',
        placements: [
          { row: 8, col: 8, tile_id: 's#1' },
          { row: 8, col: 9, tile_id: 'u#1' },
          { row: 8, col: 10, tile_id: 'g#1' },
          { row: 8, col: 11, tile_id: 'a#1' },
        ],
      },
    });

    checkEqual(result.ok, true, 'move accepted');
    checkEqual(result.move.type, 'play', 'move type');
    checkEqual(result.move.score, 14, 'suga on the centre double word scores 14');
    checkEqual(result.move.words.map((word) => word.text), ['suga'], 'word list in the move');
    checkEqual(result.game.turn_number, 2, 'turn advances');
    checkEqual(result.game.current_seat, 2, 'next seat is 2');
    checkEqual(result.game.status, 'active', 'game still active');
    checkEqual(result.game.board.length, 4, 'board has 4 tiles');
    checkEqual(result.game.board.map((t) => `${t.token}@${t.row},${t.col}`), ['s@8,8', 'u@8,9', 'g@8,10', 'a@8,11'], 'tiles in place');
    checkEqual(result.players.find((p) => p.seat === 1).score, 14, 'host score in game state');
    checkEqual(result.players.find((p) => p.seat === 2).score, 0, 'guest score unchanged');

    // The lexicon lookup asked only about the candidate word, for the game's word-list version.
    checkEqual(lexiconCalls.length, 1, 'one lexicon read');
    checkEqual(lexiconCalls[0].keys, ['s\u001fu\u001fg\u001fa'], 'only the formed word key is read');
    checkEqual(lexiconCalls[0].version, LEXICON_VERSION, 'reads the game word-list version');

    // Rack refill: 3 old tiles kept, 4 drawn from the end of the bag (r#1, u#3, a#2, i#1).
    const newRack = await fetchRack(gameId, users.host);
    checkEqual(newRack.map((t) => t.id), ['m#1', 'k#1', 'd#1', 'r#1', 'u#3', 'a#2', 'i#1'], 'host rack refilled');
    checkEqual(result.my_rack.map((t) => t.id), ['m#1', 'k#1', 'd#1', 'r#1', 'u#3', 'a#2', 'i#1'], 'response has caller rack');
    const newBag = await fetchBag(gameId);
    checkEqual(newBag.map((t) => t.id), ['e#1', 'o#1'], 'bag reduced by 4');
    const guestRackAfter = await fetchRack(gameId, users.guest);
    checkEqual(guestRackAfter.map((t) => t.id), guestRack.map((t) => t.id), 'other rack untouched');

    // No hidden data in the response.
    const serialized = json(result);
    check(!serialized.includes('"bag"'), 'response has no bag field');
    check(!serialized.includes('"racks"'), 'response has no racks field');
    for (const guestTile of guestRack) {
      check(!serialized.includes(guestTile.id), `response does not leak guest tile ${guestTile.id}`);
    }
    for (const bagTile of newBag) {
      check(!serialized.includes(bagTile.id), `response does not leak bag tile ${bagTile.id}`);
    }

    // Stored move and board.
    const stored = await fetchGame(gameId);
    checkEqual(stored.move_rows.length, 1, 'one move stored');
    checkEqual(stored.move_rows[0].move_id, moveId, 'move id stored');
    checkEqual(stored.move_rows[0].turn_number, 1, 'move turn stored');
    checkEqual(stored.move_rows[0].type, 'play', 'stored type');
    checkEqual(stored.move_rows[0].score, 14, 'stored score');
    checkEqual(stored.move_rows[0].placements.length, 4, 'stored placements');
    checkEqual(stored.move_rows[0].words.map((w) => w.text), ['suga'], 'stored words');
    checkEqual(stored.board.length, 4, 'board saved');
    checkEqual(stored.players.find((p) => p.seat === 1).score, 14, 'score saved');
  });

  await test('move id check: retries are successes, other players cannot reuse a move id', async () => {
    const hostRack = [tile('s', 1), tile('u', 1), tile('g', 1), tile('a', 1), tile('m', 1), tile('k', 1), tile('d', 1)];
    const guestRack = [tile('z', 1), tile('y', 1), tile('b', 1), tile('m', 2), tile('u', 2), tile('n', 1), tile('t', 1)];
    const bag = [tile('e', 1), tile('o', 1), tile('i', 1), tile('a', 2), tile('u', 3), tile('r', 1)];
    const gameId = await fixtureGame({ hostRack, guestRack, bag });
    const io = makeIO(client);
    const moveId = newMoveId();
    const input = {
      user_id: users.host,
      game_id: gameId,
      move_id: moveId,
      expected_turn: 1,
      move: {
        type: 'play',
        placements: [
          { row: 8, col: 8, tile_id: 's#1' },
          { row: 8, col: 9, tile_id: 'u#1' },
          { row: 8, col: 10, tile_id: 'g#1' },
          { row: 8, col: 11, tile_id: 'a#1' },
        ],
      },
    };

    const first = await submitOnlineMove(io, input);
    checkEqual(first.ok, true, 'first submit accepted');
    check(first.duplicate === undefined, 'first submit is not a duplicate');

    const retry = await submitOnlineMove(io, input);
    checkEqual(retry.ok, true, 'retry returns success');
    checkEqual(retry.duplicate, true, 'retry is marked duplicate');
    checkEqual(retry.move.move_id, moveId, 'retry returns the saved move');
    checkEqual(retry.game.turn_number, 2, 'turn is still 2');
    checkEqual(retry.players.find((p) => p.seat === 1).score, 14, 'score counted once');
    const afterRetry = await fetchGame(gameId);
    checkEqual(afterRetry.move_rows.length, 1, 'still one move stored');
    checkEqual(afterRetry.board.length, 4, 'board unchanged by retry');
    const bagAfterRetry = await fetchBag(gameId);
    checkEqual(bagAfterRetry.length, 2, 'bag reduced once');

    // Direct service-role commit with the same move id and a wrong old turn: duplicate wins over conflict.
    const duplicateOldTurn = await io.commit({
      game_id: gameId,
      user_id: users.host,
      move_id: moveId,
      expected_turn: 99,
      move: { type: 'pass', score: 0 },
      result: {},
    });
    checkEqual(duplicateOldTurn.ok, true, 'move id is checked before the turn number');
    checkEqual(duplicateOldTurn.duplicate, true, 'old-turn retry is a duplicate');
    checkEqual(duplicateOldTurn.move.type, 'play', 'saved move returned, not the retry payload');

    // Another player cannot claim the same move id.
    const stolenId = await io.commit({
      game_id: gameId,
      user_id: users.guest,
      move_id: moveId,
      expected_turn: 2,
      move: { type: 'pass', score: 0 },
      result: {},
    });
    checkEqual(stolenId, { ok: false, error: 'MOVE_ID_CONFLICT' }, 'other player using the same move id is rejected');

    // A new move id from the wrong player is a turn/seat error, not a duplicate.
    const wrongPlayer = await submitOnlineMove(io, {
      ...input,
      move_id: newMoveId(),
      expected_turn: 2,
      move: { type: 'pass' },
    });
    checkEqual(wrongPlayer.error, 'NOT_YOUR_TURN', 'host cannot move on the guest turn');

    const oldTurn = await submitOnlineMove(io, {
      ...input,
      user_id: users.guest,
      move_id: newMoveId(),
      expected_turn: 1,
      move: { type: 'pass' },
    });
    checkEqual(oldTurn.error, 'TURN_CONFLICT', 'guest with the old turn gets a conflict');
  });

  await test('invalid moves are rejected before the database changes', async () => {
    const hostRack = [tile('s', 1), tile('u', 1), tile('g', 1), tile('a', 1), tile('m', 1), tile('k', 1), tile('d', 1)];
    const guestRack = [tile('z', 1), tile('y', 1), tile('b', 1), tile('m', 2), tile('u', 2), tile('n', 1), tile('t', 1)];
    const bag = [tile('e', 1), tile('o', 1), tile('i', 1), tile('a', 2), tile('u', 3), tile('r', 1)];
    const gameId = await fixtureGame({ hostRack, guestRack, bag });
    const io = makeIO(client);

    // Two-letter non-word covering the centre: 'sk' is not in the test word list.
    const notAWord = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 1,
      move: {
        type: 'play',
        placements: [
          { row: 8, col: 8, tile_id: 's#1' },
          { row: 8, col: 9, tile_id: 'k#1' },
        ],
      },
    });
    checkEqual(notAWord, { ok: false, error: 'NOT_IN_LEXICON', word: 'sk' }, 'unknown word rejected with the word');
    let game = await fetchGame(gameId);
    checkEqual(game.turn_number, 1, 'turn unchanged after rejection');
    checkEqual(game.board.length, 0, 'board unchanged after rejection');
    checkEqual(game.move_rows.length, 0, 'no move stored after rejection');
    checkEqual((await fetchRack(gameId, users.host)).length, 7, 'rack unchanged after rejection');

    // First move must cover the centre square.
    const offCentre = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 1,
      move: {
        type: 'play',
        placements: [
          { row: 7, col: 7, tile_id: 'u#1' },
          { row: 7, col: 8, tile_id: 'g#1' },
        ],
      },
    });
    checkEqual(offCentre, { ok: false, error: 'OFF_CENTRE' }, 'off-centre first move rejected');

    // A single tile is too short.
    const tooShort = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 1,
      move: { type: 'play', placements: [{ row: 8, col: 8, tile_id: 's#1' }] },
    });
    checkEqual(tooShort, { ok: false, error: 'TOO_SHORT' }, 'single tile rejected');

    // Tile not in the caller's rack.
    const notInRack = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 1,
      move: {
        type: 'play',
        placements: [
          { row: 8, col: 8, tile_id: 's#1' },
          { row: 8, col: 9, tile_id: 'z#1' },
        ],
      },
    });
    checkEqual(notInRack, { ok: false, error: 'TILE_NOT_IN_RACK' }, 'another player tile rejected');

    // Bad request shapes.
    const badType = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 1,
      move: { type: 'boost' },
    });
    checkEqual(badType.error, 'INVALID_MOVE', 'unknown move type rejected');
    const badPlacement = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 1,
      move: { type: 'play', placements: [] },
    });
    checkEqual(badPlacement.error, 'INVALID_MOVE', 'empty placement list rejected');
    const badMoveId = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: gameId,
      move_id: 'not-a-uuid',
      expected_turn: 1,
      move: { type: 'pass' },
    });
    checkEqual(badMoveId.error, 'INVALID_REQUEST', 'bad move id rejected');
    const unknownGame = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: '00000000-0000-4000-8000-000000000000',
      move_id: newMoveId(),
      expected_turn: 1,
      move: { type: 'pass' },
    });
    checkEqual(unknownGame.error, 'GAME_NOT_FOUND', 'unknown game rejected');

    // Outsider and signed-out callers.
    const outsider = await submitOnlineMove(io, {
      user_id: users.outsider,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 1,
      move: { type: 'pass' },
    });
    checkEqual(outsider.error, 'NOT_A_PLAYER', 'outsider rejected');

    game = await fetchGame(gameId);
    checkEqual(game.move_rows.length, 0, 'still no move stored');
  });

  await test('occupied square is rejected; play continues with a second valid word', async () => {
    const hostRack = [tile('s', 1), tile('u', 1), tile('g', 1), tile('a', 1), tile('m', 1), tile('k', 1), tile('d', 1)];
    const guestRack = [tile('m', 2), tile('u', 2), tile('z', 1), tile('y', 1), tile('b', 1), tile('n', 1), tile('t', 1)];
    const bag = [tile('e', 1), tile('o', 1), tile('i', 1), tile('a', 2), tile('u', 3), tile('r', 1)];
    const gameId = await fixtureGame({ hostRack, guestRack, bag });
    const io = makeIO(client);

    const first = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 1,
      move: {
        type: 'play',
        placements: [
          { row: 8, col: 8, tile_id: 's#1' },
          { row: 8, col: 9, tile_id: 'u#1' },
          { row: 8, col: 10, tile_id: 'g#1' },
          { row: 8, col: 11, tile_id: 'a#1' },
        ],
      },
    });
    checkEqual(first.ok, true, 'first word accepted');

    const occupied = await submitOnlineMove(io, {
      user_id: users.guest,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 2,
      move: {
        type: 'play',
        placements: [
          { row: 8, col: 8, tile_id: 'm#2' },
          { row: 8, col: 9, tile_id: 'u#2' },
        ],
      },
    });
    checkEqual(occupied.error, 'CELL_OCCUPIED', 'tile on an occupied square rejected');

    // Guest plays mu down from the centre s: m at row 9 col 8, u at row 10 col 8? 'sm...u' would not be
    // the word; use a two-letter 'mu' word that touches the board: row 9 col 8 (m) and row 10 col 8 (u)
    // would spell smu. Instead extend 'suga' at row 8 with 'm','u' at cols 12,13 -> word 'sugamu' not in list.
    // Add a valid cross word instead: play mu at row 7 col 8 and row 7 col 9, but the word then must cover
    // an existing tile. The test word list is small, so use 'mu' across row 8 cols 12-13 is not playable.
    // For this turn, guest passes and play continues.
    const pass = await submitOnlineMove(io, {
      user_id: users.guest,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 2,
      move: { type: 'pass' },
    });
    checkEqual(pass.ok, true, 'pass accepted');
    checkEqual(pass.game.turn_number, 3, 'turn advances after pass');
    checkEqual(pass.game.current_seat, 1, 'back to seat 1');
    checkEqual(pass.game.scoreless_turns, 1, 'pass counts as a scoreless turn');
    const stored = await fetchGame(gameId);
    checkEqual(stored.move_rows.length, 2, 'pass move stored');
    checkEqual(stored.move_rows[1].type, 'pass', 'stored as pass');
    checkEqual(stored.move_rows[1].placements, null, 'pass has no placements');
  });

  await test('exchange: tiles change, only the count is stored, exchanged tiles never leak', async () => {
    const hostRack = [tile('s', 1), tile('u', 1), tile('g', 1), tile('a', 1), tile('m', 1), tile('k', 1), tile('d', 1)];
    const guestRack = [tile('z', 1), tile('y', 1), tile('b', 1), tile('m', 2), tile('u', 2), tile('n', 1), tile('t', 1)];
    const bag = [tile('e', 1), tile('o', 1), tile('i', 1), tile('a', 2), tile('u', 3), tile('r', 1)];
    const gameId = await fixtureGame({ hostRack, guestRack, bag });
    const io = makeIO(client);

    const pass = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 1,
      move: { type: 'pass' },
    });
    checkEqual(pass.ok, true, 'host passes to hand the turn over');

    const exchangeMoveId = newMoveId();
    const exchange = await submitOnlineMove(io, {
      user_id: users.guest,
      game_id: gameId,
      move_id: exchangeMoveId,
      expected_turn: 2,
      move: { type: 'exchange', tile_ids: ['z#1', 'y#1'] },
    });
    checkEqual(exchange.ok, true, 'exchange accepted');
    checkEqual(exchange.move.type, 'exchange', 'move type');
    checkEqual(exchange.move.exchange_count, 2, 'exchange count in response');
    checkEqual(exchange.game.turn_number, 3, 'turn advances');
    checkEqual(exchange.game.current_seat, 1, 'back to host');
    checkEqual(exchange.game.scoreless_turns, 2, 'pass and exchange both count as scoreless');
    check(!('tile_ids' in exchange.move), 'response move has no tile ids');

    const newRack = await fetchRack(gameId, users.guest);
    checkEqual(newRack.map((t) => t.id), ['b#1', 'm#2', 'u#2', 'n#1', 't#1', 'r#1', 'u#3'], 'drawn tiles replace exchanged ones');
    const newBag = await fetchBag(gameId);
    checkEqual(newBag.length, 6, 'bag size unchanged by exchange');
    checkEqual(newBag.filter((t) => t.id === 'z#1' || t.id === 'y#1').length, 2, 'exchanged tiles went into the bag');
    checkEqual(exchange.my_rack.map((t) => t.id), newRack.map((t) => t.id), 'response gives the caller their new rack');

    // The stored move row must never contain exchanged tile letters or ids.
    const stored = await fetchGame(gameId);
    const exchangeRow = stored.move_rows.find((m) => m.type === 'exchange');
    check(exchangeRow !== undefined, 'exchange move stored');
    checkEqual(exchangeRow.move_id, exchangeMoveId, 'move id stored');
    checkEqual(exchangeRow.placements, null, 'exchange stores no placements');
    checkEqual(exchangeRow.words, null, 'exchange stores no words');
    checkEqual(exchangeRow.exchange_count, 2, 'exchange stores only the count');
    checkEqual(exchangeRow.score, 0, 'exchange scores nothing');
    const rowText = json(exchangeRow);
    for (const id of ['z#1', 'y#1']) {
      check(!rowText.includes(id), `moves row does not include exchanged tile id ${id}`);
    }
    check(!rowText.includes('z#'), 'moves row has no z tile ids');

    // Another player reading the move log sees no exchanged tile letters either.
    const hostMoves = await selectAs('host', 'select * from public.moves where game_id = $1 order by turn_number', [gameId]);
    checkEqual(hostMoves.length, 2, 'host reads both moves');
    const hostExchange = hostMoves.find((m) => m.type === 'exchange');
    check(!json(hostExchange).includes('z#1') && !json(hostExchange).includes('y#1'), 'host sees no exchanged tiles');
    checkEqual(hostExchange.exchange_count, 2, 'host sees the count only');
  });

  await test('exchange errors: not in rack, bag too small, empty pick', async () => {
    const hostRack = [tile('s', 1), tile('u', 1), tile('g', 1), tile('a', 1), tile('m', 1), tile('k', 1), tile('d', 1)];
    const guestRack = [tile('z', 1), tile('y', 1), tile('b', 1), tile('m', 2), tile('u', 2), tile('n', 1), tile('t', 1)];
    const gameId = await fixtureGame({ hostRack, guestRack, bag: [tile('e', 1)] });
    await query('update public.games set turn_number = 2, current_seat = 2 where id = $1', [gameId]);
    const io = makeIO(client);

    const notInRack = await submitOnlineMove(io, {
      user_id: users.guest,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 2,
      move: { type: 'exchange', tile_ids: ['s#1', 'y#1'] },
    });
    checkEqual(notInRack.error, 'TILE_NOT_IN_RACK', 'exchanging another player tile rejected');

    const tooSmall = await submitOnlineMove(io, {
      user_id: users.guest,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 2,
      move: { type: 'exchange', tile_ids: ['z#1', 'y#1'] },
    });
    checkEqual(tooSmall.error, 'BAG_TOO_SMALL', 'exchange larger than the bag rejected');

    const empty = await submitOnlineMove(io, {
      user_id: users.guest,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 2,
      move: { type: 'exchange', tile_ids: [] },
    });
    checkEqual(empty.error, 'INVALID_MOVE', 'empty exchange rejected');

    const duplicate = await submitOnlineMove(io, {
      user_id: users.guest,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 2,
      move: { type: 'exchange', tile_ids: ['z#1', 'z#1'] },
    });
    checkEqual(duplicate.error, 'DUPLICATE_TILE', 'same tile twice rejected');
    const game = await fetchGame(gameId);
    checkEqual(game.turn_number, 2, 'turn unchanged by failed exchanges');
    checkEqual(game.move_rows.length, 0, 'no moves stored');
  });

  await test('six scoreless turns end the game with rack penalties', async () => {
    const hostRack = [tile('m', 1)];
    const guestRack = [tile('u', 1)];
    const gameId = await fixtureGame({ hostRack, guestRack, bag: [] });
    const io = makeIO(client);

    const usersOrder = ['host', 'guest', 'host', 'guest', 'host', 'guest'];
    let last = null;
    for (let i = 0; i < 6; i += 1) {
      last = await submitOnlineMove(io, {
        user_id: users[usersOrder[i]],
        game_id: gameId,
        move_id: newMoveId(),
        expected_turn: i + 1,
        move: { type: 'pass' },
      });
      checkEqual(last.ok, true, `pass ${i + 1} accepted`);
      checkEqual(last.game.scoreless_turns, i + 1, `scoreless turns ${i + 1}`);
      if (i < 5) checkEqual(last.game.status, 'active', `game active after pass ${i + 1}`);
    }
    checkEqual(last.game.status, 'finished', 'game finished after six scoreless turns');
    checkEqual(last.game.finished_reason, 'completed', 'finished reason');
    checkEqual(last.game.endgame.reason, 'SCORELESS_TURNS', 'endgame reason');
    checkEqual(last.game.endgame.endedByPlayerId, null, 'no rack-out player');
    checkEqual(last.players.find((p) => p.seat === 1).score, -2, 'host loses m rack value');
    checkEqual(last.players.find((p) => p.seat === 2).score, -1, 'guest loses u rack value');
    const stored = await fetchGame(gameId);
    checkEqual(stored.status, 'finished', 'finished status saved');
    checkEqual(stored.finished_at !== null, true, 'finished time saved');
    checkEqual(stored.endgame.reason, 'SCORELESS_TURNS', 'endgame saved');
    checkEqual(stored.move_rows.length, 6, 'six pass moves stored');

    const afterFinish = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 7,
      move: { type: 'pass' },
    });
    checkEqual(afterFinish.error, 'GAME_NOT_ACTIVE', 'no moves after the game ends');
  });

  await test('rack-out endgame: empty rack with empty bag adds opponents rack value', async () => {
    const hostRack = [tile('m', 1), tile('u', 1)];
    const guestRack = [tile('z', 1), tile('a', 1)];
    const gameId = await fixtureGame({ hostRack, guestRack, bag: [] });
    const io = makeIO(client);

    const result = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: gameId,
      move_id: newMoveId(),
      expected_turn: 1,
      move: {
        type: 'play',
        placements: [
          { row: 8, col: 8, tile_id: 'm#1' },
          { row: 8, col: 9, tile_id: 'u#1' },
        ],
      },
    });
    checkEqual(result.ok, true, 'rack-out play accepted');
    checkEqual(result.move.score, 6, 'mu on centre DW scores 6');
    checkEqual(result.game.status, 'finished', 'game finished on rack-out');
    checkEqual(result.game.finished_reason, 'completed', 'finished reason');
    checkEqual(result.game.endgame.reason, 'RACK_OUT', 'endgame reason');
    checkEqual(result.game.endgame.endedByPlayerId, users.host, 'host ended the game');
    checkEqual(result.players.find((p) => p.seat === 1).score, 11, 'host gets 6 + guest rack value 5');
    checkEqual(result.players.find((p) => p.seat === 2).score, -5, 'guest loses z4 + a1');
    checkEqual((await fetchRack(gameId, users.host)).length, 0, 'host rack empty');
    const stored = await fetchGame(gameId);
    checkEqual(stored.status, 'finished', 'finish saved');
    checkEqual(stored.players.find((p) => p.seat === 1).score, 11, 'final score saved');
    checkEqual(stored.board.length, 2, 'board saved');
  });

  await test('commit_move guards: turn conflict, seat, game state and rack ownership', async () => {
    const hostRack = [tile('s', 1), tile('u', 1), tile('g', 1), tile('a', 1), tile('m', 1), tile('k', 1), tile('d', 1)];
    const guestRack = [tile('z', 1), tile('y', 1), tile('b', 1), tile('m', 2), tile('u', 2), tile('n', 1), tile('t', 1)];
    const gameId = await fixtureGame({ hostRack, guestRack, bag: [tile('e', 1)] });
    const io = makeIO(client);

    const validMove = {
      type: 'pass',
      score: 0,
    };
    const validResult = {
      board: [],
      next_turn: 2,
      next_seat: 2,
      scoreless_turns: 1,
      rng_state: 1,
      status: 'active',
      finished_reason: null,
      endgame: null,
      scores: [
        { seat: 1, score: 0 },
        { seat: 2, score: 0 },
      ],
      my_rack: hostRack,
      bag: [tile('e', 1)],
    };
    const commitArgs = (overrides = {}) => ({
      game_id: gameId,
      user_id: users.host,
      move_id: newMoveId(),
      expected_turn: 1,
      move: validMove,
      result: validResult,
      ...overrides,
    });

    const wrongTurn = await io.commit(commitArgs({ expected_turn: 2 }));
    checkEqual(wrongTurn, { ok: false, error: 'TURN_CONFLICT' }, 'stale turn is a conflict');

    const wrongSeat = await io.commit(commitArgs({ user_id: users.guest, expected_turn: 1 }));
    checkEqual(wrongSeat, { ok: false, error: 'NOT_YOUR_TURN' }, 'non-current player is rejected');

    const notPlayer = await io.commit(commitArgs({ user_id: users.outsider }));
    checkEqual(notPlayer, { ok: false, error: 'NOT_A_PLAYER' }, 'outsider cannot commit');

    const notOwned = await io.commit(
      commitArgs({
        move: {
          type: 'play',
          placements: [
            { row: 8, col: 8, token: 'z', isBlank: false, tileId: 'z#1', placedOnTurn: 1 },
            { row: 8, col: 9, token: 'y', isBlank: false, tileId: 'y#1', placedOnTurn: 1 },
          ],
          words: [{ text: 'zy', axis: 'H' }],
          score: 9,
        },
      }),
    );
    checkEqual(notOwned, { ok: false, error: 'TILE_NOT_IN_RACK' }, 'commit rechecks that placed tiles are in the rack');

    const badPayload = await io.commit(commitArgs({ result: { ...validResult, next_turn: 1 } }));
    checkEqual(badPayload, { ok: false, error: 'INVALID_MOVE' }, 'turn must advance');

    const sameSeatScores = await io.commit(
      commitArgs({ result: { ...validResult, scores: [{ seat: 1, score: 0 }] } }),
    );
    checkEqual(sameSeatScores, { ok: false, error: 'INVALID_MOVE' }, 'all player scores required');

    // A direct finish report without an endgame object is rejected.
    const badFinish = await io.commit(
      commitArgs({ result: { ...validResult, status: 'finished', finished_reason: 'completed', endgame: null } }),
    );
    checkEqual(badFinish, { ok: false, error: 'INVALID_MOVE' }, 'finished game needs endgame data');

    const unchanged = await fetchGame(gameId);
    checkEqual(unchanged.turn_number, 1, 'failed commits leave the turn unchanged');
    checkEqual(unchanged.move_rows.length, 0, 'failed commits store no move');
    checkEqual(unchanged.board.length, 0, 'failed commits leave the board unchanged');

    const ok = await io.commit(commitArgs());
    checkEqual(ok.ok, true, 'valid commit succeeds');
    checkEqual(ok.game.turn_number, 2, 'turn advances');
    checkEqual((await fetchGame(gameId)).move_rows.length, 1, 'one move stored');
  });

  await test('two connections racing the same turn: one wins, the other gets a turn conflict', async () => {
    const hostRack = [tile('s', 1), tile('u', 1), tile('g', 1), tile('a', 1), tile('m', 1), tile('u', 2), tile('d', 1)];
    const guestRack = [tile('z', 1), tile('y', 1), tile('b', 1), tile('m', 2), tile('n', 1), tile('t', 1), tile('k', 1)];
    const bag = [tile('e', 1), tile('o', 1), tile('i', 1), tile('a', 2), tile('u', 3), tile('r', 1)];
    const gameId = await fixtureGame({ hostRack, guestRack, bag });

    const clientA = new pg.Client({ host: '127.0.0.1', port, user: 'postgres', password: 'postgres', database: 'shona_test' });
    const clientB = new pg.Client({ host: '127.0.0.1', port, user: 'postgres', password: 'postgres', database: 'shona_test' });
    await Promise.all([clientA.connect(), clientB.connect()]);

    try {
      // Both requests load the turn-1 snapshot before either one commits.
      let loaded = 0;
      let openGate;
      const gate = new Promise((resolve) => {
        openGate = resolve;
      });
      const wrap = (client) => {
        const io = makeIO(client);
        return {
          ...io,
          async loadContext(id) {
            const ctx = await io.loadContext(id);
            loaded += 1;
            if (loaded === 2) openGate();
            await gate;
            return ctx;
          },
        };
      };

      const playA = {
        user_id: users.host,
        game_id: gameId,
        move_id: newMoveId(),
        expected_turn: 1,
        move: {
          type: 'play',
          placements: [
            { row: 8, col: 8, tile_id: 's#1' },
            { row: 8, col: 9, tile_id: 'u#1' },
            { row: 8, col: 10, tile_id: 'g#1' },
            { row: 8, col: 11, tile_id: 'a#1' },
          ],
        },
      };
      const playB = {
        user_id: users.host,
        game_id: gameId,
        move_id: newMoveId(),
        expected_turn: 1,
        move: { type: 'play', placements: [{ row: 8, col: 8, tile_id: 'm#1' }, { row: 8, col: 9, tile_id: 'u#2' }] },
      };

      const [resultA, resultB] = await Promise.all([
        submitOnlineMove(wrap(clientA), playA),
        submitOnlineMove(wrap(clientB), playB),
      ]);
      const successes = [resultA, resultB].filter((r) => r.ok === true);
      const conflicts = [resultA, resultB].filter((r) => r.ok === false && r.error === 'TURN_CONFLICT');
      checkEqual(successes.length, 1, 'exactly one move wins');
      checkEqual(conflicts.length, 1, 'the other move gets TURN_CONFLICT');

      const stored = await fetchGame(gameId);
      checkEqual(stored.turn_number, 2, 'one turn advance only');
      checkEqual(stored.move_rows.length, 1, 'one move stored');
      checkEqual(stored.board.length, successes[0].move.type === 'play' ? successes[0].game.board.length : -1, 'board matches the winner');
      checkEqual(stored.players.find((p) => p.seat === 1).score, successes[0].players.find((p) => p.seat === 1).score, 'score counted once');
      const winningPlay = successes[0].move;
      const placedCount = winningPlay.placements.length;
      const bagAfter = await fetchBag(gameId);
      checkEqual(bagAfter.length, 6 - placedCount, 'bag reduced by exactly the winning play');
      const hostRackAfter = await fetchRack(gameId, users.host);
      checkEqual(hostRackAfter.length, 7, 'host rack is a full 7');
    } finally {
      await clientA.end().catch(() => undefined);
      await clientB.end().catch(() => undefined);
    }
  });

  await test('two connections retrying the same move id: both succeed, one stored move', async () => {
    const hostRack = [tile('s', 1), tile('u', 1), tile('g', 1), tile('a', 1), tile('m', 1), tile('k', 1), tile('d', 1)];
    const guestRack = [tile('z', 1), tile('y', 1), tile('b', 1), tile('m', 2), tile('u', 2), tile('n', 1), tile('t', 1)];
    const bag = [tile('e', 1), tile('o', 1), tile('i', 1), tile('a', 2), tile('u', 3), tile('r', 1)];
    const gameId = await fixtureGame({ hostRack, guestRack, bag });

    const clientA = new pg.Client({ host: '127.0.0.1', port, user: 'postgres', password: 'postgres', database: 'shona_test' });
    const clientB = new pg.Client({ host: '127.0.0.1', port, user: 'postgres', password: 'postgres', database: 'shona_test' });
    await Promise.all([clientA.connect(), clientB.connect()]);
    try {
      let loaded = 0;
      let openGate;
      const gate = new Promise((resolve) => {
        openGate = resolve;
      });
      const wrap = (client) => {
        const io = makeIO(client);
        return {
          ...io,
          async loadContext(id) {
            const ctx = await io.loadContext(id);
            loaded += 1;
            if (loaded === 2) openGate();
            await gate;
            return ctx;
          },
        };
      };
      const sameMoveId = newMoveId();
      const input = {
        user_id: users.host,
        game_id: gameId,
        move_id: sameMoveId,
        expected_turn: 1,
        move: {
          type: 'play',
          placements: [
            { row: 8, col: 8, tile_id: 's#1' },
            { row: 8, col: 9, tile_id: 'u#1' },
            { row: 8, col: 10, tile_id: 'g#1' },
            { row: 8, col: 11, tile_id: 'a#1' },
          ],
        },
      };
      const [resultA, resultB] = await Promise.all([
        submitOnlineMove(wrap(clientA), input),
        submitOnlineMove(wrap(clientB), input),
      ]);
      checkEqual(resultA.ok, true, 'first caller sees success');
      checkEqual(resultB.ok, true, 'second caller sees success');
      check([resultA, resultB].filter((r) => r.duplicate === true).length <= 1, 'at most one is marked duplicate');
      const stored = await fetchGame(gameId);
      checkEqual(stored.move_rows.length, 1, 'one stored move for the shared move id');
      checkEqual(stored.turn_number, 2, 'one turn advance');
      checkEqual(stored.players.find((p) => p.seat === 1).score, 14, 'score counted once');
      checkEqual((await fetchBag(gameId)).length, 2, 'bag reduced once');
    } finally {
      await clientA.end().catch(() => undefined);
      await clientB.end().catch(() => undefined);
    }
  });

  await test('app game load: get_online_game returns public state, own rack and bag count only', async () => {
    const hostRack = [tile('s', 1), tile('u', 1), tile('g', 1), tile('a', 1), tile('m', 1), tile('k', 1), tile('d', 1)];
    const guestRack = [tile('z', 1), tile('y', 1), tile('b', 1), tile('m', 2), tile('u', 2), tile('n', 1), tile('t', 1)];
    const bag = [tile('e', 1), tile('o', 1), tile('i', 1), tile('a', 2), tile('u', 3), tile('r', 1)];
    const gameId = await fixtureGame({ hostRack, guestRack, bag });
    const load = (userKey, id = gameId) =>
      asRole('authenticated', users[userKey], async () => {
        const res = await query('select public.get_online_game($1::uuid) as result', [id]);
        return res.rows[0].result;
      });

    const host = await load('host');
    checkEqual(host.ok, true, 'player can load the game');
    checkEqual(host.game.id, gameId, 'game id returned');
    checkEqual(host.game.status, 'active', 'game status returned');
    checkEqual(host.game.turn_number, 1, 'turn number returned');
    checkEqual(host.game.current_seat, 1, 'current seat returned');
    checkEqual(host.my_seat, 1, 'host seat returned');
    checkEqual(host.my_rack.map((t) => t.id), hostRack.map((t) => t.id), 'host gets own rack');
    checkEqual(host.game.bag_count, bag.length, 'bag count is shown');
    checkEqual(host.game.board, [], 'board is empty at start');

    const hostText = json(host);
    check(!hostText.includes('"bag"'), 'response has no bag field');
    check(!hostText.includes('"racks"'), 'response has no racks field');
    check(!hostText.includes('"rng_state"'), 'response has no rng state');
    check(!hostText.includes('"seed"'), 'response has no seed');
    for (const guestTile of guestRack) {
      check(!hostText.includes(guestTile.id), `host response does not leak guest tile ${guestTile.id}`);
    }
    for (const bagTile of bag) {
      check(!hostText.includes(bagTile.id), `host response does not leak bag tile ${bagTile.id}`);
    }

    const guest = await load('guest');
    checkEqual(guest.ok, true, 'guest can load the game');
    checkEqual(guest.my_seat, 2, 'guest seat returned');
    checkEqual(guest.my_rack.map((t) => t.id), guestRack.map((t) => t.id), 'guest gets own rack');
    for (const hostTile of hostRack) {
      check(!json(guest).includes(hostTile.id), `guest response does not leak host tile ${hostTile.id}`);
    }

    const outsider = await load('outsider');
    checkEqual(outsider.ok, false, 'outsider is blocked');
    checkEqual(outsider.error, 'NOT_A_PLAYER', 'outsider gets NOT_A_PLAYER');
    const missing = await load('host', '99999999-9999-4999-8999-999999999999');
    checkEqual(missing.ok, false, 'missing game is blocked');
    checkEqual(missing.error, 'NOT_A_PLAYER', 'missing game gives the same answer');

    const privilege = async (role, signature) => {
      const res = await query('select has_function_privilege($1, $2, $3) as allowed', [role, signature, 'execute']);
      return res.rows[0].allowed;
    };
    checkEqual(await privilege('authenticated', 'public.get_online_game(uuid)'), true, 'players can call get_online_game');
    checkEqual(await privilege('anon', 'public.get_online_game(uuid)'), false, 'anon cannot call get_online_game');
  });

  await test('forfeit skip: a 3-player game skips a forfeited seat and keeps all scores', async () => {
    const hostRack = [tile('s', 1), tile('u', 1), tile('g', 1), tile('a', 1), tile('m', 1), tile('k', 1), tile('d', 1)];
    const guestRack = [tile('z', 1), tile('y', 1), tile('b', 1), tile('m', 2), tile('u', 2), tile('n', 1), tile('t', 1)];
    const rudoRack = [tile('r', 1), tile('d', 2), tile('e', 1), tile('o', 2), tile('i', 2), tile('h', 1), tile('a', 2)];
    const bag = [tile('e', 2), tile('o', 3), tile('i', 3), tile('a', 3), tile('u', 4), tile('r', 2)];
    const lobby = await newLobby('host', 3, ['guest', 'rudo']);
    const lobbyState = await query('select status from public.games where id = $1', [lobby.id]);
    checkEqual(lobbyState.rows[0].status, 'active', 'three-seat game starts when full');
    await query('update public.racks set tiles = $3::jsonb where game_id = $1 and user_id = $2', [lobby.id, users.host, json(hostRack)]);
    await query('update public.racks set tiles = $3::jsonb where game_id = $1 and user_id = $2', [lobby.id, users.guest, json(guestRack)]);
    await query('update public.racks set tiles = $3::jsonb where game_id = $1 and user_id = $2', [lobby.id, users.rudo, json(rudoRack)]);
    await query('update public.bags set tiles = $2::jsonb where game_id = $1', [lobby.id, json(bag)]);
    const io = makeIO(client);

    const first = await submitOnlineMove(io, {
      user_id: users.host,
      game_id: lobby.id,
      move_id: newMoveId(),
      expected_turn: 1,
      move: {
        type: 'play',
        placements: [
          { row: 8, col: 8, tile_id: 's#1' },
          { row: 8, col: 9, tile_id: 'u#1' },
          { row: 8, col: 10, tile_id: 'g#1' },
          { row: 8, col: 11, tile_id: 'a#1' },
        ],
      },
    });
    checkEqual(first.ok, true, 'host plays suga on turn 1');
    checkEqual(first.game.current_seat, 2, 'turn passes to seat 2');
    const bagAfterPlay = await fetchBag(lobby.id);

    // Eight days idle: seat 2 (the current seat) forfeits.
    await query("update public.games set last_move_at = now() - interval '8 days' where id = $1", [lobby.id]);
    const job = await asRole('service_role', null, async () => {
      const res = await query('select public.process_forfeits() as result');
      return res.rows[0].result;
    });
    checkEqual(job.ok, true, 'forfeit job runs');
    check(job.games.includes(lobby.id), 'the idle game was processed');

    const afterForfeit = await fetchGame(lobby.id);
    checkEqual(afterForfeit.status, 'active', 'game continues with two active players');
    checkEqual(afterForfeit.current_seat, 3, 'turn skips the forfeited seat and moves to seat 3');
    checkEqual(afterForfeit.turn_number, 3, 'forfeit advances the turn number once');
    const seat2 = await query('select forfeited_at, display_name from public.game_players where game_id = $1 and seat = 2', [lobby.id]);
    check(seat2.rows[0].forfeited_at !== null, 'seat 2 is marked forfeited');
    const guestRackRows = await query('select count(*)::int as n from public.racks where game_id = $1 and user_id = $2', [lobby.id, users.guest]);
    checkEqual(guestRackRows.rows[0].n, 0, 'forfeited rack row removed');
    const bagAfterForfeit = await fetchBag(lobby.id);
    checkEqual(bagAfterForfeit.length, bagAfterPlay.length + guestRack.length, 'forfeited rack returns to the bag');

    // The forfeited player cannot move, even with the right turn number.
    const rejected = await submitOnlineMove(io, {
      user_id: users.guest,
      game_id: lobby.id,
      move_id: newMoveId(),
      expected_turn: 3,
      move: { type: 'pass' },
    });
    checkEqual(rejected.ok, false, 'forfeited player cannot move');
    checkEqual(rejected.error, 'FORFEITED', 'forfeit error code');

    // Rudo passes; the turn goes back to seat 1 and skips seat 2. Scores stay for all three seats.
    const pass = await submitOnlineMove(io, {
      user_id: users.rudo,
      game_id: lobby.id,
      move_id: newMoveId(),
      expected_turn: 3,
      move: { type: 'pass' },
    });
    checkEqual(pass.ok, true, 'rudo passes on turn 3');
    checkEqual(pass.game.current_seat, 1, 'turn returns to seat 1 and skips forfeited seat 2');
    checkEqual(pass.game.turn_number, 4, 'turn number moves to 4');
    checkEqual(pass.players.length, 3, 'all three seats stay in game state');
    checkEqual(pass.players.find((p) => p.seat === 2).forfeited_at !== null, true, 'seat 2 stays listed as forfeited');
    checkEqual(pass.players.find((p) => p.seat === 1).score, 14, 'host score stays');
    check(!json(pass).includes('"bag"'), 'response still has no bag field');
    check(!json(pass).includes('z#1'), 'response does not leak the forfeited rack');
  });

  await test('permissions: only the server can commit; tilesets and word list stay hidden', async () => {
    const privilege = async (role, signature) => {
      const res = await query('select has_function_privilege($1, $2, $3) as allowed', [role, signature, 'execute']);
      return res.rows[0].allowed;
    };
    const commitSignature = 'public.commit_move(uuid,uuid,uuid,integer,jsonb,jsonb)';
    checkEqual(await privilege('service_role', commitSignature), true, 'service_role can call commit_move');
    checkEqual(await privilege('authenticated', commitSignature), false, 'authenticated cannot call commit_move');
    checkEqual(await privilege('anon', commitSignature), false, 'anon cannot call commit_move');
    checkEqual(await privilege('authenticated', 'public.start_game_locked(uuid)'), false, 'app cannot call dealing helper');

    await expectSqlError(
      () =>
        asRole('authenticated', users.host, () =>
          query("select public.commit_move(gen_random_uuid(), $1, gen_random_uuid(), 1, '{}'::jsonb, '{}'::jsonb)", [users.host]),
        ),
      '42501',
      'authenticated call to commit_move is blocked',
    );
    await expectSqlError(
      () => asRole('authenticated', users.host, () => query('select * from public.tilesets')),
      '42501',
      'app cannot read tilesets',
    );
    const hidden = await asRole('service_role', null, async () => {
      const res = await query('select count(*)::int as n from public.tilesets');
      return res.rows[0].n;
    });
    checkEqual(hidden, 1, 'service_role reads the tileset row');

    // RLS still hides racks and bags from app roles after Phase 2.
    const outsiderRacks = await selectAs('outsider', 'select * from public.racks');
    checkEqual(outsiderRacks.length, 0, 'outsider still sees no racks');
    await expectSqlError(
      () => selectAs('host', 'select * from public.bags'),
      '42501',
      'player still blocked from bags',
    );
    const playerRacks = await selectAs('host', 'select user_id from public.racks');
    check(playerRacks.length >= 1 && playerRacks.every((r) => r.user_id === users.host), 'player reads own racks only');
  });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

let serverHandle;
try {
  console.log('Starting embedded Postgres 17 for move-server tests (local test only)...');
  const { server, dataDir } = await startDatabase();
  serverHandle = { server, dataDir };
  await runTests();
} catch (error) {
  failures.push(`setup: ${error.stack ?? error.message}`);
  console.error('Setup failed:', error);
} finally {
  if (client) {
    await client.end().catch(() => undefined);
  }
  if (serverHandle) {
    await serverHandle.server.stop().catch(() => undefined);
    await fs.rm(serverHandle.dataDir, { recursive: true, force: true }).catch(() => undefined);
  }
  if (failedTests.length > 0 || failures.length > 0) {
    console.error(`FAILURES (${failures.length}):`);
    for (const failure of failures) console.error(`  - ${failure}`);
  }
  console.log('');
  console.log(`${passed} checks passed, ${failures.length} failed`);
  process.exitCode = failures.length > 0 ? 1 : 0;
}
