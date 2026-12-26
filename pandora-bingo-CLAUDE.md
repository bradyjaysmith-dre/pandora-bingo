# Pandora Bingo — Claude Code Context

Multiplayer music bingo. Not part of the Coherence Suite's shared-stack
convention (SQLite/JWT_SECRET/etc.) despite being grouped with it in some
older handoff notes — see "Stack" below for what's actually true.

## Planned Rewrite — Public Release Track (as of July 2026)

Planning is underway for a rewrite targeting Apple App Store / Google Play,
with real user accounts and prize-backed contests. **This is planning, not
yet in progress** — treat the rest of this file as describing the current
v12.x app until the rewrite actually starts.

Decisions made so far:
- **Prizes: third-party gift cards, house-funded** (not entry-fee-funded).
  Dre funds the prize directly; a provider like Tremendous or Tango Card
  handles payout. No pooled entry fees, no money transmission, no consideration
  element — avoids the gambling-law complexity that a paid-entry cash pool
  would trigger. Note bingo outcomes involve genuine chance (unlike Agon's
  skill-based challenges), so paid-entry + cash payout should be treated as
  much riskier here than for Agon, and isn't currently planned.
- **Account system:** leaning toward a managed auth provider (Clerk/Auth0/
  Supabase), replacing the current name-based/localStorage identity. Not
  finalized.
- **Store shell:** React Native/Expo is the leading candidate, mirroring
  Agon's Phase 3 plan. Not finalized.

Known gaps to close before/during the rewrite:
- No database of any kind currently exists (confirmed — see Stack below);
  the rewrite (real accounts + prize records) will want a real one, likely
  Postgres per the same reasoning used for Agon
- No security audit on record for this app specifically

See `README_pandora-bingo.md` → "Planned Rewrite — Public Release Track" for
the full decision log and open questions.

## Location & Deployment
- Path: `~/projects/pandora-bingo`
- Own git repo, remote `origin` at `git@github.com:bradyjaysmith-dre/pandora-bingo.git`,
  kept in sync with `origin/main`
- Deployment: **Railway** (production, `https://pandora-bingo.up.railway.app`),
  auto-deploys on every push to `main`. Project name on Railway is
  `imaginative-kindness`, service `pandora-bingo` — there's a second,
  unrelated Railway project (`genuine-wonder`) that also happens to have a
  service named `pandora-bingo`; don't link to that one by mistake.
- Local dev **is** run via `start.sh` (`bash start.sh`, `start.sh stop`,
  `start.sh logs`) — the earlier note here saying otherwise was wrong.
  Backend on port 3009, Vite dev server on port 5174.
- Real-time layer: **Socket.io**
- Auth: **Spotify OAuth only** — no shared `JWT_SECRET` pattern (this app
  doesn't use the Coherence Suite's shared-auth convention)

## Stack — confirmed
- **Frontend:** React + Vite, inline styles, dark theme. As of 2026-11-27 the
  look is **"Prime Time '74"** — a warm 1970s game-show skin (espresso brown
  bg, gold/pink/tangerine/aqua/blue accents, Shrikhand/Righteous/Nunito fonts,
  solid color-matched offset shadows, marquee bulbs, sunburst backdrop). The
  old navy/cyan/gold "retro TV" neon look is retired as the default but still
  exists as the selectable **"neon"** skin. See "Theming" below.
- **Backend:** Node + Express + Socket.io, CommonJS.
- **Database: none.** Game state lives entirely in server memory (rooms are
  ephemeral, gone on process restart). The only persistent data is
  `leaderboard.json` and `feedback.json` — plain JSON files on disk, written
  via `server/dataDir.js`, which resolves to Railway's mounted volume
  (`/data`, via `RAILWAY_VOLUME_MOUNT_PATH`) in production or the server
  directory in local dev. **Not SQLite, not Postgres.** Earlier revisions of
  the README described a `server/stats-db.js` SQLite database that was
  planned but never built — don't trust that description if you see it
  anywhere; it's been corrected in the README as of 2026-09-22.
- A Railway volume must be mounted at `/data` for `leaderboard.json`/
  `feedback.json` to survive redeploys. This was **not** the case until
  2026-09-22 — those files had been silently writing to the ephemeral
  container filesystem and getting wiped on every deploy. Fixed; see the
  DEV_PLAN delivery log for that date.

## Theming (CSS-variable skin system, added 2026-11-27)
- **Single source of truth:** `client/src/theme.css` (the `--pb-*` CSS variable
  tokens, one `:root` block per skin) + `client/src/theme.js` (var-backed `C`/`GC`
  token objects that the inline-styled components import, plus `T`, `MODE_THEME`,
  `SKINS`, and `getTheme()`/`setTheme()`). The 6 old per-component `C`/`GC` color
  blocks were deleted in favor of importing from `theme.js`.
- **How skins switch:** a skin = one block of `--pb-*` vars keyed by a
  `data-theme` attribute on `<html>`. `main.jsx` applies the saved skin before
  paint; `setTheme(id)` (exported from `theme.js`, also on `window.setPbTheme`)
  flips `data-theme` + persists to `localStorage['pandora_theme']`. Because the
  inline styles reference `var(--pb-*)` strings (and translucent fills use
  `rgba(var(--pb-<accent>-rgb), A)`), changing the attribute re-colors the whole
  app live with no rebuild. **Every** screen is tokenized — Pick/End/Game
  included — so a switch covers everything.
- **Two skins today:** `prime74` (default) and `neon` (the old look; neon
  currently shares the '74 fonts — per-skin fonts not done yet). Add a skin by
  adding a `:root[data-theme="x"]` block in `theme.css` + an entry in `SKINS`.
- **Host-facing switcher:** an "App theme (this device)" `<select>` in the Game
  Settings form (HomeScreen). Per-device only — it does NOT broadcast the host's
  skin to other players in the room (that's an open follow-up).
- **Constraints honored:** visual-only; layout, z-index stacking, safe-area
  padding, and the Session-1 `button { appearance: none }` reset (in `index.css`)
  were deliberately left untouched throughout.

## Game modes & music→picks link
- **Modes:** `standard`, `party`, `bingo` (Bingo Night, see below), `newlywed`, `gongshow`, `djbattle` (in
  `server/game.js`; copy/accents in `client/src/gameModeInfo.js`). **Party mode**
  (added 2026-11-27) is casual/social: a shared pick Board where every picked
  artist is visible but who picked it stays hidden until it plays, reveal-on-play
  celebration, and it does NOT end on reaching the target (host ends it; winner by
  top score).
- **Playlist-seeded picks (2026-11-27):** when the host connects Spotify and picks
  one of their playlists, the artist pick pool is seeded from that playlist's real
  artists (`spotify.getPlaylistArtists` → `seedArtistPool` in `server/index.js`),
  so players can only pick artists that are actually on tonight's playlist and
  their picks reliably come up. Falls back to the static shuffled pool
  (`server/dynamic-songs.js`) when no playlist is chosen.

## Bingo Night (`gameMode: 'bingo'`, added 2026-12-25)
- Classic 5×5 song card, auto-daub, any line wins, places for 2nd/3rd, no clock. The picking phase is a 5-minute card swap window.
- Played songs are matched by **title** against the room's theme pool (`server/bingo-pools.js`), so any artist's version counts.
- **Artist themes** (`matchBy: 'artist'` in `bingo-pools.js`; today only `roadtrip`): squares are artists and any song by a listed artist daubs (featured artists too, via `game.artistMatches`). A played song can daub several squares, so played songs carry `bingoIds` (array); `bingoId` is kept as the first id. All matching goes through `game.matchBingoSongs(room, title, artist)`.
- **Theme nights** = a song pool in `server/bingo-pools.js` + a look in `client/src/bingo/themes.jsx` with the same id. Stored on the room (`room.bingoTheme`), so all players see it. Today: `classic`, `christmas`, `eighties`, `roadtrip`.
- UI: `client/src/components/BingoNight.jsx`, plugged into GameScreen/App/Home/Lobby/End.

## Music source (AudD / Spotify) — current state
- **AudD is the primary engine** and the only source whose terms allow a public/
  monetized game. Mic capture loop lives in `client/src/components/GameScreen.jsx`;
  the server proxy is `server/audd.js` (key stays server-side). As of the
  2026-12-12 music-source work: clips are ~10s on an ~18s loop with an AnalyserNode
  silence gate (near-silent clips are skipped, not sent); after a match the client
  sleeps until ~12s before the song ends using AudD's `timecode` +
  `apple_music.durationInMillis` (falls back to the old fixed 60s pause when length
  is unknown), with a "New song →" button + periodic wake-check to catch host skips;
  artist matching in `server/game.js` is now accent/punctuation-normalized (+ a small
  alias map in `server/dynamic-songs.js`); and a durable monthly budget guard
  (`server/audd-usage.js`, persisted to the `/data` volume, `AUDD_MONTHLY_LIMIT` env,
  default 900 for the $5 tier) returns `{capped:true}` past the cap so the
  room falls back to Manual. Full rationale + plan: `MUSIC_SOURCE_ASSESSMENT_pandora-bingo.md`.
- **Spotify is strictly family-only.** Its Developer Policy III.2 bans games, and the
  25-user Dev-Mode cap can't be lifted for a game, so it can never go public. Gated by
  `SPOTIFY_ENABLED` (default true for local/family). When false, the Spotify routes
  (`/auth/spotify*`, `/api/spotify/*`) 404 **server-side** and polling is a no-op — not
  just UI-hidden. **Public builds must set `SPOTIFY_ENABLED=false`.** Last.fm is parked
  (non-commercial license, 50k/mo cap).

## Known Issues / Open Items
- No dedicated security audit findings on record for this app (past audits
  focused on PTM, Lifestyle Design, and Assemble).
- Not wired into `~/stop-app.sh` — fine, it has its own `start.sh stop`.
- Beta-Readiness Sprint (`DEV_PLAN_pandora-bingo.md`) is the active work
  track as of September 2026 — read that file first, it's more current than
  this one for anything about what's shipped vs. what's still open,
  especially real-device testing status.
- **RESOLVED (v14, 2026-12-13):** the Android Chrome pick-screen "large blank
  area / too small" bug (flagged 2026-09-21). Two causes: (1) a layout bug — the
  search-results pane was hard-capped at 280px above a `position:fixed` footer, so
  short content left a big void; fixed by making Pick/Game screens fluid `100dvh`
  mobile-first layouts (see v14/v14.1 in the README changelog + DEV_PLAN). (2) the
  "whole app tiny / narrow column" symptom was **Chrome's per-site "Request desktop
  site" being ON** (overrides the viewport meta → ~980px desktop layout scaled down)
  — an environment setting, not a code bug.
- **PWA / "Request desktop site" gotcha (keep in mind for any future mobile-layout
  report):** the app is usually run as an **installed standalone PWA** (`display:
  standalone`, no Chrome ⋮ menu). Chrome's "Request desktop site" is remembered
  *per-site* and overrides `width=device-width`; the standalone PWA inherits it and
  gives no way to toggle it. If a phone shows the app desktop-width/tiny, it's this —
  clear Desktop-site in a normal tab, then re-install the PWA (or Clear & reset site
  data). The code/meta are correct. Full note in `README_pandora-bingo.md` → PWA
  Troubleshooting.

## Suite-Wide Conventions (apply where relevant)
- Complete replacement files for complex components; targeted edits for simple changes
- Quick answers first, then caveats
- Honest pushback welcome — yield when directed to relent
- No TypeScript unless asked
- Dark theme on all apps
- `.gitignore` already covers `node_modules/`, `client/dist/`, `.env`,
  `leaderboard.json`, `feedback.json`, `song-cache.json`

## Suggested first Claude Code session task
Read `DEV_PLAN_pandora-bingo.md` in full before starting any work on the
Beta-Readiness Sprint — it has session-by-session scope, acceptance
criteria, and a delivery log that tracks what's actually been verified on a
real device vs. shipped-but-unverified. Don't assume something works on a
phone just because the code looks right; several bugs this sprint (button
rendering, the manual mark-as-played screen) only became apparent once
actually tested or traced through server logs.
