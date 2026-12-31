# Pandora Bingo — Beta-Readiness Dev Plan

**Goal:** Public beta by ~June 2027 — wider invite-only testing on the current Railway-hosted PWA. No app store, no managed auth, no prize infrastructure; that's the separate, decoupled Rewrite track documented in `README_pandora-bingo.md`.

> **Timeline note (2026-11-27):** the original target was December 2026; Dre postponed the public beta by 6 months (new target ~June 2027). The open items below are unchanged — this only relaxes the deadline pressure on the on-device verification backlog, not the work itself.

**Plan created:** September 2026
**Status legend:** 🔲 Not started · 🔶 In progress · ✅ Done

> **Claude Code:** read this file (and `README_pandora-bingo.md`) in full before starting any session on this track. At the end of every session, before ending: (1) update the status marker on the session(s) you touched, and (2) append a dated entry to the **Delivery Log** at the bottom summarizing what shipped, what's still open, and any follow-ups for the next session.

---

## Context — September 2026 fire-pit playtest

First real-world outdoor multiplayer test. Spotify connection failed; mic detection fallback worked fine on its own. This is the source of the session plan below.

**Critical / blocking**
- "Join Room" button rendered as visually disabled on mobile even when it should have been active
- "Confirm Selection" button (bottom of the pick screen) was covered by the phone's OS home/back gesture bar
- No "Leave Room" / "Leave Game" control existed for players or the host
- Players couldn't reliably get back into a room after navigating away in the phone browser, despite existing session-persistence/rejoin logic
- When the host's game errored out mid-session, players couldn't cleanly exit the dead room to join the host's replacement room
- The host-side crash's root cause is unknown — nothing currently logs it

**Design mismatch**
- Players believed their artist picks were shaping which songs would play. They weren't — the host had picked an existing Spotify playlist that shuffles independently of any picks. Nothing in the UI corrects this assumption.

**Onboarding gap**
- First-time players (under time and social pressure, late at night) struggled to quickly grasp what each of the 4 game modes does before committing to play

**Social/context caveat:** part of the men's group disengaged due to setup complexity, but this was confounded by lateness and drinking — treat as a real signal on setup friction, not a precise measurement of it.

---

## Session plan

### Session 1 — Mobile navigation & button rendering ✅ (accepted — Android confirmed; iOS Safari + PWA-standalone still need real testing)
**Why first:** blocks reliable re-testing of everything else; this class of bug makes the app look broken before any real gameplay issue even comes up.

**Tasks:**
- Audit every fixed/sticky CTA button across `client/src/components/HomeScreen.jsx`, `PickScreen.jsx`, `GameScreen.jsx` for missing `safe-area-inset` padding and z-index conflicts with mobile browser/OS chrome
- Reproduce and fix why "Join Room" renders as disabled-looking on mobile
- Add `padding-bottom: env(safe-area-inset-bottom)` (or equivalent) to any bottom-pinned action button, and re-check button stacking/visibility in both browser-tab and PWA-standalone contexts
- Real-device test pass: at least one real iOS Safari and one real Android Chrome device — emulators have not caught this class of bug so far

**Acceptance criteria:** every primary action button is visible, tappable, and not visually "greyed" when active, on a real iOS device and a real Android device, in both normal browser and installed-PWA mode.

**Files likely touched:** `client/src/components/HomeScreen.jsx`, `PickScreen.jsx`, `GameScreen.jsx`, `client/src/index.css`

---

### Session 2 — Room lifecycle & reconnection hardening ✅ (accepted — logic verified via scripted tests + deployed to Railway; on-device confirmation still needed for most of it, see delivery log)
**Tasks:**
- Add an explicit "Leave Room" control for non-host players — frees their slot server-side (`server/game.js`, new `player:leave` socket event), doesn't affect other players
- Add/confirm an "End Game" confirmation for the host — extend the existing back-button interception logic in `App.jsx` rather than duplicating it
- Add a "this room no longer exists" client state: if a stored room code in localStorage fails to rejoin, show a clear message and route home instead of silently hanging
- Add server-side error logging around game state transitions in `server/index.js` / `game.js` so a future crash leaves a diagnosable trace
- Re-test the existing rejoin-after-backgrounding flow specifically (it's documented as working — find out why it didn't hold up in the field)

**Acceptance criteria:** a player can always get out of a room; a host's crashed/dead room never leaves players stuck; a repeat of the fire-pit crash would leave a log entry Dre can read.

**Files likely touched:** `client/src/App.jsx`, `client/src/socket.js`, `server/game.js`, `server/index.js`

---

### Session 3 — Playlist mental model: quick fix + selection summary ✅ (code complete, verified via scripted test + build; on-device confirmation pending)
**Tasks:**
- Add explicit copy on `PickScreen.jsx` / `GameScreen.jsx` for all existing modes clarifying that picks are predictions and don't influence what plays
- Build a host-facing "Selection Summary" panel: after the pick phase closes, aggregate every artist picked across all players and display it to the host (foundation for Session 4, useful standalone even without it)

**Acceptance criteria:** a new player can tell, without being told out loud, that their picks are predictions not playlist inputs; host can see a clean aggregated list of what was picked once the pick phase closes.

**Files likely touched:** `client/src/components/PickScreen.jsx`, `GameScreen.jsx`, `server/game.js` (aggregation)

---

### Session 4 — New: player-influenced playlist mode (MVP) ✅ (code complete, verified via string check + build; on-device confirmation pending)
See feature spec below. Manual/copy-paste only for v1 — no new external API integration.

**Tasks:**
- Extend the Selection Summary panel (Session 3) with a generated suggested playlist-prompt string built from the aggregated picks
- Host can copy the prompt and paste it into Spotify/Apple Music's own AI/prompt-based playlist generation
- Decide scope per Open Decision #3 below (new mode vs. toggle) before starting

**Acceptance criteria:** host can go from "pick phase closed" to "here's a prompt I can paste into my music app" in one screen, with zero new external API calls.

**Files likely touched:** `client/src/components/GameScreen.jsx` or a new component, `server/game.js`

---

### Session 5 — Setup flow & onboarding 🔶 (mode copy + form trimming done; "How to Play" video/GIF deferred — no content yet)
**Tasks:**
- Trim the number of screens/decisions between opening the app and having a live room, especially for first-time hosts
- Add a one-line, plain-language description of each mode visible on `HomeScreen.jsx` before the host commits to it
- Embed the short explainer video/GIF (produced outside this session, as content) once available — a "How to Play" link/section

**Acceptance criteria:** a first-time host can start a room without needing anything explained out loud; a first-time player can tell what a mode does before the game starts.

**Files likely touched:** `client/src/components/HomeScreen.jsx`

---

### Session 6 — Beta readiness pass 🔶 (feedback mechanism + leaderboard persistence fix done; **Android scaling / pick-screen blank-gap bug RESOLVED in v14** — see 2026-12-13 log; PWA checklist + cross-browser pass still on-device work)
**Tasks:**
- Close out the pending v12.1 PWA on-device testing checklist: Android install flow, iOS Add to Home Screen, standalone launch, background reminder notification, Wake Lock behavior
- Cross-browser pass specifically targeting the button/safe-area bug class from Session 1, since it varies by device
- **New, flagged 2026-09-21:** on a real Android device in mobile Chrome, the pick screen renders with a large empty area below the search/toggle controls and above the fixed footer — content reads as noticeably smaller/sparser than expected for the screen size. Viewport meta tag (`width=device-width, initial-scale=1.0`) and CSS were checked and look correct, so root cause is unconfirmed — could be the specific device, mobile Chrome's viewport handling, or something in the app's layout. Needs a dedicated look, ideally with browser devtools remote-debugging the actual device rather than guessing from a screenshot.
- Add a lightweight in-app feedback mechanism (even a simple "report a bug" link/form) — beta testers won't be sitting next to the host to narrate problems live

**Acceptance criteria:** PWA checklist fully checked off; a beta tester hitting a bug has a way to tell Dre about it without a group chat message.

**Files likely touched:** `client/public/manifest.webmanifest`, `sw.js`, `client/src/hooks/useWakeLock.js`, `useAuddBackgroundReminder.js`, plus whatever the feedback mechanism needs

---

### Session 7 — Bingo Night mode (5×5 song card + theme nights) 🔶 (code complete, build + scripted socket test + desktop-browser run-through; NOT yet on a real phone)
**Why:** Dre wants a classic church-basement bingo game inside the main app: a real 5×5 card, a standard bingo look, and "skins"/graphical overlays so theme nights (Christmas first) can be deployed. Replaces the standalone `/xmas` build (PR #3, closed unmerged 2026-12-25).

**Decisions (Dre, 2026-12-25):** name **Bingo Night** (the "Party" name was taken); **auto-daub** (the app marks cards and calls BINGO); songs come from **curated lists** per theme (AudD-safe for the public build); skip a separate Christmas build.

**Acceptance criteria:** a host can pick Bingo Night + a theme night, everyone gets a card, can swap songs for 5 minutes, squares daub themselves from mic / Spotify / manual marks, any line wins with 2nd/3rd place, and every player sees the room's theme, all on real phones.

**Files:** `server/bingo-pools.js` (new), `server/game.js`, `server/index.js`, `client/src/components/BingoNight.jsx` (new), `client/src/bingo/themes.jsx` + `ChristmasArt.jsx` (new), `GameScreen.jsx`, `App.jsx`, `HomeScreen.jsx`, `LobbyScreen.jsx`, `EndScreen.jsx`, `gameModeInfo.js`, `theme.js`, `index.css`.

---

### Session 8 — Recognition logging & gameplay analysis 🟡 (steps 1–2 merged 2026-12-26 (PRs #7, #8); step 3 analysis built, PR open; step 4 after the next game night)
**Why:** at the 2026-12-25 Christmas/80s Bingo Night, many songs seemed "unrecognized" and we couldn't tell whether AudD didn't know the song, background noise spoiled the clip, or the app broke. **Full plan: `LOGGING_PLAN_pandora-bingo.md`** (read it before starting).

**What tonight's logs already showed (267 AudD calls):** 79 used (30%); **143 (54%) heard correctly, then dropped by our own Apple Music gate** (Band Aid, Blue Christmas, Happy Xmas and Joy to the World are on the Christmas list and were lost this way; the drops also wasted ~140 calls on retries); 45 (17%) real AudD misses. Also: many songs heard fine but not on the theme's list (playlist and card list don't line up); a matcher bug ("Snow Man" vs "Snowman"); the theme isn't logged on "Play again".

**Planned steps (each its own branch + PR + deploy, between game nights):**
1. **Quick wins:** accept gated matches in bingo rooms when the title is on the theme list; fix the title matcher (ignore spaces + fuzzy fallback, tested on tonight's titles); log the theme on reset. Stopgap without code: `AUDD_REQUIRE_APPLE_MUSIC=false` in Railway (Dre's call).
2. **Logging:** per-attempt recognition log + gameplay events as daily JSON Lines files on the `/data` volume, kept 90 days. AudD error codes and latency, clip loudness/clipping from the phone, skipped-silent pings, and an outcome per attempt (daub / off-list / gated / no-match / error / timeout). No player names, IPs, device labels or audio.
3. **Analysis:** `scripts/analyze-night.js` + an `ADMIN_TOKEN`-protected log download route (Railway env change needs Dre's OK).
4. **Lists and retries:** add frequent off-list songs to the theme lists, show the host the theme's song list, stop re-asking AudD every 18s about a song it already named.

**Acceptance criteria:** after a game night, one script run tells us, per theme and per song, how many misses were "not in AudD", "noisy clip", "our bug" or "not on the list", and where detection stalled.

**Files likely touched:** `server/audd.js`, `server/index.js`, `server/game.js`, `server/bingo-pools.js`, new `server/eventLog.js`, `client/src/components/GameScreen.jsx`, new `scripts/analyze-night.js`. Tonight's raw log (has player names) is saved locally in gitignored `docs/logs/` on Dre's laptop only.

---

## Feature spec draft — Player-influenced playlist mode

**Problem:** players assumed their picks shaped the playlist. They don't, currently — the host just points at an existing Spotify playlist that shuffles independently.

**MVP approach (Session 4):**
1. After the pick phase closes, the host's Selection Summary panel (built in Session 3) aggregates every artist picked across all players into one list
2. The panel generates a suggested prompt string, e.g.: *"Create a playlist featuring: [aggregated artist list], plus similar-sounding artists"*
3. Host copies that prompt and pastes it into their music app's own AI/prompt-based playlist generation (e.g. Spotify's AI DJ / playlist tools) to build the actual playlist before or during the game
4. No new external API integration for v1 — this is a copy-paste bridge, not an automated pipeline

**Why manual for v1:** verify at the start of Session 4 whether Spotify (or another target app) exposes a public API for prompt-based playlist generation that a third party could call on a user's behalf. As of this plan, that's assumed not to be reliably available, so the manual/copy-paste bridge is the safe MVP scope regardless.

**Stretch (not in scope for December beta):** if a workable API exists, automate playlist creation directly from the app rather than requiring a copy-paste round trip.

---

## Open decisions (pending Dre's input — don't block Session 1 or 2 on these)

1. **Beta scope** — confirmed as widening the current PWA to more testers (not the App Store rewrite)? Assumed yes for this plan.
2. **Leave-mid-game handling** — for a non-host player, does leaving just free their slot and let the game continue as-is, or does it need special handling for role-based modes (DJ Battle's host, Newlywed Bingo's paired secret guesses)?
3. ~~**Player-influenced playlist scope**~~ — **Resolved 2026-09-21:** neither. Dre chose to extend Session 3's existing host-only "Picks" tab (available in every game mode already) with a prompt generator, rather than add a new mode or toggle.
4. **Sequencing** — strictly bug fixes (Sessions 1–2) before feature work (Sessions 3–4), or interleaved?

---

## Delivery log

_Claude Code: append a dated entry here after each session — what shipped, what's still open, anything the next session needs to know. Update the relevant session's status marker above at the same time._

### 2026-09-20 — Session 1: Mobile navigation & button rendering

**Shipped:**
- **"Join Room" disabled-looking button — root cause + fix:** no button had `-webkit-appearance: none` / `appearance: none`. Mobile Safari/Chrome layer native button chrome on top of author styles by default, and this app's buttons use translucent `rgba()` backgrounds (e.g. `btnPrimary` = `rgba(0,212,255,0.15)`), which is exactly the combination that reads as greyed-out/disabled under native chrome even though the button is fully tappable. Added a global reset in `client/src/index.css` (`button { -webkit-appearance: none; appearance: none; -webkit-tap-highlight-color: transparent; }`). This applies to *all* buttons app-wide, not just Join Room, since the same style pattern (`btnPrimary`, `btnSecondary`, etc.) is reused everywhere.
- **Safe-area-inset audit on fixed/bottom CTAs** — `viewport-fit=cover` was already set in `index.html` (prerequisite for `env(safe-area-inset-*)` to do anything), but nothing was consuming it. Added bottom safe-area padding to:
  - `PickScreen.jsx` `sharedStyles().wrap` — the confirm/lock-in-picks buttons sit at the very end of the scrollable pick flow with no bottom buffer; the last ~20-34px is exactly the OS gesture-bar zone. This is very likely the actual "Confirm Selection got covered" bug from the fire-pit playtest.
  - `PickScreen.jsx` `HostForceStartBanner` — fixed, `bottom: 20` → `bottom: calc(20px + env(safe-area-inset-bottom))`.
  - `GameScreen.jsx` main `s.wrap` — host-control buttons (End game, +5 min, Blind toggle) sit at the bottom of tab content with no buffer.
  - `HomeScreen.jsx` outer wrapper — top+bottom safe-area padding added defensively (lower risk since content is vertically centered, not bottom-pinned, but cheap insurance).
  - `RoomCodeBadge.jsx` — fixed bottom-left badge (informational only, `pointerEvents:none`), nudged above the gesture zone for visual consistency.
- **z-index audit:** reviewed every `position: fixed`/`sticky` element across `App.jsx`, `HomeScreen.jsx`, `PickScreen.jsx`, `GameScreen.jsx`, `RoomCodeBadge.jsx`. Stacking order is internally consistent (curtains 0 → card content 1 → force-start banner 200 → grace overlay 300 → toasts/error banner 1000 → leave modal 2000) — found no actual z-index *conflicts* between the app's own elements. The reported "z-index conflicts with OS chrome" symptom is better explained by the missing safe-area-inset padding above, not a stacking-order bug.
- **Bonus fix (found during audit, not in original scope):** `HomeScreen.jsx`'s DJ Battle mode-card `onClick` called `setPickMode('artists')`, but the `pickMode` state was removed when song mode was retired in v12.0 — this state setter no longer exists. It was a `ReferenceError` that would crash the whole Home screen the instant a host tapped the DJ Battle card. Removed the dead call. This wasn't part of the button-rendering bug reports but was a live crash sitting directly in the file under audit, so fixed it here rather than leaving it for a later session to rediscover.
- `npm run build` (client) verified green after all changes.

**⚠️ Not verified — code review only, needs Dre's on-device pass:**
- Whether the `-webkit-appearance` fix actually resolves the visual "disabled" look on a real iOS Safari / Android Chrome device — this is the best-supported root cause for the reported symptom, but there was no way to render and screenshot on real hardware in this environment.
- Whether the safe-area padding actually clears the gesture bar in practice, in both normal mobile-browser-tab mode and installed-PWA standalone mode — same rendering limitation.
- No emulator or real-device testing was performed at all this session (per the DEV_PLAN acceptance criteria, emulators haven't caught this bug class historically anyway, so the real test is the real-device pass).

**Follow-ups for next session (or before closing Session 1):**
- Real-device test pass: one iOS Safari device, one Android Chrome device, both normal-tab and installed-PWA mode. Specifically re-run the original fire-pit repro (tap Join Room, scroll to bottom of a pick screen, check DJ Battle mode card doesn't crash). **Not yet done — Dre needs to run this himself before Session 1 can be marked fully closed.**
- If the button still looks disabled after this fix on a real device, the next suspect is the low-opacity `rgba()` background values themselves (e.g. bump `C.cyanDim` from 0.15 to something more solid) rather than the appearance reset — but don't make that change speculatively before seeing the on-device result.
- Session 2 (Room lifecycle & reconnection hardening) is next per the plan and is unblocked by this session.

**Unrelated local-dev-only change made while setting up for the on-device test:** Pandora Bingo's local dev backend port was moved from **3002 → 3009** — port 3002 collides with GoalKeeper's server in the Coherence Suite port map, and Dre didn't want to interrupt GoalKeeper to free it. Changed: `server/index.js` (PORT fallback), `client/vite.config.js` (3 proxy targets), `server/.env` (local, gitignored, not in the diff), `README_pandora-bingo.md` (all local-port references). Frontend stays on 5174. **Does not affect Railway production** — Railway assigns its own `PORT` at deploy time regardless of the code fallback. If Spotify OAuth is ever tested locally, the redirect URI registered in the Spotify Developer Dashboard also needs updating to `http://127.0.0.1:3009/auth/spotify/callback` (external, not something Claude Code can do).

**Resuming after a break:** nothing has been committed yet — all Session 1 changes (button/safe-area fixes + this port change) are uncommitted in the working tree, visible via `git status`/`git diff`. To resume on-device testing: `bash start.sh` from the repo root, then open `http://100.70.143.100:5174/` on a phone on the same Tailscale network. `bash start.sh stop` when done. Still need Dre's go-ahead on the diff before running `git add . && git commit && git push`.

### 2026-09-21 — Session 1: on-device pass + pick-screen layout follow-ups

**On-device test (Android Chrome, real hardware, via Tailscale):**
- ✅ "Join Room" button no longer reads as disabled — cyan glow/border renders correctly
- ✅ DJ Battle mode card no longer crashes Home
- Found in the field: the host's "Start game anyway" force-start banner (only visible to hosts, shown while other players are still picking) floated as a `position:fixed` overlay directly on top of the Confirm picks button, with no reserved space — a real instance of the same "overlapping CTA" bug class as the original fire-pit report, just not caught by code review since it's host-only and state-dependent.

**Fixed, then iterated further based on live feedback:**
- Replaced the standalone force-start banner with a shared `PickFooter` component (`client/src/components/PickScreen.jsx`) — fixed to the bottom of the viewport, used by all four pick-screen variants (Standard, Newlywed, Gong Show, DJ Battle). The screen's own action button always renders first; the host banner (when present) stacks below it, so they can never overlap again.
- Along the way, the artist-suggestion list was found to be its own nested `overflow-y:auto` box capped at 420px, separate from page scroll — confusing on mobile (two different scroll gestures needed to reach the Confirm button). Per Dre's direction: added a "Show suggested artists" toggle (`ToggleSwitch` component), **default off**, so the screen opens uncluttered; when enabled, results render in a smaller (280px) independently-scrolling pane. Search-as-you-type results always show regardless of toggle state.
- The Room Code badge (`RoomCodeBadge.jsx`, shown globally via `App.jsx` whenever a room is active) was then found to crowd the new fixed footer at the bottom-left. Changed it from a static always-expanded badge to a collapsible one — starts as a small "🔑 ROOM" pill, tap to expand/collapse the full code. Applies everywhere the badge renders, not just the pick screen.
- All changes verified live on the Android device across iterations, not just via `npm run build`.

**Committed:** `8cfd832` — "Session 1: fix mobile button visibility, pick-screen layout, room badge clutter". 1 commit ahead of `origin/main`, **not pushed**.

**Not yet done:**
- iOS Safari has not been tested at all this session (only Android Chrome, real hardware) — the original acceptance criteria calls for both. Worth a pass before calling Session 1 fully closed across platforms.
- Installed-PWA-standalone mode not retested with these latest changes (only normal browser-tab mode).
- Session 1 is otherwise functionally complete and closed pending the iOS/PWA passes above. Session 2 (Room lifecycle & reconnection hardening) is next and unblocked.

### 2026-09-21 — Session 2: Room lifecycle & reconnection hardening

**Shipped:**
- **Explicit Leave control:** a small "✕ Leave" button now renders on every in-room screen (lobby, pick, waiting, game — not just reachable via phone-back-button while in-game as before). It opens the existing `LeaveModal` (`client/src/App.jsx`) — reused, not duplicated.
- **Leaving now actually frees the slot server-side.** Previously `confirmLeave()` only cleared local state; the player stayed in `room.players` forever, and if they left mid-picking, `checkAllConfirmedAndStart` could never fire because it waits on every player to confirm. Added `game.removePlayer(code, playerId)` (`server/game.js`) and a `player:leave` socket handler (`server/index.js`) that removes the player, re-broadcasts room state, and re-checks whether the remaining players can now start. Verified with a scripted socket test: player leaves unconfirmed mid-picking → removed from the room → host confirming alone now correctly auto-starts the game instead of hanging.
- **Host leaving now tears the room down properly.** The host path in `confirmLeave()` now emits the existing `host:end_game` event before going home, instead of just clearing local state and leaving the room's timer/polling intervals running server-side with nobody connected.
- **Stale-room rejoin no longer loops silently.** `player:rejoin` failures now emit a distinct `room:rejoin_failed` event (was: generic `error` toast that auto-dismissed after 4s while the dead session stayed in localStorage, so Socket.io's infinite reconnection kept retrying it forever). Client now clears the session, resets to the home screen, and shows a clear one-shot message. Verified with a scripted test against a room code that doesn't exist on the server.
- **Crash logging.** Every `socket.on(...)` handler in `server/index.js` is now wrapped by a `wrapHandler` helper that catches sync throws and rejected promises, logs `[socket:<event>] room=<code>` to stderr, and emits a graceful error to the client instead of letting the exception propagate. An uncaught exception in a handler previously crashed the entire Node process — taking every active room down at once, which plausibly explains the unexplained fire-pit host crash. Added `process.on('uncaughtException'/'unhandledRejection')` as a last-resort net. Verified: sent a malformed `host:create` payload designed to throw — server emitted a graceful error and stayed up and responsive afterward (confirmed via a follow-up HTTP request).
- `npm run build` (client) verified green.

**Verified locally (scripted socket.io-client tests against the dev server, not on-device):**
- Player leaving mid-picking frees their slot and unblocks game start for the rest of the table.
- Rejoin against a nonexistent room code emits `room:rejoin_failed`, not a generic error.
- A thrown exception inside a socket handler no longer kills the server process.

**Not yet done — needs Dre's on-device pass:**
- Real backgrounding/reconnect retest (the original "existing rejoin logic didn't hold up in the field" report) — this needs a real phone backgrounding a real tab, not a scripted client.
- Visual check of the new "✕ Leave" button placement against the safe-area/notch on a real device (added `top: calc(12px + env(safe-area-inset-top))` defensively, same pattern as Session 1's bottom-inset fixes, but unverified on hardware).
- Host-leave-mid-DJ-Battle and Newlywed-partner-leaves scenarios were *not* given special-case handling (per DEV_PLAN Open Decision #2 — explicitly deferred, not a gap). Worth a deliberate playtest if those modes see real use before beta.

**Out of scope, by design:** role-based unwind logic for Newlywed/DJ Battle when a player leaves mid-game (Open Decision #2 said not to block Session 2 on this).

**Resuming after a break:** committed as `4090bef`, pushed to `origin/main`, and confirmed deployed on Railway (status SUCCESS, matching commit hash, verified via `railway status`). Session 3 (Playlist mental model / Selection Summary) is next.

### 2026-09-21 — On-device testing round (Sessions 1 & 2) + acceptance

Dre tested Session 2 against the live Railway deploy (iOS Safari hosting, Android Chrome joining). Accepting Sessions 1 & 2 as shipped. Per Dre's instruction: only mark testing items as confirmed where he explicitly said so — everything else stays flagged as needing real-device testing, even though the underlying code is accepted and live.

**Confirmed working (real devices, Railway production):**
- End-to-end join flow: iOS Safari hosts a room, Android Chrome (mobile browser, not PWA) joins by room code and reaches the pick screen. This was initially misreported as a broken "Join Room" button — root cause was that the Android device was pointed at the Tailscale-local dev build (unreachable from that network), not a code bug. Confirmed via Railway HTTP/network logs: zero requests from the Android device reached Railway during the failed attempt, then a full request trail appeared once re-tested against the real Railway URL.

**New issue found — flagged for later, not fixed now (Dre's call):**
- Android Chrome mobile browser (real device): pick screen content renders noticeably too small, with a large empty gap below the search/toggle area and above the fixed footer. Confirmed by Dre as a genuine rendering issue, not just the expected "nothing searched yet" empty state. Viewport meta tag and CSS were checked and look correct — root cause unconfirmed (device vs. browser vs. app code). Added to Session 6 as a flagged item; needs dedicated investigation, ideally with remote devtools on the actual device.

**Still flagged as needing real-device testing (not yet confirmed by Dre, code is shipped regardless):**
- iOS Safari: Join Room button appearance, DJ Battle card, pick-screen safe-area/footer layout, new "✕ Leave" button placement against the notch/Dynamic Island (all Session 1 + Session 2 UI changes)
- Real app-backgrounding/reconnect retest (the original fire-pit "rejoin didn't hold up in the field" report) — Session 2's fix was only verified via scripted socket tests, not a real phone backgrounding a real tab
- Host-leave and player-leave flows on real devices (server logic confirmed via scripted tests + this session's join-flow confirmation, but the Leave button UX itself hasn't been tapped on a real phone)
- PWA-standalone mode (Add to Home Screen) — not retested since the Session 1 layout changes

**Next:** Session 3 (Playlist mental model / Selection Summary) is next per the plan. The Android Chrome scaling issue stays parked under Session 6 until Dre wants to dig into it.

### 2026-09-21 — Session 3: Playlist mental model + Selection Summary

**Shipped:**
- **"Predictions only" copy.** Added a one-line note — *"Predictions only — your picks don't control what plays"* — under the subtitle on all four pick screens (`client/src/components/PickScreen.jsx`: Standard, Newlywed, Gong Show, DJ Battle player view) and once more during play in `GameScreen.jsx` (below the mode-badge row, visible to all players). Deliberately **not** added to DJ Battle's host view — the host actually did choose the real playlist, so the note doesn't apply to them.
- **Host-facing Selection Summary.** New "Picks" tab in `GameScreen.jsx`'s existing tab bar (alongside My card / Scores / Host controls), host-only. Aggregates every player's `picks` array (the primary-pick field in every game mode — `submitPicks`/`submitNewlywedPicks`/`submitGongShowPicks` in `server/game.js` all write into it) into a sorted "artist · picked by N players" list, computed inline client-side from `room` state already being broadcast — no server or protocol changes needed.
- `npm run build` (client) verified green.

**Verified:**
- Scripted socket.io-client test (2 players, overlapping picks: both pick "Alpha" and "Bravo", plus 3 unique picks each) against the real dev server confirmed the aggregation produces the exact expected ranking (Alpha:2, Bravo:2, then the six unique picks at 1 each).
- Confirmed all new copy strings and the "Picks" tab label are present in the production build output (`client/dist/assets/*.js`).

**Not yet done — needs Dre's on-device pass:** none of this session's UI has been tapped on a real device yet (copy placement, tab layout, chip wrapping on a narrow phone screen). Same "code shipped, on-device unconfirmed" status as the rest of Sessions 1 & 2's newer pieces.

**Explicitly out of scope (per the plan):** Session 4's playlist-prompt string generator — this session only built the aggregation and display that Session 4 will read from.

**Resuming after a break:** committed as `348a93c`, pushed, deployed to Railway (confirmed SUCCESS).

### 2026-09-21 — Session 4: player-influenced playlist mode (MVP)

**Open Decision #3 resolved before starting:** Dre chose "neither" — extend Session 3's existing host-only "Picks" tab (already present in every game mode) rather than add a new selectable mode or a toggle. This kept the feature to a single, small extension of existing UI.

**Shipped:**
- `client/src/components/GameScreen.jsx`'s "Picks" summary tab now generates a suggested playlist prompt from the same ranked pick aggregation built in Session 3: *"Create a playlist featuring: [artists in picked-count order], plus similar-sounding artists"* — shown in a read-only textarea (tap-to-select-all on focus) with a "📋 Copy prompt" button using `navigator.clipboard.writeText`.
- Copy success/failure feedback reuses the existing `addToast` mechanism already in this file (no new UI primitive) — green toast on success, red toast with a manual-copy fallback hint if clipboard access fails.
- No server changes, no new external API calls, per the plan's explicit MVP constraint — pure client-side string generation from data already in `room` state.
- `npm run build` verified green.

**Verified:**
- Re-ran the exact prompt-string template against Session 3's known-good aggregation test output (Alpha:2, Bravo:2, plus 6 singles) — produced the correct comma-joined string in picked-count order.
- Confirmed "Suggested playlist prompt," "Copy prompt," and the generated template text are present in the production build output.

**Not yet done — needs Dre's on-device pass:** the Copy button's clipboard behavior specifically is worth a real-device check (clipboard permissions can behave differently across mobile Safari/Chrome than in a desktop dev environment) — not verified beyond the build-output string check above.

**Next:** Session 5 (Setup flow & onboarding) is next per the plan.

### 2026-09-21 — Session 5: Setup flow & onboarding

**Scope decisions made with Dre before starting:**
- Extended scope beyond DEV_PLAN's listed file (`HomeScreen.jsx` only) to also touch `LobbyScreen.jsx` — the acceptance criteria requires a first-time *player* to understand the mode, but only the host ever saw mode descriptions (during setup). Dre confirmed extending to Lobby.
- "Trim screens/decisions" resolved as: collapse DJ Battle's secondary tuning fields behind an "Advanced" toggle rather than restructuring the form into multiple screens (the form already has sensible defaults for everything except name + playlist name — the real problem was visual length, not step count).

**Shipped:**
- New `client/src/gameModeInfo.js` — single source of truth for each mode's label/accent/description, imported by both `HomeScreen.jsx` and `LobbyScreen.jsx` so the copy can't drift out of sync between the two screens.
- `LobbyScreen.jsx`: added the same one-line mode description already used on `HomeScreen.jsx`, shown to all players (not just the host) below the existing badge row. Also fixed a real pre-existing gap while touching this file: DJ Battle rooms had no mode badge in the Lobby at all (Newlywed and Gong Show did) — added `🎧 DJ Battle`.
- `HomeScreen.jsx`: DJ Battle's "Artists per player," "DJ score target," and "DJ penalty mode" fields (4 fields, only relevant to DJ Battle hosts, all with working defaults) are now collapsed behind a native `<details>`/`<summary>` "Advanced DJ settings" toggle — same collapsible pattern already used elsewhere in this codebase (`GameScreen.jsx`'s manual song-marking fallbacks). Defaults to closed. Playlist name/hint stayed always-visible since DJ Battle can't function without them.
- `npm run build` verified green; confirmed all new copy strings present in the production build output.

**Deferred, not built:** the "How to Play" explainer video/GIF task — DEV_PLAN itself notes this content is "produced outside this session," and no video/GIF asset exists yet. No placeholder UI was added for it; this stays open until Dre supplies the content.

**Not yet done — needs Dre's on-device pass:** none of this session's UI has been tapped on a real device (the `<details>` collapse interaction in particular is worth checking on mobile Safari/Chrome, since native `<details>` styling can vary across browsers).

**Next:** Session 6 (Beta readiness pass) is next per the plan, which already carries the Android Chrome scaling bug flagged 2026-09-21. The "How to Play" video/GIF remains an open item under Session 5 itself, blocked on content from Dre — not moved to Session 6.

### 2026-09-21 — Session 6: feedback mechanism + leaderboard persistence fix

**Scope decisions made with Dre before starting:** most of Session 6's original task list (PWA install checklist, cross-browser button/safe-area pass, the Android Chrome scaling investigation) is on-device work that can't be done from this environment — scoped this pass down to the one real code task, the in-app feedback mechanism, plus a code-level fix Dre approved along the way.

**Discovered and fixed (not originally in scope, approved before starting):** Railway has a persistent volume mounted at `/data` (env var `RAILWAY_VOLUME_MOUNT_PATH`) and an unused `STATS_DB_PATH` env var already configured, but `leaderboard.json` was being written to the server's own directory — the container's ephemeral filesystem, wiped on every redeploy. Given we'd redeployed 5 times in one day during Sessions 2-5, this was a real, live data-loss bug, not a hypothetical. Fixed via a new shared `server/dataDir.js` (resolves to `RAILWAY_VOLUME_MOUNT_PATH` when present, falls back to the server directory for local dev where no volume exists) with a one-time migration that copies any existing `leaderboard.json` from the old ephemeral location the first time it runs against the volume. Verified the migration logic against a simulated volume path — copied correctly, byte-for-byte, without touching the source file.

**Shipped — in-app feedback mechanism:**
- New `server/feedback.js` (same load/save JSON pattern as `leaderboard.js`, also volume-aware via `dataDir.js`) plus two routes in `server/index.js`: `POST /api/feedback` (no auth — this app has none — validates a non-empty message, caps it at 2000 chars, auto-attaches room code/game mode/phase/host flag/user agent/URL from the request body) and a gated `GET /api/feedback` (returns 404 unless a `FEEDBACK_ADMIN_KEY` env var is set on Railway and matches a `?key=` query param — Dre needs to set that env var on Railway if he wants to use this; unset by default, so the route is invisible/inert until he opts in).
- New `client/src/components/FeedbackModal.jsx` and a persistent "🐛" button in `App.jsx`, visible on every screen (including Home, unlike the Leave button which is room-only) — a bug can happen anywhere, and testers won't be next to the host to narrate it live.
- Added `server/feedback.json` to `.gitignore` (same as the pre-existing `leaderboard.json`/`song-cache.json` runtime-data pattern).
- `npm run build` verified green.

**Verified (local dev server, scripted + curl):**
- `POST /api/feedback` with a full payload persists correctly with all attached context; empty/whitespace-only message correctly rejected with 400.
- `GET /api/feedback` returns 404 with no key, 404 with a wrong key (when `FEEDBACK_ADMIN_KEY` is unset entirely — the default/current Railway state), and returns the persisted report correctly when `FEEDBACK_ADMIN_KEY` is set and the matching key is supplied.
- Confirmed "🐛 Report a bug" and the success-state copy are present in the production build output.

**Not yet done — needs Dre's on-device pass, and stays flagged rather than blocking:**
- PWA on-device testing checklist (Android install, iOS Add to Home Screen, standalone launch, background reminder notification, Wake Lock)
- Cross-browser pass targeting the Session 1 button/safe-area bug class
- ~~Android Chrome scaling bug (flagged 2026-09-21)~~ — **RESOLVED in v14** (fluid `100dvh` pick/game layouts; the "whole app too small" part was Chrome's per-site "Request desktop site") — see the 2026-12-13 v14 delivery-log entry
- "How to Play" video/GIF (Session 5, blocked on content)

**Next:** once Dre completes the on-device items above (or decides to defer them further), Sessions 1-6 will all be through their initial build pass. No Session 7 is defined yet in this plan.

### 2026-09-22 — `FEEDBACK_ADMIN_KEY` set and confirmed working

Dre generated the key himself and set it directly in Railway's dashboard (deliberately not through Claude Code, so the secret value never touched this conversation/session log — see security discussion in this session). Claude Code verified what it could without ever seeing the key: confirmed the env var exists (name only, not value), confirmed the resulting redeploy succeeded, and confirmed `GET /api/feedback` still correctly 404s with no key or a wrong key. Dre then tested the real key himself against `https://pandora-bingo.up.railway.app/api/feedback?key=...` and confirmed it returns `[]` (empty — no reports submitted yet) instead of 404. The gated feedback-viewing endpoint from Session 6 is fully working end-to-end.

### 2026-09-22 — Ad hoc fix: playlist name optional in Standard mode

Not tied to a numbered session — Dre flagged that Standard mode shouldn't require a playlist name before Create Room. Checked `server/dynamic-songs.js`'s `getDynamicPool()` first: it currently ignores the name entirely and just returns a shuffled static 50-artist pool regardless of input, so the requirement wasn't protecting any real functionality in Standard mode. Relaxed the `hostGame()` validation in `client/src/components/HomeScreen.jsx` to only require the name when `gameMode !== 'standard'`, and updated the field's hint text to say "(optional)" when Standard is selected. Newlywed, Gong Show, and DJ Battle still require it — DJ Battle's block in particular surfaces the name directly to players. Committed as `5142428`, pushed, deployed to Railway (confirmed SUCCESS). Dre noted this may become more useful in the future (implying pool generation may eventually actually use the playlist name) — worth remembering if `dynamic-songs.js` is ever revisited.

### 2026-09-22 — Bug fix: manual "mark as played" screen was completely non-functional

Dre reported the Android Join Room button doing nothing (separate, still-open investigation below), and along the way flagged that the Host controls screen said "Click a song to mark it as played" even though song mode is retired. Investigating that surfaced a real, bigger bug: **the manual click-to-mark UI (for Manual music source, and the "didn't detect it" fallback under Spotify/AudD sources) was rendering zero buttons, ever** — it iterates `room.songPool`, which has been permanently empty (`[]`) since song mode was retired (see `server/game.js`'s `createRoom`). Even if it had rendered anything, `host:play_song`'s server handler only ever passed `songTitle` through, hardcoding `songArtist: null`, so a click would have hit `'Song not found'` anyway.

**Fixed:**
- `client/src/components/GameScreen.jsx`: new shared `ManualMarkGrid` component replaces all three duplicated dead-songPool blocks (Manual mode's primary marking UI, Spotify's fallback, AudD's fallback). It lists every artist any confirmed player predicted (same aggregation pattern as Session 3's Selection Summary), and clicking one emits `host:play_song` with both `songTitle` and `songArtist` set to the artist name. Copy updated from "song" to "artist" throughout (button label, fallback hints, summary text). The "Played:" chip list also no longer shows the redundant `ArtistName — ArtistName`.
- `server/index.js`: `host:play_song` now actually reads and passes `songArtist` through to `game.playSong` instead of hardcoding `null`.
- Closed a related observability gap found while debugging: `player:join`'s duplicate-name and room-not-found rejections, and `player:rejoin`'s failure path, previously emitted client-side errors with **no server-side log line at all** — only unexpected exceptions were logged (Session 2's `wrapHandler`). Added `console.warn` on all three graceful-rejection paths.

**Verified via scripted socket tests against a genuinely fresh local dev server** (see environment note below): host manually marks a predicted artist as played → correctly matches the player's pick, scores it, and the game can be won this way. Duplicate-name and bad-room-code join attempts now produce a server-side log line. `npm run build` clean.

**Environment issue discovered and cleaned up (not a code bug, but wasted real debugging time):** found 7+ orphaned `node`/`vite` processes for this project alone, some dating back to Sept 20, still bound to ports 3009/5174 — leftover from `start.sh stop` not reliably killing everything (matches the known PID-capture flakiness noted in `~/.claude/CLAUDE.md`'s Coherence Suite section, evidently not unique to those apps). This caused a real false negative mid-session: an initial test of the manual-marking fix hit a stale zombie process running old code and failed, before the actual fresh-server test confirmed the fix works. Killed all stale pandora-bingo processes and confirmed a clean single instance before re-testing. **`start.sh` fixed** (Dre approved): applied the same subshell-exec launch pattern already used in Codex's and Hub's `start.sh`. The frontend launch now calls `./node_modules/.bin/vite` directly instead of `npm run dev` — npm was the actual culprit, since `$!` was capturing npm's PID, not vite's, so killing it on `stop` didn't reliably take vite (and its esbuild child) down with it. Both backend and frontend launches now use `(cd DIR && exec CMD) &` so `$!` is always the real process. `stop` also gained a `fuser -k <port>/tcp` fallback on both ports as a safety net, and output now goes to `/tmp/pandora.log` with a new `bash start.sh logs` command. Verified: start → both recorded PIDs are the real `node`/`vite` processes (no wrapper) → stop → both ports free, zero orphans, and none of the other Coherence Suite apps' processes (ptm/goalkeeper/manifest/assemble/masterplan/codex, all confirmed running normally throughout) were touched.

**Still open:** the original Android "Join Room button does nothing" report. Railway logs show the Android device's socket *did* reach the server this time (unlike the earlier Tailscale mix-up), connecting right after a room was created, but no `player:join` ever landed server-side for it — and no error either. Root cause not yet found; needs either a repro with the new join-failure logging in place, or Dre confirming exactly what he saw on screen when tapping the button.

### 2026-11-27 — Game Night build: playlist-seeded picks + Party mode

Ad hoc feature build for a family game night (not a numbered session). Dre's goal: keep players engaged by ensuring picked artists actually come up at reasonable intervals. Chose to **reverse the arrow** — instead of shaping the music to fit the picks (the paste-a-prompt-into-Spotify idea), seed the pick pool FROM the real playlist so players can only pick artists that are genuinely on it, guaranteeing hits. AI/local-model generation was explicitly **cut** for this build (not needed; also architecture conflict — Ollama is laptop-local, prod runs on Railway).

**Shipped (code complete, build-clean, verified via unit test — NOT yet on-device):**
- **Playlist-seeded pick pool.** New `spotify.getPlaylistArtists(accessToken, playlistId)` (`server/spotify.js`) pages through a playlist and returns its unique `{id,name}` artists. New `seedArtistPool()` helper in `server/index.js` seeds `room.artistPool` from the chosen playlist when the host picked one (falls back to the static shuffled pool on no-playlist / error). Threaded `playlistId` through `host:create`/`host:reset` and `game.createRoom`/`resetRoom` (`resetRoom` preserves the existing playlist on replay). This also solves the "fresh artists/genres" ask for free (pool = whatever's on a current playlist) and fixes the fire-pit mental-model bug at the root.
- **Playlist picker in host setup.** `HomeScreen.jsx` now loads the host's playlists via the pre-existing `GET /api/spotify/playlists` endpoint (access token now passed down from `App.jsx`) once Spotify is connected, and shows a `<select>`; choosing one auto-fills the playlist name and sends `playlistId`. Pick-screen copy switches from "Predictions only — your picks don't control what plays" to "These artists are all on tonight's playlist — your picks will come up" whenever the pool is playlist-seeded (`room.playlistId`).
- **Party mode** (`gameMode: 'party'`). New prominent mode card (not hidden behind "More modes"), default match target 3, added to `gameModeInfo.js` + Lobby badge. `game.js playSongParty()`: pick-based scoring (same as standard) + reveal tracking, and deliberately **does NOT end on reaching the target** — the party runs until the host ends it (then `endGame()` picks the top-score winner), so the music is never cut off mid-song. New `game:party_reveal` socket event → celebration toast. New **shared "Board" tab** (default view in party, visible to all): every picked artist shown as a tile with pickers HIDDEN until the artist plays, then the tile lights up and reveals who had it — the centerpiece "ooh that was Dave's!" moment. Reuses the `revealedPicks` pattern (Gong Show) as the source of truth for "has played".

**Verified:** client `npm run build` green; `node -c` on all three changed server files; a direct unit test of `playSongParty` confirmed shared scoring, reveal-on-play, nobody-picked = no score, no auto-end at target (phase stays `playing`), and host-end → top-score winner.

**NOT done / open for Dre before 3pm:**
- **Spotify reconnect is the gate and is Dre's to do** — reconnect/verify the dev account end-to-end (OAuth + now-playing auto-detect), and make the Developer Dashboard redirect URI match wherever he hosts (Railway vs. laptop/Tailscale). None of the auto-detect/seeding path can be confirmed until this works; falls back to manual marking otherwise.
- **No on-device test** of any of this yet (playlist picker, party board reveal on a phone/TV, toast timing). Per the standing testing rule, flagged not claimed.
- Party mode works with mic/manual sources too, but the seeding + guaranteed-hits benefit only applies with the Spotify playlist picked.

**On-device (partial, 2026-11-27):** Dre ran a **solo** test against the live Railway deploy (commit `235eb60`) — reports it "seems to be working well." Deploy + Spotify env config independently verified from the Railway CLI (service Online, new bundle live, `SPOTIFY_REDIRECT_URI` matches the code path, `CLIENT_ID`/`SECRET` set, `SPOTIFY_ENABLED` defaults on). Still unconfirmed and worth checking in the fuller pre-game test: multi-device play (2+ phones joining), the Board reveal firing for other players (not just self), now-playing auto-detect over a sustained playlist, and behaviour with a large playlist (many seeded artists → pick-screen scroll).

### 2026-11-27 — Public beta postponed 6 months

Dre postponed the public-beta target from December 2026 to ~June 2027. No scope change — the Sessions 1–6 build pass is done, and the remaining work (Android Chrome scaling bug, the Android "Join Room does nothing" repro, the "How to Play" video/GIF, and the on-device/PWA verification backlog) all still stands. This entry only records the deadline move so the next session doesn't treat December as live. Updated the **Goal** line and added a timeline note at the top of the plan.

### 2026-11-27 — "Prime Time '74" reskin + theme system + host skin switcher

A multi-step visual overhaul (not a numbered session), all on `main`, all deployed to Railway and confirmed live via bundle-hash checks. Commits in order: `4931b79` (reskin), `5b5cd63` (refinements), `f04bdb6` (theme system), `5a7496f` (per-screen theming), `beb3976` (skin dropdown). Visual-only throughout — layout, z-index, safe-area padding, and the Session-1 button appearance reset were deliberately left untouched.

**Shipped:**
- **Prime Time '74 reskin.** New warm 1970s game-show palette (espresso `#24160F` bg, gold/pink/tangerine/aqua/blue accents), Shrikhand (titles) / Righteous (room codes + labels) / Nunito 800 (buttons) via Google Fonts, pink-pill primary CTA, sunburst backdrop, marquee `.bulbs` on the home title, `.wood` panels. Replaced the old navy/cyan/gold "neon" look as default.
- **Refinements** (folded in from Dre's "70s Game Show Look" design board, decompressed out of a saved claude.ai artifact): color-matched **straight-down solid shadows** (`0 5–6px 0 <darker shade>` per element), **3px** gold/cream borders, warmer muted `#8A6A50`, top-anchored sunburst, brighter `#FFD23F` bulbs.
- **Theme system (switchable skins).** `client/src/theme.css` (`--pb-*` token blocks, one `:root` per skin) + `client/src/theme.js` (var-backed `C`/`GC` replacing the 6 duplicated per-component color blocks, plus `T`/`MODE_THEME`/`SKINS`/`getTheme`/`setTheme`). Skins switch via `data-theme` on `<html>`; `main.jsx` applies the saved skin before paint; persisted to `localStorage['pandora_theme']`. Two skins: `prime74` (default) + `neon` (old look). Mode accents remapped: standard=gold, party=aqua, newlywed=pink, gongshow=orange, djbattle=blue.
- **Full per-screen coverage.** Swept every inline hex literal (incl. PickScreen/EndScreen/GameScreen interiors) to `var(--pb-*)`; translucent fills → `rgba(var(--pb-<accent>-rgb), A)`; inline shadows → `var(--pb-shadow-*)`; tokenized `gameModeInfo` accents (mode-card bg logic still matches since both sides are the same `var()` string). A skin switch now re-colors the **entire** app.
- **Host-facing skin dropdown.** "App theme (this device)" `<select>` in the Game Settings form; changing it applies the skin instantly and persists.

**Verified:** `npm run build` green at each step; exhaustive residual-hex grep (none left but Spotify brand `#1DB954`); every referenced `var(--pb-*)` confirmed defined; neon defines all 51 color/shadow/rgb tokens (fonts intentionally shared). All five deploys confirmed live on Railway via bundle-hash + marker checks. **Not visually eyeballed on a real device by Claude** (no screenshot capability here) — Dre to confirm the look on a phone.

**Open follow-ups:** broadcast the host's chosen skin to all players in a room (needs room-state + socket event; currently per-device only); per-skin fonts (neon shares the '74 typefaces); more skins (now a one-block add in `theme.css` + `SKINS`). Architecture now documented in `pandora-bingo-CLAUDE.md` → "Theming" and "Game modes & music→picks link".

### 2026-12-12 — Music-source Phase 1 (AudD cost/accuracy hardening)

Implemented the revised Phase-1 plan from `MUSIC_SOURCE_ASSESSMENT_pandora-bingo.md` (which itself verified a claude.ai review brief against the code + live AudD docs; Dre's answers to the open questions: phone-first public build, $5 AudD tier / ~900 monthly cap, Apple Music length source, AudD-only with a common recognizer interface). All six items shipped; **build-clean + server smoke-tested, NOT yet on-device** (standing rule — flagged, not claimed).

**Shipped:**
1. **Artist-name normalization + alias map.** `server/game.js` — new `normalizeArtist` (NFKD + strip diacritics/punctuation, drop apostrophes, collapse whitespace, drop leading "the") + alias map (`server/dynamic-songs.js` `ARTIST_ALIASES`). New `artistMatches` compares the whole normalized string AND each collaborator token, so "Beyoncé"/"Beyonce", "P!nk"/"Pink", "The Weeknd"/"Weeknd" now match, and band names containing "&"/"+" ("Mumford & Sons", "Florence + The Machine") — a pre-existing miss — now match too. 15/15 unit cases pass.
2. **Song-length-aware listening.** `server/audd.js` now sends `return=apple_music` and parses `timecode` ("MM:SS"→s) + `apple_music.durationInMillis`, returning a common `{title,artist,timecode?,length?,ids?}` shape (so a 2nd recognizer drops in later). `GameScreen.jsx` sleeps until ~12s before the song ends (clamped 20s–6min; falls back to the legacy 60s pause when length is unknown), with a **"New song →"** button + a ~72s wake-check to catch host skips.
3. **Durable AudD budget guard.** New `server/audd-usage.js` persists month/day counts + per-room calls/matches to `/data/audd-usage.json` (via `dataDir.js`); `/api/audd/identify` refuses past `AUDD_MONTHLY_LIMIT` (default 900) with `{capped:true}`, logs every call, and the client stops auto-detect + tells the host to use Manual. Gitignored.
4. **Longer clip + silence gate + smarter retry.** Clip 6s→10s, loop 15s→18s; an `AnalyserNode` RMS gate skips near-silent clips (new "Skipped (silent)" stat); the single 3s retry now only follows a real-audio miss (silent clips never reach it).
5. **Spotify server-side lockdown.** `index.js` — when `SPOTIFY_ENABLED=false`, `/auth/spotify*` + `/api/spotify/*` now **404 server-side** (middleware) and `startSpotifyPolling`/`host:spotify_connect` no-op — previously only the UI was hidden. Documented "Spotify = family-only" in README + CLAUDE.md.
6. **Persist input device + loopback guidance.** `GameScreen.jsx` saves/restores `selectedDeviceId` in `localStorage` (falls back to '' if the device is gone once labels resolve) + a host-facing line-in/loopback note by the picker, and a matching loopback tip + updated mic description in `README_pandora-bingo.md`. Also fixed the stale "capturing every 10s" debug string.

**Verified:** `node -c` on all 5 changed/new server files; client `npm run build` green; `normalizeArtist`/`artistMatches` unit-tested (15/15); `audd-usage` rollover/record/cap unit-tested; booted the server standalone (port 3999, `SPOTIFY_ENABLED=false`) and confirmed via curl: `/api/config`→`spotifyAvailable:false`, `/auth/spotify`→404, `/api/spotify/playlists`→404, empty-body identify→400, and a pre-seeded at-cap usage file→`{capped:true,result:null}` + a refusal log line. Cleaned up the test server (port-scoped kill; 3009/5174 confirmed free).

**NOT done / flagged:** no on-device test of mic behavior — longer (10s) clips on iOS Safari / Android Chrome, the silence-gate RMS threshold (0.015) in a real room, sleep/wake timing, and the "New song" button all need a real phone. Pending external (non-blocking): confirm `return=apple_music` doesn't change AudD pricing; obtain AudD's written ToS; check the Spotify Dev-Mode cap. Est. request rate should drop from ~150–300/room-hour to ~20–50 once length-aware sleeping is live — the budget-guard logging will give real numbers.

#### 2026-12-12 — On-device live test (phone mic, production Railway)

Deployed to `main` (commit `e7aa013`, Railway deploy SUCCESS) and Dre tested live on his **phone mic** (room `0PLWD6`), with Claude tailing the Railway `[audd]` logs in real time. Results:

- **Song-length sleep: CONFIRMED working.** Reconstructed one full cycle from the logs: a 4:19 song (The Samples) produced a match, then wake-checks ~every 72s, then the next song right at the ~4:19 mark — i.e. it slept through the track instead of polling every 18s. ~3 AudD calls covered a 4+ min song vs ~14 before. The 18s fixed-interval polling is correctly suppressed during a match.
- **Wake-check cost floor discovered.** Each wake-check is itself an AudD call, so steady-state cost is ~1 call / `AUDD_WAKE_EVERY_TICKS`×18s (~72s) during playback, not ~1/song. Net is still a ~3–5× reduction, not the hoped 10×. **Tuning lever:** raise `AUDD_WAKE_EVERY_TICKS` 4→8 (~2.5 min) — the "New song →" button covers deliberate skips instantly, so the periodic probe is only a backstop. NOT yet changed (awaiting Dre's go).
- **AudD recognition accuracy is the real limitation on a phone mic — NOT a code bug.** ~6 correct / 2 misattributed in a short sample (~75–80%). Failure mode: AudD matches the right *title* to a wrong/bootleg *artist* fingerprint (e.g. "Ride" by Twenty One Pilots → "Ride" by "DJ Trump"; a Bieber stretch → "Take Your Mama"). It oscillates — the TOP track self-corrected to "twenty one pilots" a few clips later. Root cause is the degraded/noisy phone-mic signal matching low-confidence uploads in AudD's DB. Normalization can't fix this (genuinely different artist strings), and it breaks artist-scoring (a "Twenty One Pilots" pick won't credit "DJ Trump"). **This is the phone-first public reality** (loopback can't help a phone) and is Open Question 1 answering itself in the field.
- **Proposed mitigation (NOT yet built):** an **Apple Music confidence gate** — since we already request `return=apple_music`, trust matches that carry an `apple_music` block (and prefer Apple Music's canonical artist name), and drop/ignore matches with no `apple_music` block (the bootleg "DJ Trump" class has no Apple Music entry; the real master does). For Top-40 party music nearly everything is on Apple Music, so the downside is small. Plan: step 1 = log `apple_music` presence + raw-vs-AppleMusic artist per call to confirm the correlation, step 2 = add the gate. Each step is a redeploy (restarts the in-memory room). ACRCloud bake-off remains the larger strategic hedge.
- **Not reached this session:** silence-gate RMS calibration (needed the in-app `rms` readings — a debug-log line now prints them per clip), the budget-cap/Manual-fallback on-device test, and the iOS-Safari path (test was Android).

#### 2026-12-12 (later) — Apple Music confidence gate + wake-check tuning

Shipped the mitigation for the phone-mic misattribution, single deploy:
- **Apple Music gate** (`server/audd.js` + `server/index.js`): AudD now returns `hasAppleMusic` + a canonical `artist` (Apple Music's `artistName` when present, else the raw AudD label) + `rawArtist` for diagnostics. `/api/audd/identify` drops matches with no `apple_music` block (returns `{gated:true}` → client treats as a miss and waits for a cleaner clip). Gated by env `AUDD_REQUIRE_APPLE_MUSIC` (default on) so it can be disabled live in Railway without a redeploy. Per-call log now prints `matched=<artist (raw:…)> apple=yes/no` and a `GATED` line when dropped.
- **Wake-check cadence** `AUDD_WAKE_EVERY_TICKS` 4→8 (~144s) to roughly halve wake-check call cost; the "New song →" button still catches deliberate skips instantly.
- Client surfaces a `🚧 Low-confidence match dropped` debug line on a gated drop.
**To verify next device test:** confirm bootleg matches ("DJ Trump") log `apple=no` and get `GATED` while real masters log `apple=yes` and pass — i.e. the gate kills misattributions without eating good matches. If it over-drops, set `AUDD_REQUIRE_APPLE_MUSIC=false` in Railway. **Assumption still unverified:** that bootleg matches reliably lack an `apple_music` block (the whole premise) — the live log will prove or disprove it.

#### 2026-12-12 (later) — Second on-device test (gate deployed, phone mic, room DIL68P)

Deploy `b268848` live (SUCCESS). ~11 distinct songs over ~55 min on a phone mic. Results:
- **Recognition was 100% clean this session** — every match `apple=yes`, every one correct where confirmable (De La Soul, Eric Clapton, Gorillaz, Nirvana, Pete Townshend, Noah Kahan, Mac Miller, Michael Jackson, Ray LaMontagne ×2). **Zero `GATED` events.** So the old bootleg misattribution (TOP "Ride"→"DJ Trump", Bieber→"Take Your Mama") **did not recur** — likely track-specific and/or signal-dependent; we didn't replay those exact tracks.
- **CONSEQUENCE: the Apple Music gate is deployed + harmless but NOT yet proven to fire on a real failure.** It passed every good match (no false drops — good), but never had to reject a bad one. Still unvalidated on the failure case. Next test: deliberately replay TOP "Ride" / the Bieber track to force a `GATED` and confirm the premise.
- **Known gate blind spot surfaced:** `call 25` matched "BLINK*TWICE — Connor Cristi" `apple=yes` (passed). "Connor Cristi" is a cover/remix artist whose releases ARE on Apple Music — so if that was a cover of someone else's song, the gate can't catch it (it filters bootleg *uploads* with no Apple Music entry, not legit cover *releases*). Dre did not confirm whether that match was right. No simple presence-check fixes cover-misattribution — that's the ACRCloud-bake-off / accept-it territory.
- **Confirmed working live:** budget counter persisted across the redeploy (continued 24→42, didn't reset — durable guard ✓); wake-check cadence ~129s, up from ~72s (the `AUDD_WAKE_EVERY_TICKS` 4→8 bump ✓); a ~18-min flat-counter quiet stretch (call 41→42) consistent with the **silence gate** skipping near-silent clips (skips don't reach the server, so a flat counter during silence is the expected signature ✓).
- **Still untested:** silence-gate RMS threshold calibration (never got in-app `rms` readings), budget-cap→Manual fallback on-device, iOS Safari (both tests were Android), and the gate firing on a true bootleg.

### 2026-12-13 — v14: mobile layout pass (Pick screen + GameScreen)

Triggered by a real-device report that the artist Pick screen was "close to unusable" on an Android phone. **Root cause of the whole-app-tiny / narrow-column symptom: Chrome's per-site "Request desktop site" was ON** (it overrides the viewport meta → ~980px desktop layout scaled down). Code/meta/bundle were all correct — proven by the 3-column grid math (3 cols need ≥556px container, impossible at a true 412px viewport). Turning Desktop-site off restored proper mobile rendering. The app runs as an installed standalone **PWA** (the "pseudo-app" with no Chrome menu), which is why the toggle was hard to find; re-adding the PWA picks up the setting.

Against that correct baseline, shipped a genuine mobile pass (layout/styling only — no logic/socket/pick-rule changes), commits `60a15f9` (Pick) + `4baa979` (GameScreen), both deployed green:
- **PickScreen.jsx:** fluid full-width; results pane fills the viewport (`100dvh` flex column) instead of a capped 280px box + dead gap; artist buttons ≥52px with wrapping 15px names, 2-col on phones via `minmax(min(100%,150px),1fr)`; 16px/≥48px search (no iOS zoom); helper text non-italic ≥14px; "N of 5 picked" by the pills; **solid sticky bottom bar** whose height is measured (ResizeObserver) so an in-flow spacer lets the last artist scroll fully clear; default "Show suggested artists" on.
- **App.jsx / RoomCodeBadge.jsx:** moved the floating ROOM badge + 🐛 feedback button out of the bottom corners into a **top-right cluster** with Leave (all ≥44px) — fixes the badges floating over the action buttons on every in-game screen.
- **GameScreen.jsx:** non-italic ≥14px helper text; tab bar wraps (no overflow) with ≥44px tabs; score/board/manual-mark grids use `minmax(min(100%,N),1fr)` (~2-col on phones, no overflow); host-control buttons ≥44px; fixed a stray "Artist mode — " dash when `room.genre` is empty.

**Verified in-browser** (drove a solo game to a populated Pick screen + GameScreen): at desktop (1260px) and ~523px (this box's WM floor) — fluid grids, solid sticky bar, last artist clears the bar, top-right cluster no overlap, readable text, tabs fit/wrap. **NOT verifiable here at 360/390/412** (the Pop!_OS window manager enforces a ~526px min window width; desktop Chrome can't reproduce phone rendering anyway) → **Dre to confirm on-device** at true phone widths. README version bumped to **v14.0.0**.

### 2026-12-25 — Session 7: Bingo Night mode (Dre)

Dre decided the Christmas event should be a real game mode, not a separate app. Closed PR #3 (`/xmas`) unmerged; its song list, title matching, swap window, line detection and SVG art were carried into the new mode. Branch `feature/bingo-night`.

**How it fits the existing game:** new `gameMode: 'bingo'`. No parallel system: the lobby, room codes, rejoin, leave, and all three music sources are the existing ones. Every source already ends in `game.playSong`, which now hands bingo rooms to `playSongBingo`: it matches the played **title** against the room's theme pool (`server/bingo-pools.js`; accents/punctuation/"the"/"(feat. …)"/" - Remastered" tolerant, plus aliases), so any artist's version counts. The existing **picking** phase is the 5-minute **swap window** (auto-starts when it runs out, when everyone taps "I'm happy with my card", or when the host taps "Start the music now"). No clock: the host ends the game. Late joiners get a card with their own 5 minutes.

**Theme nights = data, not code.** A night is a song pool on the server (`bingo-pools.js`) + a look on the client (`client/src/bingo/themes.jsx`: card colors, free-square art, decoration above the card, celebration art). The theme is stored on the **room**, so every player sees it (unlike the per-device app skin). Two nights today: **Classic Party Hits** (default, bunting + star) and **Christmas** (garland, half-eaten-turkey free square, leg lamp on BINGO). The card is drawn in the theme's fixed colors so it always reads as a real bingo card, whatever app skin is on.

**Shipped:**
- Host setup: Bingo Night mode card + "Theme night" picker; hides playlist name, match target, time limit and the Spotify playlist picker for bingo. Lobby badge; End screen shows BINGO places + "daubed" counts and offers Bingo Night/theme on Play again.
- Swap screen (`BingoSwapScreen`), card with ink daubs and a per-device dauber color, swap sheet, square info, "N songs from a line".
- Game screen: My card / Caller board (last called, who's close, a lit board of the whole pool, songs played that aren't on the cards) / Host controls (existing mic + Spotify panels; manual list becomes a song list with tap-to-mark and a two-tap un-mark). BINGO overlay with themed art and the winner's mini card; daub sound only when the song is on your card.

**Verified:**
- `node -c` on all server files; client `vite build` green.
- Scripted socket test (16/16 pass): room with Christmas pool, 25-square cards with FREE center and no duplicates, swap rules (no center, no duplicates), marking refused before the music starts, late joiner during swap and mid-game, all-ready → playing with no clock, matching "- Remastered 2019" / "(feat. …)" titles, BINGO 1st place, game continues after BINGO, off-list song reported, un-mark revokes BINGO, end game → first BINGO wins. Title matcher spot-checked on tricky Classic titles (Y.M.C.A., …Baby One More Time, Sweet Child O' Mine).
- Desktop Chrome at ~520px (Claude driving, a scripted second player): created a Christmas room → swap screen (garland, turkey, countdown) → swapped a song → started the music → marked a full row from the host tab → BINGO overlay → daubed card with win glow → caller board → End screen ("First to BINGO!", places) → Play again as Classic (bunting, colored header, star). No console or server errors.

**Dre's check (2026-12-25):** Dre tested it in a browser himself: "seems to work ok, as a starting point." Browser only, not a phone.

**NOT verified:** no real phone yet (layout at true 360–412px widths, tap targets, sheets vs. the home bar); no real mic (AudD) or Spotify detection against real music; the 5-minute auto-start timer (logic is in place, only the manual/ready paths were exercised); iOS Safari.

**Open / next:** Dre's phone test; Chad's review of the PR; possible follow-ups: more theme nights (one pool + one look each), let the host see the theme's song list to build a playlist, swap-window clock uses each phone's own time (small skew possible).

### 2026-12-25 — Bingo Night: 80s Night theme (Dre)

Dre asked for an 80s Night theme. Added it the way theme nights were designed to be added: one pool + one look, no game code.
- **Songs:** `EIGHTIES` pool in `server/bingo-pools.js` (45 hits, 1980–1989, with aliases such as "99 Red Balloons", "I Love Rock and Roll", "St. Elmo's Fire").
- **Look:** `EIGHTIES` in `client/src/bingo/themes.jsx` + new `client/src/bingo/EightiesArt.jsx`: midnight-purple card with a hot-pink neon rim, neon B-I-N-G-O letters on a dark bar, cassette-tape free square, synthwave sunset over a neon grid above the card, boombox on BINGO, neon confetti.
- **Verified:** client build green; title matcher spot-check (remaster/paren suffixes, aliases; "Bohemian Rhapsody" correctly not on the list); scripted socket check that an `eighties` room deals the 45-song pool; desktop Chrome at ~526px: theme picker lists it, lobby badge, swap screen + card, full row → BINGO overlay with boombox. No console errors. One fix made during the check: the sunset was cropped at wider widths, now scales to fit.
- **NOT verified:** real phone.


### 2026-12-25 — Bingo Night: Christmas theme as a holiday-movie homage (Dre)

Dre asked to make the Christmas theme a direct homage to a famous holiday cult-classic movie. **Decision (Dre):** "strong nods": recognizable props drawn from scratch, but **no movie title, character names, quotes, stills or brand names**, because the app is headed for a public release with prizes and the film is owned by a studio. Keep it that way for future edits to this theme.
- **Added** (`client/src/bingo/ChristmasArt.jsx`): a wooden FRAGILE crate, pink bunny pajamas, a bar of soap, a secret decoder pin. Above the card: the garland plus a row of props (crate, BB gun, bunny suit, soap, decoder pin). On BINGO: the leg lamp rising out of its FRAGILE crate. Free-square text now blames the neighbor's hounds for the turkey.
- **Fixed:** the garland bulbs were cropped on wider screens; it now scales to fit.
- **Verified:** client build green; desktop Chrome (wide window): swap screen, prop row, full row → BINGO overlay with lamp-in-crate; no console errors.
- **NOT verified:** real phone (watch whether the prop row fits at 360px).

### 2026-12-25 (night) — Recognition logging & gameplay analysis plan (Dre)

After the Christmas and 80s Bingo Night games, Dre asked why so many songs came back unrecognized and for a logging/analysis plan. **Plan only, nothing built or deployed.** Added **Session 8** above and the full plan in `LOGGING_PLAN_pandora-bingo.md`.
- **Checked against tonight's Railway log** (deploy `0c2168a9`): 267 AudD calls; 143 were correct matches dropped by our Apple Music gate, 45 were true misses, 79 counted. The gate's premise (real recordings always carry Apple Music data) is false for many classic holiday recordings. Also found off-list songs, a "Snow Man"/"Snowman" matcher bug, and no theme in the "Play again" log line.
- **Not changed:** the gate is still on in production (`AUDD_REQUIRE_APPLE_MUSIC` unset); Dre to decide.
- **Next:** Dre reviews the plan, then step 1 (quick wins) as its own PR.

### 2026-12-26 — Session 8 step 1: recognition quick wins (Dre)

Built step 1 of `LOGGING_PLAN_pandora-bingo.md` on `feature/game-analytics-plan` (same branch as the plan, one PR).
- **Apple Music gate bypass for Bingo Night** (`server/index.js`): in a bingo room, a match with no Apple Music data is accepted when its title is on the room's theme list; logged as `gate bypassed (on <theme> list as <id>)`. Off-list titles and every other mode are still gated. `AUDD_REQUIRE_APPLE_MUSIC` is unchanged in Railway (still on).
- **Title matcher** (`server/bingo-pools.js`): after the exact match, compares with spaces removed ("Frosty The Snow Man" = "Frosty the Snowman"), then a word-overlap fallback (Dice ≥ 0.8, titles of 3+ words only) for garbled titles like "Here Comes Sant Right a Claus (Down Santa Claus Lane)".
- **Theme on "Play again"**: the `Room reset:` log line now prints mode + theme.
- **Verified:** new `scripts/test-bingo-matcher.js` (last night's real AudD titles, incl. 8 off-list titles that must NOT daub, plus every list title matching itself): all pass. Scripted smoke test booting the real server with AudD stubbed: on-list bingo title without Apple data passes; off-list bingo title, standard-mode room and missing room code stay gated; reset log shows the new theme. No client changes.
- **NOT verified:** a real game night with a phone and real AudD.
- **Next:** Dre merges when ready (deploy between game nights), then test at a party; then step 2 (logging).

### 2026-12-26 — Session 8 step 2: recognition + gameplay logging, list additions (Dre)

PR #7 (step 1) merged and deployed. Step 2 built on `feature/recognition-logging`.
- **`server/eventLog.js`**: append-only JSON Lines, one file per UTC day at `<volume>/logs/YYYY-MM-DD.jsonl` (`server/logs/` locally, gitignored). Kept 90 days, capped at 50 MB. Players appear only as a 10-char hash salted daily; no names, IPs, user agents, device labels or audio.
- **Per-clip `recognition` records** (`/api/audd/identify`): room, game (`CODE#n`, bumps on Play again), mode, theme, phone clip measurements (kind, clipMs, rms, peak, clipPct), bytes, AudD status / error code / message / HTTP status / latency, the full match (even when gated), gated, on/off-list, outcome (`matched-on-list` / `matched-off-list` / `matched` / `gated` / `no-match` / `error` / `timeout` / `capped`). `server/audd.js` now tells "no match" from AudD errors and network failures, and times out after 20 s (there was no timeout before).
- **Skipped silent clips**: the phone POSTs `/api/audd/skipped` (numbers only), so stalls and quiet rooms can be told apart.
- **Gameplay events**: room_created, room_reset (with theme), player_joined / rejoined / left / disconnected, picking_started, game_started (trigger + pick-phase seconds), square_swapped, song_called (source audd / manual / spotify, on/off-list), host_unmark, bingo (place, minute, songs called), game_ended (reason, minutes, on-list count, bingos, players), feedback_sent (no text).
- **Song lists**: Christmas + This Christmas, Christmas Time Is Here, Fairytale of New York, Driving Home for Christmas, Mele Kalikimaka, Hard Candy Christmas; 80s + Summer of '69, Dancing in the Dark, How Will I Know, True. Both pools go 45 → 51 / 49 (slightly fewer daubs per song on each card).
- **Verified:** client `npm run build` green; `scripts/test-bingo-matcher.js` all pass (updated for the new songs); a scripted full game against the real server with AudD stubbed and the data dir in a scratch folder: every event type above written with the expected fields, and a grep for the test player names in the log found 0.
- **NOT verified:** real phone (the clip measurements come from the phone's analyser), real AudD error codes, the log on the Railway volume.
- **Next:** step 3, `scripts/analyze-night.js` + the `ADMIN_TOKEN` download route (needs Dre's OK for the Railway variable).

### 2026-12-26 — Session 8 step 3: night analysis script + log download (Dre)

PR #8 (step 2 logging) merged and deployed. Step 3 built on `feature/night-analysis`.
- **`GET /api/admin/logs`** (`server/index.js`): lists log days, `?day=YYYY-MM-DD` downloads one. Token in the `Authorization: Bearer` header (never in the URL), constant-time compare; 404 when `ADMIN_TOKEN` is unset or wrong.
- **`ADMIN_TOKEN` set in Railway** (Dre approved 2026-12-26), with skip-deploys, so it takes effect with the next deploy (this PR's merge). The same value is in Dre's local `server/.env` (gitignored). Chad needs it shared privately if he's to run the script.
- **`scripts/analyze-night.js`**: `node scripts/analyze-night.js --fetch` downloads the last 2 UTC days to `docs/logs/events/` (gitignored) and prints: outcome breakdown (counted / off-list / filtered / not in AudD / noisy clip / our bug / skipped silent / capped), per game (players, start trigger, end, songs by source, hand-marked songs, un-marks, first bingo, 5-minute timeline, possible stalls), per theme + per song, "add to the list?" suggestions, errors, AudD latency. Thresholds are constants at the top of the script.
- **Verified:** against a local server with a test token: no / wrong token → 404, path-traversal day → 404, list + download work, report printed. Replayed the 267 real 2026-12-25 AudD results (converted to the new format, fake times): counted share 30% → 60% with steps 1–2 (filtered 143 → 62, all off-list).
- **NOT verified:** download from production (works only after this PR deploys), a real night's log.
- **Next:** play a game night, run `node scripts/analyze-night.js --fetch`, then step 4 (list fixes, host song list, stop re-asking AudD about a known song).

### 2026-12-26 — Road Trip theme night (Dre)

PR #9 (step 3) merged and deployed. New Bingo Night theme **Road Trip** (`roadtrip`) for Dre's SLC → Las Vegas family drive, on `feature/road-trip-theme`.
- **Pool** (`server/bingo-pools.js`, 45 songs): road/driving songs (Life Is a Highway, On the Road Again, Route 66, Fast Car, Country Roads, Holiday Road, 500 Miles...), all-ages car sing-alongs (Bohemian Rhapsody, Mr. Blue Sky, Happy, Old Town Road...), Las Vegas nods (Viva Las Vegas, Luck Be a Lady, The Killers) and Utah bands (Imagine Dragons, Neon Trees). Kids in the car, so clean picks only.
- **Look** (`client/src/bingo/RoadTripArt.jsx` + `themes.jsx`): red-rock frame, highway-sign green header, gas-pump free square, desert-highway decoration with a "LAS VEGAS 420" sign, packed car for the BINGO celebration.
- **Verified:** client build green; matcher test passes; Road Trip matching checked on AudD-style titles ("Life Is a Highway - From \"Cars\"", "(Get Your Kicks On) Route 66", "Sunflower (Spider-Man: ...)" etc.), no duplicate ids; art rendered to an image with headless Chrome and checked by eye.
- **NOT verified:** a real phone (card fit at 360px, the art in place on the card), AudD in a moving car.
- **Same day, follow-up (`feature/road-trip-kids-picks`):** PR #10 merged. The kids are 20–23, so 20 older road songs were swapped for their taste: Billie Eilish (BIRDS OF A FEATHER, bad guy, Happier Than Ever), Sabrina Carpenter (Espresso, Please Please Please, Feather), 2010s pop (Call Me Maybe, Teenage Dream, Style, Uptown Funk, Royals, Dancing On My Own, Midnight City, Get Lucky) and artier picks (Heat Waves, The Less I Know the Better, Motion Sickness, Pink + White, Good Luck Babe!, Pink Pony Club). Still 45 songs. A matching Spotify playlist ("Road Trip Bingo") is Dre's to curate. **If he changes the playlist, change this list to match**, or the new songs can't daub. Verified: matcher test passes, new titles checked against AudD-style variants.

### 2026-12-26 — Bingo Night advanced setup: custom songs, new card, playlist step (Dre)

Dre's request for the Road Trip alpha (just Dre + his two adult kids): edit the song list before the game, let players re-roll and choose songs, then curate the playlist before the music starts. Built on `feature/bingo-advanced-setup`.
- **Advanced mode** = host checkbox "Advanced: custom songs" under Theme night (Home, and Play again on the End screen). Stored as `room.bingoCustom`.
- **Host adds songs** (advanced) with the built-in song search (`/api/itunes/search`), in the lobby or during swap time (`host:bingo_add_song`); can remove an added song that's on no card (`host:bingo_remove_song`). A title already in the pool is reused, not duplicated.
- **🎲 New card** (all bingo rooms) during the player's swap time (`player:bingo_new_card`).
- **Any song on a square** (advanced): tap a square → "Put any song here" search (or use the text as typed) → `player:bingo_custom_square`. The song joins the room pool. Until swap time runs out.
- **Playlist step** (advanced): when swap time ends or everyone's ready, cards lock (`room.bingoCurating`) instead of the music starting. Host sees every song on a card, most-carded first, with "Copy the song list", then "▶ Start the music". The host can also lock early. Players see "The host is setting up the playlist."
- **Matching** now goes through `game.matchBingoSong(room, title)`: theme list first, then the room's added songs (`bingoPools.matchInSongs`, same exact/no-spaces/fuzzy rules). Used for daubing and the AudD gate bypass, so added songs count as on-list.
- **Logged:** pool_song_added, card_redealt, custom_square, cards_locked (+ `bingoCustom` on room_created).
- Play again keeps the advanced setting but starts from the theme list again (added songs are dropped).
- **Verified:** client build green; scripted socket test against the real server (AudD stubbed), run 3×, all pass: host add in lobby + duplicate reuse, new card, custom square reusing a list song and adding a new one, remove blocked for a carded song, all-ready → locked (not playing), no custom squares after lock, host start → playing, AudD match of an added song bypasses the gate and daubs; normal room: no adding, new card works, all-ready starts the music directly; Play again keeps advanced and drops added songs.
- **NOT verified:** any of the new screens on a real phone (search sheet, pool editor, playlist list at 360px).

### 2026-12-26 — Bingo: now playing + all songs played; Road Trip becomes an artist theme (Dre)

From Dre and Chad's phone test of advanced setup. On `feature/bingo-now-playing-artists`.
- **Phone test finding:** the phones (iPhone, Galaxy S22+) showed only the list, no search. The production log showed the room was advanced and only the host's browser ever sent custom squares or New card, so the phones were running the pre-deploy app (left open in the background). Fix: fully close and reopen. A "new version, reload" check was offered, not built yet.
- **Now playing:** during play the card banner shows the last song heard (detected or hand-marked), its artist, and whether it daubs anything ("✓ Daubs …" / "Not on the cards"), on the card screen and the caller board.
- **All songs played (N):** button opens a sheet listing every song played, newest first, incl. ones not on the cards, marking "On your card" / "On the cards" / "Not on the cards".
- **Artist themes:** `matchBy: 'artist'` on a theme makes squares artists; any song by a listed artist daubs, featured artists too ("Mark Ronson feat. Bruno Mars" → Bruno Mars; "Get Lucky" → Daft Punk + Pharrell). Played songs now carry `bingoIds`; un-marking one artist keeps the song's other squares. Advanced setup searches/adds artists in artist themes; wording switches to "artist" throughout.
- **Road Trip is now 45 artists**: the artists from the song list (Billie Eilish, Sabrina Carpenter, Chappell Roan, Tame Impala, Phoebe Bridgers, Frank Ocean, The Killers, Queen, Toto...) plus Tom Petty, Olivia Rodrigo, Lady Gaga, Harry Styles, Dua Lipa, The Weeknd. Aliases: ELO, Pharrell, Tom Petty and the Heartbreakers, Elvis.
- **Verified:** client build green; matcher test passes; scripted socket tests against the real server (AudD stubbed): artist room (add artist + dedupe, gate bypass for an added artist, featured artist, one song → two squares, unlisted artist still in the played list, same artist twice, partial un-mark, hand-marking an artist) all pass; advanced flow on a song theme (Christmas) still passes, run twice.
- **NOT verified:** on real phones (close and reopen the app first).

### 2026-12-26 — Auto-reload when a new version is deployed (Dre)

PR #13 merged. Fixes the "phones run the old app after a deploy" problem from the advanced-setup phone test. On `feature/version-reload`.
- Each production build gets an id (`client/vite.config.js`): baked into the client as `__BUILD_ID__` and written to `client/dist/version.json`. The server reads it at startup and reports it in `/api/config` (now `no-store`) and on every socket connection (`server:version`).
- `client/src/hooks/useVersionCheck.js`: on a mismatch (socket connect/reconnect, or the app coming back to the foreground) it reloads straight away on the home screen or in the lobby (the saved session rejoins); anywhere else it shows a "New version of the app — Reload" banner (host in an AudD game is told to tap Start listening again), and reloads by itself once back on home/lobby. One automatic reload per build, so a stubborn cache can't loop. Off in dev.
- **Verified:** build green; end-to-end in headless Chrome: page loaded on build A, server rebuilt and restarted on build B, page reloaded itself onto B within seconds (new script file, old page's marker gone).
- **NOT verified:** the mid-game banner path, and on real phones. Phones still running a pre-this-PR build need one last manual close + reopen; from then on it's automatic.

### 2026-12-26 — Pre-road-trip code review + hardening (Dre, with Claude)
Review of everything shipped 2026-12-25/26 (PRs #7–#14) before the SLC → Las Vegas Road Trip game. On `fix/road-trip-review`.
- **Crash check:** every Bingo screen rendered (React server-side render) in every state — lobby, swap, locked/curating, playing (with and without played songs), ended — for Road Trip / Christmas / Classic, advanced on and off, as host and as player: 379 renders, 0 crashes. The tap-to-open sheets (swap/search, all songs played, square info, now playing, BINGO overlay, search box) rendered directly: 20, 0 crashes. Scripted socket tests for the artist theme (11 checks) and advanced setup (15 checks) still pass; matcher tests pass.
- **Fix — reload loop guard (`useVersionCheck.js`):** the "back on a safe screen after a mid-game banner" reload wasn't limited to once per build, so a reload that came back on the same old build (stale cache) could reload over and over. Now every reload path goes through `reloadOnceFor(build)`.
- **Fix — AudD budget back-off (`GameScreen.jsx`):** the month was at 490/900 calls before a ~6-hour drive. After 3 misses in a row the loop stops doing the 3-second retry and captures every 2nd tick (~36s); after 6 misses, every 3rd tick (~54s). Any match or the host's "New song" resets it. Wake-checks don't count as misses.
- **Fix — dead-zone guard (`GameScreen.jsx`):** the identify request now gives up after 30s, and only one capture runs at a time. Before, in a no-signal stretch, captures could stack up and all hit AudD at once when signal came back.
- **NOT verified:** none of the three fixes has run on a real phone or against real audio (build + render tests only). If the cap is hit mid-drive the room falls back to Manual marking, as designed.

### 2026-12-26 — Road Trip artist facts (Dre, with Claude)
On `feature/artist-facts`. Each of the 45 Road Trip artists has a one-line fact (`ARTIST_FACTS` in `server/bingo-pools.js`, passed through `getSongs` as `fact`). Shown as "Did you know?" in the tap-a-square sheet, and under Now playing when a song by that artist plays. Several tie in to the drive: The Killers (Las Vegas), Imagine Dragons (Provo → Las Vegas), Neon Trees (Provo), Bruno Mars ("Little Elvis" in Honeymoon in Vegas). Artists added by hand (advanced mode) have no fact, so they show no box.
- **Verified:** build green; render test (fact appears in the square sheet and in Now playing; Christmas squares show no fact box); artist-theme socket test and matcher tests pass. Facts were written from general knowledge, not checked against sources one by one.
- **NOT verified:** on a real phone.

### 2026-12-27 — Crowdsourced pick stats (Dre, with Claude)
On `feature/pick-stats`. Dre's ask: record what players choose in every mode where they pick, so future playlists and gameplay can be shaped by real choices. Before this, picks lived only in memory for the game.
- **Raw log (event log, pruned at 90 days):** new `picks_submitted` (standard, party, DJ battle via `player:picks`; newlywed with backups/guesses; gong show with gongs) and `pick_results` at game end (per anonymous player, which picks came up). `square_swapped` now names the song taken off and put on; `custom_square` names the song it replaced.
- **Long-term totals:** new `server/pickStats.js` → `pick-stats.json` on the `/data` volume, never pruned, size bounded by distinct artists/songs (tens of KB). Per artist, overall and per mode: picked, hit, played, backup, gonged/gongHit, guessed. Per Bingo song (theme:id, or custom:artist|title): onCards, played, swappedIn/Out, added. Counted once per game at game end (all three end paths go through `logGameEnded`); swaps and adds counted as they happen. Saves are batched (5s), written temp-file-then-rename, and flushed on SIGTERM before a redeploy. Games abandoned before ending are only in the raw log.
- **Privacy:** no names, no player ids, no playlist names in the totals (raw log keeps the daily-salted player tag, as before). Free-typed Bingo squares in song themes are excluded from the totals. In artist themes a typed artist can't be told apart from a searched one, so it's included (trimmed to 80 chars).
- **Getting it:** `GET /api/admin/pick-stats` (existing `ADMIN_TOKEN`, 404 without it). `node scripts/pick-stats.js --fetch` prints most-picked artists with hit rate, picked-but-rarely-came-up, played-but-rarely-picked, most-gonged, and per Bingo theme the most-swapped-off songs and on-cards vs played. `--mode <m>` narrows to one mode.
- **Verified:** scripted socket test against a local server (standard, gong show, newlywed, Bingo classic swap, Bingo advanced host-add + custom square + typed square): totals and log lines checked by hand, typed text confirmed absent from the totals; SIGTERM flushed the file and the server still exited (143); matcher tests pass; client build green.
- **NOT verified:** party and DJ battle weren't run in the script (same `player:picks` path as standard); not run on Railway yet. Nothing on the phone changes.
- **Next:** after a few game nights, run the report and use it for the curated Bingo playlist Dre is planning.

### 2026-12-31 — Onboarding doc for Chad (Dre, with Claude)
On `docs/chad-onboarding`. Chad (GitHub `chillyc76`) is now a write collaborator; this gives him what he needs to clone, run and open PRs from his own laptop with his own Claude Code.
- **New `CONTRIBUTING.md`:** tools to install (Node 22, gh, Claude Code), clone + `npm run install:all`, `server/.env` setup, which keys he can get himself (his own AudD key, his own Spotify developer app) vs. what only Dre can do (add his Spotify email to Dre's app's User Management for Spotify on the live site; share Dre's AudD key if he'd rather not get one), running with `start.sh` or two terminals, phone-testing caveats (mic needs HTTPS or localhost; connect Spotify from the laptop's browser), and the branch + PR workflow from `CLAUDE.md`.
- **New `server/.env.example`:** every variable the server reads, names and descriptions only, no real values. README setup section now points to both.
- **Verified:** the backend boots and serves `/api/leaderboard` with only `.env.example` copied in (no keys); a request from an origin outside the CORS allowlist (as Chad's own LAN/Tailscale address would be) still gets a 200, so his phone can reach his local copy through the Vite proxy. Docs only, no code changed.
- **Rewritten for Windows (same day):** Chad is on Windows and new to dev setups, so `CONTRIBUTING.md` is now a numbered, plain-language Windows walkthrough (Git for Windows, Node 22 .msi, `gh auth login`, Claude Code, clone, `Copy-Item` for `.env`, run, branch + PR, phone testing via `ipconfig` + firewall). Added root `npm run server` / `npm run client` (work in PowerShell/cmd, since `start.sh` is Linux-only) and `.gitattributes` keeping `*.sh` at LF line endings.
- **Verified (Linux only):** `npm run server` + `npm run client` start both halves; the page and `/api/leaderboard` through the Vite proxy both return 200.
- **NOT verified:** any step on an actual Windows machine (installers, winget, PowerShell execution policy, firewall prompt). Expect a round of fixes after Chad's first try.
- **Reviewed again (same day):** Chad already has a paid Claude account, has accepted the GitHub invite (`chillyc76` is a collaborator), and Dre has added his Spotify account to the game's Spotify app. So the guide no longer has him make accounts or his own Spotify developer app; he uses the Spotify Client ID/secret Dre shares via the password manager. Found by reading the code: locally, Spotify login returns to `http://127.0.0.1:3009/spotify-callback`, which is served from `client/dist`, so a fresh clone must `npm run build` and host from `http://127.0.0.1:3009` (not the Vite page on 5174) for Spotify. Guide now says so. Not tested end to end. Also unconfirmed: whether `http://127.0.0.1:3009/auth/spotify/callback` is a saved Redirect URI on the Spotify app (the 2026-09 note above said it would need adding; Dre's local `.env` uses it).
