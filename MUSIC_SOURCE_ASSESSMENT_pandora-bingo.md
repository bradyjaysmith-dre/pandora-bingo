# Music Source Assessment — Pandora Bingo

> **STATUS (updated 2026-12-14): Phase 1 SHIPPED + deployed** (README v13.5.0). All six items below were built — artist-name normalization, song-length-aware listening, durable AudD budget guard, longer clip + silence gate + smarter retry, Spotify server-side lockdown, device persistence + loopback guidance — plus a follow-up **Apple Music confidence gate** added after the first on-device test showed AudD misattributing wrong artists on a phone mic. The §5 open questions are answered inline. Current status, on-device findings, and remaining tuning live in `DEV_PLAN_pandora-bingo.md`'s delivery log (entries dated 2026-12-12 → 2026-12-13). This document is kept as the original assessment/rationale.

**Date:** 2026-12-12
**Author:** Claude Code (assess & plan only — no code changed *in that session*; Phase 1 was built in later sessions — see status banner above)
**Inputs:** `MUSIC_SOURCE_REVIEW_BRIEF_pandora-bingo (1).md` (the review brief) and
`MUSIC_SOURCE_INVESTIGATION_pandora-bingo.md` (the original research report).
**Method:** every claim below was checked against the actual source in this repo
(file:line cited). One web lookup was done against AudD's live docs — cited in §3.1.
All resident project files (`pandora-bingo-CLAUDE.md`, `README_pandora-bingo.md`,
`DEV_PLAN_pandora-bingo.md`) were treated as authoritative over the brief.

---

## 1. Summary

The brief's analysis holds up well against the code, with two corrections in Dre's
favor. Build order, highest value first:

1. **Artist-name normalization (3.4)** — tiny, zero-risk, fixes real missed matches
   on every non-Spotify source ("Beyoncé", "P!nk", leading "The", "& The …" bands).
2. **Song-length-aware listening (3.1)** — the single biggest cost lever, and the
   verified AudD field names make it buildable. This alone moves **family play from
   ~3–6 room-hours/month on the $5 tier to ~20–50 room-hours/month** — i.e. it's the
   difference between the Starter tier being useless and being enough for family use.
3. **Durable AudD budget guard (3.5)** — corrected: it must persist to the `/data`
   volume (via the existing `server/dataDir.js`), not live in memory. An in-memory
   counter resets on every push-to-main redeploy and is worthless as a spend cap.
4. **Retry rethink + silence gate + longer clips (3.2/3.3)** — cheap, pairs with 3.1.
5. **Spotify server-side lockdown (3.7)** — small, and worth doing *now*: the Spotify
   OAuth routes currently respond even when `SPOTIFY_ENABLED=false`.
6. **Persist input device + loopback guidance (3.6)** — real win for Dre's own desktop
   DJ setup, near-zero value for phone-first public hosts; keep it, keep it low.

Two things the brief got slightly off: the **stats-DB "contradiction" is already
resolved in the repo** — the resident files agree with the investigation (no DB was
ever built), so there's nothing to fix *in the repo*; only the external Claude.ai
Project instructions are stale. And the **manual mark-as-played `songPool` bug was
already fixed** (2026-09-22) — only stale *comments* remain.

---

## 2. Verification table

| # | Claim | Verdict | Evidence | Note |
|---|---|---|---|---|
| 2.1 | `server/stats-db.js` does not exist | **Confirmed** | `ls server/stats-db.js` → No such file; not in `package.json` | — |
| 2.1 | `better-sqlite3` not a dependency | **Confirmed** | `server/package.json` has no such dep | — |
| 2.1 | `STATS_DB_PATH` referenced | **Partly** | Not in code. Exists as an *unused* Railway env var (`DEV_PLAN:293`) | Configured, never read |
| 2.1 | A Railway volume exists | **Confirmed** | `/data` mounted via `RAILWAY_VOLUME_MOUNT_PATH`; used by `server/dataDir.js` for `leaderboard.json`/`feedback.json` (`CLAUDE.md:62-74`) | **This is the durable home for 3.5** |
| 2.1 | What persists today | **Confirmed** | `leaderboard.json` + `feedback.json` only, via `server/dataDir.js`. AudD stats are client-side `localStorage` (`GameScreen.jsx:567-579`) | — |
| 2.1 | Which doc is stale | — | The **repo** docs are correct (`CLAUDE.md:66-69`, `README:59`, `README:423`). The stale source is the **brief's quoted "project instructions"** (old Claude.ai Project knowledge). | Fix outside the repo |
| 2.2 | Capture interval is 15 s | **Confirmed** | `setInterval(captureAndIdentify, 15000)` `GameScreen.jsx:713` | — |
| 2.2 | A debug string wrongly says 10 s | **Confirmed** | `auddDebug('✅ Mic open — capturing every 10s')` `GameScreen.jsx:708` | Only one stale string found; no stale *comment* matching "10 s" located |
| 2.2 | Clip length is 6 s | **Confirmed** | `setTimeout(() => recorder.stop(), 6000)` `GameScreen.jsx:625`; debug `:616` | — |
| 2.2 | Post-match pause is 60 s | **Confirmed** | `auddPausedRef.current=true; setTimeout(…60000)` `GameScreen.jsx:658-663` | — |
| 2.2 | Null → one retry after 3 s | **Confirmed** | `GameScreen.jsx:666-669`, guarded by `isRetry` | — |
| 2.2 | No server-side rate limit / monthly guard | **Confirmed** | `/api/audd/identify` just buffers and calls `audd.identify` `index.js:94-108` — no counter | — |
| 2.2 | `return=song` only | **Confirmed** | `server/audd.js:36-40` sends exactly `return=song`; parses only `title`/`artist` `:72-76` | No `timecode`/length parsed today |
| 2.3 | `enumerateDevices` + `audioinput` filter + `<select>` + `deviceId:{exact}` | **Confirmed** | `:547-548`, `:1225-1238`, `:692` | — |
| 2.3 | `selectedDeviceId` not persisted | **Confirmed** | `useState('')` `:535`; only `STATS_KEY` touches `localStorage`, not the device | — |
| 2.3 | DSP flags all `false` | **Confirmed** | `echoCancellation/noiseSuppression/autoGainControl: false` in **both** constraint branches `:693-701` | Keep false (brief's Android/Bluetooth reason stands) |
| 2.4 | ID-match first, string fallback | **Confirmed** | `game.js:210-214` | — |
| 2.4 | Split tokens `, & ft feat`, no normalization | **Confirmed** | `split(/\s*[,&]\s*\|\s+ft\.?\s+\|\s+feat\.?\s+/)` then `=== pick.name.toLowerCase().trim()` `game.js:213-214` | No NFKD/accent/punct handling |
| 2.4 | Static pool has no stable ID per artist | **Confirmed** | `dynamic-songs.js:69` → `.map(name => ({ name }))` — name only, no MBID | ID path only ever fires for Spotify-seeded picks |
| 2.5 | Manual grid iterates always-empty `songPool` | **Wrong (already fixed)** | `ManualMarkGrid` takes `predictedArtists`/`playedSongs` props `GameScreen.jsx:379-393`; fixed 2026-09-22 (`DEV_PLAN:322-331`) | Stale *comments* remain at `:377` and `:900` |

**Concrete match-failure cases provable from the pool + tokenizer:**
- `Beyoncé` (pool `:21`) vs AudD `"Beyonce"` → miss (accent).
- `P!nk` (pool `:23`) vs AudD `"Pink"` → miss (punctuation).
- `The Weeknd` / `The Killers` / `The 1975` / `The Rolling Stones` → miss if either side drops/adds a leading "The".
- `Florence + The Machine` (pool `:47`) → `+` is not a separator; AudD returning `"Florence and the Machine"` or `"Florence + the Machine"` won't token-equal.
- `Mumford & Sons` / `Of Monsters and Men` → `&` splits to `["mumford","sons"]`; `"and"` does not split, so `"of monsters and men"` stays one token (asymmetric handling).
- `Guns N' Roses` (`:45`) → apostrophe variants won't match.
- `AC/DC` (`:45`) → `/` isn't a separator, so it survives as one token and *will* match if AudD returns `"AC/DC"` — low risk, but accent/case still matter.

---

## 3. Proposal assessments

### 3.1 — Song-length-aware listening *(NEW, biggest lever)*
- **Feasibility: high.** The required AudD fields are verified live (see below). Timing
  logic is self-contained in the client, which already owns `auddPausedRef` and the loop.
- **AudD field verification** — fetched `https://docs.audd.io/` on 2026-12-12:
  - `timecode` **confirmed**, format `"MM:SS"` (docs example `"02:32"`). Comes back in the
    base result; no extra `return` provider needed for it.
  - `return` accepts comma-separated providers: **`apple_music`, `spotify`, `deezer`,
    `musicbrainz`** (`napster` was removed). Example `apple_music,spotify`.
  - `apple_music.durationInMillis` **confirmed** (docs example `170799`).
  - `spotify.duration_ms` **confirmed** (docs example `170066`).
  - `musicbrainz` recording `length` — **UNVERIFIED**: the docs page shows no MusicBrainz
    example JSON. Do not plan around a MusicBrainz `length` field until confirmed.
  - Whether extra `return` providers change **pricing** — **UNVERIFIED** (docs don't say;
    appears to be metadata enrichment billed per request, not per provider). Confirm with AudD.
- **Recommendation: DO — but use `apple_music` for length, not `musicbrainz`.** The brief
  prefers MusicBrainz to keep Spotify data out of the public path; that reasoning only
  applies to the *Spotify* block. `apple_music.durationInMillis` is verified, is AudD's own
  enrichment (not a direct Apple API call we make), and carries no Spotify terms. Request
  `return=apple_music` (fall back to `spotify.duration_ms` only in family builds if Apple is
  missing). Keep MusicBrainz as a later option *if* its `length` field is verified — it's the
  cleanest for the eventual ID-matching work in 3.4.
- **Sketch confirmed against the code:** parse `timecode` ("MM:SS" → seconds) + length (ms→s);
  `remaining = length − timecode`; sleep `max(minPause, remaining − buffer)` with buffer ≈
  12–15 s; cap at ~6 min; **fall back to today's fixed 60 s pause** when length is missing.
  The server already dedupes with `auddLastTrack` (`index.js:727`), so a slightly-early wake
  that re-identifies the same song is harmless.
- **Skip handling: recommend (c) both, button-primary.** A host-facing **"Next song →"**
  button that clears `auddPausedRef` and fires an immediate capture (the host is right there
  and knows when they skip), *plus* a cheap safety re-check every ~75 s while asleep that does
  one capture and, if it's a *different* track than `auddLastTrack`, exits the sleep. The
  periodic check bounds the worst case if the host forgets the button.
- **Where it lives: client (`GameScreen.jsx`).** It already owns capture timing and the pause
  ref; the server stays a stateless proxy + deduper. No server change needed except passing the
  new `return` param through `audd.js` and surfacing `timecode`/duration in the result.
- **Effort: M.** Risk: medium — timing math + the skip UX are the fiddly parts; everything
  else is mechanical.
- **Files:** `server/audd.js` (add `return=apple_music`, parse `timecode` + `durationInMillis`),
  `client/src/components/GameScreen.jsx` (sleep-until-end logic, "Next song" button, periodic
  wake-check).
- **Impact estimate:** today ≈ **150–300 req/room-hour**. With length-aware sleeping, a
  3–3.5 min song costs ~1 confirming call (+ maybe 1 retry + 1 wake-check) instead of ~12–16
  polls. At ~16–20 songs/hour that's ≈ **20–50 req/room-hour** — a **5–10× cut**. This is what
  makes the $5 Starter (1,000 req) tier actually cover family play (~20–50 room-hours/month
  vs. ~3–6 today), and drops a public launch's $450 (100k) tier from ~330–660 to ~2,000–5,000
  room-hours/month.

### 3.2 — Rethink the 3 s retry on a miss
- **Feasibility: high.** Self-contained in `captureAndIdentify` (`:600-669`).
- **Recommendation: MODIFY — gate the retry on loudness, don't drop it outright.** A flat drop
  loses easy recoveries (a match that just needed one more clip); a blind retry doubles cost in
  the exact rooms (noisy) where the second clip is also garbage. Keep the single retry but only
  fire it when the clip's RMS (from 3.3's `AnalyserNode`) was above threshold. This folds the
  retry into the silence gate for one coherent change.
- **Effort: S.** Risk: low. **Files:** `GameScreen.jsx`. Pairs with 3.3.

### 3.3 — Longer clips + silence check
- **Feasibility: high.** **Body-size is a non-issue** — `/api/audd/identify` reads the raw
  stream via `req.on('data')` (`index.js:95-99`) and bypasses `express.json()` (`:54`, default
  100 kb), so a longer clip won't hit a body limit.
- **Clip length:** 6 s → ~10–12 s is reasonable (AudD ~12 s claim is **unverified** against
  docs — treat as a tuning value, not a hard spec). A 12 s clip inside a 15 s loop leaves ~3 s
  headroom for encode+upload; **tighten the loop to ~18–20 s if clips go to 12 s** so capture
  never overlaps the next tick. (Less relevant once 3.1 lands, since the loop mostly sleeps.)
- **Silence gate:** add an `AnalyserNode` on the existing stream, compute RMS, skip POSTing
  near-silent clips. Direct cost saving + fewer nulls.
- **iOS Safari / Android Chrome with longer `MediaRecorder` clips:** **UNVERIFIED here** —
  needs on-device testing (consistent with the standing real-device rule). Flag, don't assume.
- **Recommendation: DO.** **Effort: S.** Risk: low (minus the on-device unknown). **Files:**
  `GameScreen.jsx`.

### 3.4 — Artist-name normalization + aliases
- **Feasibility: high, lowest-risk high-value change in the set.**
- **Recommendation: DO.** NFKD + strip diacritics/punctuation + collapse whitespace + drop a
  leading "the", applied to **both** sides of the compare in `songMatchesPick` (`game.js:213-214`).
  Add a small hand-maintained alias map for the known stylized/"& The …" cases in the pool.
- **Tokenizer question (`x` / `with` / `vs` as separators):** recommend **not** adding these in
  Phase 1. `with`/`vs` as separators risk false positives (e.g. a feature credit matching the
  wrong picked artist); the accent/punct fix covers the real-world misses. Revisit only if logs
  show feature-credit misses.
- **Future (not Phase 1): MBID matching.** Add MusicBrainz artist IDs to the static pool and
  request `return=musicbrainz` so mic matches can be exact-by-ID like Spotify's. Blocked on
  verifying the MusicBrainz `length`/ID fields in AudD's response (see 3.1). Worth shaping the
  3.4 data structure (pool entries become `{name, mbid?, aliases?}`) so this is additive later.
- **Effort: S.** Risk: low. **Files:** `server/game.js`; optionally `server/dynamic-songs.js`
  (alias map / pool shape).

### 3.5 — AudD budget guard *(corrected: must be durable)*
- **Feasibility: high, and the durable store already exists.** The brief's correction is right:
  an in-memory counter resets on every push-to-main redeploy (Railway auto-deploys on push), so
  it can't guard spend. **Use `server/dataDir.js`** to write a small JSON counter
  (`audd-usage.json`) onto the `/data` volume, exactly like `leaderboard.json`. No SQLite needed;
  this matches the current architecture. (The investigation report's plan item 5 said "in-memory
  is fine" — that's **wrong** and should be overridden by this.)
- **Behavior at cap:** degrade, don't fail silently — when `AUDD_MONTHLY_LIMIT` is hit, stop
  calling AudD and emit a host-facing notice that the room has fallen back to **Manual** marking
  (the `ManualMarkGrid` path already works). Day + month counters, month rolls over by calendar
  month.
- **Logging:** log per-room request count and match rate so real per-room-hour numbers replace
  the estimates in §3.1. This is how we validate the 5–10× claim after shipping.
- **Recommendation: DO.** **Effort: S–M.** Risk: low. **Files:** `server/index.js` (count in the
  `/api/audd/identify` handler + enforce), new `server/audd-usage.js` (or inline), `server/dataDir.js`
  (reuse).

### 3.6 — Persist input device + loopback guidance
- **Feasibility: high.** Picker already exists; just add `localStorage` save/restore of
  `selectedDeviceId` with a fallback to `''` when the saved device is no longer enumerated.
- **Recommendation: DO, keep it low priority.** Real value for Dre's own desktop/Pop!_OS DJ
  setup (PulseAudio monitor sources); **near-zero for phone-first public hosts** — mobile
  browsers can't capture the phone's own/Bluetooth output. Add the host-facing loopback note near
  the picker and to `README_pandora-bingo.md`.
- **`getDisplayMedia({audio:true})` tab capture:** assess later, not Phase 1. Desktop-Chrome only,
  re-prompts every session; a nice-to-have for browser-player desktop hosts, not worth the UX cost now.
- **Effort: S.** Risk: low. **Files:** `GameScreen.jsx`, `README_pandora-bingo.md`.

### 3.7 — Lock Spotify off for public builds
- **Feasibility: high — and there's a real gap to close.** `SPOTIFY_ENABLED` (`index.js:48`)
  only drives `/api/config`'s `spotifyAvailable` flag (`:87`), which hides the **UI**. The server
  routes **`/auth/spotify` (`:149`), `/auth/spotify/callback` (`:153`), `/api/spotify/playlists`
  (`:168`)** and `startSpotifyPolling` (`:661`) do **not** check the flag — they still respond
  when it's off.
- **Recommendation: DO, and gate server-side** (return 404/disabled when `!SPOTIFY_ENABLED`),
  not just hide the UI. Low effort, removes a live liability given Policy III.2. Document
  "Spotify = family-only" in `README_pandora-bingo.md` and `pandora-bingo-CLAUDE.md`.
- **Effort: S.** Risk: low. **Files:** `server/index.js` (guard the four Spotify entry points),
  the two docs.

### 3.8 — ACRCloud adapter (optional, not Phase 1)
- `server/audd.js` is already a clean single-function proxy: `identify(buffer) → {title, artist}
  | null` with the HTTP details encapsulated. Adding a second recognizer later is easy.
- **Recommendation for now:** when doing 3.1/3.4, widen the AudD return object to the common shape
  `{title, artist, ids?, timecode?, length?}` so a future `server/acrcloud.js` can mirror it and a
  source switch can pick between them. **Don't build ACRCloud in Phase 1.** Effort to prep: ~0
  (just the object shape). Full adapter later: M.

---

## 4. Revised Phase-1 plan (ordered, files + change, no code)

Order rationale: quickest zero-risk win first; then the cost lever that decides tier economics;
then the durable guard that caps spend; then the cheap accuracy/retry pairing; then the Spotify
liability fix; desktop-only device work last. Items 1–5 should land **before any public beta**
(~June 2027); item 6 is a family-party win that can land anytime.

0. **(Outside the repo, Dre) Fix the stale stats-DB "project instructions"** in the Claude.ai
   Project knowledge so it matches the repo (no SQLite / no `stats-db.js`). Nothing to change in
   the repo — `README`/`CLAUDE.md` are already correct.

1. **Artist-name normalization + alias map.** `server/game.js` `songMatchesPick` (`:213-214`) —
   NFKD + strip diacritics/punct + collapse whitespace + drop leading "the", both sides;
   `server/dynamic-songs.js` — optional alias map + shift pool entries toward `{name, aliases?}`.
   Effort **S**.

2. **Song-length-aware listening.** `server/audd.js` — send `return=apple_music`, parse
   `timecode` + `apple_music.durationInMillis`, return `{title, artist, timecode?, length?}`;
   `client/src/components/GameScreen.jsx` — replace the fixed 60 s pause with
   `sleep = max(minPause, remaining − ~12s)` capped ~6 min, fallback 60 s when length missing,
   add a **"Next song →"** button (clears `auddPausedRef`, immediate capture) + a ~75 s
   safety wake-check. Effort **M**.

3. **Durable AudD budget guard + usage logging.** `server/index.js` (`/api/audd/identify` `:94`)
   — day/month counters enforced against `AUDD_MONTHLY_LIMIT`; at cap, stop calling AudD and emit
   a host notice to fall back to Manual; log per-room requests + match rate. Persist via
   `server/dataDir.js` to `/data/audd-usage.json` (new small module). Effort **S–M**.

4. **Longer clip + silence gate + smarter retry (3.2 + 3.3 together).**
   `client/src/components/GameScreen.jsx` — clip 6 s → ~10–12 s (and widen the loop to ~18–20 s
   if 12 s), add an `AnalyserNode` RMS gate to skip near-silent clips, and only fire the single
   3 s retry when the clip's RMS was above threshold. Effort **S**. (On-device `MediaRecorder`
   behavior with longer clips = flagged unverified, needs a phone test.)

5. **Spotify public-build lockdown.** `server/index.js` — gate `/auth/spotify`,
   `/auth/spotify/callback`, `/api/spotify/playlists`, and `startSpotifyPolling` on
   `SPOTIFY_ENABLED`; `README_pandora-bingo.md` + `pandora-bingo-CLAUDE.md` — document
   "Spotify = family-only." Effort **S**.

6. **Persist input device + loopback guidance.** `client/src/components/GameScreen.jsx` —
   save/restore `selectedDeviceId` in `localStorage`, fall back to `''`; add a loopback/line-in
   note near the picker; `README_pandora-bingo.md` — same note. Effort **S**.

**Cleanup folded in wherever the file is already open:** fix the stale "every 10s" debug string
(`GameScreen.jsx:708`) during item 2 or 4; fix the stale `songPool`-always-empty comments
(`GameScreen.jsx:377`, `:900`) during item 4.

**Request-count estimate (per room-hour):** **before ≈ 150–300**; **after items 2+4 ≈ 20–50**
(5–10× cut). This is an estimate; item 3's logging will replace it with real numbers.

---

## 5. Open questions for Dre — ANSWERED 2026-12-12

1. **Desktop vs phone host for public play?** → **Phone-first.** Public hosts assumed to be on a
   phone. Lean on AudD room-mic + the 3.1/3.4 accuracy/cost work; loopback (3.6) stays a
   low-priority desktop/family-only extra, not a headline feature.
2. **AudD monthly spend ceiling / tier?** → **$5 Starter (1,000/mo).** Code the budget guard's
   default cap near the Starter tier (read `AUDD_MONTHLY_LIMIT` from env, conservative fallback
   ~900). Family-scale is the target now; brother revisits the number at public launch.
3. **Length source for 3.1?** → **`apple_music.durationInMillis`** (verified). Primary length
   source on the public path; today's 60 s pause is the fallback when it's missing.
4. **Does `return=apple_music` change AudD pricing?** → **PENDING** — still unverified; appears to
   be per-request billing regardless of providers. Confirm with AudD before relying on it; low risk.
5. **One recognizer or two (ACRCloud)?** → **AudD only, shape the interface now.** Widen `audd.js`'s
   return to a common `{title, artist, ids?, timecode?, length?}` shape so a second recognizer is
   cheap later. No ACRCloud adapter in Phase 1.
6. **AudD written ToS** → **PENDING (Dre/brother, external).** Not obtained; landing page has no
   standalone ToS link. Needed before monetizing. No code depends on it.
7. **Spotify Development Mode limits** → **PENDING (Dre, external).** Check the Spotify developer
   dashboard for any 2026 tightening of the 25-user cap. No code depends on it.

---

## 6. Doc fixes needed

- **Claude.ai Project instructions (external to repo):** stale — still describe a
  `better-sqlite3` / `stats.db` / `STATS_DB_PATH` stats DB and list `server/stats-db.js` as a key
  file. None of that was ever built. The repo docs are already correct; update the Project
  knowledge to match. *(Dre's to do — it's not in the repo.)*
- **`client/src/components/GameScreen.jsx:708`** — debug string says "capturing every 10s"; the
  real interval is 15 s (`:713`). Fix when touching the file.
- **`client/src/components/GameScreen.jsx:377` and `:900`** — comments still say
  "room.songPool is always empty" / "Song mode is retired, so room.songPool…". `ManualMarkGrid`
  no longer iterates `songPool` (fixed 2026-09-22); the comments are stale and misleading.
- **No repo doc fix needed for the stats DB** — `README_pandora-bingo.md:59`/`:423` and
  `pandora-bingo-CLAUDE.md:66-69` already state it was never built. (Noted so no one "fixes" a
  correct doc.)

---

## Unverified items (flagged, not filled from memory)

- MusicBrainz `length` field name/shape in AudD responses (docs show no example).
- Whether extra `return` providers affect AudD pricing.
- AudD's "~12 s processing" clip-length claim (not in the docs I read).
- `MediaRecorder` behavior with 10–12 s clips on iOS Safari / Android Chrome (needs a device test).
- AudD's standalone written Terms of Service (no link surfaced).
- Current Spotify Development Mode user cap in 2026.

---

## Commands to add this assessment (Dre runs these)

```bash
cd ~/projects/pandora-bingo
git add MUSIC_SOURCE_ASSESSMENT_pandora-bingo.md
git commit -m "Docs: assessment + revised Phase-1 plan for music-source work

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
git push origin main
```

> Note: a push to `main` triggers a Railway redeploy. This commit is docs-only (no server/client
> code), so the redeploy is a no-op for the running app — safe, but worth knowing.
