# Bot-vs-bot simulation (Phase 9)

Generated: 2026-12-30T09:13:27.118Z
Command: `node tools/bot-sim/simulate.ts 100 hard`

- Lexicon: draft `0.1.0-draft`, 116,777 words
- Difficulty: **hard**; time cap 500 ms per decision
- Games: **100/100 finished** (SCORELESS_TURNS: 85, RACK_OUT: 15)
- Total turns: 4,201 (3548 play, 503 pass, 150 exchange)
- Scoreless turns (pass + exchange): 653 = **15.54%** of turns (target 5–15%)
  - Pass share: 11.97% of turns
  - Exchange share: 3.57% of turns
- No-play turns (stuck-rack proxy): 653 = **15.54%** of turns
- Decision time: average **39.9 ms**, p95 158.4 ms, max **483.5 ms**
- Trie build time: 651.6 ms for 116,777 words
- Average final player score: 322.35
- Move validation/apply failures: **0**

## Notes

- "No-play turns" counts bot decisions with no legal move found (the bot then exchanges or passes). "Stuck-rack" here means a rack with no playable move on that turn, not a game that failed to finish.
- The scoreless rate includes both passes and exchanges because the engine treats both as scoreless turns for the six-turn end condition.
- Draft lexicon has only ~0.35% English gloss coverage, so Medium's frequency pool uses the draft frequency order (frequency rank 1 = most frequent row).

## Decision

Scoreless rate 15.54% is outside the 5–15% target. The tileset was NOT changed. Tune tile counts or the vowel gate before locking the tileset.
