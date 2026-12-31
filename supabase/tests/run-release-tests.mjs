// Local tests for online play Phase 6: account deletion, forfeit / expiry / cleanup jobs and the move limit.
// Starts a throwaway embedded Postgres 17, runs local-shim.sql and every migration, then checks the jobs.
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
const VERSIONS = ['0.1.0-draft', '0.2.0-draft'];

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

const RPC_SIGNATURES = {
  create_game: ['$1::smallint', '$2::text', '$3::text', '$4::text'],
  join_game: ['$1::text', '$2::text'],
  start_game: ['$1::uuid'],
  delete_my_account: [],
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

async function serviceSql(sql, params = []) {
  return asRole('service_role', null, async () => {
    const res = await query(sql, params);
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
  if (code) {
    checkEqual(error.code, code, `${label}: SQLSTATE`);
  }
  return error;
}

async function newLobby(hostKey, seats = 2, joined = []) {
  const created = await rpc(hostKey, 'create_game', [seats, VERSIONS[0], VERSIONS[1], 'Host']);
  check(created.ok, 'lobby created');
  for (const key of joined) {
    const joinedRes = await rpc(key, 'join_game', [created.game.invite_code, key]);
    if (!joinedRes.ok) throw new Error(`join failed: ${joinedRes.error}`);
  }
  return created.game;
}

async function privilege(role, signature) {
  const res = await query('select has_function_privilege($1, $2, $3) as allowed', [role, signature, 'execute']);
  return res.rows[0].allowed;
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

async function startDatabase() {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'shona-pg6-'));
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
  await test('migrations load with Phase 6 and function rights are limited', async () => {
    const files = await loadSql();
    check(files.includes('20261231120000_online_play_release.sql'), 'Phase 6 migration is applied');

    checkEqual(await privilege('authenticated', 'public.delete_my_account()'), true, 'players can delete their account');
    checkEqual(await privilege('anon', 'public.delete_my_account()'), false, 'anon cannot delete an account');
    for (const signature of [
      'public.expire_lobbies()',
      'public.process_forfeits(timestamptz)',
      'public.cleanup_online(timestamptz)',
      'public.claim_move_slot(uuid)',
    ]) {
      checkEqual(await privilege('service_role', signature), true, `service_role can run ${signature}`);
      checkEqual(await privilege('authenticated', signature), false, `app cannot run ${signature}`);
      checkEqual(await privilege('anon', signature), false, `anon cannot run ${signature}`);
    }
    for (const signature of [
      'public.forfeit_player_locked(uuid,uuid,timestamptz)',
      'public.delete_account_locked(uuid,timestamptz)',
      'public.queue_game_ended_notices()',
    ]) {
      checkEqual(await privilege('authenticated', signature), false, `app cannot call ${signature}`);
      checkEqual(await privilege('service_role', signature), false, `only internal calls use ${signature}`);
    }
    checkEqual(await privilege('service_role', 'public.deliver_push_notices(integer)'), true, 'service_role sends push notices');
    checkEqual(await privilege('authenticated', 'public.deliver_push_notices(integer)'), false, 'app cannot send push notices');
    checkEqual(await privilege('anon', 'public.deliver_push_notices(integer)'), false, 'anon cannot send push notices');
    await expectSqlError(
      () => asRole('authenticated', null, () => query('select * from public.move_attempts')),
      '42501',
      'app cannot read move attempts',
    );
    await expectSqlError(
      () => asRole('authenticated', null, () => query('select * from public.push_notices')),
      '42501',
      'app cannot read push notices',
    );
  });

  await test('expire_lobbies marks old lobbies expired and leaves others alone', async () => {
    await createUser('expHost');
    await createUser('expGuest');
    const stale = await newLobby('expHost', 3);
    await query("update public.games set invite_expires_at = now() - interval '1 minute' where id = $1", [stale.id]);
    const fresh = await newLobby('expHost', 3);
    const active = await newLobby('expHost', 2, ['expGuest']);

    const first = await serviceSql('select public.expire_lobbies() as result');
    checkEqual(first.ok, true, 'job runs');
    checkEqual(first.expired, 1, 'one lobby expired');
    const staleRow = await query('select status, finished_reason, finished_at from public.games where id = $1', [stale.id]);
    checkEqual(staleRow.rows[0].status, 'expired', 'old lobby is expired');
    checkEqual(staleRow.rows[0].finished_reason, 'expired', 'expiry reason saved');
    check(staleRow.rows[0].finished_at !== null, 'expiry time saved');
    checkEqual((await query('select status from public.games where id = $1', [fresh.id])).rows[0].status, 'lobby', 'fresh lobby stays open');
    checkEqual((await query('select status from public.games where id = $1', [active.id])).rows[0].status, 'active', 'active game is untouched');
    checkEqual((await serviceSql('select public.expire_lobbies() as result')).expired, 0, 'second run expires nothing');
  });

  await test('forfeit rule: 2-player game ends at once and the other player wins', async () => {
    await createUser('f2Host');
    await createUser('f2Guest');
    const game = await newLobby('f2Host', 2, ['f2Guest']);
    await query("update public.games set last_move_at = now() - interval '8 days' where id = $1", [game.id]);
    const result = await serviceSql('select public.process_forfeits() as result');
    checkEqual(result.ok, true, 'job runs');
    check(result.games.includes(game.id), 'idle game processed');

    const row = await query('select status, finished_reason, finished_at, current_seat, endgame from public.games where id = $1', [game.id]);
    checkEqual(row.rows[0].status, 'finished', 'game finished');
    checkEqual(row.rows[0].finished_reason, 'forfeit', 'forfeit reason saved');
    check(row.rows[0].finished_at !== null, 'finished time saved');
    checkEqual(row.rows[0].endgame.reason, 'FORFEIT', 'endgame reason');
    checkEqual(row.rows[0].endgame.winnerIds, [users.f2Guest], 'the other player wins');
    checkEqual(row.rows[0].endgame.penaltiesApplied, false, 'no rack penalties on forfeit');
    checkEqual(row.rows[0].endgame.breakdown.length, 2, 'both players in the breakdown');
    checkEqual(row.rows[0].endgame.breakdown.find((p) => p.playerId === users.f2Host).finalScore, 0, 'forfeited score stays');

    const players = await query('select seat, forfeited_at from public.game_players where game_id = $1 order by seat', [game.id]);
    check(players.rows[0].forfeited_at !== null, 'idle seat marked forfeited');
    checkEqual(players.rows[1].forfeited_at, null, 'winner not forfeited');
    const rack = await query('select count(*)::int as n from public.racks where game_id = $1 and user_id = $2', [game.id, users.f2Host]);
    checkEqual(rack.rows[0].n, 0, 'forfeited rack removed');
    const bag = await query('select jsonb_array_length(tiles)::int as n from public.bags where game_id = $1', [game.id]);
    checkEqual(bag.rows[0].n, 93, 'forfeited rack (7 tiles) returned to the 86-tile bag');

    const guestList = await asRole('authenticated', users.f2Guest, async () => {
      const res = await query('select public.list_my_games() as result');
      return res.rows[0].result;
    });
    check(!guestList.games.some((g) => g.id === game.id), 'finished game leaves the active list');

    // A game idle for less than 7 days is left alone.
    const fresh = await newLobby('f2Host', 2, ['f2Guest']);
    await query("update public.games set last_move_at = now() - interval '6 days' where id = $1", [fresh.id]);
    const second = await serviceSql('select public.process_forfeits() as result');
    check(!second.games.includes(fresh.id), 'game idle for 6 days is not forfeited');
    checkEqual((await query('select status from public.games where id = $1', [fresh.id])).rows[0].status, 'active', 'recent game stays active');
  });

  await test('forfeit rule: 3-player game skips the forfeited seat, then ends with one active player', async () => {
    await createUser('f3Host');
    await createUser('f3Guest');
    await createUser('f3Third');
    const game = await newLobby('f3Host', 3, ['f3Guest', 'f3Third']);
    await query("update public.games set last_move_at = now() - interval '8 days' where id = $1", [game.id]);

    const first = await serviceSql('select public.process_forfeits() as result');
    check(first.games.includes(game.id), 'idle game processed');
    const row = await query('select status, turn_number, current_seat from public.games where id = $1', [game.id]);
    checkEqual(row.rows[0].status, 'active', 'game continues with two active players');
    checkEqual(row.rows[0].current_seat, 2, 'turn moves to seat 2');
    checkEqual(row.rows[0].turn_number, 2, 'turn number advances once');
    const bag = await query('select jsonb_array_length(tiles)::int as n from public.bags where game_id = $1', [game.id]);
    checkEqual(bag.rows[0].n, 86, 'seat 1 rack (7 tiles) returned to the 79-tile bag');
    const hostRow = await query('select forfeited_at from public.game_players where game_id = $1 and user_id = $2', [game.id, users.f3Host]);
    check(hostRow.rows[0].forfeited_at !== null, 'seat 1 marked forfeited');

    // Seat 2 is now idle for 7 days too: one active player remains and wins.
    await query("update public.games set last_move_at = now() - interval '8 days' where id = $1", [game.id]);
    const second = await serviceSql('select public.process_forfeits() as result');
    check(second.games.includes(game.id), 'game processed again');
    const ended = await query('select status, finished_reason, endgame from public.games where id = $1', [game.id]);
    checkEqual(ended.rows[0].status, 'finished', 'game finished with one active player left');
    checkEqual(ended.rows[0].finished_reason, 'forfeit', 'forfeit reason');
    checkEqual(ended.rows[0].endgame.winnerIds, [users.f3Third], 'the remaining active player wins');
    checkEqual(ended.rows[0].endgame.breakdown.length, 3, 'all three seats in the breakdown');
  });

  await test('account deletion removes the login, forfeits active games and keeps seats', async () => {
    await createUser('accountHost');
    await createUser('accountGuest');
    const game = await newLobby('accountHost', 2, ['accountGuest']);
    await query("insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[delete-test-2]', $1, 'ios')", [users.accountHost]);

    checkEqual((await rpc(null, 'delete_my_account', [])).error, 'NOT_SIGNED_IN', 'needs sign in');
    const deleted = await rpc('accountHost', 'delete_my_account', []);
    checkEqual(deleted, { ok: true }, 'account deleted');

    const auth = await query('select count(*)::int as n from auth.users where id = $1', [users.accountHost]);
    checkEqual(auth.rows[0].n, 0, 'login removed');
    checkEqual((await query('select count(*)::int as n from public.profiles where user_id = $1', [users.accountHost])).rows[0].n, 0, 'profile removed');
    checkEqual((await query('select count(*)::int as n from public.push_tokens where user_id = $1', [users.accountHost])).rows[0].n, 0, 'push tokens removed');
    checkEqual((await query('select count(*)::int as n from public.racks where user_id = $1', [users.accountHost])).rows[0].n, 0, 'racks removed');

    const seat = await query('select user_id, display_name, forfeited_at from public.game_players where game_id = $1 and seat = 1', [game.id]);
    checkEqual(seat.rows.length, 1, 'seat stays in the game');
    checkEqual(seat.rows[0].user_id, null, 'seat has no user id');
    checkEqual(seat.rows[0].display_name, 'Deleted player', 'name shows as Deleted player');
    check(seat.rows[0].forfeited_at !== null, 'seat marked forfeited');

    const row = await query('select status, finished_reason, endgame from public.games where id = $1', [game.id]);
    checkEqual(row.rows[0].status, 'finished', 'two-player game ended');
    checkEqual(row.rows[0].finished_reason, 'forfeit', 'forfeit reason');
    checkEqual(row.rows[0].endgame.winnerIds, [users.accountGuest], 'other player wins');
    checkEqual(row.rows[0].endgame.breakdown.find((p) => p.name === 'Deleted player').finalScore, 0, 'deleted player stays in the breakdown');

    // The other player can still open the game and sees the deleted player's seat.
    const loaded = await asRole('authenticated', users.accountGuest, async () => {
      const res = await query('select public.get_online_game($1::uuid) as result', [game.id]);
      return res.rows[0].result;
    });
    checkEqual(loaded.ok, true, 'other player still loads the game');
    checkEqual(loaded.players.find((p) => p.seat === 1).display_name, 'Deleted player', 'deleted name shown');
    checkEqual(loaded.players.find((p) => p.seat === 1).user_id, null, 'no user id in game state');
  });

  await test('account deletion: lobby host cancels the lobby, guest frees the seat', async () => {
    await createUser('lobHostA');
    await createUser('lobGuestA');
    await createUser('lobHostB');
    await createUser('lobGuestB');

    const hosted = await newLobby('lobHostA', 3, ['lobGuestA']);
    await rpc('lobHostA', 'delete_my_account', []);
    const hostedRow = await query('select status, finished_reason from public.games where id = $1', [hosted.id]);
    checkEqual(hostedRow.rows[0].status, 'cancelled', 'lobby cancelled when the host deletes the account');
    checkEqual(hostedRow.rows[0].finished_reason, 'cancelled', 'cancel reason saved');
    checkEqual((await query('select count(*)::int as n from public.game_players where game_id = $1', [hosted.id])).rows[0].n, 0, 'cancelled lobby seats cleared');

    const joined = await newLobby('lobHostB', 3, ['lobGuestB']);
    await rpc('lobGuestB', 'delete_my_account', []);
    const joinedRow = await query('select status from public.games where id = $1', [joined.id]);
    checkEqual(joinedRow.rows[0].status, 'lobby', 'lobby stays open for the host');
    const seats = await query('select count(*)::int as n from public.game_players where game_id = $1', [joined.id]);
    checkEqual(seats.rows[0].n, 1, 'guest seat freed');
  });

  await test('account deletion: 3-player non-current seat forfeits, game goes on, highest score wins with no active players', async () => {
    await createUser('d3Host');
    await createUser('d3Second');
    await createUser('d3Third');
    const game = await newLobby('d3Host', 3, ['d3Second', 'd3Third']);
    await query('update public.game_players set score = 30 where game_id = $1 and seat = 2', [game.id]);
    await query('update public.game_players set score = 10 where game_id = $1 and seat = 3', [game.id]);
    await query('update public.game_players set score = 50 where game_id = $1 and seat = 1', [game.id]);

    await rpc('d3Second', 'delete_my_account', []);
    const mid = await query('select status, current_seat, turn_number from public.games where id = $1', [game.id]);
    checkEqual(mid.rows[0].status, 'active', 'game continues after a non-current seat leaves');
    checkEqual(mid.rows[0].current_seat, 1, 'turn stays with seat 1');
    checkEqual(mid.rows[0].turn_number, 1, 'turn number unchanged when the idle seat leaves');
    const bag = await query('select jsonb_array_length(tiles)::int as n from public.bags where game_id = $1', [game.id]);
    checkEqual(bag.rows[0].n, 86, 'leaver rack goes back to the bag');

    // Simulate no active players left: seats 1 and 2 already forfeited, then the last active seat leaves.
    await query('update public.game_players set forfeited_at = now() where game_id = $1 and seat = 1', [game.id]);
    await rpc('d3Third', 'delete_my_account', []);
    const ended = await query('select status, finished_reason, endgame from public.games where id = $1', [game.id]);
    checkEqual(ended.rows[0].status, 'finished', 'game ends with no active players');
    checkEqual(ended.rows[0].finished_reason, 'forfeit', 'forfeit reason');
    checkEqual(ended.rows[0].endgame.winnerIds, [users.d3Host], 'highest score wins when no active player is left');
    checkEqual(ended.rows[0].endgame.breakdown.length, 3, 'all seats kept in the breakdown');
    const names = await query('select display_name from public.game_players where game_id = $1 order by seat', [game.id]);
    checkEqual(names.rows.map((r) => r.display_name), ['Host', 'Deleted player', 'Deleted player'], 'deleted names are removed and the host seat stays');
  });

  await test('cleanup: old ended games and stale guest accounts go, recent and active data stays', async () => {
    // Old finished game with a move, racks and bag.
    await createUser('cleanHost');
    await createUser('cleanGuest');
    const oldGame = await newLobby('cleanHost', 2, ['cleanGuest']);
    await query(
      "insert into public.moves (game_id, move_id, turn_number, user_id, type) values ($1, gen_random_uuid(), 1, $2, 'pass')",
      [oldGame.id, users.cleanHost],
    );
    await query(
      "update public.games set status = 'finished', finished_reason = 'completed', finished_at = now() - interval '31 days' where id = $1",
      [oldGame.id],
    );

    // Recent finished game stays.
    const recentGame = await newLobby('cleanHost', 2, ['cleanGuest']);
    await query(
      "update public.games set status = 'finished', finished_reason = 'completed', finished_at = now() - interval '5 days' where id = $1",
      [recentGame.id],
    );

    // Active game that is old is left to the forfeit job, not cleanup.
    const activeGame = await newLobby('cleanHost', 2, ['cleanGuest']);
    await query("update public.games set last_move_at = now() - interval '40 days' where id = $1", [activeGame.id]);

    // Guest with no games: old one goes, recent one stays.
    await createUser('oldGuest');
    await query('update public.profiles set created_at = now() - interval \'31 days\', updated_at = now() - interval \'31 days\' where user_id = $1', [users.oldGuest]);
    await createUser('recentGuest');

    // Guest whose only game ended 31 days ago goes with the game.
    await createUser('endedGuest');
    await createUser('endedHost', { anonymous: false, email: 'ended@example.com' });
    const endedGame = await newLobby('endedHost', 2, ['endedGuest']);
    await query(
      "update public.games set status = 'finished', finished_reason = 'completed', finished_at = now() - interval '31 days' where id = $1",
      [endedGame.id],
    );

    // Email account with an old finished game keeps the login when the game is removed.
    await createUser('emailHost', { anonymous: false, email: 'clean@example.com' });
    await createUser('emailGuest', { anonymous: false, email: 'clean2@example.com' });
    const emailGame = await newLobby('emailHost', 2, ['emailGuest']);
    await query(
      "update public.games set status = 'finished', finished_reason = 'completed', finished_at = now() - interval '31 days' where id = $1",
      [emailGame.id],
    );

    const result = await serviceSql('select public.cleanup_online() as result');
    checkEqual(result.ok, true, 'job runs');
    check(result.games_deleted >= 3, `old ended games deleted (got ${result.games_deleted})`);
    checkEqual(result.accounts_deleted, 2, 'two stale guest accounts deleted');

    checkEqual((await query('select count(*)::int as n from public.games where id = $1', [oldGame.id])).rows[0].n, 0, 'old finished game removed');
    checkEqual((await query('select count(*)::int as n from public.moves where game_id = $1', [oldGame.id])).rows[0].n, 0, 'moves of old game removed');
    checkEqual((await query('select count(*)::int as n from public.racks where game_id = $1', [oldGame.id])).rows[0].n, 0, 'racks of old game removed');
    checkEqual((await query('select count(*)::int as n from public.bags where game_id = $1', [oldGame.id])).rows[0].n, 0, 'bag of old game removed');
    checkEqual((await query('select count(*)::int as n from public.game_players where game_id = $1', [oldGame.id])).rows[0].n, 0, 'seats of old game removed');
    checkEqual((await query('select count(*)::int as n from public.games where id = $1', [recentGame.id])).rows[0].n, 1, 'recent finished game stays');
    checkEqual((await query('select status from public.games where id = $1', [activeGame.id])).rows[0].status, 'active', 'active game is not removed or forfeited by cleanup');
    checkEqual((await query('select count(*)::int as n from auth.users where id = $1', [users.oldGuest])).rows[0].n, 0, 'old guest with no games deleted');
    checkEqual((await query('select count(*)::int as n from auth.users where id = $1', [users.recentGuest])).rows[0].n, 1, 'recent guest stays');
    checkEqual((await query('select count(*)::int as n from auth.users where id = $1', [users.endedGuest])).rows[0].n, 0, 'guest 30 days after last game ends is deleted');
    checkEqual((await query('select count(*)::int as n from public.games where id = $1', [endedGame.id])).rows[0].n, 0, 'old game of that guest is deleted');
    checkEqual((await query('select count(*)::int as n from auth.users where id = $1', [users.emailHost])).rows[0].n, 1, 'email account keeps its login');
    checkEqual((await query('select count(*)::int as n from public.games where id = $1', [emailGame.id])).rows[0].n, 0, 'old game of email accounts is still deleted');
    checkEqual((await query('select count(*)::int as n from auth.users where id = $1', [users.cleanHost])).rows[0].n, 1, 'player with active game stays');
    checkEqual((await serviceSql('select public.cleanup_online() as result')).accounts_deleted, 0, 'second run deletes no more accounts');
  });

  await test('move limit: 30 requests per minute per account', async () => {
    await createUser('mover');
    await createUser('mover2');
    const call = (userId) => serviceSql('select public.claim_move_slot($1::uuid) as result', [userId]);

    for (let i = 0; i < 30; i += 1) {
      const slot = await call(users.mover);
      checkEqual(slot.ok, true, `request ${i + 1} allowed`);
    }
    const blocked = await call(users.mover);
    checkEqual(blocked, { ok: false, error: 'MOVE_RATE_LIMITED' }, 'request 31 is blocked');
    checkEqual((await call(users.mover2)).ok, true, 'another account is not blocked');
    checkEqual(await call(null), { ok: false, error: 'INVALID_REQUEST' }, 'missing user is rejected');

    // Attempts older than one day are pruned and do not count.
    for (let i = 0; i < 35; i += 1) {
      await query("insert into public.move_attempts (user_id, attempted_at) values ($1, now() - interval '2 days')", [users.mover]);
    }
    await query("update public.move_attempts set attempted_at = now() - interval '2 minutes' where user_id = $1", [users.mover]);
    const afterWindow = await call(users.mover);
    checkEqual(afterWindow.ok, true, 'attempts outside the window do not block');
    const pruned = await query("select count(*)::int as n from public.move_attempts where user_id = $1 and attempted_at < now() - interval '1 day'", [users.mover]);
    checkEqual(pruned.rows[0].n, 0, 'old attempts are pruned for that account');
  });

  await test('ended-game push notices: forfeit, account deletion, 3-player skip and lobby expiry', async () => {
    const setToken = async (userId, token) => {
      await query("insert into public.push_tokens (token, user_id, platform) values ($1, $2, 'ios')", [token, userId]);
    };
    const noticesFor = async (gameId) => {
      const res = await query(
        'select user_id, kind, title, body, data, sent_at from public.push_notices where game_id = $1 order by id',
        [gameId],
      );
      return res.rows;
    };

    // 2-player forfeit: only the winner hears.
    await createUser('npHost');
    await createUser('npGuest');
    await setToken(users.npHost, 'ExponentPushToken[notice-host-1]');
    await setToken(users.npGuest, 'ExponentPushToken[notice-guest-1]');
    const twoPlayer = await newLobby('npHost', 2, ['npGuest']);
    await query("update public.games set last_move_at = now() - interval '8 days' where id = $1", [twoPlayer.id]);
    await serviceSql('select public.process_forfeits() as result');
    const twoNotices = await noticesFor(twoPlayer.id);
    checkEqual(twoNotices.length, 1, 'one forfeit notice for a 2-player game');
    checkEqual(twoNotices[0].user_id, users.npGuest, 'the winner gets the notice');
    checkEqual(twoNotices[0].kind, 'forfeit', 'forfeit kind');
    checkEqual(twoNotices[0].title, 'Game over', 'forfeit title');
    checkEqual(twoNotices[0].body, 'Your game ended by forfeit. Open it to see the result.', 'forfeit body');
    checkEqual(twoNotices[0].data.gameId, twoPlayer.id, 'notice opens the game');
    checkEqual(twoNotices[0].data.url, `shonawordwars://game?gameId=${twoPlayer.id}`, 'forfeit deep link');
    checkEqual(twoNotices[0].sent_at, null, 'notice starts unsent');

    // Account deletion by forfeit also tells the other player.
    await createUser('ndHost');
    await createUser('ndGuest');
    await setToken(users.ndHost, 'ExponentPushToken[notice-delete-host]');
    await setToken(users.ndGuest, 'ExponentPushToken[notice-delete-guest]');
    const deleted = await newLobby('ndHost', 2, ['ndGuest']);
    await rpc('ndHost', 'delete_my_account', []);
    const deleteNotices = await noticesFor(deleted.id);
    checkEqual(deleteNotices.length, 1, 'deleted player does not get a notice');
    checkEqual(deleteNotices[0].user_id, users.ndGuest, 'other player gets the forfeit notice');
    checkEqual(deleteNotices[0].kind, 'forfeit', 'deletion notice kind');

    // 3-player game: no notice while the game goes on; the remaining player hears when it ends.
    await createUser('ntHost');
    await createUser('ntGuest');
    await createUser('ntThird');
    await setToken(users.ntHost, 'ExponentPushToken[notice-three-host]');
    await setToken(users.ntGuest, 'ExponentPushToken[notice-three-guest]');
    await setToken(users.ntThird, 'ExponentPushToken[notice-three-third]');
    const three = await newLobby('ntHost', 3, ['ntGuest', 'ntThird']);
    await query("update public.games set last_move_at = now() - interval '8 days' where id = $1", [three.id]);
    await serviceSql('select public.process_forfeits() as result');
    const midNotices = await noticesFor(three.id);
    checkEqual(midNotices.length, 0, 'no notice while the 3-player game is still active');
    await query("update public.games set last_move_at = now() - interval '8 days' where id = $1", [three.id]);
    await serviceSql('select public.process_forfeits() as result');
    const endNotices = await noticesFor(three.id);
    checkEqual(endNotices.length, 1, 'one notice when the 3-player game ends');
    checkEqual(endNotices[0].user_id, users.ntThird, 'the last active player gets the notice');

    // Expired lobby: both joined players hear; lazy expiry on join and the job do not duplicate.
    await createUser('neHost');
    await createUser('neGuest');
    await createUser('neThird');
    await setToken(users.neHost, 'ExponentPushToken[notice-expire-host]');
    await setToken(users.neGuest, 'ExponentPushToken[notice-expire-guest]');
    const lobby = await newLobby('neHost', 3, ['neGuest']);
    await query("update public.games set invite_expires_at = now() - interval '1 minute' where id = $1", [lobby.id]);
    checkEqual((await rpc('neThird', 'join_game', [lobby.invite_code, null])).error, 'INVITE_EXPIRED', 'join triggers expiry');
    const expiredNotices = await noticesFor(lobby.id);
    checkEqual(expiredNotices.length, 2, 'both lobby players get an expiry notice');
    checkEqual(expiredNotices.map((n) => n.user_id).sort(), [users.neGuest, users.neHost].sort(), 'expiry notice recipients');
    checkEqual(expiredNotices[0].kind, 'expired', 'expiry kind');
    checkEqual(expiredNotices[0].title, 'Lobby expired', 'expiry title');
    checkEqual(expiredNotices[0].body, 'Your lobby expired. Start a new game to play with a friend.', 'expiry body');
    check(!('gameId' in expiredNotices[0].data), 'expired lobby notice has no dead game link');
    checkEqual(expiredNotices[0].data.url, 'shonawordwars://home', 'expired lobby opens the app home');
    await serviceSql('select public.expire_lobbies() as result');
    checkEqual((await noticesFor(lobby.id)).length, 2, 'running the expiry job again adds no duplicate notice');
  });

  await test('deliver_push_notices sends queued notices through Expo and marks them sent', async () => {
    // Start with a clean queue for this test and two fixtures: one with a phone token, one without.
    await query('delete from public.push_notices');
    await createUser('dvWithPhone');
    await createUser('dvNoPhone');
    await query("insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[notice-deliver-1]', $1, 'android')", [users.dvWithPhone]);
    await query(
      "insert into public.push_notices (user_id, game_id, kind, title, body, data) values ($1, null, 'forfeit', 'Game over', 'Your game ended by forfeit. Open it to see the result.', '{\"url\":\"shonawordwars://game?gameId=11111111-1111-4111-8111-111111111111\"}'::jsonb), ($2, null, 'expired', 'Lobby expired', 'Your lobby expired. Start a new game to play with a friend.', '{\"url\":\"shonawordwars://home\"}'::jsonb)",
      [users.dvWithPhone, users.dvNoPhone],
    );

    // Fake pg_net so the HTTP call can be checked without a network request.
    await query('create schema if not exists net');
    await query('create table public.test_http_calls (id bigint generated always as identity primary key, url text, body jsonb, headers jsonb)');
    await query("create or replace function net.http_post(p_url text, p_body jsonb, p_params jsonb, p_headers jsonb, p_timeout integer) returns bigint language plpgsql as $$ begin insert into public.test_http_calls (url, body, headers) values (p_url, p_body, p_headers); return 1; end; $$");

    const result = await serviceSql('select public.deliver_push_notices() as result');
    checkEqual(result.ok, true, 'delivery runs');
    checkEqual(result.notices, 2, 'two notices handled');
    checkEqual(result.messages, 1, 'one message for the player with a token');
    checkEqual(result.sent, true, 'one Expo request sent');

    const calls = await query('select url, body, headers from public.test_http_calls');
    checkEqual(calls.rows.length, 1, 'one HTTP request');
    checkEqual(calls.rows[0].url, 'https://exp.host/--/api/v2/push/send', 'Expo push endpoint');
    checkEqual(calls.rows[0].headers['Content-Type'], 'application/json', 'JSON content type');
    checkEqual(calls.rows[0].body.length, 1, 'one Expo message');
    checkEqual(calls.rows[0].body[0].to, 'ExponentPushToken[notice-deliver-1]', 'message goes to the token');
    checkEqual(calls.rows[0].body[0].title, 'Game over', 'message title');
    checkEqual(calls.rows[0].body[0].body, 'Your game ended by forfeit. Open it to see the result.', 'message body');
    checkEqual(calls.rows[0].body[0].sound, 'default', 'message sound');
    check(calls.rows[0].body[0].data.url.includes('shonawordwars://game?gameId='), 'message carries the game link');

    const unsent = await query('select count(*)::int as n from public.push_notices where sent_at is null');
    checkEqual(unsent.rows[0].n, 0, 'all notices marked sent');
    const second = await serviceSql('select public.deliver_push_notices() as result');
    checkEqual(second.ok, true, 'second call ok');
    checkEqual(second.notices, 0, 'second call handles no notices');
    checkEqual(second.messages, 0, 'second call makes no messages');
    checkEqual(second.sent, false, 'second call sends nothing');
    checkEqual((await query('select count(*)::int as n from public.test_http_calls')).rows[0].n, 1, 'no extra HTTP request');
    checkEqual(await serviceSql('select public.deliver_push_notices(0) as result'), { ok: false, error: 'INVALID_REQUEST' }, 'bad limit rejected');
  });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

let serverHandle;
try {
  console.log('Starting embedded Postgres 17 for release tests (local test only)...');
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
