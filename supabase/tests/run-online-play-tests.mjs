// Local database tests for online play Phase 1.
// Starts a throwaway embedded Postgres 17, loads supabase/tests/local-shim.sql and every file in
// supabase/migrations/ in order, then checks tables, RLS, create/join/start functions and rate limits.
// Nothing here touches the hosted Supabase project.

import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const migrationsDir = path.join(root, 'supabase', 'migrations');
const shimFile = path.join(here, 'local-shim.sql');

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
const users = {};
const codes = {};

async function query(sql, params = []) {
  return client.query(sql, params);
}

async function createUser(key, { email = null, anonymous = true } = {}) {
  const res = await query(
    'insert into auth.users (email, is_anonymous) values ($1, $2) returning id',
    [email, anonymous],
  );
  users[key] = res.rows[0].id;
  return users[key];
}

// Runs fn inside a transaction as a database role with optional JWT claims / request headers.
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

const RPC_SIGNATURES = {
  create_game: ['$1::smallint', '$2::text', '$3::text', '$4::text'],
  join_game: ['$1::text', '$2::text'],
  start_game: ['$1::uuid'],
  set_display_name: ['$1::text'],
  preview_game: ['$1::text'],
  cancel_game: ['$1::uuid'],
  register_push_token: ['$1::text', '$2::text'],
  remove_push_token: ['$1::text'],
  list_my_games: [],
  use_online_boost: ['$1::uuid', '$2::uuid', '$3::text', '$4::text'],
  get_online_game: ['$1::uuid'],
};

async function rpc(userKey, name, args, headers = null) {
  const casts = RPC_SIGNATURES[name];
  const placeholders = casts.map((cast, index) => cast.replace('$' + (index + 1), '$' + (index + 1))).join(', ');
  return asRole(
    'authenticated',
    userKey ? users[userKey] : null,
    async () => {
      const res = await query(`select public.${name}(${placeholders}) as result`, args);
      return res.rows[0].result;
    },
    headers,
  );
}

async function selectAs(userKey, sql, params = []) {
  return asRole('authenticated', userKey ? users[userKey] : null, async () => {
    const res = await query(sql, params);
    return res.rows;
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
  if (code) {
    checkEqual(error.code, code, `${label}: SQLSTATE`);
  }
  return error;
}

const VERSIONS = ['0.1.0-draft', '0.2.0-draft'];

async function newGame(hostKey, seats = 2, name = null) {
  return rpc(hostKey, 'create_game', [seats, VERSIONS[0], VERSIONS[1], name]);
}

// ---------------------------------------------------------------------------
// Test setup
// ---------------------------------------------------------------------------

async function startDatabase() {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'shona-pg-'));
  const port = await freePort();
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
  return files;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

async function runTests() {
  await test('migrations load and new auth users get a profile', async () => {
    const files = await loadSql();
    check(files.includes('20261231070000_create_online_play.sql'), 'online play migration is applied');

    await createUser('host');
    await createUser('tendai');
    await createUser('rudo');
    await createUser('outsider');
    await createUser('member', { anonymous: false, email: 'member@example.com' });

    const rows = await query('select user_id, display_name, is_guest from public.profiles where user_id = any($1)', [
      [users.host, users.member],
    ]);
    checkEqual(rows.rowCount, 2, 'profiles created by trigger');
    checkEqual(rows.rows.find((r) => r.user_id === users.host).is_guest, true, 'anonymous user is a guest');
    checkEqual(rows.rows.find((r) => r.user_id === users.member).is_guest, false, 'email user is not a guest');

    await query('update auth.users set is_anonymous = false where id = $1', [users.host]);
    const upgraded = await query('select is_guest from public.profiles where user_id = $1', [users.host]);
    checkEqual(upgraded.rows[0].is_guest, false, 'guest flag clears when the user adds an identity');
    await query('update auth.users set is_anonymous = true where id = $1', [users.host]);
  });

  await test('create_game validates input and makes a lobby with a 6-character code', async () => {
    const noAuth = await rpc(null, 'create_game', [2, VERSIONS[0], VERSIONS[1], null]);
    checkEqual(noAuth, { ok: false, error: 'NOT_SIGNED_IN' }, 'not signed in');

    checkEqual((await rpc('host', 'create_game', [1, VERSIONS[0], VERSIONS[1], null])).error, 'BAD_SEATS', 'one seat');
    checkEqual((await rpc('host', 'create_game', [5, VERSIONS[0], VERSIONS[1], null])).error, 'BAD_SEATS', 'five seats');
    checkEqual(
      (await rpc('host', 'create_game', [2, ' ', VERSIONS[1], null])).error,
      'BAD_VERSIONS',
      'empty lexicon version',
    );
    checkEqual(
      (await rpc('host', 'create_game', [2, VERSIONS[0], 'x'.repeat(65), null])).error,
      'BAD_VERSIONS',
      'long tileset version',
    );
    checkEqual(
      (await rpc('host', 'create_game', [2, VERSIONS[0], VERSIONS[1], 'x'.repeat(25)])).error,
      'BAD_NAME',
      'name longer than 24 characters',
    );

    const created = await rpc('host', 'create_game', [2, VERSIONS[0], VERSIONS[1], '  Tendai   M ']);
    checkEqual(created.ok, true, 'create succeeds');
    checkEqual(created.game.status, 'lobby', 'new game is a lobby');
    checkEqual(created.game.seat_count, 2, 'seat count saved');
    checkEqual(created.game.turn_number, 0, 'turn number starts at 0');
    checkEqual(created.game.lexicon_version, VERSIONS[0], 'lexicon version pinned');
    checkEqual(created.game.tileset_version, VERSIONS[1], 'tileset version pinned');
    check(/^[A-HJ-NP-Z2-9]{6}$/.test(created.game.invite_code), 'invite code format');
    check(!/[IO01]/.test(created.game.invite_code), 'invite code skips I, O, 0 and 1');
    checkEqual(created.players.length, 1, 'host is the only player');
    checkEqual(created.players[0].seat, 1, 'host takes seat 1');
    checkEqual(created.players[0].display_name, 'Tendai M', 'name is trimmed and spaces collapsed');

    const hours = (new Date(created.game.invite_expires_at).getTime() - Date.now()) / 3600000;
    check(hours > 71.9 && hours <= 72, `invite expiry is about 72 hours away (got ${hours.toFixed(2)})`);

    const profile = await query('select display_name from public.profiles where user_id = $1', [users.host]);
    checkEqual(profile.rows[0].display_name, 'Tendai M', 'profile keeps the given name');

    const seen = new Set();
    for (let i = 0; i < 25; i += 1) {
      const game = await newGame('tendai', 3);
      check(game.ok, `game ${i} created`);
      seen.add(game.game.invite_code);
    }
    checkEqual(seen.size, 25, '25 invite codes are all different');
    codes.lobby2 = created.game.invite_code;
  });

  await test('join_game joins seats, is case-insensitive and reports each error', async () => {
    checkEqual((await rpc(null, 'join_game', ['ABCDEF', null])).error, 'NOT_SIGNED_IN', 'not signed in');

    const missing = await rpc('tendai', 'join_game', ['ZZZZZZ', null]);
    checkEqual(missing, { ok: false, error: 'CODE_NOT_FOUND' }, 'unknown code');
    const malformed = await rpc('tendai', 'join_game', ['no', null]);
    checkEqual(malformed, { ok: false, error: 'CODE_NOT_FOUND' }, 'bad code shape');

    const logged = await query('select code_tried, network_key from public.join_attempts where user_id = $1 order by id', [
      users.tendai,
    ]);
    checkEqual(logged.rowCount, 2, 'failed tries are saved even though the call returns an error');
    checkEqual(logged.rows.map((r) => r.code_tried), ['ZZZZZZ', 'NO'], 'tried codes are saved in upper case');
    checkEqual(logged.rows[0].network_key, null, 'no network key when no request headers are present');

    // Three-seat lobby: host + tendai + rudo.
    const lobby = await newGame('host', 3, 'Host');
    codes.lobby3 = lobby.game.invite_code;

    const shortName = await rpc('tendai', 'join_game', [codes.lobby3, null]);
    checkEqual(shortName.ok, true, 'tendai joins');
    checkEqual(shortName.game.status, 'lobby', 'three-seat game still waits for one more');
    checkEqual(shortName.game.turn_number, 0, 'lobby does not start play');

    const secondSeat = await rpc('tendai', 'join_game', [codes.lobby3.toLowerCase(), 'Tendai']);
    checkEqual(secondSeat.ok, true, 'joining again with the same code works');
    checkEqual(secondSeat.players.length, 2, 'no duplicate seat');
    checkEqual(secondSeat.players.find((p) => p.user_id === users.tendai).seat, 2, 'tendai keeps seat 2');
    checkEqual(secondSeat.players.find((p) => p.user_id === users.tendai).display_name, 'Tendai', 'name set on join');

    const longName = await rpc('rudo', 'join_game', [codes.lobby3, 'x'.repeat(25)]);
    checkEqual(longName.error, 'BAD_NAME', 'long name rejected before taking a seat');

    const started = await rpc('rudo', 'join_game', [codes.lobby3, 'Rudo']);
    checkEqual(started.ok, true, 'third player fills the lobby');
    checkEqual(started.game.status, 'active', 'full lobby starts the game');
    checkEqual(started.game.turn_number, 1, 'first turn');
    checkEqual(started.game.current_seat, 1, 'seat 1 starts');
    check(started.game.started_at !== null, 'start time is set');
    checkEqual(started.players.length, 3, 'three players');
    checkEqual(started.players.map((p) => p.seat), [1, 2, 3], 'seats 1, 2, 3 used');

    const bagAndRacks = await query(
      `select
         (select count(*)::int from public.bags where game_id = $1) as bags,
         (select count(*)::int from public.racks where game_id = $1) as racks,
         (select length(seed) > 0 from public.bags where game_id = $1) as has_seed,
         (select bool_and(jsonb_array_length(tiles) = 7) from public.racks where game_id = $1) as dealt_racks,
         (select jsonb_array_length(tiles) from public.bags where game_id = $1) as bag_tiles`,
      [started.game.id],
    );
    checkEqual(bagAndRacks.rows[0].bags, 1, 'one bag row at start');
    checkEqual(bagAndRacks.rows[0].racks, 3, 'one rack row per player at start');
    checkEqual(bagAndRacks.rows[0].has_seed, true, 'bag seed saved');
    checkEqual(bagAndRacks.rows[0].dealt_racks, true, 'each rack is dealt 7 tiles at start');
    checkEqual(bagAndRacks.rows[0].bag_tiles, 79, 'bag keeps 100 - 21 = 79 tiles at start');
    codes.active3 = started.game.invite_code;
    codes.game3 = started.game.id;

    checkEqual((await rpc('member', 'join_game', [codes.active3, null])).error, 'GAME_STARTED', 'join started game');
    const again = await rpc('rudo', 'join_game', [codes.active3, null]);
    checkEqual(again.ok, true, 'a player can re-open the game with its code');
    checkEqual(again.players.length, 3, 're-open adds no seat');

    // Expired lobby.
    const expiring = await newGame('host', 2, 'Host');
    await query("update public.games set invite_expires_at = now() - interval '1 minute' where id = $1", [
      expiring.game.id,
    ]);
    checkEqual((await rpc('tendai', 'join_game', [expiring.game.invite_code, null])).error, 'INVITE_EXPIRED', 'expired invite');
    const expiredRow = await query('select status, finished_reason, finished_at from public.games where id = $1', [
      expiring.game.id,
    ]);
    checkEqual(expiredRow.rows[0].status, 'expired', 'lobby marked expired');
    checkEqual(expiredRow.rows[0].finished_reason, 'expired', 'expired reason saved');
    check(expiredRow.rows[0].finished_at !== null, 'expired time saved');

    // Cancelled lobby.
    const cancelled = await newGame('host', 2, 'Host');
    await query(
      "update public.games set status = 'cancelled', finished_reason = 'cancelled', finished_at = now() where id = $1",
      [cancelled.game.id],
    );
    checkEqual((await rpc('tendai', 'join_game', [cancelled.game.invite_code, null])).error, 'INVITE_CANCELLED', 'cancelled invite');

    // Full lobby fixture (join_game auto-starts a full lobby, so build this state directly).
    const full = await newGame('host', 2, 'Host');
    await query(
      "insert into public.game_players (game_id, user_id, seat, display_name) values ($1, $2, 2, 'Tendai')",
      [full.game.id, users.tendai],
    );
    checkEqual((await rpc('rudo', 'join_game', [full.game.invite_code, null])).error, 'GAME_FULL', 'full lobby');
  });

  await test('start_game lets only the host start a lobby with at least two players', async () => {
    const onePlayer = await newGame('host', 3, 'Host');
    checkEqual((await rpc('host', 'start_game', [onePlayer.game.id])).error, 'NEED_MORE_PLAYERS', 'host alone');
    checkEqual((await rpc('tendai', 'join_game', [onePlayer.game.invite_code, 'Tendai'])).ok, true, 'tendai joins');
    checkEqual((await rpc('tendai', 'join_game', [onePlayer.game.invite_code, 'Tendai'])).game.status, 'lobby', 'three-seat game waits');
    checkEqual((await rpc('tendai', 'start_game', [onePlayer.game.id])).error, 'NOT_HOST', 'non-host cannot start');
    checkEqual((await rpc(null, 'start_game', [onePlayer.game.id])).error, 'NOT_SIGNED_IN', 'not signed in');
    checkEqual(
      (await rpc('host', 'start_game', ['00000000-0000-0000-0000-000000000000'])).error,
      'GAME_NOT_FOUND',
      'unknown game',
    );

    const started = await rpc('host', 'start_game', [onePlayer.game.id]);
    checkEqual(started.ok, true, 'host starts early with two players');
    checkEqual(started.game.status, 'active', 'game is active');
    checkEqual(started.game.turn_number, 1, 'first turn');
    checkEqual(started.game.current_seat, 1, 'seat 1 starts');
    const rows = await query(
      'select (select count(*)::int from public.racks where game_id = $1) as racks, (select count(*)::int from public.bags where game_id = $1) as bags',
      [onePlayer.game.id],
    );
    checkEqual(rows.rows[0], { racks: 2, bags: 1 }, 'racks and bag created on early start');
    checkEqual((await rpc('host', 'start_game', [onePlayer.game.id])).error, 'GAME_STARTED', 'cannot start twice');

    const expiring = await newGame('host', 3, 'Host');
    await query("update public.games set invite_expires_at = now() - interval '1 minute' where id = $1", [
      expiring.game.id,
    ]);
    checkEqual((await rpc('host', 'start_game', [expiring.game.id])).error, 'INVITE_EXPIRED', 'start after expiry');
    const status = await query('select status from public.games where id = $1', [expiring.game.id]);
    checkEqual(status.rows[0].status, 'expired', 'start marks an expired lobby');
  });

  await test('preview_game and cancel_game: lobby preview, join errors and host cancel', async () => {
    await createUser('lobbyhost');
    await createUser('lobbyguest');
    await createUser('lobbythird');
    await createUser('lobbyviewer');

    checkEqual((await rpc(null, 'preview_game', ['ABCDEF'])).error, 'NOT_SIGNED_IN', 'preview needs sign in');
    checkEqual((await rpc(null, 'cancel_game', [null])).error, 'NOT_SIGNED_IN', 'cancel needs sign in');

    const lobby = await newGame('lobbyhost', 3, 'Rudo Host');
    const code = lobby.game.invite_code;

    checkEqual((await rpc('lobbyviewer', 'preview_game', ['ZZZZZZ'])).error, 'CODE_NOT_FOUND', 'unknown code');
    const logged = await query('select code_tried from public.join_attempts where user_id = $1', [users.lobbyviewer]);
    checkEqual(logged.rows.map((r) => r.code_tried), ['ZZZZZZ'], 'failed preview try is logged');

    const preview = await rpc('lobbyviewer', 'preview_game', [code.toLowerCase()]);
    checkEqual(preview.ok, true, 'preview succeeds with a lowercase code');
    checkEqual(preview.joined, false, 'viewer has not joined yet');
    checkEqual(preview.game.id, lobby.game.id, 'preview returns the game id');
    checkEqual(preview.game.seat_count, 3, 'preview returns the seat count');
    checkEqual(preview.game.status, 'lobby', 'preview shows lobby status');
    checkEqual(preview.players.length, 1, 'one seat is filled');
    checkEqual(preview.players[0].seat, 1, 'host seat is 1');
    checkEqual(preview.players[0].display_name, 'Rudo Host', 'host name is shown');
    checkEqual(preview.players[0].is_host, true, 'host is marked');
    check(!('user_id' in preview.players[0]), 'preview player rows have no user id');
    check(!JSON.stringify(preview).includes(users.lobbyhost), 'preview hides user ids');

    const hostPreview = await rpc('lobbyhost', 'preview_game', [code]);
    checkEqual(hostPreview.ok, true, 'host preview works');
    checkEqual(hostPreview.joined, true, 'host preview says already joined');

    checkEqual((await rpc('lobbyguest', 'cancel_game', [lobby.game.id])).error, 'NOT_HOST', 'guest cannot cancel');
    checkEqual((await rpc('lobbyviewer', 'cancel_game', [lobby.game.id])).error, 'NOT_HOST', 'non-player cannot cancel');
    checkEqual(
      (await rpc('lobbyhost', 'cancel_game', ['00000000-0000-0000-0000-000000000000'])).error,
      'GAME_NOT_FOUND',
      'unknown game',
    );

    // Full lobby fixture (join_game auto-starts a full lobby, so build this state directly).
    const full = await newGame('lobbyhost', 2, 'Host');
    await query(
      "insert into public.game_players (game_id, user_id, seat, display_name) values ($1, $2, 2, 'Guest')",
      [full.game.id, users.lobbyguest],
    );
    checkEqual((await rpc('lobbythird', 'preview_game', [full.game.invite_code])).error, 'GAME_FULL', 'full lobby preview');

    // Started game: an outsider gets GAME_STARTED, a player gets a joined preview.
    const created = await newGame('lobbyhost', 2, 'Host');
    checkEqual((await rpc('lobbyguest', 'join_game', [created.game.invite_code, 'Guest'])).ok, true, 'second player joins and starts');
    checkEqual((await rpc('lobbythird', 'preview_game', [created.game.invite_code])).error, 'GAME_STARTED', 'preview started game');
    const playerPreview = await rpc('lobbyguest', 'preview_game', [created.game.invite_code]);
    checkEqual(playerPreview.ok, true, 'player preview succeeds');
    checkEqual(playerPreview.joined, true, 'player preview says joined');
    checkEqual((await rpc('lobbyhost', 'cancel_game', [created.game.id])).error, 'GAME_STARTED', 'cannot cancel a started game');

    // Expired lobby preview marks it expired.
    const expiring = await newGame('lobbyhost', 2, 'Host');
    await query("update public.games set invite_expires_at = now() - interval '1 minute' where id = $1", [
      expiring.game.id,
    ]);
    checkEqual((await rpc('lobbyviewer', 'preview_game', [expiring.game.invite_code])).error, 'INVITE_EXPIRED', 'expired invite preview');
    const expiredRow = await query('select status from public.games where id = $1', [expiring.game.id]);
    checkEqual(expiredRow.rows[0].status, 'expired', 'expired lobby marked on preview');

    // Host cancels the lobby; the code stops working.
    checkEqual(await rpc('lobbyhost', 'cancel_game', [lobby.game.id]), { ok: true }, 'host cancels lobby');
    const row = await query('select status, finished_reason, finished_at from public.games where id = $1', [
      lobby.game.id,
    ]);
    checkEqual(row.rows[0].status, 'cancelled', 'lobby marked cancelled');
    checkEqual(row.rows[0].finished_reason, 'cancelled', 'cancel reason saved');
    check(row.rows[0].finished_at !== null, 'cancel time saved');
    checkEqual(await rpc('lobbyhost', 'cancel_game', [lobby.game.id]), { ok: true }, 'cancel is idempotent');
    checkEqual((await rpc('lobbyviewer', 'preview_game', [code])).error, 'INVITE_CANCELLED', 'cancelled preview');
    checkEqual((await rpc('lobbyguest', 'join_game', [code, null])).error, 'INVITE_CANCELLED', 'cancelled join');

    const privilege = async (role, signature) =>
      (await query('select has_function_privilege($1, $2, $3) as allowed', [role, signature, 'execute'])).rows[0]
        .allowed;
    for (const signature of ['public.preview_game(text)', 'public.cancel_game(uuid)']) {
      checkEqual(await privilege('authenticated', signature), true, `authenticated can run ${signature}`);
      checkEqual(await privilege('anon', signature), false, `anon cannot run ${signature}`);
    }
  });

  await test('set_display_name validates and updates only the caller profile', async () => {
    checkEqual((await rpc(null, 'set_display_name', ['Ama'])).error, 'NOT_SIGNED_IN', 'not signed in');
    checkEqual((await rpc('tendai', 'set_display_name', ['  '])).error, 'BAD_NAME', 'blank name');
    checkEqual((await rpc('tendai', 'set_display_name', ['x'.repeat(25)])).error, 'BAD_NAME', 'too long');
    const ok = await rpc('tendai', 'set_display_name', ['  Ama   T  ']);
    checkEqual(ok, { ok: true, display_name: 'Ama T' }, 'name normalised');
    const own = await selectAs('tendai', 'select display_name from public.profiles where user_id = $1', [
      users.tendai,
    ]);
    checkEqual(own[0].display_name, 'Ama T', 'profile updated');
    const other = await selectAs('tendai', 'select * from public.profiles');
    checkEqual(other.length, 1, 'profile list shows only the caller');
    checkEqual(other[0].user_id, users.tendai, 'own profile only');
  });

  await test('access rules hide other racks, bags, word list and failed tries', async () => {
    const gameId = codes.game3;

    // Outsider reads nothing in the game.
    for (const table of ['games', 'game_players', 'racks', 'moves']) {
      const rows = await selectAs('outsider', `select * from public.${table}`);
      checkEqual(rows.length, 0, `outsider sees no rows in ${table}`);
    }
    const outsiderProfile = await selectAs('outsider', 'select * from public.profiles where user_id = $1', [users.host]);
    checkEqual(outsiderProfile.length, 0, 'outsider cannot read another profile');

    // Member reads the game, all players in it, own rack only, and moves.
    const games = await selectAs('host', 'select id, status, invite_code from public.games');
    check(games.some((g) => g.id === gameId), 'player sees own game');
    const players = await selectAs('host', 'select * from public.game_players where game_id = $1', [gameId]);
    checkEqual(players.length, 3, 'player sees all seats in own game');
    const racks = await selectAs('host', 'select game_id, user_id from public.racks');
    check(racks.length >= 1, 'player sees own rack rows');
    check(racks.every((r) => r.user_id === users.host), 'racks returned belong only to the caller');
    checkEqual(racks.filter((r) => r.game_id === gameId).length, 1, 'one own rack row for the shared game');
    const otherRack = await selectAs('tendai', 'select user_id from public.racks');
    check(otherRack.length >= 1 && otherRack.every((r) => r.user_id === users.tendai), 'tendai sees own racks only');

    // No app access at all to the hidden tables.
    for (const table of ['bags', 'lexicon_words', 'join_attempts']) {
      await expectSqlError(() => selectAs('host', `select * from public.${table}`), '42501', `player blocked from ${table}`);
    }

    // No direct writes from a player.
    await expectSqlError(
      () => selectAs('host', "insert into public.games (host_id, seat_count, invite_code, invite_expires_at, lexicon_version, tileset_version) values ($1, 2, 'AAAAA2', now(), 'v', 'v')", [users.host]),
      '42501',
      'direct game insert blocked',
    );
    await expectSqlError(
      () => selectAs('host', "update public.profiles set display_name = 'Hacked' where user_id = $1", [users.host]),
      '42501',
      'direct profile update blocked',
    );
    await expectSqlError(
      () => selectAs('host', "insert into public.racks (game_id, user_id, tiles) values ($1, $2, '[\"a\"]'::jsonb)", [gameId, users.host]),
      '42501',
      'direct rack insert blocked',
    );
    await expectSqlError(
      () => selectAs('host', "insert into public.moves (game_id, move_id, turn_number, user_id, type) values ($1, gen_random_uuid(), 99, $2, 'pass')", [gameId, users.host]),
      '42501',
      'direct move insert blocked',
    );

    // Anonymous role has no table or function access.
    await expectSqlError(
      () => asRole('anon', null, () => query('select * from public.games')),
      '42501',
      'anon cannot read games',
    );
    await expectSqlError(
      () => asRole('anon', null, () => query('select public.create_game(2::smallint, $1::text, $2::text, null)', VERSIONS)),
      '42501',
      'anon cannot call create_game',
    );

    // Server role can read hidden rows (used by the Phase 2 move server).
    const hidden = await asRole('service_role', null, async () => {
      const bag = await query('select tiles, seed from public.bags where game_id = $1', [gameId]);
      const attempts = await query('select count(*)::int as n from public.join_attempts');
      return { bag: bag.rows[0], attempts: attempts.rows[0].n };
    });
    check(hidden.bag !== undefined, 'service_role reads the bag');
    check(hidden.attempts >= 2, 'service_role reads join attempts');

    // Function execute rights.
    const privilege = async (role, signature) => {
      const res = await query('select has_function_privilege($1, $2, $3) as allowed', [role, signature, 'execute']);
      return res.rows[0].allowed;
    };
    for (const signature of [
      'public.create_game(smallint,text,text,text,boolean,boolean)',
      'public.use_online_boost(uuid,uuid,text,text)',
      'public.join_game(text,text)',
      'public.start_game(uuid)',
      'public.set_display_name(text)',
      'public.is_game_player(uuid)',
    ]) {
      checkEqual(await privilege('authenticated', signature), true, `authenticated can run ${signature}`);
      checkEqual(await privilege('anon', signature), false, `anon cannot run ${signature}`);
    }
    for (const signature of [
      'public.generate_invite_code()',
      'public.request_network_key()',
      'public.game_state_json(uuid)',
      'public.start_game_locked(uuid)',
      'public.resolve_display_name(uuid,text)',
      'public.normalise_display_name(text)',
      'public.handle_new_auth_user()',
      'public.handle_auth_user_updated()',
    ]) {
      checkEqual(await privilege('authenticated', signature), false, `authenticated cannot run ${signature}`);
      checkEqual(await privilege('anon', signature), false, `anon cannot run ${signature}`);
    }
    await expectSqlError(
      () => asRole('authenticated', users.host, () => query('select public.start_game_locked($1)', [gameId])),
      '42501',
      'internal start helper is not callable from the app',
    );
    await expectSqlError(
      () => asRole('authenticated', users.host, () => query('select public.generate_invite_code()')),
      '42501',
      'code generator is not callable from the app',
    );
  });

  await test('moves log never stores exchanged tiles', async () => {
    const gameId = codes.game3;
    const moveId = '11111111-1111-4111-8111-111111111111';

    await expectSqlError(
      () =>
        query(
          "insert into public.moves (game_id, move_id, turn_number, user_id, type, placements, exchange_count) values ($1, gen_random_uuid(), 1, $2, 'exchange', '[\"a\"]'::jsonb, 2)",
          [gameId, users.host],
        ),
      '23514',
      'exchange move with tile letters rejected',
    );
    await expectSqlError(
      () =>
        query(
          "insert into public.moves (game_id, move_id, turn_number, user_id, type, score) values ($1, gen_random_uuid(), 1, $2, 'pass', 5)",
          [gameId, users.host],
        ),
      '23514',
      'pass move with score rejected',
    );
    await expectSqlError(
      () =>
        query(
          "insert into public.moves (game_id, move_id, turn_number, user_id, type, placements) values ($1, gen_random_uuid(), 1, $2, 'play', '[]'::jsonb)",
          [gameId, users.host],
        ),
      '23514',
      'play move without words rejected',
    );

    await query(
      "insert into public.moves (game_id, move_id, turn_number, user_id, type, exchange_count) values ($1, $2, 1, $3, 'exchange', 2)",
      [gameId, moveId, users.host],
    );
    const rows = await selectAs('host', 'select move_id, type, placements, words, exchange_count from public.moves where game_id = $1', [gameId]);
    checkEqual(rows.length, 1, 'player reads the move log');
    checkEqual(rows[0].placements, null, 'exchange stores no placements');
    checkEqual(rows[0].words, null, 'exchange stores no words');
    checkEqual(rows[0].exchange_count, 2, 'exchange stores only the tile count');

    const columns = await query(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'moves'",
    );
    const names = columns.rows.map((r) => r.column_name);
    for (const unwanted of ['tiles', 'exchanged_tiles', 'exchange_tiles', 'rack']) {
      check(!names.includes(unwanted), `moves has no ${unwanted} column`);
    }

    await expectSqlError(
      () =>
        query(
          "insert into public.moves (game_id, move_id, turn_number, user_id, type) values ($1, $2, 2, $3, 'pass')",
          [gameId, moveId, users.host],
        ),
      '23505',
      'the same move_id cannot be stored twice',
    );
    await expectSqlError(
      () =>
        query(
          "insert into public.moves (game_id, move_id, turn_number, user_id, type) values ($1, gen_random_uuid(), 1, $2, 'pass')",
          [gameId, users.host],
        ),
      '23505',
      'one move per turn number',
    );
    checkEqual((await selectAs('outsider', 'select * from public.moves where game_id = $1', [gameId])).length, 0, 'outsider reads no moves');
  });

  await test('invite-code rate limits: per account, per network and time window', async () => {
    await createUser('guesser');
    await createUser('guesser2');
    await createUser('networker');
    await createUser('steady');

    // Ten wrong tries in the window block the account before any lookup.
    for (let i = 0; i < 10; i += 1) {
      const wrong = await rpc('guesser', 'join_game', [`AAAAA${i}`, null]);
      checkEqual(wrong, { ok: false, error: 'CODE_NOT_FOUND' }, `wrong try ${i + 1}`);
    }
    const realLobby = await newGame('host', 4, 'Host');
    codes.real = realLobby.game.invite_code;
    const blocked = await rpc('guesser', 'join_game', [codes.real, null]);
    checkEqual(blocked, { ok: false, error: 'RATE_LIMITED' }, '11th try is blocked even with a real code');
    const stored = await query('select count(*)::int as n from public.join_attempts where user_id = $1', [users.guesser]);
    checkEqual(stored.rows[0].n, 10, 'blocked call does not add another failed try');

    // Another account is not blocked.
    const other = await rpc('guesser2', 'join_game', [codes.real, null]);
    checkEqual(other.ok, true, 'a different account can still join');

    // Nine old tries still allow a join, and a good join is not stored as a failed try.
    for (let i = 0; i < 9; i += 1) {
      await query("insert into public.join_attempts (user_id, attempted_at, code_tried) values ($1, now() - interval '1 minute', 'WRONG1')", [users.steady]);
    }
    const lobbyTwo = await newGame('host', 4, 'Host');
    const allowed = await rpc('steady', 'join_game', [lobbyTwo.game.invite_code, null]);
    checkEqual(allowed.ok, true, 'nine failed tries do not block a join');
    checkEqual(
      (await query('select count(*)::int as n from public.join_attempts where user_id = $1', [users.steady])).rows[0].n,
      9,
      'a successful join is not logged as a failed try',
    );

    // Tries older than 15 minutes do not count.
    const oldUser = await createUser('old');
    for (let i = 0; i < 10; i += 1) {
      await query("insert into public.join_attempts (user_id, attempted_at, code_tried) values ($1, now() - interval '16 minutes', 'WRONG2')", [users.old]);
    }
    const afterWindow = await rpc('old', 'join_game', [lobbyTwo.game.invite_code, null]);
    checkEqual(afterWindow.ok, true, 'tries older than 15 minutes no longer block');

    // Network limit: 29 failed tries on one address still allow a try; the 30th blocks the 31st.
    const networkIp = '203.0.113.50';
    for (let i = 0; i < 29; i += 1) {
      await query("insert into public.join_attempts (user_id, attempted_at, code_tried, network_key) values ($1, now(), 'NETWRONG', $2)", [users.rudo, networkIp]);
    }
    const netAllowed = await rpc('networker', 'join_game', ['ZZZZZZ', null], { 'x-forwarded-for': networkIp });
    checkEqual(netAllowed, { ok: false, error: 'CODE_NOT_FOUND' }, '29 network failures still allow a try that is logged');
    const netBlocked = await rpc('networker', 'join_game', [codes.real, null], { 'x-forwarded-for': `${networkIp}, 10.0.0.1` });
    checkEqual(netBlocked, { ok: false, error: 'RATE_LIMITED' }, '30 network failures block the next call');
    const otherIp = await rpc('networker', 'join_game', ['YYYYYY', null], { 'x-forwarded-for': '203.0.113.51' });
    checkEqual(otherIp, { ok: false, error: 'CODE_NOT_FOUND' }, 'a different network address is not blocked');
    const badHeader = await rpc('networker', 'join_game', ['YYYYYY', null], { 'x-forwarded-for': '' });
    checkEqual(badHeader, { ok: false, error: 'CODE_NOT_FOUND' }, 'an empty network header is treated as no address');
  });

  await test('list_my_games: active and lobby games, turn order and no hidden data', async () => {
    await createUser('listHost');
    await createUser('listGuest');
    await createUser('listOutsider');

    // A two-seat lobby starts at once when the guest joins. Seat 1 (host) plays first.
    const started = await newGame('listHost', 2, 'Tendai');
    checkEqual(started.ok, true, 'host creates a two-seat game');
    const joined = await rpc('listGuest', 'join_game', [started.game.invite_code, 'Rudo']);
    checkEqual(joined.ok, true, 'guest joins and the game starts');
    const startedId = started.game.id;

    const hostList = await rpc('listHost', 'list_my_games', []);
    checkEqual(hostList.ok, true, 'host lists games');
    const hostGame = hostList.games.find((g) => g.id === startedId);
    check(hostGame, 'host sees the started game');
    checkEqual(hostGame.status, 'active', 'started game is listed as active');
    checkEqual(hostGame.my_seat, 1, 'host seat');
    checkEqual(hostGame.my_turn, true, 'host moves first');
    checkEqual(hostGame.players.length, 2, 'both players listed');
    checkEqual(hostGame.players[0].display_name, 'Tendai', 'first player name');
    checkEqual(hostGame.players[1].display_name, 'Rudo', 'second player name');
    checkEqual(hostGame.players[0].score, 0, 'scores listed');
    checkEqual(hostGame.invite_code, null, 'active game hides the invite code');
    const hostJson = JSON.stringify(hostList);
    for (const hidden of ['my_rack', 'bag', 'seed', 'rng_state', 'lexicon_version', 'tileset_version']) {
      check(!hostJson.includes(hidden), `list_my_games never returns ${hidden}`);
    }
    check(!hostJson.includes(users.listGuest), 'list_my_games hides other user ids');

    const guestList = await rpc('listGuest', 'list_my_games', []);
    const guestGame = guestList.games.find((g) => g.id === startedId);
    checkEqual(guestGame.my_seat, 2, 'guest seat');
    checkEqual(guestGame.my_turn, false, 'guest waits on turn 1');

    const outsiderList = await rpc('listOutsider', 'list_my_games', []);
    checkEqual(outsiderList, { ok: true, games: [] }, 'outsider sees no games');

    // A four-seat lobby stays in the list with its code while it waits for more players.
    const lobby = await newGame('listHost', 4, 'Tendai');
    await rpc('listGuest', 'join_game', [lobby.game.invite_code, 'Rudo']);
    const lobbyList = await rpc('listGuest', 'list_my_games', []);
    const lobbyRow = lobbyList.games.find((g) => g.id === lobby.game.id);
    check(lobbyRow, 'lobby is listed');
    checkEqual(lobbyRow.status, 'lobby', 'lobby status');
    checkEqual(lobbyRow.invite_code, lobby.game.invite_code, 'lobby shows its invite code');
    checkEqual(lobbyRow.my_turn, false, 'a lobby is never your turn');

    // Cancelled and finished games leave the list.
    await rpc('listHost', 'cancel_game', [lobby.game.id]);
    await query("update public.games set status = 'finished', finished_at = now() where id = $1", [startedId]);
    const after = await rpc('listHost', 'list_my_games', []);
    checkEqual(after.games.length, 0, 'cancelled and finished games are not listed');

    const anonAllowed = (
      await query("select has_function_privilege('anon', 'public.list_my_games()', 'execute') as allowed")
    ).rows[0].allowed;
    checkEqual(anonAllowed, false, 'anon cannot call list_my_games');
  });

  await test('push tokens: register, own-row reads, remove and permissions', async () => {
    await createUser('pushHost');
    await createUser('pushGuest');
    const token = 'ExponentPushToken[test-token-123456]';
    const token2 = 'ExpoPushToken[test-token-654321]';

    const reg = await rpc('pushHost', 'register_push_token', [token, 'ios']);
    checkEqual(reg, { ok: true }, 'host registers a token');
    const regAgain = await rpc('pushHost', 'register_push_token', [token, 'android']);
    checkEqual(regAgain, { ok: true }, 'same token can be registered again');
    const rows = await query('select user_id, platform from public.push_tokens where token = $1', [token]);
    checkEqual(rows.rows.length, 1, 'one row per token');
    checkEqual(rows.rows[0].platform, 'android', 'platform is updated');

    checkEqual(await rpc('pushHost', 'register_push_token', ['bad', 'ios']), { ok: false, error: 'BAD_TOKEN' }, 'bad token rejected');
    checkEqual(
      await rpc('pushHost', 'register_push_token', [token2, 'web']),
      { ok: false, error: 'BAD_PLATFORM' },
      'web platform rejected',
    );

    // Own rows only, and no direct writes from the app.
    checkEqual((await selectAs('pushHost', 'select token, user_id from public.push_tokens')).length, 1, 'host reads own token');
    checkEqual((await selectAs('pushGuest', 'select token from public.push_tokens')).length, 0, 'guest cannot read the host token');
    await expectSqlError(
      () =>
        asRole('authenticated', users.pushGuest, async () =>
          query("insert into public.push_tokens (token, user_id, platform) values ($1, $2, 'ios')", [token2, users.pushGuest]),
        ),
      '42501',
      'app cannot insert push tokens directly',
    );

    // Another account can claim a device token (for example after a sign-out on the same phone).
    checkEqual(await rpc('pushGuest', 'register_push_token', [token, 'ios']), { ok: true }, 'guest registers the same device');
    const claimed = await query('select user_id from public.push_tokens where token = $1', [token]);
    checkEqual(claimed.rows[0].user_id, users.pushGuest, 'newer registration owns the device token');

    // Remove only own tokens.
    checkEqual(await rpc('pushHost', 'remove_push_token', [token]), { ok: true }, 'remove returns ok for a token it does not own');
    checkEqual(
      (await query('select count(*)::int as n from public.push_tokens where token = $1', [token])).rows[0].n,
      1,
      'guest token stays when the host removes it',
    );
    checkEqual(await rpc('pushGuest', 'remove_push_token', [token]), { ok: true }, 'guest removes own token');
    checkEqual(
      (await query('select count(*)::int as n from public.push_tokens where token = $1', [token])).rows[0].n,
      0,
      'token removed',
    );
    checkEqual(await rpc('pushGuest', 'remove_push_token', ['bad']), { ok: false, error: 'BAD_TOKEN' }, 'bad token on remove rejected');

    // The service role reads all tokens to send turn notices.
    await rpc('pushHost', 'register_push_token', [token2, 'ios']);
    const serviceCount = await asRole('service_role', null, async () => {
      const res = await query('select count(*)::int as n from public.push_tokens where token = $1', [token2]);
      return res.rows[0].n;
    });
    checkEqual(serviceCount, 1, 'service role can read tokens');

    const anonAllowed = (
      await query("select has_function_privilege('anon', 'public.register_push_token(text, text)', 'execute') as allowed")
    ).rows[0].allowed;
    checkEqual(anonAllowed, false, 'anon cannot call register_push_token');
    const authAllowed = (
      await query("select has_function_privilege('authenticated', 'public.register_push_token(text, text)', 'execute') as allowed")
    ).rows[0].allowed;
    checkEqual(authAllowed, true, 'authenticated players can call register_push_token');
  });

  await test('online boosts: host setting, uses, caps, swap and spy reveal', async () => {
    await createUser('boostHost');
    await createUser('boostGuest');
    const call = (key, sql, params) =>
      asRole('authenticated', users[key], async () => (await query(sql, params)).rows[0].result);

    const onGame = await newGame('boostHost', 2, 'Boost Host');
    checkEqual(onGame.ok, true, 'default game created');
    checkEqual(onGame.game.show_boosts, true, 'boosts on by default');
    check(Array.isArray(onGame.game.boost_uses) && onGame.game.boost_uses.length === 0, 'boost uses start empty');

    const offGame = await call(
      'boostHost',
      'select public.create_game($1::smallint,$2::text,$3::text,$4::text,$5::boolean,$6::boolean) as result',
      [2, VERSIONS[0], VERSIONS[1], 'Off Host', true, false],
    );
    checkEqual(offGame.ok, true, 'game with boosts off created');
    checkEqual(offGame.game.show_boosts, false, 'boosts off saved');
    const preview = await rpc('boostGuest', 'preview_game', [offGame.game.invite_code]);
    checkEqual(preview.ok, true, 'guest previews off game');
    checkEqual(preview.game.show_boosts, false, 'preview shows boosts off');
    const joinedOff = await rpc('boostGuest', 'join_game', [offGame.game.invite_code, null]);
    checkEqual(joinedOff.ok, true, 'guest joins off game');
    const offBoost = await rpc('boostGuest', 'use_online_boost', [
      offGame.game.id,
      '10000000-0000-4000-8000-000000000001',
      'HINT',
      null,
    ]);
    checkEqual(offBoost, { ok: false, error: 'BOOSTS_OFF' }, 'boost refused when off');

    const joined = await rpc('boostGuest', 'join_game', [onGame.game.invite_code, null]);
    checkEqual(joined.ok, true, 'guest joins on game');
    const gameId = onGame.game.id;
    const hostRack = (await query('select tiles from public.racks where game_id = $1 and user_id = $2', [gameId, users.boostHost])).rows[0].tiles;
    const guestRack = (await query('select tiles from public.racks where game_id = $1 and user_id = $2', [gameId, users.boostGuest])).rows[0].tiles;
    const bagBefore = (await query('select jsonb_array_length(tiles)::int as n from public.bags where game_id = $1', [gameId])).rows[0].n;
    check(hostRack.length === 7 && guestRack.length === 7, 'both players have a full rack');

    const wrongTurn = await rpc('boostGuest', 'use_online_boost', [gameId, '10000000-0000-4000-8000-000000000002', 'HINT', null]);
    checkEqual(wrongTurn, { ok: false, error: 'NOT_YOUR_TURN' }, 'guest cannot boost on host turn');

    const hint = await rpc('boostHost', 'use_online_boost', [gameId, '10000000-0000-4000-8000-000000000003', 'HINT', null]);
    checkEqual(hint.ok, true, 'host uses Hint');
    checkEqual(hint.game.turn_number, 1, 'Hint keeps the turn');
    checkEqual(hint.game.boost_uses.length, 1, 'Hint is recorded');
    checkEqual(hint.game.boost_uses[0].boost, 'HINT', 'record names Hint');
    checkEqual(hint.game.boost_uses[0].user_id, users.boostHost, 'record names host');
    const duplicate = await rpc('boostHost', 'use_online_boost', [gameId, '10000000-0000-4000-8000-000000000003', 'HINT', null]);
    checkEqual(duplicate.ok, true, 'retry with same request id is safe');
    checkEqual(duplicate.duplicate, true, 'retry is marked duplicate');
    checkEqual(duplicate.game.boost_uses.length, 1, 'retry adds no second use');

    const where1 = await rpc('boostHost', 'use_online_boost', [gameId, '10000000-0000-4000-8000-000000000004', 'SHOW_WHERE', null]);
    const where2 = await rpc('boostHost', 'use_online_boost', [gameId, '10000000-0000-4000-8000-000000000005', 'SHOW_WHERE', null]);
    checkEqual([where1.ok, where2.ok], [true, true], 'Show Where uses the shared pool');
    const hintCap = await rpc('boostHost', 'use_online_boost', [gameId, '10000000-0000-4000-8000-000000000006', 'HINT', null]);
    checkEqual(hintCap, { ok: false, error: 'BOOST_CAP_REACHED' }, 'fourth hint-style use is refused');

    const swapTileId = hostRack[0].id;
    const swap = await rpc('boostHost', 'use_online_boost', [gameId, '10000000-0000-4000-8000-000000000007', 'SWAP_TILE', swapTileId]);
    checkEqual(swap.ok, true, 'host swaps a tile');
    checkEqual(swap.my_rack.length, hostRack.length, 'rack size stays');
    check(!swap.my_rack.some((tile) => tile.id === swapTileId), 'swapped tile leaves the rack');
    checkEqual(swap.game.bag_count, bagBefore, 'bag count stays');
    const bagTiles = (await query('select tiles from public.bags where game_id = $1', [gameId])).rows[0].tiles;
    check(bagTiles[0] && bagTiles[0].id === swapTileId, 'old tile goes to the front of the bag');
    const swapAgain = await rpc('boostHost', 'use_online_boost', [gameId, '10000000-0000-4000-8000-000000000008', 'SWAP_TILE', swapTileId]);
    checkEqual(swapAgain, { ok: false, error: 'TILE_NOT_IN_RACK' }, 'cannot swap the same tile twice');

    const spy = await rpc('boostHost', 'use_online_boost', [gameId, '10000000-0000-4000-8000-000000000009', 'WORD_SPY', null]);
    checkEqual(spy.ok, true, 'host uses Word Spy');
    check(spy.spy_reveal && Array.isArray(spy.spy_reveal.tiles), 'caller gets a reveal');
    checkEqual(spy.spy_reveal.tiles.length, 3, 'reveal shows 3 tiles');
    check(
      spy.spy_reveal.tiles.every((tile) => guestRack.some((own) => own.id === tile.id)),
      'reveal tiles come from the opponent rack',
    );
    check(!('spy_reveal' in spy.game), 'reveal is not inside the public game json');
    const spyAgain = await rpc('boostHost', 'use_online_boost', [gameId, '10000000-0000-4000-8000-000000000010', 'WORD_SPY', null]);
    checkEqual(spyAgain, { ok: false, error: 'BOOST_CAP_REACHED' }, 'second Word Spy is refused');

    const hostLoaded = await rpc('boostHost', 'get_online_game', [gameId]);
    check(hostLoaded.spy_reveal && hostLoaded.spy_reveal.tiles.length === 3, 'owner loads own reveal for this turn');
    const guestLoaded = await rpc('boostGuest', 'get_online_game', [gameId]);
    checkEqual(guestLoaded.spy_reveal, null, 'opponent gets no reveal');
    const spyTable = await query("select has_table_privilege('authenticated', 'public.game_spy_reveals', 'select') as allowed");
    checkEqual(spyTable.rows[0].allowed, false, 'app users cannot read the spy table');
  });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

let serverHandle;
try {
  console.log('Starting embedded Postgres 17 (local test only)...');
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
  const total = passed + failures.length;
  console.log('');
  if (failedTests.length > 0 || failures.length > 0) {
    console.error(`FAILURES (${failures.length}):`);
    for (const failure of failures) console.error(`  - ${failure}`);
  }
  console.log(`${passed} checks passed, ${failures.length} failed`);
  process.exitCode = failures.length > 0 ? 1 : 0;
}
