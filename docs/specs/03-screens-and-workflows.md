# Shona Scrabble — Screens & Workflows

**Version:** 1.1 · Draft · Aligned with consolidated spec v1.1 and monetisation spec v1.0
**Platform:** iOS + Android (Expo / React Native), portrait-first, phone-optimised.
**App name:** pending; "Shona Scrabble" is a working title.
**Principles:** touch-first (44 pt minimum targets), offline-first, guest-first, thumb-reachable primary actions, minimal chrome during play.

> Transcribed from "Shona Scrabble — Screens & Workflows v1.1.pdf" (13 pages).
> This Markdown copy is the repository reference. In case of doubt, the PDF is the source.

---

## 0. What changed from v1.0

- Facebook removed. Online play uses an invite link or 6-character code (Join with Code, Invite & Lobby). Sign-in is optional and only offered when it helps (saving online games).
- Monetisation screens added: Boost Tray, Boost Offer, Hint/Spy Reveal, Wallet, Ad Consent, plus a Boosts On/Off toggle in setup and a boosts summary in Results.
- Onboarding simplified. No forced carousel or identity choice. First launch goes straight to Home as a silent guest; a one-minute How to Play tour is offered once.
- Board input redesigned. A 15-column board is about 26 pt per cell on a phone, so tap targets need zoom, drag-with-offset, or an accessible placement mode.
- Post-play card reworked to show every word formed, stay until the player is done reading, and cooperate with the handoff.
- Added missing screens: How to Play, Blank Picker, Tiles Remaining, Suggest a Word, Join with Code.
- Fixed rules: six consecutive scoreless turns end the game; no "pinned lexicon"; rejection copy says "not in our word list"; no audio buttons unless a word has audio; NGW is no longer a tile.

---

## 1. Screen Inventory (36)

### Group A — Entry & Identity

| ID | Screen | Purpose | Release |
|---|---|---|---|
| S-01 | Splash | Load word list, create silent guest profile, restore saved game | v1.0 |
| S-02 | How to Play | One-minute interactive tour (tiles are sounds; word-list rule; tap words to learn) | v1.0 |
| S-03 | Sign In / Save Your Games | Optional Apple, Google or email sign-in to keep online games after reinstall | Online |

### Group B — Home & Navigation

| ID | Screen | Purpose | Release |
|---|---|---|---|
| S-04 | Home | Resume or Play, Learn, Stats, token balance, settings | v1.0 |
| S-05 | Play Mode Select | Pass & Play, vs Bot, Friend Game, Join with Code, Active Games | v1.0 |
| S-06 | Active Games | Online games: your turn / waiting | Online |

### Group C — Game Setup

| ID | Screen | Purpose | Release |
|---|---|---|---|
| S-07 | Local Game Setup | Players, names, bots, difficulty, Boosts toggle | v1.0 |
| S-08 | Online Game Setup | Seats (2–4), Boosts toggle, create game | Online |
| S-09 | Invite & Lobby | Code, link, share sheet, who has joined, start | Online |
| S-10 | Join with Code | Enter or arrive with a code; game preview; join | Online |

### Group D — Gameplay

| ID | Screen | Purpose | Release |
|---|---|---|---|
| S-11 | Game Board | Board, rack, scoreboard, actions | v1.0 |
| S-12 | Handoff (overlay) | Pass-and-play: hide board and rack, name the next player | v1.0 |
| S-13 | Exchange Sheet (overlay) | Choose tiles to exchange | v1.0 |
| S-14 | Pause Menu (overlay) | Resume, Tiles Remaining, Exchange, Pass, How to Play, Settings, Abandon | v1.0 |
| S-15 | Blank Picker (overlay) | Choose the unit a blank stands for | v1.0 |
| S-16 | Post-Play Card (overlay) | Words formed, glosses, Add to vocabulary | v1.0 |
| S-17 | Boost Tray (overlay) | The four boosts, uses left, token balance | v1.0 |
| S-18 | Boost Offer (overlay) | Free / token / video / cancel | v1.0 |
| S-19 | Hint & Spy Reveal (overlay) | Hint word with gloss, Word Spy tiles | v1.0 |
| S-20 | Tiles Remaining (overlay) | Bag count and unseen tiles | v1.0 |
| S-21 | Game Over / Results | Scores, penalties, words played, boosts used | v1.0 |

### Group E — Learning

| ID | Screen | Purpose | Release |
|---|---|---|---|
| S-22 | Learn (Word List) | Searchable list of words encountered | v1.0 |
| S-23 | Word Detail | Definition, tokens, example, mastered/favourite, audio only if available | v1.0 |
| S-24 | Suggest a Word | Send a rejected word for curator review | v1.0 |

### Group F — Profile & Settings

| ID | Screen | Purpose | Release |
|---|---|---|---|
| S-25 | Stats | Games, win rate, best play, words learned | v1.0 |
| S-26 | Settings | Sound, haptics, play options, ads, account, versions | v1.0 |
| S-27 | About / Licences | Attribution, versions, privacy, cross-promo | v1.0 |
| S-28 | Wallet | Token balance, ways to earn, history; buying later | v1.0 (buy in v1.1) |
| S-29 | Account Link (placeholder) | Link to the Learning App | v1.1+ |

### Group G — System & Edge States

| ID | Type | Purpose | Release |
|---|---|---|---|
| S-30 | Resume Prompt (modal) | Resume or discard the saved local game on launch | v1.0 |
| S-31 | Word List Version Warning (modal) | Saved game was made with a different word list or tile set | v1.0 |
| S-32 | Offline Banner | Offline: local play only; videos unavailable | v1.0 |
| S-33 | Rejection Toast | Specific reason for an invalid play | v1.0 |
| S-34 | Sync Conflict (toast) | "Updating game…" after a turn conflict | Online |
| S-35 | Game Ended Notice | Forfeit, expiry or cancellation | Online |
| S-36 | Ad Consent | Privacy choices before the first video; reachable from Settings | v1.0 |

**Totals:** 20 full screens and 16 overlays, modals, sheets, toasts and banners.

---

## 2. Navigation Map

```
S-01 Splash ──► S-04 Home (silent guest on first run)
S-04 ├─ first-run card ─────────► S-02 How to Play
     ├─ Resume ─► S-30 ─────────► S-11 Board
     ├─ Play ───► S-05 Mode Select
     │            ├─ Pass & Play / vs Bot ─► S-07 ─► S-11
     │            ├─ Friend Game ─► S-08 ─► S-09 Lobby ─► S-11
     │            ├─ Join with Code ─► S-10 ─► S-09 / S-11
     │            └─ Active Games ─► S-06 ─► S-11
     ├─ Learn ─► S-22 ─► S-23 ─► S-24
     ├─ Stats ─► S-25
     ├─ Token chip ─► S-28 Wallet
     └─ Settings ─► S-26 ─► S-27 · S-03 · S-36 · S-02 · S-29
S-11 Board ├─ S-12 Handoff · S-13 Exchange · S-14 Pause · S-15 Blank Picker
           ├─ S-16 Post-Play Card ─► S-23
           ├─ S-17 Boost Tray ─► S-18 Offer ─► S-19 Reveal
           ├─ S-20 Tiles Remaining
           ├─ S-33 Rejection Toast ─► S-24 Suggest a Word
           └─ S-21 Results ─► Play Again · Share · Home
```

Saved-game warnings (S-31) appear only on the Resume path.

---

## 3. Workflows

### WF-1 First launch

1. S-01 Splash loads the word list, creates a local guest profile and sets the first-run flag.
2. S-04 Home appears with a dismissible card: "New to Shona tiles? Take the 1-minute tour."
3. The first time the player taps Play, offer the tour once (Skip is always visible). The tour is also in Settings.

**Rules:** guest play is never blocked; there is no sign-in step; nothing asks for an account until an online game needs one.

### WF-2 Returning launch

1. S-01 loads the word list and the saved local game, if any.
2. If a game is saved: S-30 Resume Prompt over Home (Resume / Later). Resume goes to S-11, restored mid-turn including provisional tiles.
3. If online is enabled and the device is online, fetch active games in the background and badge Home.

### WF-3 Start a local or bot game

1. S-04 → Play → S-05 → Pass & Play or vs Bot → S-07.
2. Set players (2/3/4), names (defaults Player 1…), bot toggle and difficulty (default Medium).
3. Boosts toggle: default On for bot games, Off for pass-and-play. Helper text: "Hints and extras, equal for every player."
4. Start Game creates the game and opens S-11.

**Rule:** only one local game can be in progress. If one is saved, starting a new one asks "Resume it, or discard and start new?"

### WF-4 Create an online game

1. S-05 → Friend Game → S-08: choose seats (you plus 1–3 friends) and the Boosts toggle (default Off).
2. Create game. A silent anonymous account is made if needed.
3. S-09 Invite & Lobby shows the 6-character code, the link, a Share button (native share sheet: WhatsApp, SMS and the rest), who has joined, and a 72-hour expiry.
4. The game starts when every seat is filled, or the host taps Start with two or more joined. Cancel closes the invite.
5. Optional: a "Save your games" prompt (S-03) once, after the first online game is created.

### WF-5 Join an online game

1. A link opens the app (store first if not installed; the code survives install), or the player taps Join with Code in S-05 and types it.
2. S-10 previews the host, seats filled and Boosts On/Off. Join claims a seat.
3. Errors: code not found, game full, invite expired, game already started.

### WF-6 Take a turn

1. S-11 opens with the whole board in view and a 7-slot rack.
2. **Place by tap:** tap a rack tile, then tap the board. In full view, the first board tap zooms to 2× around that spot without placing; the next tap places. When zoomed, one tap places.
3. **Place by drag:** a ghost tile floats 48 pt above the finger, the target cell highlights, and the board auto-pans near its edges. Release to place.
4. After the first placement the camera stays zoomed and follows the word line. Double-tap or the fit button returns to full view.
5. A blank opens S-15 before it lands. Long-press a placed tile to pick it up; Recall returns all provisional tiles.
6. Submit validates in under 50 ms.
   - **Valid:** 200 ms input freeze, score animation, S-16 Post-Play Card, refill animation, then the next player or the bot.
   - **Invalid:** WF-7.
7. With no tiles placed, the primary button reads **Pass ▾**. Tapping it opens **Exchange tiles / Pass turn**, so both stay in the thumb zone.

### WF-7 Invalid play and suggest a word

1. S-33 Rejection Toast names the specific problem and the failing word is outlined in amber for about 1 second.
2. Tiles stay placed; no turn is lost.
3. For a word not in the list, the toast shows **Suggest this word**, which opens S-24 pre-filled. The toast stays up for 6 seconds or until dismissed when it has an action.
4. The player adjusts, recalls, or resubmits.

| Reason | Copy |
|---|---|
| Not in lexicon | '[word]' isn't in our word list |
| Not in a line | Tiles must be in one row or column |
| Gap | There's a gap between your tiles |
| Off centre | The first word must cover the centre star |
| Disconnected | Your word must connect to tiles on the board |
| Too short | Words need at least 2 tiles |

### WF-8 Pass-and-play handoff

1. A valid play commits and S-16 appears with a **Next** button.
2. Next opens S-12: board and rack hidden, "Pass the device to [Name]", and a large "I'm [Name], ready" button.
3. Tapping ready reveals the board and the new player's rack.

**Rules:** the board and rack are hidden during handoff; Settings has **Quick pass mode**, which skips S-12 and auto-continues after the card; Word Spy is unavailable in pass-and-play.

### WF-9 Exchange and pass

1. Pass ▾ → Exchange tiles opens S-13 (also available in S-14): tile grid with checkboxes, bag count, and "Exchange N tiles", disabled when 0 or more than the bag holds.
2. Confirming returns the tiles, reshuffles, redraws and ends the turn.
3. Pass ends the turn after a confirm. Six consecutive scoreless turns end the game; a progress hint appears from the fourth ("2 more scoreless turns end the game").

### WF-10 Use a boost

1. Tap ⚡ Boosts in the action bar. It is hidden when Boosts are Off.
2. S-17 lists Hint, Quick Word, Word Spy and Swap a Tile with uses left (for example "Hint · 2 left"), the free-hint badge and the token balance. Eligibility is checked when the tray opens; an ineligible boost is disabled with a reason.
3. Choosing a boost opens S-18: Use free Hint (if available) / Use 1 token / Watch a video / Cancel. A data note sits by the video option. If no video is available, only the token option remains; with no tokens either, link to S-28 "Earn tokens by playing."
4. After the reward, the result is applied:
   - **Hint:** S-19 shows the word's tiles in rack order with the English gloss. "Show where" is a second use and highlights the anchor square.
   - **Quick Word:** tiles animate onto the board, the turn commits normally, and S-16 appears.
   - **Word Spy:** pick an opponent if there are several; S-19 shows 3 tiles, and the revealed tiles stay as a chip row on the scoreboard until your turn ends.
   - **Swap a Tile:** pick one rack tile, confirm, the new tile is highlighted, and the turn continues.
5. A failed video shows "Video couldn't load — use a token instead?" and charges nothing.

### WF-11 Game over

1. A valid play or the scoreless limit ends the game; final scoring runs.
2. S-21 shows the winner, a visible rack-penalty breakdown, words played (tap → S-23), and boosts used by each player.
3. Buttons: Play Again (primary), Share (image card via native share sheet), Home. Online games add Rematch.

### WF-12 Learning

- S-16 lists every word formed. The main word is expanded with gloss; cross-words are chips. Tap a chip or the word for S-23. "Add to vocabulary" toggles to ✓ Added.
- S-22 has search and filter chips (All / Played / Mastered / Favourites). Empty state: "Play a game to start collecting words." Home shows a words-learned count.
- S-23 shows the word, tokens, part of speech, definition, example, Mastered and Favourite toggles. The audio button appears only when the word has audio.

### WF-13 Resume after app kill

1. S-30 shows mode, players, turn number and time since last play.
2. Resume restores S-11 exactly. Discard asks for a second confirm.
3. Version check: if the word list changed, S-31 warns "Some words may be accepted or rejected differently" with Continue or Discard. If the tile set changed (alphabet change), the game cannot resume: S-31 offers Discard only.

### WF-14 Online turn notification

1. Tapping a push or link opens `{appscheme}://game/{gameId}` from cold start.
2. Fetch the game. Success opens S-11; an error shows a toast and S-06.
3. If the player is in another game, ask "You have a pending turn in [Name]'s game. Switch now?" with a deferral.
4. A conflict shows S-34; the client refetches and re-validates the pending move.

### WF-15 Active online games

S-06 has "Your turn" (highlighted) and "Waiting" sections; each row shows avatar or initials, name, score, last played. Tap opens S-11; swipe offers Forfeit with confirm; pull to refresh; offline shows S-32 and the cached list. S-35 explains forfeits and expiry.

### WF-16 Settings, consent and wallet

- S-26: sound, haptics, Quick pass mode, auto-continue after play card (off by default), score preview (optional, see §7), videos on Wi-Fi only, Ad privacy choices (opens S-36), notifications, account (Guest / Save your games), word list and tile set versions, How to Play, Wallet, Learn more Shona, About.
- S-36 appears before the first video where required and stays reachable from Settings.
- S-28 shows balance, how to earn (daily game, 10 words added), history, and a disabled Buy section until v1.1.

---

## 4. Key Screen Specs

### S-04 Home

| Region | Content |
|---|---|
| Top bar | Logo, token chip (opens S-28), settings gear |
| Hero | Resume (if a game exists) or Play, in the bottom 40% (thumb zone) |
| Row | Learn (words count) · Stats · Active Games (turn badge, online only) |
| First-run | Dismissible "Take the 1-minute tour" card |
| Footer | "Learn more Shona" banner, dismissible per session |

Reserved: a Daily row for future game modes.

### S-05 Play Mode Select

Large cards: Pass & Play (2–4 players, one device), vs Bot, Friend Game (play at your own pace), Join with Code, Active Games (hidden at 0).

### S-11 Game Board

```
┌──────────────────────────────────┐
│ P1 42 · P2 38 · Tiles 62 ⏸       │ scoreboard, tap = Tiles Remaining
├──────────────────────────────────┤
│ [15×15 BOARD]                    │ pinch to zoom, double-tap = fit
├──────────────────────────────────┤
│ [a][ch][i][ ][k][o][r]           │ rack: 7 slots
├──────────────────────────────────┤
│ [Recall] [Shuffle] [⚡] [Submit] │ action bar
└──────────────────────────────────┘
```

- The rack has exactly 7 slots; Shuffle lives in the action bar.
- Submit is the primary button. With 0 tiles placed it becomes **Pass ▾**.
- Tiles with multi-letter units render as one tile in a condensed font, with the point value as a corner subscript. In full view, cells are small; tile text reads fully once zoomed.
- Premium squares carry subtle ×2 / ×3 marks. Blanks show an outline with the assigned unit in lighter type.

### S-15 Blank Picker

Grid of every unit in the tile set, grouped as vowels, consonants, digraphs, trigraphs and n'. Selection preview at top; confirm places it. The assignment can be changed by long-press before submit.

### S-16 Post-Play Card

- **Expanded state:** main word, pronunciation only if known, English gloss, points, chips for other words formed, and Add to my vocabulary.
- It collapses to a mini bar after about 6 seconds but never disappears by itself; it persists until the player taps Next or starts the next turn. In bot games the bar stays visible during the bot's turn, and the bot's words appear as chips with glosses.
- In pass-and-play the handoff waits for Next. Quick pass mode auto-continues after 3 seconds.

### S-17 / S-18 / S-19 Boost screens

- **S-17 rows:** icon, name, one-line effect, uses left, state (available or reason disabled).
- **S-18:** boost name and effect, then up to three actions (free, token with balance, video with a small data note) and Cancel.
- **S-19:** for Hint, tile chips in rack order and the gloss; for Word Spy, three revealed tile chips and the opponent's name.

### S-20 Tiles Remaining

Bag count plus a grid of unseen units (not on the board and not in your rack) with counts. Opened from the scoreboard or S-14.

### S-21 Results

Winner banner; per-player score with rack penalty or bonus lines; words played; boosts used per player; Play Again, Share, Home (and Rematch online).

### S-24 Suggest a Word

Pre-filled word, optional note on meaning, Send. Stores locally and uploads when online; confirms with a toast. Never adds to the live word list automatically.

### S-28 Wallet

Balance, earn rules (daily game, learning grants, welcome tokens), history list, and a Buy section that is disabled until v1.1.

---

## 5. System and Overlay States

| State | Behaviour |
|---|---|
| S-30 Resume | Only on launch; "Pass & Play · Turn 14 · 2 hours ago"; Discard needs a second confirm |
| S-31 Version warning | Word list changed: Continue or Discard. Tile set changed: Discard only |
| S-32 Offline | Thin banner "Offline — local play only"; video option hidden or disabled; token route stays |
| S-33 Toast | Appears above the action bar, names the failure, tap to dismiss, never blocks input |
| S-34 Conflict | "Updating game…"; auto-dismisses after refetch; re-applies a still-valid move |
| S-35 Ended | Explains forfeit, expiry or cancellation and offers Rematch or Home |
| S-36 Consent | Shown before the first video where required; later reachable from Settings |

---

## 6. Cross-Screen Rules

| Rule | Applies to |
|---|---|
| Back gestures never silently lose a turn; confirm "Discard placement?" | S-11, S-14 |
| No ad or video offer appears until the boost is confirmed eligible | S-17, S-18 |
| Handoff hides the board, the rack and any Word Spy reveal | S-12 |
| Post-play card never blocks the next player's turn | S-16 |
| Resume prompt shows only on launch | S-30 |
| Online sync runs in the background and never blocks local play | S-11, S-06 |
| Guests can use every screen; online screens ask for an anonymous account silently | S-08–S-10 |
| Boost UI is hidden when Boosts are Off for the game | S-11, S-17 |
| Deep links open the right game or word from cold start | All entry points |

---

## 7. Accessibility and Mobile Considerations

| Area | Requirement |
|---|---|
| Tap targets | 44 × 44 pt for buttons and rack tiles; board cells meet this after zoom |
| Screen reader | Each tile announces its letters, points and position; board cells announce row and column |
| Accessible placement | Select a rack tile, then use "Place at…" with row and column steppers or directional focus, so placement never depends on precise tapping |
| Colour | Validation uses icon plus text, never colour alone |
| Text scaling | Cards and Word Detail follow system text size |
| Motion | Respect Reduce Motion |
| Haptics | Optional; light on place, success on submit |
| Score preview | Optional setting that shows the score of the current placement (points only, never validity); default off |
| Orientation | Portrait first; landscape later |

---

## 8. Build Order for Screens

1. S-01, S-04 (silent guest, placeholder Play).
2. S-07 → S-11: the core playable loop.
3. S-33, S-12, S-16, S-15, S-13, S-14: completes local UX.
4. S-21 closes the game loop.
5. S-22, S-23, S-24: first learning hook and the suggest-a-word loop.
6. S-25, S-26, S-27, S-02 (tour), S-20.
7. S-05 with bot setup: solo play.
8. S-30, S-31: resume and version safety as persistence matures.
9. Boost screens S-17, S-18, S-19, S-28, S-36 once the ad SDK and wallet exist (test ads first).
10. Online S-03, S-06, S-08, S-09, S-10, S-34, S-35 in v1.0 only if decision D4 allows, otherwise v1.1.
11. S-29 with Tier 2 linking.

---

## 9. Open Design Questions

1. Default input: tap-to-zoom-then-place, or drag-with-offset? Prototype both and test on a small phone.
2. Score preview: on by default, or off? It helps beginners but may spoil the discovery.
3. Handoff default for 2 players: keep the full handoff, or default Quick pass mode on?

*End of Screens & Workflows v1.1.*
