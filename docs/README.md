# Shona Word Wars — Documentation

This folder holds the product specifications and the build plan for the Shona Word Wars word game.

| Document | What it is |
|---|---|
| [specs/01-consolidated-spec.md](specs/01-consolidated-spec.md) | Core rules: alphabet, tokeniser, board, tiles, turn machine, validation, scoring, lexicon pipeline, bot, online play, persistence, tests, decisions D1–D7 |
| [specs/02-monetisation-spec.md](specs/02-monetisation-spec.md) | Boosts, tokens, rewarded ads, fairness, technical design, decisions M1–M6 |
| [specs/03-screens-and-workflows.md](specs/03-screens-and-workflows.md) | 36 screens (S-01 to S-36), navigation map, 16 workflows (WF-1 to WF-16), accessibility |
| [BUILD_PLAN.md](BUILD_PLAN.md) | Phase-by-phase build plan, steps, exit gates and the progress tracker |
| [IMPROVEMENTS.md](IMPROVEMENTS.md) | Suggested changes and open risks found while reading the specs and the repo |
| [UI_DIRECTION.md](UI_DIRECTION.md) | Visual direction: the "Zambezi & Msasa" design system — colours, fonts, shared parts and screen rules |
| [ONLINE_PLAY_PLAN.md](ONLINE_PLAY_PLAN.md) | Approved plan for online friend games: server-owned games, invite codes and share links, silent guest accounts, push notices and phases |

## Source PDFs

The specs were transcribed from these attached PDFs:

- Consolidated Specification v1.1 (19 pages)
- Monetisation Specification v1.0 (9 pages)
- Screens & Workflows v1.1 (13 pages)

> The source PDFs used the earlier working title. The app is now named **Shona Word Wars**.


The Markdown copies are for search and version control. If the two disagree, the PDF wins.

## Short summary of the product

- A Shona-language tile word game for iOS and Android, built with Expo / React Native.
- Two players or more: offline pass-and-play (2–4 players), bot opponent, and later async friend games with an invite code.
- 15×15 board, 7 tiles per rack, 100 tiles (98 unit tiles + 2 blanks).
- The alphabet has 49 units: 22 single letters, `n'`, and 26 combinations. Longest-match tokenisation.
- The tile bag is generated from the lexicon, not hand-set.
- v1.0 is offline-first and guest-first. No in-app purchases. Rewarded-ad boosts and earned tokens come in v1.0 (monetisation spec). Supabase-backed async play is built only if the offline core passes its gate (D4).
- A bundled Shona lexicon (SQLite) is the word list. Every play is validated and scored on device.
- A learning loop: a post-play card and a Learn tab collect the words you meet.
- Key release blocker: dictionary licensing. See [IMPROVEMENTS.md](IMPROVEMENTS.md).
