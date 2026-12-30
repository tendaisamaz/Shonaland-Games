# Bot-vs-bot simulation (Phase 9)

Generated: 2026-12-30T15:07:02.009Z
Command: `node tools/bot-sim/simulate.ts 100 hard`

- Lexicon: draft `0.1.0-draft`, 116,777 words
- Tile set: `0.2.0-draft`, vowel share 45.0% (12 a, 8 e, 10 i, 7 o, 8 u)
- Difficulty: **hard**; time cap 500 ms per decision
- Games: **100/100 finished** (SCORELESS_TURNS: 44, RACK_OUT: 56)
- Total turns: 3,708 (3409 play, 273 pass, 26 exchange)
- Scoreless turns (pass + exchange): 299 = **8.06%** of turns (target 5–15%)
  - Pass share: 7.36% of turns
  - Exchange share: 0.70% of turns
- No-play turns (stuck-rack proxy): 299 = **8.06%** of turns
- Decision time: average **65.2 ms**, p95 290.8 ms, max **477.5 ms**
- Trie build time: 989.8 ms for 116,777 words
- Average final player score: 342.11
- Move validation/apply failures: **0**

## Notes

- "No-play turns" counts bot decisions with no legal move found (the bot then exchanges or passes). "Stuck-rack" here means a rack with no playable move on that turn, not a game that failed to finish.
- The scoreless rate includes both passes and exchanges because the engine treats both as scoreless turns for the six-turn end condition.
- Draft lexicon has only ~0.35% English gloss coverage, so Medium's frequency pool uses the draft frequency order (frequency rank 1 = most frequent row).

## Decision

Scoreless rate 8.06% is inside the 5–15% target. The tileset (`0.2.0-draft`) stays draft until reviewer and lexicon sign-off.
