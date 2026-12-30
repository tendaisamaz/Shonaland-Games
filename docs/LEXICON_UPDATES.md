# Lexicon Updates — Design

**Question:** can the app keep the Shona word list up to date after release?
**Answer:** yes. Treat the lexicon as **versioned data**, not as part of the app code.

The app reads words only from a lexicon file. The file has a version and can be replaced when a newer one is ready. The app code does not change when words are added.

## 1. Rules from day one

1. **The lexicon is data.** The app ships with a bundled baseline file. It never hard-codes a word list in code.
2. **Every lexicon build has a version.** Use `MAJOR.MINOR.PATCH`:
   - `MAJOR` — the alphabet or tile set changes, or a word is removed. This is a planned release. It is a breaking change.
   - `MINOR` — words are added only. The tile set stays frozen. Old saved games stay valid.
   - `PATCH` — glosses, parts of speech, examples or other metadata change only. The tile set stays frozen.
3. **Every saved game stores its lexicon version and tile set version.** The spec already requires this (§7, §15). We use it to resume safely.
4. **Updates are separate from app releases.** A word-list update does not need a new store build, unless the app needs a new feature or a new lexicon schema.
5. **Words are checked at build time.** The pipeline must pass T1–T3 and the curator gate before it can publish a new lexicon. The app must not accept an unchecked lexicon.

## 2. What the lexicon package holds

Each published lexicon build has three files:

| File | Purpose |
|---|---|
| `lexicon.sqlite` | The word list, glosses, parts of speech, frequency ranks and metadata (`words`, `lexicon_meta`). |
| `tileset.json` | Tile counts and points for every unit in the derived alphabet. |
| `manifest.json` | Version, hashes, build date, word count, licence, attribution link, minimum app version and download URL. |

The manifest is small. The app can fetch it often. The SQLite file is larger. The app downloads it only when a newer version exists.

### 2.1 Tile set stays frozen for normal word updates

Normal word updates must not change how the game plays. The tile bag, tile counts and tile points come from the words (spec §5.2). If we rebuild them on every update, the bag and points will shift under the players.

- A `MINOR` or `PATCH` update never rebuilds the tile set. It keeps the same `tileSetVersion`. Only words, glosses, parts of speech, frequency ranks and other metadata change.
- Every word added in a `MINOR` update must use only units that already exist in the alphabet and tile set. Then the frozen bag can still spell it, and invariant T2 stays true.
- We rebuild a tile set only in a planned `MAJOR` release. Before we lock that release, we run:
  - T1: every word tokenises and every token is in the derived alphabet.
  - T2: every unit in the derived alphabet has at least one tile.
  - T3: the bag gates hold (100 tiles, vowel share 38–45%, at least 2.5 vowels per rack, 1–14 tiles per unit).
  - Bot-vs-bot simulation: check pass and exchange rates, and tune tile counts only inside the spec §5.4 gates.
- After the `MAJOR` release is locked, the new tile set is frozen again until the next planned rebuild.

## 3. How the app updates

1. **Bundled baseline.** The app installer contains one lexicon version. First launch works with no network.
2. **Check.** At launch, or when the player opens Settings / About, the app fetches `manifest.json` from a stable HTTPS URL. This check runs in the background. It never blocks play.
3. **Decide.**
   - Same version, or the app has a newer one: do nothing.
   - Newer `MINOR` or `PATCH`: download when on Wi-Fi (or when the player taps "Update word list"). The tile set stays the same.
   - Newer `MAJOR`: show a clear message. The tile set or alphabet may have changed. Ask the player to update the app if the manifest needs a newer app version. Otherwise offer the new lexicon after current games end.
4. **Verify.** Check the SHA-256 hash and the schema version before use. A bad or partial download is deleted. The working copy stays in place.
5. **Swap safely.** Write the new file to a temporary path, verify it, then move it into place in one step. Keep the previous file for saved games.
6. **Use.** New games use the newest valid lexicon. A saved game can resume on the exact version it started with. If that file is gone and the versions differ, show screen S-31 (Version Warning) and ask the player to confirm before continuing.

The update layer needs only a manifest URL and storage permission on the device. We can host the files on Supabase Storage or any static HTTPS host. The app stores the URL in one config file.

## 4. What a lexicon update can and cannot change

| Change | Needs app update? | Saved game effect |
|---|---|---|
| Add words | No | None |
| Fix a gloss, part of speech or example | No | None |
| Add a new source or frequency rank | No | None |
| Remove a word | No, but new `MAJOR` | Board may hold a word that is no longer valid. Warn on resume. |
| Rebuild the tile set (counts or points) | No, but new planned `MAJOR` | Old game scores may not match. Warn on resume. |
| Normal word update (`MINOR` or `PATCH`) | No | Tile set is frozen; the bag and points do not change. |
| Change the alphabet (add or remove units) | Yes | New `MAJOR`; the app needs a new build. |
| Change the database schema | Yes | Bump the manifest `schemaVersion`; older apps ignore the new file. |

## 5. The full update loop

```
Player suggests a word / reports a problem
        │
        ▼
Suggestions table (Supabase, insert-only)
        │
        ▼
Curator review CSV (tools/lexicon-pipeline/output/curator-review-*.csv)
        │
        ▼
Shona reviewer fills review_decision, review_pos, review_gloss, review_note
        │
        ▼
Lexicon pipeline build: clean → tokenise → derive → tileset → T1–T3 → package
        │
        ▼
New lexicon.sqlite + tileset.json + manifest.json (new version)
        │
        ▼
Publish to the HTTPS manifest URL
        │
        ▼
App checks manifest → downloads → verifies → swaps
```

The reviewer fills a CSV. A script reads the CSV, takes only rows marked `accept` or `fix`, and applies merges. The pipeline then builds a new version. No hand editing of the app or its database is needed.

## 6. What we build, in order

| Step | Where | Status |
|---|---|---|
| Version compare, update class, minimum app check, lexicon lookup | `packages/core/src/version.ts`, `lexicon.ts` | Added now |
| Keep the tile set frozen in `MINOR`/`PATCH` builds; rebuild it only in planned `MAJOR` builds | `tools/lexicon-pipeline` (package and validate steps) | Phase 3 |
| Run T1–T3 and bot-vs-bot simulation before locking a new tile set | `tools/lexicon-pipeline` + `packages/engine` | Phase 3 and Phase 9 |
| Manifest schema and validation | `packages/core` + pipeline `package.ts` | Next, with Phase 3 |
| Pipe `review_decision` into the pipeline build | `tools/lexicon-pipeline` | Phase 3 |
| Local lexicon store in SQLite (bundled + downloaded files, swap, keep previous) | `packages/engine/src/lexicon-store.ts` | Done — Phase 4 |
| Manifest check and update UI (Settings / About and a small prompt) | `apps/mobile` | Phase 5–8 |
| Publish step: upload lexicon package and manifest | `tools/lexicon-pipeline` | Phase 12 |

## 7. Limits

- A game saved on an old `MAJOR` lexicon may use words that the new lexicon removes. We warn the player and let them finish with the old file if it is still on the phone.
- Online games (v1.1) must use one lexicon version per game. The server stores the version in the game row. No mid-game swaps.
- We still need the open-licence sources and the Shona reviewer before a lexicon can be published. The update system does not remove that gate. It makes each later review cycle much faster.
