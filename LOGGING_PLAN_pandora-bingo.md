# Pandora Bingo: Recognition Logging & Gameplay Analysis Plan

**Status:** PLAN ONLY. Nothing built, committed or deployed. Awaiting Dre's review.
**Written:** 2026-12-25 (night), after the Christmas / 80s Bingo Night games.
**Branch:** `feature/game-analytics-plan` (this file is uncommitted).
**Backup:** `main` is untouched and clean at `39315a4`. Tonight's production log is saved locally (gitignored, has player names) at `docs/logs/railway-2026-12-25-bingo-night.log`.

---

## 0. What tonight's logs already tell us

Railway still had tonight's log (deploy `0c2168a9`, 13:40 MT). Rooms: `JPBBKL` (Christmas, 5 calls, abandoned), `TDNY26` (Classic, never detected), `XZUPBQ` (Christmas, then "Play again", where the 80s songs played).

**267 AudD calls in total:**

| Outcome | Calls | Share | What it means |
|---|---|---|---|
| AudD matched, and the match was used | 79 | 30% | Worked |
| **AudD matched, then OUR server threw it away** | **143** | **54%** | Apple Music gate (`AUDD_REQUIRE_APPLE_MUSIC`) |
| AudD found no match | 45 | 17% | Not in its database, or a noisy or bad clip (we can't tell which today) |
| AudD/network errors | 0 logged | — | Errors are invisible today (see below) |

**So the main cause of "unrecognized" songs tonight was our own filter, not AudD and not background noise.** AudD correctly named these, and the server discarded them because AudD didn't attach Apple Music details:

| Song AudD heard | Times dropped | On the Christmas card list? |
|---|---|---|
| Band Aid: Do They Know It's Christmas? | 27 | **yes** |
| Spandau Ballet: True | 22 | no (80s song in a Christmas room?) |
| Bing Crosby: Mele Kalikimaka | 22 | no |
| John Lennon: Happy Xmas (War Is Over) | 15 | **yes** |
| Elvis Presley: Blue Christmas | 15 | **yes** |
| Ella Fitzgerald: Frosty the Snow Man | 13 | yes, but would still miss (matcher bug below) |
| Dolly Parton: Hard Candy Christmas | 12 | no |
| NIKI: Merry Christmas Darling | 7 | no |
| Nat King Cole: Joy to the World | 5 | **yes** |
| Elvis Presley: Here Comes Santa Claus | 5 | yes, but AudD garbled the title |

The gate was added on 2026-12-12 to catch bootleg wrong-artist matches. Its premise, that real recordings always carry Apple Music data, is **false for many classic holiday recordings.** Each dropped song was also retried every ~18s for its whole length, so the gate cost ~143 wasted AudD calls in one night (month is at 461/900; 195 calls today).

**Second cause: songs heard correctly but not on the theme's list.** These passed cleanly but can't daub anything, because they're not in `server/bingo-pools.js`: This Christmas (8 calls), Christmas Time Is Here, Fairytale of New York, Driving Home for Christmas, Do You Hear What I Hear, Mary's Boy Child, Lonely This Christmas, Merry Christmas (Ed Sheeran & Elton John), and others. The playlist and the card list don't line up well. To players this looks exactly like "the app didn't hear it."

**Third cause: matcher bugs.** "Frosty The Snow Man" (AudD) vs "Frosty the Snowman" (our list) never match, because a space counts. AudD also returned a garbled title, "Here Comes Sant Right a Claus (Down Santa Claus Lane)".

**80s game:** the 80s songs (a-ha, Bryan Adams, Spandau Ballet, Whitney Houston, Springsteen, Midnight Oil, Scandal) were detected in room `XZUPBQ` after its "Play again". The reset log doesn't record the theme, so we can't tell whether that game was really set to 80s Night. Of those songs only "Take On Me" is on the 80s list. Summer of '69, Dancing in the Dark, How Will I Know, True, Beds Are Burning and The Warrior are not.

**What we can't answer from today's logs (the gaps this plan closes):**
- `server/audd.js` turns three different outcomes into the same `null`: AudD "no match", AudD error (bad audio, key or limit; it sends an error code), and a network failure. The log says `matched=none` for all three.
- No input level per clip on the server. Clip loudness (RMS) only exists in the host phone's on-screen debug log, which is gone when the page closes.
- Silent clips skipped on the phone never reach the server, so "detection stalled" and "room was quiet" look identical.
- No log line says whether a detected song matched the card list (a daub) or not.
- No timestamps in the logs we can download, and no theme on "Play again".

---

## 1. How recognition works today (short)

- **Phone (host, `GameScreen.jsx`):** records a 10s clip every 18s. A loudness check skips near-silent clips (RMS < 0.015). On a miss, it retries once 3s later. On a match it sleeps until ~12s before the song ends (uses AudD's timecode and Apple Music song length), with a wake-check every ~144s and a "New song →" button.
- **Server (`/api/audd/identify` → `audd.js`):** forwards the clip to AudD with `return=apple_music`. The budget guard (`audd-usage.js`, 900/month) counts calls per room. The Apple Music gate drops matches with no Apple Music data (`{gated:true}`, treated as a miss by the phone).
- **Bingo (`game.playSongBingo`):** matches the detected **title** against the theme list (`bingo-pools.matchSong`). The artist doesn't matter. Repeat titles are de-duplicated per room.
- **AudD doesn't return a confidence score** on our plan (only enterprise accounts get `score`). Our confidence signals are Apple Music presence, whether the title is on the theme list, and whether the next clip agrees.

---

## 2. Per-attempt recognition log

One record per clip, written by the server. The phone adds its clip measurements as query/header fields on the same POST, and also reports skipped-silent clips in a tiny separate POST, so we see the full loop.

| Field | Source | Notes |
|---|---|---|
| `ts` | server | ISO time |
| `room` | server | room code (random, not personal) |
| `game` | server | room code + game counter, so "Play again" counts as a new game |
| `mode`, `theme` | room | e.g. `bingo` / `christmas` |
| `kind` | phone | `normal` / `retry` / `wake` / `skip-button` |
| `clipMs`, `bytes`, `mime` | phone/server | detects truncated or empty clips |
| `rms`, `peak`, `clipPct` | phone | average level, loudest sample, % of samples clipping (distortion) |
| `skippedSilent` | phone | true for clips the loudness check didn't send |
| `auddStatus` | server | `success` / `error` |
| `auddErrorCode` | server | AudD's numeric code (e.g. 300 = couldn't fingerprint, 901 = limit) |
| `httpStatus`, `latencyMs` | server | timeout = `latencyMs` over the cap with no response |
| `title`, `artist`, `rawArtist`, `hasAppleMusic`, `timecode`, `length` | AudD | the full match, even when gated |
| `gated` | server | the gate dropped it |
| `poolMatch` | server | `on-list` / `off-list` / `n/a` (non-bingo) + the matched song id |
| `outcome` | server | `daub` / `matched-off-list` / `gated` / `no-match` / `error` / `timeout` / `duplicate` |

**Telling the causes apart:**

| Cause | Signature in the log |
|---|---|
| **Not in AudD's database** | `success` + no result, at a normal level (rms well above 0.015, low clipping), repeating across clips of the same stretch |
| **Noisy or bad sample** | No result at a low or borderline level, or high clipping; or a result the next clip contradicts (different title); or an off-list title with an odd `rawArtist` |
| **Our bug** | `error`/`timeout`/HTTP 5xx; `gated` on a title that's on the list; `off-list` for a title a fuzzy match would catch; or **a gap**: no attempts (sent or skipped) for > 60s while the host was listening, meaning the loop stalled |
| **Playlist mismatch** | `success`, `hasAppleMusic`, clean title, `off-list` |

---

## 3. Gameplay event log

Same file and format, `type` field distinguishes events. No names (see §6).

- `room_created`: mode, theme, music source, settings
- `game_started`: trigger (`timer` / `all-ready` / `host`), player count, swap-window length used
- `player_joined` / `player_rejoined` / `player_left` / `player_disconnected`: anonymous player id, phase, players now in the room
- `square_swapped`: per player during the swap window, with the song taken `out` and put `in` (added 2026-12-27)
- `picks_submitted` (added 2026-12-27): every pick-mode submission, picks trimmed to name + id, plus backups/guesses/gongs where the mode has them
- `pick_results` (added 2026-12-27): at game end, per player, which main picks came up
- `song_called`: source (`audd` / `manual` / `spotify`), song id, on-list or off-list, minutes since start
- `host_manual_mark` / `host_unmark`: the host correcting the app (strongest "detection failed / was wrong" signal)
- `bingo`: place, minutes since start, songs called so far
- `game_ended`: duration, songs called, on-list %, bingos, players at start vs end (drop-off)
- `room_reset`: **with the new theme** (today's gap)
- `feedback_sent`: just the fact and the screen it came from (the text stays in `feedback.json`)

**Long-term pick totals (added 2026-12-27):** the raw events above are pruned after 90 days, so `server/pickStats.js` also keeps running totals in `pick-stats.json` on the volume (never pruned; grows with distinct artists/songs, not games). Per artist and mode: picked, hit, played, backup, gonged, guessed. Per Bingo song: on cards, played, swapped in/out, added. No player ids or names; free-typed Bingo squares in song themes are left out. Download with `GET /api/admin/pick-stats` (same `ADMIN_TOKEN`); report with `node scripts/pick-stats.js --fetch`.

---

## 4. Where the logs live, retention, analysis

**Recommendation: append-only JSON Lines files on the `/data` volume, not SQLite.**
- Matches what the app already does (`leaderboard.json`, `feedback.json`, `audd-usage.json` via `server/dataDir.js`). No native build dependency on Railway, no schema migrations. One line per event; each day is one file, e.g. `/data/logs/2026-12-25.jsonl`.
- Survives redeploys, unlike Railway's console logs, which are tied to a deployment and get hard to retrieve. Also keep printing a short one-line console summary (as today) for live tailing.
- If the rewrite brings in Postgres later, these files import cleanly.
- Rough size: ~300 bytes × ~300 attempts + events per game night is well under 1 MB/night.

**Retention:** keep 90 days. On startup, delete daily files older than 90 days. Hard cap at 50 MB in total (delete oldest first).

**Getting the files off Railway:** a download route, `GET /api/admin/logs?day=…`, protected by an `ADMIN_TOKEN` env var. Without that variable set, the route returns 404. Setting it is a Railway env change, so it needs your go-ahead.

**Analysis:** `scripts/analyze-night.js` (plain Node, runs on the laptop against downloaded files) prints:
- per game: calls, outcome breakdown (table like §0), AudD calls used
- misses per theme, and per song (which titles get gated, off-list or missed most)
- a timeline per room in 5-minute windows: attempts / matches / skipped-silent, so stalls and quiet stretches show up
- the "add to list?" report: off-list songs heard more than once
- host corrections and bingo timing (minutes to first bingo, songs to first bingo)

An in-app view can come later; a script is enough for two people.

---

## 5. Quick wins for unrecognized songs (ranked by tonight's data)

1. **Stop the Apple Music gate dropping bingo songs.** *Biggest win; would have added Band Aid, Blue Christmas, Happy Xmas and Joy to the World tonight.* In bingo rooms, the theme list itself is the confidence check (only the title matters, and it must be on a curated list), so accept a gated match when its title is on the list. Keep the gate for the artist-scoring modes it was built for.
   - **Stopgap with no code change:** set `AUDD_REQUIRE_APPLE_MUSIC=false` in Railway. It turns the gate off everywhere, which is fine while only Bingo Night is being played. Railway env change: your call.
2. **Fix the title matcher.** Compare with spaces removed too ("snow man" = "snowman"), and add a fuzzy fallback (word overlap ≥ ~80% against list titles and aliases) for garbled titles like the Elvis one. Unit-test it on tonight's titles.
3. **Close the playlist / card-list gap.**
   - (a) Add tonight's frequent off-list songs to the Christmas list (This Christmas, Christmas Time Is Here, Fairytale of New York, Driving Home for Christmas, Mele Kalikimaka, Hard Candy Christmas, …) and to 80s (Summer of '69, Dancing in the Dark, How Will I Know, True, …).
   - (b) Show the host the theme's song list (and a copy-as-text button) so the playlist can be built to match. This was already an open follow-up.
4. **Stop wasted retries on the same song.** After a gated or off-list result, treat the song as identified for sleep purposes (we know its length), instead of re-asking AudD every 18s. Tonight this would have saved ~140 calls.
5. **Log the theme on Play again** (one-line fix), so mixed nights can be analysed.
6. **Host "mark as played" already exists** in Bingo Night (Host controls → tap a song). Make it one tap from the caller board, and log each use (§3); it's the best ground truth we'll get.
7. **Longer retry clip (15s instead of 10s).** Low priority: true AudD misses were only 17% tonight. Decide after the new logs show whether the misses are quiet clips or truly unknown songs.

---

## 6. Players' personal data stays out

- **No player names, ever.** Players get a random per-room id, hashed (SHA-256 with a server-side salt that changes daily), so one night's events can be linked but not tied to a person or across days.
- **No IP addresses, user agents or audio-device labels.** Device labels can contain names, e.g. "<name>'s AirPods".
- **No audio is stored.** We keep only the numbers measured from each clip.
- Room codes and song titles are fine; feedback text stays in `feedback.json` as today.
- The admin download route is token-protected and off by default.
- Tonight's raw Railway log *does* contain names (join lines), which is why the local copy is under gitignored `docs/`. Later, the existing `console.log` join lines could drop names too.

---

## 7. Proposed build order (each step its own branch + PR, one deploy each)

1. **Quick-win PR:** quick wins 1, 2 and 5 (gate bypass for on-list bingo titles, matcher fix with tests, theme on reset). Small, and fixes tonight's main problem.
2. **Logging PR:** `server/eventLog.js` (JSONL writer + retention), AudD error and latency capture in `audd.js`, phone clip measurements on the identify POST + skipped-clip pings, gameplay events (§3).
3. **Analysis PR:** `scripts/analyze-night.js` + the admin download route (needs `ADMIN_TOKEN` set in Railway, with your approval).
4. **List and retry PR:** quick wins 3 and 4, guided by the first real night of new logs.

Every deploy restarts the server and drops live rooms, so deploy between game nights.
