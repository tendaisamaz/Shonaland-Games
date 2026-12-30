// Bot-vs-bot simulation for Phase 9 (spec §13, §20).
// Run with: node tools/bot-sim/simulate.ts [games] [difficulty]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LexiconIndex } from '../../packages/core/src/lexicon.ts';
import type { TileSet } from '../../packages/core/src/tileset.ts';
import { applyAction, createGame, type GameAction } from '../../packages/engine/src/index.ts';
import { buildTrieFromWords, chooseBotAction, type BotDifficulty } from '../../packages/engine/src/bot.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const gameCount = Number(process.argv[2] ?? 100);
const difficulty = (process.argv[3] ?? 'medium') as BotDifficulty;

const words = JSON.parse(readFileSync(resolve(root, 'apps/mobile/src/data/lexicon-words.json'), 'utf8')) as string[];
const tileSet = JSON.parse(readFileSync(resolve(root, 'apps/mobile/src/data/tileset.json'), 'utf8')) as TileSet;
const lexicon = new LexiconIndex(words.map((display, index) => ({ display, frequencyRank: index + 1 })));
const ctx = { lexicon, tileSet };

const trieStart = performance.now();
const trie = buildTrieFromWords(words);
const trieBuildMs = performance.now() - trieStart;

interface GameResult {
  seed: number;
  turns: number;
  status: string;
  reason: string | null;
  scores: number[];
  passActions: number;
  exchangeActions: number;
  playActions: number;
  noPlayTurns: number;
  decisionTimes: number[];
  failures: string[];
}

const results: GameResult[] = [];
const allDecisionTimes: number[] = [];
const failures: string[] = [];

for (let seed = 1; seed <= gameCount; seed++) {
  const state = createGame(
    {
      gameId: `sim-${seed}`,
      seed,
      players: [
        { id: 'p1', name: 'Bot A', isBot: true },
        { id: 'p2', name: 'Bot B', isBot: true },
      ],
      lexiconVersion: '0.1.0-draft',
      tileSetVersion: tileSet.version,
    },
    tileSet,
  );
  let current = state;
  let guard = 0;
  const stats = { passActions: 0, exchangeActions: 0, playActions: 0, noPlayTurns: 0 };
  const decisionTimes: number[] = [];
  const gameFailures: string[] = [];

  while (current.status === 'IN_PROGRESS' && guard < 300) {
    guard += 1;
    const player = current.players[current.currentPlayerIndex];
    const started = performance.now();
    const plan = chooseBotAction(current, player.rack, ctx, trie, difficulty, { maxMs: 500 });
    const elapsed = performance.now() - started;
    decisionTimes.push(elapsed);
    allDecisionTimes.push(elapsed);

    if (plan.type === 'PLAY') {
      let next = current;
      let ok = true;
      for (const placement of plan.move.placements) {
        const action: GameAction = {
          type: 'PLACE_TILE',
          tileId: placement.tileId,
          row: placement.row,
          col: placement.col,
          blankToken: placement.blankToken,
        };
        const placed = applyAction(next, action, ctx);
        if (!placed.ok) {
          ok = false;
          gameFailures.push(`PLACE ${placed.error}`);
          break;
        }
        next = placed.state;
      }
      if (ok) {
        const submitted = applyAction(next, { type: 'SUBMIT' }, ctx);
        if (!submitted.ok) {
          ok = false;
          gameFailures.push(`SUBMIT ${submitted.error}`);
        } else {
          current = submitted.state;
          stats.playActions += 1;
        }
      }
      if (!ok) {
        const fallback = applyAction(current, { type: 'PASS' }, ctx);
        if (fallback.ok) current = fallback.state;
        stats.passActions += 1;
      }
    } else if (plan.type === 'EXCHANGE') {
      const applied = applyAction(current, { type: 'EXCHANGE', tileIds: plan.tileIds }, ctx);
      if (applied.ok) {
        current = applied.state;
      } else {
        gameFailures.push(`EXCHANGE ${applied.error}`);
        const pass = applyAction(current, { type: 'PASS' }, ctx);
        if (pass.ok) current = pass.state;
      }
      stats.exchangeActions += 1;
      stats.noPlayTurns += 1;
    } else {
      const applied = applyAction(current, { type: 'PASS' }, ctx);
      if (applied.ok) current = applied.state;
      else gameFailures.push(`PASS ${applied.error}`);
      stats.passActions += 1;
      stats.noPlayTurns += 1;
    }
  }

  results.push({
    seed,
    turns: stats.playActions + stats.passActions + stats.exchangeActions,
    status: current.status,
    reason: current.endgame?.reason ?? null,
    scores: current.players.map((player) => player.score),
    ...stats,
    decisionTimes,
    failures: gameFailures,
  });
  failures.push(...gameFailures);
}

const totalTurns = results.reduce((sum, g) => sum + g.turns, 0);
const passActions = results.reduce((sum, g) => sum + g.passActions, 0);
const exchangeActions = results.reduce((sum, g) => sum + g.exchangeActions, 0);
const playActions = results.reduce((sum, g) => sum + g.playActions, 0);
const noPlayTurns = results.reduce((sum, g) => sum + g.noPlayTurns, 0);
const scorelessTurns = passActions + exchangeActions;
const finished = results.filter((g) => g.status === 'FINISHED').length;
const reasonCounts: Record<string, number> = {};
for (const game of results) {
  const key = game.reason ?? 'UNFINISHED';
  reasonCounts[key] = (reasonCounts[key] ?? 0) + 1;
}
const avgDecision = allDecisionTimes.reduce((sum, value) => sum + value, 0) / Math.max(1, allDecisionTimes.length);
const maxDecision = Math.max(...allDecisionTimes);
const sortedTimes = [...allDecisionTimes].sort((a, b) => a - b);
const p95Decision = sortedTimes[Math.floor(sortedTimes.length * 0.95)] ?? 0;
const scorelessRate = scorelessTurns / Math.max(1, totalTurns);
const exchangeRate = exchangeActions / Math.max(1, totalTurns);
const passRate = passActions / Math.max(1, totalTurns);
const stuckRackRate = noPlayTurns / Math.max(1, totalTurns);
const averageScore = results.flatMap((g) => g.scores).reduce((sum, s) => sum + s, 0) / Math.max(1, results.length * 2);

const summary = {
  generatedAt: new Date().toISOString(),
  games: gameCount,
  difficulty,
  finished,
  reasons: reasonCounts,
  totalTurns,
  playActions,
  passActions,
  exchangeActions,
  scorelessTurns,
  scorelessRate,
  exchangeRate,
  passRate,
  stuckRackRate,
  avgDecisionMs: avgDecision,
  p95DecisionMs: p95Decision,
  maxDecisionMs: maxDecision,
  trieBuildMs,
  lexiconWords: lexicon.size,
  averageFinalScore: averageScore,
  validationFailures: failures.length,
  failures: failures.slice(0, 10),
};

mkdirSync(resolve(root, 'tools/bot-sim'), { recursive: true });
writeFileSync(resolve(root, 'tools/bot-sim/last-report.json'), JSON.stringify({ summary, games: results }, null, 2));

const pct = (value: number) => `${(value * 100).toFixed(2)}%`;
const markdown = `# Bot-vs-bot simulation (Phase 9)

Generated: ${summary.generatedAt}
Command: \`node tools/bot-sim/simulate.ts ${gameCount} ${difficulty}\`

- Lexicon: draft \`0.1.0-draft\`, ${lexicon.size.toLocaleString('en-US')} words
- Tile set: \`${tileSet.version}\`, vowel share ${(tileSet.vowelShare !== undefined ? (tileSet.vowelShare * 100).toFixed(1) : '?')}% (${tileSet.counts.a ?? '?'} a, ${tileSet.counts.e ?? '?'} e, ${tileSet.counts.i ?? '?'} i, ${tileSet.counts.o ?? '?'} o, ${tileSet.counts.u ?? '?'} u)
- Difficulty: **${difficulty}**; time cap 500 ms per decision
- Games: **${finished}/${gameCount} finished** (${Object.entries(reasonCounts).map(([k, v]) => `${k}: ${v}`).join(', ')})
- Total turns: ${totalTurns.toLocaleString('en-US')} (${playActions} play, ${passActions} pass, ${exchangeActions} exchange)
- Scoreless turns (pass + exchange): ${scorelessTurns} = **${pct(scorelessRate)}** of turns (target 5–15%)
  - Pass share: ${pct(passRate)} of turns
  - Exchange share: ${pct(exchangeRate)} of turns
- No-play turns (stuck-rack proxy): ${noPlayTurns} = **${pct(stuckRackRate)}** of turns
- Decision time: average **${avgDecision.toFixed(1)} ms**, p95 ${p95Decision.toFixed(1)} ms, max **${maxDecision.toFixed(1)} ms**
- Trie build time: ${trieBuildMs.toFixed(1)} ms for ${lexicon.size.toLocaleString('en-US')} words
- Average final player score: ${averageScore.toFixed(2)}
- Move validation/apply failures: **${failures.length}**

## Notes

- "No-play turns" counts bot decisions with no legal move found (the bot then exchanges or passes). "Stuck-rack" here means a rack with no playable move on that turn, not a game that failed to finish.
- The scoreless rate includes both passes and exchanges because the engine treats both as scoreless turns for the six-turn end condition.
- Draft lexicon has only ${'~'}0.35% English gloss coverage, so Medium's frequency pool uses the draft frequency order (frequency rank 1 = most frequent row).

## Decision

${scorelessRate > 0.15 || scorelessRate < 0.05 ? `Scoreless rate ${pct(scorelessRate)} is outside the 5–15% target. Tune tile counts or the vowel gate before locking the tileset.` : `Scoreless rate ${pct(scorelessRate)} is inside the 5–15% target. The tileset (${tileSet.version}) stays draft until reviewer and lexicon sign-off.`}
`;
writeFileSync(resolve(root, 'docs/BOT_SIMULATION.md'), markdown);
console.log(JSON.stringify(summary, null, 2));
