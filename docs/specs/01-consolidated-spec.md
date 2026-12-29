# Shona Scrabble — Consolidated Specification

**Version:** 1.1 (consolidated) · Draft, decisions D1–D7 confirmed · Supersedes v1.0
**Platforms:** iOS + Android (Expo / React Native)
**Sibling product:** Shona Learning App (cross-promoted)

> Transcribed from "Shona Scrabble — Consolidated Specification v1.1.pdf" (19 pages).
> This Markdown copy is the repository reference. In case of doubt, the PDF is the source.

---

## 0. What changed from v1.0

- The tile set is **derived, not hand-set**. v1.0 shipped 47 of 74 candidate units, so common words (`mwana`, `kwete`) tokenised to units with zero tiles and were unplayable. The alphabet is now **49 units** and the bag is generated from the lexicon (§2, §5).
- `w`-combinations are no longer units (default for D1). `w` is its own tile. `ts`, `pf` added (everyday sounds absent in v1.0; reviewer to confirm). `bv` now has tiles.
- Vowel share raised from 34.7% to 40% (provisional; the generator enforces 38–45%).
- Premium table fixed: the bottom-row Double Letters were at row 14; they belong at row 15. A symmetry test is added.
- R3, R4 and word extraction rewritten. v1.0 R4 rejected valid extensions; the single-tile case was undefined.
- Reference tokenisations fixed: `tsvimbo` and `nzvimbo` contain the unit `mb`; `ndyaringo` tokenises as `nd`, `y` (longest match).
- Facebook replaced by invite-link async play on Supabase (§14). Facebook is out of scope.
- Persistence uses SQLite transactions instead of JSON + fsync. Bot uses trie-anchored move generation instead of permutation brute force.
- Added: lexicon coverage audit (stage 0), missing-word suggestions, invariants T2 and T3, a monetization section, and decisions D1–D7 (now confirmed).

---

## 1. Product Context & Scope

### 1.1 Relationship to the Learning App

Shona Scrabble is a standalone app, loosely coupled to the Shona Learning App.

| Tier | Description | Release |
|---|---|---|
| 1: Cross-promotion | Deep links both ways; no shared auth or data | v1.0 |
| 2: Optional account linking | Shared auth, vocabulary sync, lesson-aware tile bag | v1.1+ |
| 3: Unified accounts | Full integration | Out of scope |

### 1.2 Definition of "Playable"

- Two players (local pass-and-play or bot) complete a full game.
- Tiles draw, refill and exchange correctly.
- A play is accepted only if the main word and every cross-word are valid.
- Score includes premiums and the 7-tile bonus.
- Invalid plays are rejected with a specific reason and no state change.
- The game persists across app kill and resumes exactly.
- The game terminates correctly, with a final-score breakdown.
- Every word played is logged for the Learn tab.

### 1.3 In scope for v1.0

Pass-and-play (2–4 players, offline) · bot opponent (offline) · bundled Shona lexicon · derived 49-unit tile alphabet · standard 15×15 board · on-device validation and scoring · local persistence and resume · post-play learning card and Learn tab · local stats · guest play · missing-word suggestions · cross-promotion · basic analytics.

Async friend play (§14) ships in v1.0 only if the offline core passes its gate with time remaining; otherwise v1.1 (D4).

### 1.4 Out of scope for v1.0

Tier 2 account linking · real-time multiplayer · Facebook integration · dialect-specific dictionaries · downloadable lexicon updates · tablet layouts · in-app purchases (see §18).

---

## 2. The Orthographic Inventory

### 2.1 Governing standard

The 1967-based Shona orthography, with `nj` and `rw` as sanctioned unit phonemes, plus `ts` and `pf`. `ts`, `pf`, `bv` and the exact list must be confirmed by the Shona reviewer before the alphabet is frozen (D1). SUSO-only additions are excluded.

### 2.2 Units (49)

| Class | Count | Units |
|---|---|---|
| Single letters | 22 | a b d e f g h i j k m n o p r s t u v w y z |
| Special | 1 | n' (glottalised nasal, distinct from n) |
| Combinations | 26 | bh bv ch dh dy dz dzv mb mh nd ng nh nj ny nz nzv pf rw sh sv ts tsv ty vh zh zv |
| **Candidate alphabet** | **49** | |

Normalise `'` (U+0027), `’` (U+2019) and the backtick (U+0060) to U+0027.

### 2.3 Labialised sequences (w) are not units

C + w tokenises as C, w. For example, `mwana` → m, w, a, n, a. Rationale: as units, `mw`, `kw`, `gw` and the rest cannot be spelled from `m` and `w` tiles, they add about 26 mostly single-copy tiles, and they make high-frequency words depend on rare tiles. `rw` and `nj` are retained as v1.0 decisions; `rw` is the one labialised unit and should be revisited under D1.

The alternative (keeping w-combinations as units) is summarised in Appendix A.

### 2.4 Explicit exclusions

| Excluded | Reason |
|---|---|
| l, x, q | Not in the official alphabet |
| c (standalone) | Appears only inside `ch` |
| dl, mhl, ml, ndhl, xw, kh, rh, mbh, ndh, ngh, th, ph, psv, tsh, nzwv | SUSO additions |
| mp, nk, nt | Homorganic nasal–stop clusters: tokenised as separate units |
| ndy | Longest match gives `nd` + `y`. v1.0 claimed `n` + `dy`, which the algorithm cannot produce without an explicit exception list. Add one only if the reviewer wants it. |

Clean-stage filter: reject any word containing `l`, `x` or `q` (case-insensitive) before tokenisation.

### 2.5 Candidate alphabet as code

```ts
SINGLE_LETTERS = set('abdefghijkmnoprstuvwyz') // 22
SPECIAL = { "n'" }
COMBINATIONS = {
  'bh','bv','ch','dh','dy','dz','dzv','mb','mh','nd','ng','nh','nj',
  'ny','nz','nzv','pf','rw','sh','sv','ts','tsv','ty','vh','zh','zv',
} // 26
CANDIDATE_ALPHABET = SINGLE_LETTERS | SPECIAL | COMBINATIONS
assert len(CANDIDATE_ALPHABET) == 49
```

---

## 3. Tokenisation

### 3.1 Longest-match-first

```
FUNCTION tokenise(word):
  normalise(word)   # lowercase; curly apostrophe / backtick -> '
                    # collapse whitespace
  i = 0; tokens = []
  WHILE i < length(word):
    matched = FALSE
    FOR len IN [3, 2, 1]:
      candidate = substring(word, i, i + len)
      IF candidate IN CANDIDATE_ALPHABET:
        tokens.append(candidate); i += len; matched = TRUE; BREAK
    IF NOT matched: RETURN ERROR("unrecognised char at position " + i)
  RETURN tokens
```

### 3.2 Reference tokenisations (all must pass)

| Word | Tokens |
|---|---|
| chikoro | ch, i, k, o, r, o |
| ngoma | ng, o, m, a |
| n'anga | n', a, ng, a |
| dzvinyu | dzv, i, ny, u |
| tsvimbo | tsv, i, mb, o |
| nzvimbo | nzv, i, mb, o |
| ngwarati | ng, w, a, r, a, t, i |
| mwana | m, w, a, n, a |
| kwete | k, w, e, t, e |
| tsoka | ts, o, k, a |
| pfuma | pf, u, m, a |
| bvumira | bv, u, m, i, r, a |
| rwizi | rw, i, z, i |
| njiva | nj, i, v, a |
| mpeni | m, p, e, n, i |
| nkuni | n, k, u, n, i |
| ntene | n, t, e, n, e |
| ndyaringo | nd, y, a, r, i, ng, o |
| tsvetsvwa | tsv, e, tsv, w, a |
| dhuu | dh, u, u |
| ichoo | i, ch, o, o |

### 3.3 Build-time invariants (non-negotiable; any failure fails the build)

- **T1:** for every lexicon word, tokenise succeeds, every token is in the derived alphabet, and `join(tokens)` reproduces the normalised form.
- **T2:** every unit in the derived alphabet has at least one tile in the generated bag. A word using a unit with no tile is unplayable.
- **T3:** bag distribution gates hold (§5.4).

---

## 4. Board

15 × 15 = 225 squares. Coordinates are (row, col), 1-indexed; row 1 is the top, col 1 the left; columns labelled A–O. 61 premium squares. The centre (8,8) is Double Word and the first play must cover it.

| Premium | Count | Coordinates (row, col) |
|---|---|---|
| Triple Word | 8 | (1,1) (1,8) (1,15) (8,1) (8,15) (15,1) (15,8) (15,15) |
| Double Word | 17 | (2,2) (2,14) (3,3) (3,13) (4,4) (4,12) (5,5) (5,11) (8,8) (11,5) (11,11) (12,4) (12,12) (13,3) (13,13) (14,2) (14,14) |
| Triple Letter | 12 | (2,6) (2,10) (6,2) (6,6) (6,10) (6,14) (10,2) (10,6) (10,10) (10,14) (14,6) (14,10) |
| Double Letter | 24 | (1,4) (1,12) (3,7) (3,9) (4,1) (4,8) (4,15) (7,3) (7,7) (7,9) (7,13) (8,4) (8,12) (9,3) (9,7) (9,9) (9,13) (12,1) (12,8) (12,15) (13,7) (13,9) (15,4) (15,12) |

**Tests before any UI work:** counts are 8 / 17 / 12 / 24; the premium map is unchanged under horizontal reflection, vertical reflection and transposition; the centre is DW; the corners are TW.

```ts
Cell       { row, col, premium: NONE|DL|TL|DW|TW, tile: PlacedTile | null }
PlacedTile { token, isBlank, tileId, placedOnTurn } // token = effective token; blank assignment if blank
```

---

## 5. Tiles & Distribution

### 5.1 Bag parameters

100 tiles: 98 unit tiles + 2 blanks. Unit tiles are generated from the lexicon (§5.2). The table in §5.3 is a provisional seed that assumes all 49 units appear in the lexicon, and is replaced by generator output once the lexicon exists.

### 5.2 Generation algorithm (build step, deterministic)

1. Count occurrences of every derived unit across the tokenised lexicon (frequency-weighted; weights configurable).
2. `share(u) = sqrt(count(u)) / sum of sqrt(count)`; the square root stops rare units being starved.
3. `tiles(u) = max(1, round(98 × share(u)))`; adjust by largest remainder so the total is exactly 98; cap any unit at 14.
4. Vowel gate: if vowel share is outside 38–45%, rescale vowels and redistribute.
5. Points by cumulative-frequency tier: 1 point for the units covering the first 60% of token occurrences, then 2 (next 25%), 3 (next 10%), 4 (next 4%), 6 (the rest). `n'` is fixed at 8. Blanks score 0.
6. Emit `tileset.json` and a version string; the spec table is regenerated from it.

### 5.3 Provisional seed distribution

| Group | Units × count | Points | Tiles |
|---|---|---|---|
| Vowels | a×13, u×8, i×8, o×6, e×5 | 1 | 40 |
| Common consonants | n×4, m×3, k×3, r×2, s×2, t×2, w×2 | 1 | 18 |
| Other consonants | v, y, b, d, h, z (×1 each) | 2 | 6 |
| Rare consonants | p, f, g, j (×1 each) | 3 | 4 |
| Digraphs, 2 pt | ch×2, ng×2, sh×2, ny, dz, ts | 2 | 9 |
| Digraphs, 3 pt | mb, nd, zv, sv, nz, mh, nh, rw | 3 | 8 |
| Digraphs, 4 pt | bh, dh, vh, zh, dy, ty, nj, bv, pf, tsv | 4 | 10 |
| Trigraphs, 6 pt | dzv, nzv | 6 | 2 |
| Special | n' | 8 | 1 |
| Blanks | blank×2 | 0 | 2 |
| **Total** | **49 distinct units + blanks** | **184 points** | **100** |

### 5.4 Playability gates (T3)

| Check | Gate | Seed |
|---|---|---|
| Total tiles | 100 | 100 ✅ |
| Vowel share | 38–45% | 40% ✅ |
| Vowels per 7-tile rack | ≥ 2.5 | 2.8 ✅ |
| Min / max unit count | ≥ 1 / ≤ 14 | 1 / 13 ✅ |
| Distinct units | = derived alphabet size | 49 ✅ |

Shona is mostly CV syllables, so expect vowels near 45% of tokens in running words. Run the bot-vs-bot simulation (§20) and read the stuck-rack and pass/exchange rates before locking counts. Tuning signal: more than 15% of turns passes/exchanges means add vowels; under 5% means remove one from a few.

Tile object: `Tile { id, token | null, isBlank }`. Blanks hold the assigned token on the board cell once played; the picker must offer every derived unit.

---

## 6. Players, Racks & Game Size

2–4 players, 7 tiles per rack. After each valid play, draw back to 7 (capped by the bag). Once the bag is empty, racks may hold fewer than 7. With 4 players, 28 tiles sit in racks, leaving 72 in bag and on board; five players would drain the bag too fast.

---

## 7. Game State & Turn Machine

```ts
GameState {
  gameId, seed, players: Player[2..4], board (sparse list of PlacedTile),
  bag: Tile[], currentPlayerIndex, turnNumber, consecutiveScorelessTurns,
  status: IN_PROGRESS | FINISHED, lexiconVersion, tileSetVersion,
  moveLog: Move[], online: OnlineContext | null
}
Player { id, name, rack: Tile[0..7], score, isBot }
```

Store the seed for deterministic replay and bot testing. In online games the seed and bag never reach clients (§14).

| Action | Precondition | Effect |
|---|---|---|
| `PLACE_TILE(tileId, row, col)` | Cell empty; tile in rack | Provisional placement |
| `RECALL_TILES` | Placement phase | Return provisional tiles to rack |
| `SUBMIT` | At least 1 tile placed | Validate; on success commit; on failure stay in placement |
| `EXCHANGE(tileIds)` | No tiles placed; bag ≥ count | Swap, reshuffle, end turn |
| `PASS` | No tiles placed | End turn; scoreless counter +1 |
| `SHUFFLE_RACK` | Any time | Cosmetic only |

### 7.1 Commit sequence (one SQLite transaction)

Compute score → write placed tiles → add score → draw to 7 → append Move → reset scoreless counter → advance player and turn → commit transaction → check end condition → (online games) submit move. If the app dies mid-commit, the previous turn must be intact; SQLite transactions give this without file-level fsync tricks.

### 7.2 End conditions and final scoring

- A player empties their rack and the bag is empty: the game ends after that turn.
- `consecutiveScorelessTurns >= 6`: the game ends.
- Final scoring: standard rack penalties (each player subtracts leftover tile values; the player who went out adds opponents' leftovers). Show a breakdown for learners (D6 allows a simplified no-penalty mode).

---

## 8. Placement Validation

Runs on SUBMIT and returns VALID or INVALID(reason code). Rules run in order; the first failure is reported.

| # | Rule | Reason code |
|---|---|---|
| R1 | At least one tile placed | `NO_TILES` |
| R2 | All placed tiles share one row or one column | `NOT_IN_LINE` |
| R3 | Every cell between the first and last placed tile in that line is occupied, by a placed tile or an existing board tile | `GAP` |
| R4 | First move: covers (8,8). Later moves: at least one extracted word contains an existing board tile (equivalently, at least one placed tile is orthogonally adjacent to an existing tile). Diagonals do not count. | `OFF_CENTRE` / `DISCONNECTED` |
| R5 | Extract words (§9) | n/a |
| R6 | Every extracted word has at least 2 tokens | `TOO_SHORT` |
| R7 | Every extracted word exists in the lexicon (token_key lookup) | `NOT_IN_LEXICON` (include the word) |

> v1.0 R4 required every placed tile's line to touch an existing tile, which wrongly rejects plays that extend a word by one or two tiles.

On `NOT_IN_LEXICON`, the rejection toast offers "Suggest this word" (§12.8).

---

## 9. Word Extraction

```
FUNCTION extractWords(placed, board):   # board already includes the provisional tiles
  words = []
  IF placed.length == 1:
    FOR axis IN [HORIZONTAL, VERTICAL]:
      run = maximalRun(placed[0], axis)
      IF run.length >= 2: words.append(run)
  ELSE:
    axis = (all placed share a row) ? HORIZONTAL : VERTICAL
    words.append(maximalRun(placed[0], axis))   # contains every placed tile (R3)
  FOR t IN placed:
    cross = maximalRun(t, perpendicular(axis))
    IF cross.length >= 2: words.append(cross)
  RETURN deduplicate(words, key = start cell + axis)
```

- A single placed tile can form a word on either axis; those two runs cover everything, so there is no separate cross-word step.
- Cross-words include existing tiles on both sides. A cross-word of length 1 is not a word.
- With several placed tiles, each gets its own perpendicular run.

---

## 10. Scoring

```
FUNCTION computeScore(words, placed):
  total = 0
  FOR word IN words:
    wordScore = 0; wordMultiplier = 1
    FOR cell IN word.cells:
      v = points[cell.token]          # 0 for blanks
      IF cell.isNewlyPlaced:
        DL: v *= 2 ; TL: v *= 3 ; DW: wordMultiplier *= 2 ; TW: wordMultiplier *= 3
      wordScore += v
    total += wordScore * wordMultiplier
  IF placed.length == 7: total += 50  # bingo
  RETURN total
```

| Rule | Behaviour |
|---|---|
| Premiums apply only to newly placed tiles | An existing tile on a premium does not re-trigger |
| Premiums are consumed once | Never apply again |
| A tile can serve two words | Its letter premium applies to both |
| Word multipliers stack within a word | Two DW = ×4 |
| Blanks score 0 | They still count toward the 7-tile bonus; blank on DL/TL = 0, no error |

**Worked example:** `chikoro` with `ch` on (8,8): letters ch=3, i=1, k=1, o=1, r=1 (on DL (8,12) → 2), o=1 → 9; centre DW ×2 → 18 (with seed points; the test reads points from the generated tileset).

---

## 11. Dictionary & Lexicon Schema

```sql
CREATE TABLE words (
  id INTEGER PRIMARY KEY,
  token_key TEXT NOT NULL UNIQUE,       -- tokens joined by U+001F (never an empty string)
  display TEXT NOT NULL,
  definition_shona TEXT, definition_english TEXT,
  part_of_speech TEXT, noun_class TEXT, example_sentence TEXT,
  audio_ref TEXT,                       -- nullable; no audio in v1.0 unless sourced (D7)
  frequency_rank INTEGER NOT NULL,
  source TEXT NOT NULL,
  is_curated INTEGER DEFAULT 0, is_ideophone INTEGER DEFAULT 0,
  review_status TEXT DEFAULT 'unreviewed'
);
CREATE INDEX idx_freq ON words(frequency_rank);

CREATE TABLE lexicon_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
-- version, build_date, word_count, alphabet_hash, tileset_hash,
-- source_crubadan_version, source_kaikki_date, licence, attribution_url
```

The `token_key` prevents join collisions (`chi+koro` vs `chik+oro`). Lookup is an indexed in-memory SQLite query: synchronous, sub-millisecond, offline.

---

## 12. Lexicon Build Pipeline

### 12.1 Sources and licensing

| Source | Provides | Licence | Commercial use |
|---|---|---|---|
| Crúbadán (sna) | Word frequencies | CC BY 4.0 | Yes, with attribution |
| Kaikki / Wiktionary | Definitions, POS | CC BY-SA 3.0 | Yes, share-alike |
| Leipzig Corpora | Frequencies, examples | Check terms | Usually |
| ALLEX / Standard Shona Corpus | Corpus evidence | Negotiate | Uncertain |
| Duramazwi | 30,000+ words | Proprietary | No |
| Community / curator | Suggested words | You control | Yes |

Recommended path (D3): open-licence bootstrapping with the derived lexicon released under CC BY-SA and app code proprietary. Get a short legal read on how share-alike applies to a database bundled inside a proprietary app before shipping. Do not scrape Duramazwi, ship raw Crúbadán, or mix licences carelessly. Ship `ATTRIBUTION.md` and an in-app Licences screen.

> **Repo note (see `docs/IMPROVEMENTS.md`):** the existing `Dictionary/Processed/` CSV comes from scanned Duramazwi pages. That source is proprietary. Resolve this before the lexicon is bundled.

### 12.2 Stages

`AUDIT → INGEST → CLEAN → TOKENISE → DERIVE ALPHABET → GENERATE TILESET → VALIDATE (T1–T3) → ENRICH → PACKAGE`

**Stage 0, audit (new):** before committing to a size, count glossed Shona entries available from Kaikki, usable Crúbadán/Leipzig words, and the overlap. Set the v1.0 word-count target and the floor from this number rather than assuming 5,000–8,000.

**Ingest:** preserve provenance, dedupe by normalised form, keep frequency data.

**Clean:** trim, lowercase, normalise apostrophes, split on space/hyphen, reject digits, non-Latin characters and punctuation other than `'`. Filters in order: contains l/x/q · fewer than 2 tokens · more than 15 tokens · uppercase in the original (likely proper noun) · English stopword contamination · URL/HTML fragments · repeated character runs over 3 · unspellable single-character tokens. Dedupe by `token_key`.

**Tokenise:** run §3. Log failures to `unrecognised.txt`; an unrecognised rate above 1% means the alphabet or the source is wrong.

**Derive alphabet and generate tileset:** collect the units actually used (expect 40–49); run §5.2; check T1, T2 and T3. Fewer than 35 units means digraphs are missing; the build fails.

**Validate and curate:** automated checks (length 2–15 tokens, unique `token_key`, gloss present, POS present, frequency present; do not ship unglossed words in v1.0). Manual gate: a Shona speaker reviews 200 accepted and 100 rejected samples plus every flagged entry (no definition, single source, fallback-tokenised, suspicious frequency). Keep a versioned CSV review workflow. Ideophones: single-token words are rejected in v1.0.

**Enrich:** definitions from Kaikki first, then curator-written, never unreviewed machine translation; frequency as a weighted dense rank; examples from Leipzig then Kaikki, never fabricated; POS mapped to a controlled vocabulary.

**Package:** the SQLite file plus `tileset.json` and `manifest.json`. Size targets: 5–8k words under 2 MB compressed. Semantic versioning (MAJOR = alphabet or tileset change, MINOR = words added, PATCH = metadata). Every save stores `lexiconVersion` and `tileSetVersion`; a mismatch on resume warns the user.

### 12.8 Missing-word suggestions (new)

A closed dictionary will reject real words, especially inflected verbs and prefixed nouns. Policy for v1.0 is headwords only (D2). The rejection toast offers "Suggest this word", which stores the `token_key` and display form locally and uploads it (insert-only, rate-limited) when online. Suggestions feed the curator review CSV. They never enter the live lexicon automatically.

### 12.9 Repository layout

`lexicon-pipeline/` with `data/raw` (gitignored), `data/curated`, `src/` (audit, ingest, normalise, tokenise, derive, tileset, validate, enrich, package), `tests/`, `output/` (lexicon sqlite, `tileset.json`, `manifest.json`), `ATTRIBUTION.md` and a `Makefile`. `make lexicon` is deterministic and fails loudly on T1–T3.

---

## 13. Bot Opponent

Move generation is anchor-based, not subset-permutation brute force (which caps at 2,000 permutations and misses moves).

```
FUNCTION botMove(state):
  FOR each anchor square (adjacent to a tile, or centre if empty):
    compute cross-check sets (units that keep the perpendicular word valid)
    extend left/right (and up/down) through a token-level prefix trie of the lexicon,
      drawing only from the rack (a blank branches over all units)
    score each complete valid play
  IF none: EXCHANGE or PASS
  RETURN choose(candidates, difficulty)
```

- **Tiers:** Easy random from the top 5 with a 20% pass chance; Medium greedy over the top 30% by frequency rank; Hard pure greedy over the full lexicon.
- Time cap about 500 ms on-device, with the token trie precomputed and loaded at launch. GADDAG is an optional optimisation.
- **Property test:** every bot move passes the same `validatePlacement` as human moves.

---

## 14. Async Friend Play (invite link, Supabase)

### 14.1 Model

Asynchronous and turn-based. A player creates a game, shares an invite link or 6-character code through the system share sheet (WhatsApp, SMS, anything), and friends join. Offline, pass-and-play and bot games never touch the backend.

### 14.2 Trust model (decision D4)

- Racks and bag are hidden. The seed and bag live in server-only tables; each player's rack is readable only by that player (row-level security). Clients never receive an opponent's rack or the seed.
- v1.0: client-validated. The client validates and scores; the server enforces turn order and optimistic locking. This is acceptable for casual friend games.
- Later: server-side re-validation using the same shared TypeScript logic package.

### 14.3 Data and calls

| Object | Notes |
|---|---|
| `games` | id, status, turn_number, current_seat, lexicon_version, tileset_version, sparse board (jsonb), scores |
| `game_players` | game_id, user_id (anonymous auth, upgradeable), seat, display name |
| `racks` | game_id, user_id, tiles; RLS: own row only |
| `bag` | game_id, tiles, seed; no client access |
| `moves` | append-only move log |
| RPC `create_game`, `join_game(code)` | Creates the game and invite code; claims a seat |
| RPC `submit_move(game_id, expected_turn, move)` | Locks on turn_number, applies the move, draws replacement tiles server-side, advances the turn |

A stale `expected_turn` returns a conflict; the client refetches and re-validates its pending move.

### 14.4 Flows and lifecycle

- **Invite:** create → share link/code (universal link `…/join/CODE`, store fallback after install keeps the code) → friend joins and claims a seat. Invites expire after 72 hours; the game starts when all seats are filled or the host starts early.
- **Turn:** commit locally → `submit_move` → the server notifies the next player (Expo push) → they open, fetch state and play. Uploads queue offline and retry.
- **Abandonment:** no move for 7 days (configurable) forfeits the game and notifies everyone.
- **Login:** anonymous by default; optional upgrade to email or Apple/Google sign-in so games survive a reinstall.

---

## 15. Persistence & Resume

- Use SQLite (`expo-sqlite`) with transactions; one table for game header, one for placed tiles, one for racks/bag (local games) and one for the move log.
- Save after every committed turn and every provisional placement action.
- Sparse board: list of `PlacedTile`, not a 225-cell array. Store seed (local games), `lexiconVersion`, `tileSetVersion`.
- Resume under a different lexicon or tileset version requires user confirmation.
- Keep the last 20 finished games for replay and stats.

---

## 16. Learning Hooks

- **Post-play card:** a non-blocking bottom sheet after every valid play: the word, English gloss, "Add to my vocabulary". Audio only when `audio_ref` exists (D7). Show the words from bot and opponent plays too, but keep their cards collapsed by default.
- **Learn tab:** all words encountered, searchable, with definition per word and "played" versus "mastered" (self-marked).

---

## 17. Cross-Promotion with the Learning App

- **Learning App → Scrabble:** a Tools-page card (icon, one-liner, screenshot, Download) with a platform-aware deep link and an optional preview of 5–10 example words.
- **Scrabble → Learning App:** a "Learn more Shona" link (universal link, web fallback).
- Nothing in either app depends on the other.

---

## 18. Monetization (post-v1.0)

> Replaced by `02-monetisation-spec.md` (Monetisation Specification v1.0).

No in-app purchases in v1.0. Direction for later: free, ad-light, goodwill-first. If revenue is needed, offer a one-time "Supporter" unlock (supporter badge, cosmetic board and tile themes) rather than a subscription. Never use forced interstitial ads or pay-to-win mechanics. Hints are not in the spec and would need a design review against the learning goals before any hint tokens are sold. Price points should reflect Zimbabwe and South Africa purchasing power, and local payment options should be checked early because app-store billing coverage in Zimbabwe is uncertain.

---

## 19. Edge Cases

| Case | Handling |
|---|---|
| Blank assigned to a token | Capture at placement; store assigned token on the cell |
| Blank on DL/TL | ×0 = 0, no error |
| One-token cross-word | Ignore that axis |
| Placed tiles with an empty gap | Reject (R3); a gap filled by existing tiles is allowed |
| Single tile adjacent to nothing | Reject (R4) |
| Play extends an existing word by one tile | Accept if all words valid |
| Submit with 0 tiles | Reject |
| Exchange more tiles than the bag holds | Reject |
| Bag empties mid-draw | Draw what is available |
| `n'` with curly apostrophe | Normalise to U+0027 |
| Lexicon word unspellable | Build failure (T1/T2) |
| Online move conflict | Refetch, re-validate, resubmit |
| Invitee offline over 7 days | Forfeit and notify |
| App killed mid-turn | Restore from last saved placement state |
| Orientation change | Preserve zoom/pan and rack |
| Lexicon/tileset version mismatch | Warn; confirm before continuing |

---

## 20. Test Plan (Ship Gate)

- **Tokeniser:** T1–T3 hold for 100% of the lexicon; every §3.2 case passes; apostrophe normalisation; l/x/q words never reach the tokeniser.
- **Board:** 8/17/12/24 premium counts; symmetry under reflections and transpose; centre DW; corners TW.
- **Validation:** every reason code has at least 2 cases. Specific cases: single-tile extension of an existing word is valid; bridging play across an existing tile is valid; first move off-centre rejected; disconnected play rejected; multi-word play (main + 2 cross-words) valid; `mpeni`, `nkuni`, `ntene` validate as five-token words.
- **Scoring:** single word, no premium; DW + DL; two DW = ×4; shared-tile premium applies to both words; bingo +50; blank on TL = 0; existing tile on a premium does not re-trigger; `chikoro` on centre + DL matches the tileset-derived value.
- **Integration:** 100 seeded bot-vs-bot games terminate with non-negative scores (except final penalty); save mid-turn, kill, resume, submit gives identical score to an uninterrupted run; bag invariants (T2, T3); record stuck-rack and pass/exchange rates to tune the tileset.
- **Online (when shipped):** create/join round-trip; concurrent submit conflict resolves to a consistent state; opponent rack and seed are not readable by clients; forfeit after 7 days notifies everyone.

---

## 21. Build Order

1. Tokeniser, alphabet, lexicon audit (stage 0).
2. Lexicon bundle, tileset generator, T1–T3 green.
3. Board and premium table with symmetry tests.
4. Validation and scoring in a headless TypeScript logic package.
5. Turn machine, bag, end game.
6. SQLite persistence and resume.
7. Minimal UI: board, rack, submit, rejection toast with Suggest, post-play card.
8. Learn tab.
9. Bot (anchor and trie), then simulation-driven tileset tuning.
10. Cross-promo deep links.
11. Async friend play (Supabase) if D4 says v1.0, otherwise after launch.
12. Store submission.

Steps 1–6 are pure logic with no UI dependency. Do not start the board UI until validation and scoring are green.

---

## 22. Decisions

| # | Decision | Decision (confirmed) |
|---|---|---|
| D1 | Orthography: labialised units (mw, kw…), and whether ts, pf, bv, rw belong | w-combinations are not units; ts, pf, bv in; rw kept pending reviewer |
| D2 | Inflected forms | Headwords only in v1.0, with Suggest-a-word; revisit after launch data |
| D3 | Lexicon licence, curator capacity, size | Open-licence path; size set after the stage 0 audit; a Shona reviewer is required |
| D4 | Async play timing and trust model | Build after the offline core; v1.0 only if the gate is green; client-validated |
| D5 | Blanks | Keep 2 |
| D6 | Final scoring penalty | Standard rack penalties |
| D7 | Audio pronunciation | Not in v1.0 unless a licensed source is found |

---

## Appendix A. If w-combinations stay as units

The alphabet grows to roughly 75 units (the v1.0 list plus `ts`, `pf`). The tileset generator must then give every derived unit at least one tile (T2), so the bag will hold 55–65 distinct units, mostly single copies, with a higher consonant load. Words like `mwana` and `kwete` become playable only with the rare tile, and cannot be spelled from `m` + `w`. Expect the vowel gate and the pass/exchange rate to need retuning.

## Appendix B. Attribution template (ATTRIBUTION.md)

- **Crúbadán:** Kevin Scannell, The Crúbadán Project, CC BY 4.0.
- **Wiktionary / Kaikki:** based on Wiktionary data extracted via Wiktextract, CC BY-SA 3.0.
- **Leipzig:** per Leipzig terms.
- **Curated words:** your licence terms.

## Appendix C. App size target

Total app under 60 MB, including the bundled lexicon under 5 MB.

---

*End of consolidated spec v1.1. The two things that decide success are a clean tile set derived from a vetted lexicon, and a Shona reviewer who signs off the alphabet and the word list.*
