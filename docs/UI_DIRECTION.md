# UI Direction — Shona Word Wars "Zambezi & Msasa" design system

The app uses one visual system called **Zambezi & Msasa**. It takes colours and names from Zimbabwe: Zambezi teal, marigold, Msasa terracotta, Matobo indigo and soapstone cream. Tiles look like carved cream blocks. The goal is a warm, tactile game that is easy to play with one thumb.

> **Rule of thumb:** copy interaction patterns from other word games if they help, but never their assets, logo, art or exact layout. All art, fonts and sounds must be original to this project or carry an open licence. See `IMPROVEMENTS.md` §7.

> **History:** an earlier Phase 5 pass used a green-felt, Scrabble Go-like look and system fonts only. On 2026-12-31 every screen and overlay was restyled to Zambezi & Msasa, and the fonts listed below were bundled. `apps/mobile/src/theme/theme.ts` is the source of truth for token values.

## 1. What makes the look

| Quality | How we get it |
|---|---|
| Soapstone calm | Cream page (`#FAF6F0`) and white cards, with thin warm borders. Dark ink text for high contrast. |
| Strong teal frame | Zambezi teal (`#0F5C5E`) for headers, the game dock, the welcome banner and the handoff screen. |
| One bright action | Marigold (`#FFB703`) for the main button on a screen (NEW GAME, Sign in or sign up, Submit, Pass, I'm Tendai, ready). |
| Warm and cool marks | Terracotta (`#C84B31`) for danger, warnings and TW squares. Matobo indigo (`#4338CA`) for TL squares and avatar discs. |
| Carved tiles | Cream tile face (`#FFF6E5`), warm border and lip (`#DFC393`, `#BA9255`), dark letter. Small pop-in when a tile lands. |
| Clear board | White board shell, cream zones, colour-block premium squares with white labels (`DW` marigold, `TW` terracotta, `DL` teal, `TL` indigo, centre marigold with a star). |
| Simple focus during play | Teal header with a back chevron, score chips, cream board page, white rack and a teal dock. No ads or banners. |
| Bottom-thumb controls | Rack and the main actions sit in the bottom 40% of the screen. |
| Satisfying feedback | Score count-up, tile pop-in and rack refill slide, haptics on phone, dark toast for errors. |

## 2. Tokens

**Colours** (from `apps/mobile/src/theme/theme.ts`)

| Token | Value | Use |
|---|---|---|
| `zambezi` | `#0F5C5E` | Headers, dock, primary buttons, brand band |
| `zambeziDeep` | `#003738` | Splash canvas, deep teal text on light backgrounds |
| `zambeziSoft` | `#D7F2F2` | Soft teal chips and info panels |
| `marigold` | `#FFB703` | Main action buttons, active tab, DW squares |
| `marigoldDeep` | `#C98200` | Warning text and borders, pressed marigold |
| `marigoldSoft` | `#FFF1D0` | Cream tab highlight, soft marigold panels |
| `terracotta` | `#C84B31` | Danger, "Discard saved game", TW squares |
| `terracottaSoft` | `#FFE2DB` | Danger panels |
| `matobo` | `#4338CA` | TL squares, avatar discs |
| `matoboSoft` | `#E0E7FF` | Soft indigo panels |
| `page` (soapstone) | `#FAF6F0` | App background and sheet body |
| `surface` | `#FFFFFF` | Cards, sheets |
| `surfaceLow` | `#F5EFE4` | Board zone and inset areas |
| `surfaceContainer` | `#EFE6D8` | Secondary fills |
| `border` / `outline` | `#D4C6B2` / `#727D7D` | Card and input borders |
| `ink` / `inkSoft` | `#1D2432` / `#4F5866` | Main text and secondary text |
| `tileFace` / `tileBorder` / `tileLip` | `#FFF6E5` / `#DFC393` / `#BA9255` | Carved tile faces and edges |
| `toast` / `toastText` | `#1D2432` / `#FAF6F0` | Dark rejection toast |
| `overlay` | `rgba(0, 55, 56, 0.62)` | Dim layer behind sheets |

The old green-felt names (`felt`, `accent`, `orange`, `gold`, `warn`, `danger` and so on) stay in `theme.ts` as aliases of the new palette, so no screen can drift back to the old colours.

**Type**

- Display and big titles: **Boogaloo** (OFL).
- Body and UI labels: **Capriola** (OFL).
- Scores, numbers, small caps labels and chip counts: **Spline Sans Mono SemiBold** (OFL).
- Icons: **Material Symbols** and **Material Symbols Filled** (Apache 2.0), drawn as ligature text in `Icon.tsx`.
- Font files live in `apps/mobile/assets/fonts/` with `LICENSES.txt`. No new npm packages were added.
- Web loads the fonts with `fetch` + `FontFace` in `src/theme/use-app-fonts.ts` (expo-font failed through the preview proxy origin check). Native loads them with `useFonts` in `src/app/_layout.tsx`. Native loading is not phone-tested yet.

**Shape and motion**

- Tiles: small radius with a hard "lip" shadow. Cards: 18–20 pt radius. Buttons: pill shape. Sheets: 24 pt top corners.
- Press scale 0.96–0.97. Tile pop-in and rack slide are short (about 160 ms). Respect Reduce Motion.
- Each screen has one marigold primary button. Secondary buttons are white with a warm border. Ghost and link buttons are teal text only.

## 3. Shared parts

All screens and game overlays use these parts from `src/components/`:

`AppScreen`, `BottomTabs`, `ChevronRibbon`, `Icon`, `Card`, `Sheet`, `Button`, `Tile`, `Board`, `PremiumSquare`, `ScoreChip`, `Avatar`, `OptionButton`, `Toast`, `OfflineBanner`, `BrandMark`, `FeltBackground`, `ListRow`.

- `ChevronRibbon` is the teal top band with a back chevron and a zigzag marigold edge.
- `Icon` renders a Material Symbols name as a ligature glyph.
- `BrandMark` is the S/W tile pair with the Shona WORD WARS lock-up.

## 4. Board

- 15×15 grid in a white rounded shell. Empty cells are white or cream; the board zone is cream.
- Centre star on (8,8), Double Word. Premium labels use short white text: `DW`, `TW`, `DL`, `TL`.
- In full view cells are small on a phone. Show the first letter in full view and reveal the whole tile unit when zoomed.
- Header shows "Board", the turn line and a white round Fit button. The zoomed view adds "Place at…" and "Zoom 2×" actions.
- Tap a square to zoom in; tap again to place. Double-tap to fit. Drag is also supported.

## 5. Rack and action bar

- Teal dock at the bottom with a white rounded rack tray. Empty slots show a faint inset.
- Tap a tile to select: it lifts slightly. Tap another tile to swap selection.
- Actions sit above or beside the rack with Material Symbols icons and labels: Recall, Exchange, Shuffle, Submit, Tiles remaining.
- `Submit word` is marigold when tiles are placed; with nothing placed it becomes the marigold `Pass ▾` button.

## 6. Header and scores

- During play: teal header with back chevron, "Board", turn line and Fit button. Under it a row of score chips (avatar initials, name, score, active player stands out).
- In sheets and closable overlays: a round dark-teal close button with a white X.
- Pause sits in the header. Tap the score area to see Tiles Remaining.

## 7. Sheets, cards and toasts

- Bottom sheets have 24 pt top corners, a cream body, a teal title band and a drag handle: Blank Picker, Exchange, Boost Tray, Boost Offer, Hint/Spy Reveal, Tiles Remaining, Post-Play Card.
- Post-Play Card: teal header "NICE PLAY!" (or "<Bot> played"), word tiles, the word large, gloss or the honest missing-meaning line, points chip (`+14`), "Open word detail ›", other words formed, and the footer buttons `Add to vocabulary`, `Pass to <name>` (marigold) and `Hide to mini bar`. It folds to a mini bar after 6 seconds and stays until the next action. The note on the card says so.
- Rejection toast: dark ink pill above the dock with a terracotta `!` badge, the message and a dismiss X. For "not in word list" it adds `Suggest this word`.
- Everything that dims the screen has a way to close it. No dead ends.

## 8. Screens outside play

- Welcome: teal top banner with the S/W tiles and WORD WARS, a zigzag edge, then a cream page with a white "Welcome!" card, marigold "Sign in or sign up", white "Play as Guest" and a short guest note.
- Home: teal top bar with avatar, "Guest / Local player" and a round settings button; white logo card with marigold NEW GAME; teal "YOUR TURN" / "NOT YOUR TURN" bands; white game cards with avatar discs and a "YOUR TURN" badge; teal bottom tabs (Home, Learn, Stats, Settings) with marigold active icon.
- Sign in: teal ChevronRibbon, white card for the email-code form, marigold primary button, white guest button.
- Play Mode Select, Player Selection, Settings, Learn, Stats, About, How to Play, Suggest, Wallet, Active Games, Consent, Offline and Version Warning: same cream page, white cards, teal ribbon and one marigold action.
- Results: winner banner, player table, word chips, `Play Again` (marigold), `Share` and `Home`.
- Handoff: full teal screen with the S/W brand, "PASS THE DEVICE TO", a white card with the next player's initials disc, name, hidden-board note and "Player N · Turn N" pill, and a marigold "I'm <name>, ready" button.

## 9. Fonts, sounds, assets

- Fonts: Boogaloo, Capriola, Spline Sans Mono (OFL) and Material Symbols (Apache 2.0). Licences are recorded in `apps/mobile/assets/fonts/LICENSES.txt`.
- Art: the app icon, splash mark, tile faces, board and zigzag ribbons are original shapes and colours made for this app.
- Sounds: short original tones on web. Native audio clips are not bundled yet; Settings says so.
- Keep the app honest: online play, cloud save and multiplayer are not built. Do not show fake opponents as live.

## 10. What to test on a small phone

- 320 pt wide: does every tile show its first letter clearly? Does the rack fit without scroll?
- Can you place a tile at row 1 or row 15 without fighting the edge?
- Is `Submit word` reachable by thumb one-handed?
- Does the post-play card leave enough of the board visible to plan the next turn?
- Do the bundled fonts load on iOS and Android (`useFonts`)?

## 11. Open design questions (from the screens spec)

1. Default input: tap-to-zoom-then-place, or drag-with-offset?
2. Score preview: on by default, or off?
3. Handoff default for 2 players: full handoff, or Quick pass mode on by default?

**Suggested answers:** tap-to-zoom-then-place as default (with drag as an option); score preview off by default; full handoff by default. Prototype and test with real players in Phase 6 before locking.
