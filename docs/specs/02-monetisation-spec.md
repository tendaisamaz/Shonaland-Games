# Shona Scrabble — Monetisation Specification

**Version:** 1.0 · Draft · Extends consolidated spec v1.1 and replaces its §18

> Transcribed from "Shona Scrabble — Monetisation Specification v1.0.pdf" (9 pages).
> This Markdown copy is the repository reference. In case of doubt, the PDF is the source.

---

## 1. Summary

The game stays free and fully playable. Revenue comes from optional boosts (Hint, Quick Word, Word Spy, Swap a Tile) that a player unlocks by watching one rewarded video or spending one token. Tokens are earned by playing and learning, and later bought. A one-time Supporter unlock and cosmetic themes follow after launch.

**Design rules:**

- Ads are always rewarded and opt-in. No banners, no interstitials, nothing between turns.
- A boost helps a player play or learn a word; none of them adds points or improves the tile bag.
- No ad is shown until the game has confirmed the boost can work.
- Every boost that reveals or plays a word shows its meaning in the learning card.
- All boost limits and prices live in remote config so they can be tuned without an app update.

---

## 2. Revenue streams

| Stream | What the player gets | Release |
|---|---|---|
| Rewarded-ad boosts | One boost per completed video | v1.0 |
| Tokens (earned) | Boost currency from playing and learning | v1.0 |
| Token packs (IAP) | Buy tokens | v1.1 |
| Supporter unlock (one-time IAP) | Badge, weekly tokens, themes, boosts payable by token only | v1.1 |
| Cosmetic themes | Board and tile skins, culturally themed | v1.2 |
| Learning App bundle | Supporter perks for Learning App subscribers (needs Tier 2 account linking) | v1.1+ |
| Daily puzzle extras | Extra attempts or streak freeze for a video | Later |

**Not doing:** forced ads, subscriptions for this app alone, score multipliers, or anything that changes the tile draw.

---

## 3. The boosts

| Boost | Effect | Allowed when | Cap per player per game |
|---|---|---|---|
| **Hint** | Shows one word you can play from your rack, with its English gloss. A second use, **Show where**, highlights the square. | Your turn, any time | 3 (counting Show where) |
| **Quick Word** | Plays one random valid word from your rack as a normal turn: score, draw, learning card. | Your turn, no tiles placed | 1 |
| **Word Spy** | Reveals 3 random tiles from one opponent's rack until the end of your turn. | Your turn; bot and online games only | 1 |
| **Swap a Tile** | Returns one rack tile to the bag and draws a replacement without ending your turn. | Your turn, no tiles placed, bag has at least 1 tile | 2 |

Caps above are starting values (see §4). Each player in a game has the same caps.

### 3.1 Hint

1. Run the move generator (§13 of the main spec) over the player's rack and the board.
2. Pick the play at the **median** score of the valid candidates, not the highest, so a hint teaches without solving the turn.
3. Show the word's tiles in rack order plus the English gloss. Do not show the square.
4. **Show where** (second use) highlights the anchor square and direction.
5. If no valid play exists, say so, suggest an exchange, and charge nothing.

### 3.2 Quick Word

- Enumerate valid plays; choose uniformly at random among plays of 3 or more tokens (any length if none qualify).
- Use a separate boost RNG seeded from the game seed and turn number, so it never disturbs the seeded bag order.
- Commit through the normal pipeline (§7.1), then show the learning card for every word formed.
- If there is no valid play, nothing is charged and no ad is shown.

### 3.3 Word Spy (assumed meaning, see M1)

- Reveals 3 random tiles from one chosen opponent (all of them if fewer than 3) for the rest of the turn.
- Bot games: read locally. Online games: a server call returns only those 3 tiles.
- Disabled in pass-and-play, where every rack is already on the same screen.

### 3.4 Swap a Tile

- Choose one rack tile (a blank is allowed). It returns to the bag, the bag reshuffles, and one tile is drawn.
- Does not end the turn and does not count as a scoreless turn.
- The result is saved before it is shown, so killing and reopening the app never re-rolls the draw.

---

## 4. Token economy (starting values, all tunable)

| Item | Value |
|---|---|
| Cost of any boost | 1 token or 1 completed rewarded video |
| Free allowance | 1 free Hint per player per game, no video or token |
| Welcome grant | 3 tokens on first launch |
| Daily grant | 1 token for the first completed game of the day |
| Learning grant | 1 token per 10 words added to My vocabulary, max 3 per day |
| Token balance cap | 20 |
| Rewarded videos | Max 10 per day per device |
| Supporter (v1.1) | +3 tokens each week |

The learning grant is the lever that keeps the economy aligned with the product: players who study earn boosts, players who want a shortcut watch a video.

---

## 5. Rewarded-ad flow

1. **Eligibility check.** Before showing any offer: is it the player's turn, is the boost allowed in this mode, is the cap reached, does the boost have something to act on (a valid play exists for Hint and Quick Word, bag has a tile for Swap, an opponent rack for Word Spy)? If not, show the reason and stop. No ad.
2. **Offer sheet.** Choices: use 1 token (with balance), watch a short video, or cancel. A small note says video uses mobile data.
3. **Ad.** A rewarded ad is preloaded; preload the next one after each show. If none is ready, say so and offer the token option. Never block play on ad availability.
4. **Reward.** On the reward callback, write a pending-reward row, then apply the boost and mark the row consumed in one transaction. Dismissing the video early grants nothing.
5. **Recovery.** On launch, any unconsumed pending reward becomes 1 token, so a kill between reward and apply never loses it.
6. **Online games.** The client sends the ad's server-side verification token with the boost request; the server checks it, checks the cap and applies the boost.

---

## 6. Fairness and game modes

- The host sets **Boosts: On / Off** when creating a game, shown to every player as a badge on the game screen.
- Defaults: bot games **On**, online friend games **Off**, pass-and-play **Off**. Switching a friend game to On gives every player the same caps.
- The end-of-game summary lists boosts used by each player (for example, 1 Hint, 1 Swap).
- Boosts never apply in a game created with Boosts Off, and their buttons are hidden, not greyed out.

---

## 7. Learning alignment

- Hint, Quick Word and Word Spy outputs that name a word open the learning card with its gloss and an **Add to my vocabulary** button.
- Hint reveals the meaning first and the placement only on request, so the player still does the finding.
- Tapping any word on the board shows its gloss for free. This stays free; do not monetise it.
- Analytics track words added per game for boost users versus non-users (§12).

---

## 8. Supporter, tokens and cosmetics (v1.1+)

- **Supporter (one-time):** badge in the app and on the Learn tab, +3 tokens weekly, boosts payable by token only (no videos needed), all themes from the first release after purchase. Price set from market research (M5).
- **Token packs:** small, medium, large; priced for local purchasing power with regional price tiers.
- **Themes (v1.2):** board and tile skins inspired by Shona culture, for example Great Zimbabwe-style patterns, mbira motifs, stone-sculpture palettes. Cosmetic only, shown to opponents in online games.
- **Bundle:** Learning App subscribers receive Supporter perks once Tier 2 account linking exists.

---

## 9. Other ideas and my take

| Idea | Fit | Verdict |
|---|---|---|
| Daily word puzzle with a streak; video buys an extra attempt or streak freeze | High: retention and learning | Build after launch (v1.2) |
| Undo last move | Medium: helpful in bot games | Maybe later, 1 token, bot games only |
| Gift a Supporter unlock to family back home | High for the diaspora audience | Consider with v1.1 |
| Tournament or league entry paid with tokens | Medium | Later, needs online scale |
| Local brand sponsorship of a theme | Medium, easy to get wrong | Later, only if tasteful and opt-in |
| Double score on one move | Low: pay-to-win, hurts integrity | Skip |
| Guaranteed vowels or better tiles | Low: breaks the bag | Skip |
| Check word before submit | Low: rejection already teaches | Skip; keep free if added |

---

## 10. Technical design

### 10.1 Local data (SQLite)

```sql
CREATE TABLE wallet (id INTEGER PRIMARY KEY CHECK (id = 1), tokens INTEGER NOT NULL, updated_at INTEGER NOT NULL);

CREATE TABLE boost_ledger (
  id TEXT PRIMARY KEY, game_id TEXT, player_id TEXT,
  boost TEXT NOT NULL,     -- HINT | QUICK_WORD | WORD_SPY | SWAP_TILE | SHOW_WHERE
  source TEXT NOT NULL,    -- FREE | TOKEN | AD | SUPPORTER
  turn INTEGER, payload_json TEXT,   -- stored result, so replay is deterministic
  status TEXT NOT NULL,    -- PENDING | APPLIED | REFUNDED
  created_at INTEGER NOT NULL
);
```

Boost events are also appended to the move log with their stored result, so a saved game replays identically.

### 10.2 Turn machine

Add `USE_BOOST(boost, args)` to the turn actions. Preconditions are in §3. Boosts run through the same commit transaction as moves; a failed boost changes no state and spends nothing.

### 10.3 Online games

A server function `use_boost(game_id, expected_turn, boost, source, ad_token, args)` locks on turn number, verifies the ad token and caps, applies the effect, and writes a server ledger row. Word Spy returns only the revealed tiles. The local wallet is trusted for token balance in v1.0 (offline, low stakes); the server ledger is authoritative for caps in online games.

### 10.4 Remote config

Caps, costs, grants, and per-mode defaults come from a small remote config document with bundled defaults as the fallback, plus a kill switch per boost.

### 10.5 Ads SDK and compliance

- Use `react-native-google-mobile-ads` (AdMob) in an Expo development build with its config plugin; test ad units in all non-production builds.
- Show the consent form (Google UMP) where required and the iOS tracking prompt only if personalised ads are enabled.
- Decide the age rating before integrating the SDK (M6). If children under 13 are a target audience, ad rules tighten and boosts must use token-only or child-safe ad settings.

---

## 11. Market realities

- Mobile data is expensive in Zimbabwe and South Africa. Always offer the token route, label videos as using data, and consider an optional Wi-Fi-only setting for videos.
- Ad revenue per view is usually lower in these markets than in the UK, US or Australia; measure before depending on it. Diaspora players are likely to earn more per ad and are the likeliest buyers of tokens, Supporter and gifts, so plan for both audiences.
- Store billing: before shipping any purchase in v1.1, confirm Apple and Google payment support, payout and local price tiers for Zimbabwe and South Africa, and check store policy on alternative payment methods.

---

## 12. Analytics and guardrails

**Events:** `boost_offered`, `boost_blocked(reason)`, `ad_started`, `ad_completed`, `ad_failed`, `boost_used(type, source)`, `token_earned(source)`, `token_spent`, `game_completed`, `words_added`.

**Metrics to watch:** ad opt-in rate; boosts per game; ad completion rate; fill rate by country; Day 1 and Day 7 retention; game completion rate; words added per game; vocabulary growth per week.

**Guardrails:** if boost users show lower retention, lower game completion or fewer words added than non-users over four weeks, reduce caps through remote config. If ad failure rate exceeds a threshold, hide the video option and keep tokens.

---

## 13. Impacts on the consolidated spec

| Section | Change |
|---|---|
| §7 Turn machine | Add `USE_BOOST` action and ledger writes in the commit transaction |
| §13 Bot | Expose `enumeratePlays(state, rack)` for Hint and Quick Word, same 500 ms cap |
| §14 Online play | Add `use_boost`, server ledger, restricted Word Spy response |
| §15 Persistence | Add `wallet` and `boost_ledger` tables |
| §16 Learning | Learning card shown for boosted plays and reveals |
| §18 Monetisation | Replaced by this document |
| §1.4 Scope | In-app purchases stay out of v1.0; rewarded-ad boosts and earned tokens come in |

---

## 14. Test plan

- Hint and Quick Word always return a play that passes the normal validator; no play means no charge and no ad.
- Eligibility is checked before any ad is shown, for every boost.
- Swap a Tile: kill the app right after a swap, resume, and the same tile is held.
- Quick Word's RNG does not change the seeded bag order seen by later draws.
- Caps and daily limits are enforced, including after reinstall in online games.
- Pending reward recovery: simulate a kill between reward and apply; next launch grants 1 token.
- Boosts Off hides all boost UI and the server rejects boost calls.
- Word Spy online returns exactly the revealed tiles and nothing else about the rack.
- Ledger totals match wallet changes across 100 simulated sessions.

---

## 15. Phasing

| Release | Scope |
|---|---|
| v1.0 | Hint, Quick Word, Swap a Tile, Word Spy (bot games), tokens earned, rewarded ads, remote config, analytics |
| v1.1 | Online boosts with server validation, Supporter unlock, token packs, Learning App bundle if linking exists |
| v1.2 | Themes, daily puzzle with streak freeze |

---

## 16. Decisions

| # | Decision | Proposed default |
|---|---|---|
| M1 | What Word Spy does | Reveals 3 random tiles of one opponent for the turn; confirm this is what you meant |
| M2 | Boosts in friend games | Host toggle, default Off in friend and pass-and-play games |
| M3 | Ad network | AdMob first, mediation later |
| M4 | Economy values in §4 | Start as written, tune from analytics |
| M5 | Supporter price and scope | Decide after v1.0 data and local price research |
| M6 | Age rating and child audience | Decide before ad SDK integration |

*End of monetisation spec v1.0.*
