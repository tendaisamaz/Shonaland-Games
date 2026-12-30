# UI Direction — Shona Word Wars visual direction (Scrabble Go reference)

The goal is to make Shona Word Wars **feel** close to Scrabble Go: tactile, bright, easy to play with one thumb. This file turns that goal into concrete design rules for the build.

> **Rule of thumb:** copy the *patterns* (how it behaves), not the *assets* (what it looks like). All art, fonts, sounds and names must be original to this project. See `IMPROVEMENTS.md` §7.

> **Phase 5 restyle (2026-12-30):** The app shell now follows the reference screenshots closely with original art: green felt background with faint tile shapes, glossy cream tiles, colourful premium squares on a pale blue board, green header and bottom bar, bold rounded buttons, orange main actions and large white sheet options. The app name is **Shona Word Wars**. The token values below are the first-pass warm-paper idea; `apps/mobile/src/theme/theme.ts` is the current source of truth.

## 1. What makes the Scrabble Go feel

| Quality | How we get it |
|---|---|
| Tactile tiles | Tiles look like small physical blocks: soft bevel, light top edge, slight shadow, warm cream face, dark letter. Press = lift up and slightly grow. Place = drop with a small bounce. |
| Warm wooden board | Dark-to-mid wood board frame, muted green/teal cells, subtle wood grain. Premium squares use clear, repeated icon marks (×2, ×3, star for centre). |
| Clean play focus | During play, only the board, scoreboard, rack and action bar are on screen. No ads, no banners, no menu chrome. |
| Bottom-thumb controls | The rack and the primary button (Submit / Pass ▾) sit in the bottom 40% of the screen. |
| Clear scores | A compact scoreboard strip at the top: player chip, name, score, active player glow. Tap it to see tiles remaining. |
| Satisfying feedback | Score count-up, tile slide from rack to board, glow on premium hit, short haptic on place and submit. |
| Calm colour palette | Warm cream background, forest green accent, amber for warnings. Not many colours at once. |

## 2. Visual tokens (first pass)

These are starting values for `theme.ts` in Phase 5. Tune on a real phone.

**Colours**

| Token | Value | Use |
|---|---|---|
| `bg` | `#F5F1E8` | App background |
| `surface` | `#FFFDF8` | Cards and sheets |
| `boardFrame` | `#6B4A2F` | Wood frame |
| `boardCell` | `#4F8A6B` | Empty board cell |
| `boardCellAlt` | `#5A9676` | Light checker variation |
| `premiumDW` | `#E8A598` | Double Word square |
| `premiumTW` | `#D46A5A` | Triple Word square |
| `premiumDL` | `#A8C8E8` | Double Letter square |
| `premiumTL` | `#6D9FD4` | Triple Letter square |
| `tileFace` | `#F7E9C8` | Tile face (cream) |
| `tileEdge` | `#D9C393` | Tile bevel edge |
| `tileInk` | `#2A2118` | Tile letter |
| `accent` | `#2F6F4F` | Primary buttons, active state |
| `warn` | `#C9802A` | Rejection highlight, amber outline |
| `danger` | `#A33B32` | Reject / abandon |
| `muted` | `#7A7266` | Secondary text |

**Type**

- Tile letters: a strong geometric sans (for example system bold, or a bundled open font with a Shona-friendly Latin set — check that `dzv`, `tsv`, `n'` render well). Use a condensed variant for multi-letter units.
- UI text: system font, 14–18 pt, one heading size per screen.

**Shape and motion**

- Tile radius: 6–8 pt. Buttons: 10–12 pt. Sheets: 20 pt top corners.
- Press scale 0.96, lift 2 pt. Drop animation 120–160 ms. Score count-up 300 ms.
- Respect Reduce Motion: replace bounce and slide with a quick fade.

## 3. Board

- 15×15 grid. Column labels A–O on the frame, row numbers 1–15 on the side (small, low contrast).
- Centre star on (8,8), Double Word.
- Premium text uses ×2 / ×3 marks. Keep them subtle so the tiles read first.
- In full view, cells are about 26 pt wide on a phone. That is too small to show full multi-letter tokens. Show the first letter in full view and reveal the whole unit on zoom (the spec says the same: "tile text reads fully once zoomed").
- Tile drop: the tile lifts from the rack, a soft shadow falls on the board, then it lands with a tiny bounce and a click sound (if sound is on).

## 4. Rack and action bar

- Seven slots in a rounded wooden tray. Empty slots show a faint inset.
- Tap a tile to select: it lifts slightly and a halo appears. Tap another tile to swap selection.
- Action bar below the rack: `Recall`, `Shuffle`, `⚡ Boosts`, `Submit`. `Submit` is the green primary button; when nothing is placed it changes to `Pass ▾`. `Boosts` is hidden when boosts are off.
- Shuffle animates the tiles moving to new slots.

## 5. Scoreboard

- Thin strip at the top under the safe-area inset.
- Each player: small avatar (initials circle), name, score. Active player has an underline or soft glow.
- In the middle or at the end: `Tiles 62` chip — opens S-20 Tiles Remaining.
- Pause `⏸` at the corner — opens S-14.

## 6. Sheets, cards and toasts

- Bottom sheets with rounded top corners and a drag handle: Blank Picker, Exchange, Boost Tray, Boost Offer, Hint/Spy Reveal, Tiles Remaining.
- Post-Play Card: rises from the bottom, shows the word large, gloss below, word chips in a row, and "Add to vocabulary". Collapses to a slim bar after 6 seconds (never disappears). Has a `Next` button.
- Rejection toast: a short dark pill above the action bar with an icon and text. For "not in word list" it includes a `Suggest this word` button.
- Everything that dims the screen must have a way to close it. No dead ends.

## 7. Screens outside play

- Home: warm cream background, logo top-left, token chip and gear top-right, a big green `Play` button low on screen, a row of 3 round shortcut buttons (Learn, Stats, Active Games).
- Play Mode Select: large cards with an icon, a title and one line of description. `Pass & Play`, `vs Bot`, `Friend Game`, `Join with Code`.
- Results: winner banner with confetti (short, optional per Reduce Motion), table of players and scores, word chips, buttons `Play Again` (primary), `Share`, `Home`.

## 8. Fonts, sounds, assets

- Bundle only open-licence fonts (for example OFL fonts) and record the licence in `ATTRIBUTION.md`.
- Make original tile and board textures (can be generated with simple gradients and noise; no copied art).
- Sounds: short original or CC0 click, drop, score, win sounds. Respect the sound setting.
- App icon and splash: own design, not the Scrabble Go style mark.

## 9. What to test on a small phone

- 320 pt wide: does every tile show its first letter clearly? Does the row fit without scroll?
- Can you place a tile at row 1 or row 15 without fighting the edge?
- Is `Submit` reachable by thumb one-handed?
- Does the post-play card leave the board visible enough to plan the next turn?

## 10. Open design questions (from the screens spec)

1. Default input: tap-to-zoom-then-place, or drag-with-offset?
2. Score preview: on by default, or off?
3. Handoff default for 2 players: full handoff, or Quick pass mode on by default?

**Suggested answers:** tap-to-zoom-then-place as default (with drag as an option); score preview off by default; full handoff by default. Prototype and test with real players in Phase 6 before locking.
