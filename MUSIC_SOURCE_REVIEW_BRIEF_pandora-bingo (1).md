# Claude Code Brief — Assess the Music Source Investigation (Pandora Bingo)

**Date:** 2026-12-12
**From:** Dre (via a claude.ai review of `MUSIC_SOURCE_INVESTIGATION_pandora-bingo.md`)
**Repo:** `~/pandora-bingo` (GitHub: bradyjaysmith-dre/pandora-bingo)
**Mode for this session: ASSESS AND PLAN ONLY. Do not write or change code.** Read the source files, check the claims below, and come back with findings and a revised Phase-1 plan for Dre to approve. Dre reviews architecture and tradeoffs before any build.

---

## 0. What you're being asked to do

An earlier session produced `MUSIC_SOURCE_INVESTIGATION_pandora-bingo.md`, a research report on music-detection sources (AudD, Spotify, Last.fm, alternatives) with a proposed Phase-1 plan. A second review agreed with its main conclusions but found one factual contradiction, one big missed cost lever, and a Phase-1 order that doesn't fit a phone-first public launch.

Your job:

1. **Verify** each claim in Section 2 against the actual code. Cite file and line.
2. **Assess** each proposal in Section 3: feasibility, risk, effort (S/M/L), and anything the reviewer got wrong.
3. **Produce a revised, ordered Phase-1 plan** (files + what changes, no code), using the deliverable format in Section 6.
4. **List open questions** for Dre, numbered (he answers with numbered replies).

Read the original investigation report first if it's in the repo or provided alongside this brief. If it isn't, Sections 1–3 here hold everything you need.

---

## 1. Background (short)

- **Detection today:** three sources, chosen per room via `musicSource` (default `'audd'`).
  - **AudD:** the host's browser records a **6 s** clip every **15 s** (`MediaRecorder`, `audio/webm;codecs=opus`) and POSTs it to `/api/audd/identify`. The server proxies to AudD with `return=song`. On a match: emit `host:audd_song`, then **pause 60 s**. On a null: **retry once after 3 s**. No server-side request cap.
  - **Spotify:** OAuth, with now-playing polled every 5 s. Gated by `SPOTIFY_ENABLED`. Development Mode allowlist.
  - **Manual:** the host marks songs by hand.
- **Matching:** `songMatchesPick` in `server/game.js`. Spotify artist-ID match first, then a lowercase string-token compare with no accent or punctuation normalization.
- **Decisions already made (don't relitigate):**
  - Spotify stays **family/friends only**, behind `SPOTIFY_ENABLED`. Its Developer Policy III.2 bans games, so it can't support public play.
  - Last.fm isn't viable for public or monetized use (non-commercial license, Pro required, 50k requests/month cap, written approval needed for public pages). It's parked.
  - AudD stays the primary engine. It's the only source whose terms plainly allow a commercial public game.
  - The long-term goal is a public, monetized release. Dre's brother decides the monetization model.

---

## 2. Claims to verify in the code

Give each one: **Confirmed / Wrong / Partly**, with evidence (file:line).

### 2.1 Database / `stats-db.js` contradiction ⚠️ highest priority
- The investigation report says: *"No database. State is in-memory; only `leaderboard.json`/`feedback.json` persist. `server/stats-db.js` does not exist."*
- The project instructions say: *"SQLite (better-sqlite3) used only for persistent stats, at /data/stats.db on a Railway volume (STATS_DB_PATH env var)"*, and they list `server/stats-db.js` as a key file.
- **Check:**
  - Does `server/stats-db.js` exist?
  - Is `better-sqlite3` in `package.json`?
  - Is `STATS_DB_PATH` referenced anywhere?
  - Is there a Railway volume config?
  - What does persist today, and where?
- **Why it matters:** it decides where an AudD budget counter can live (see 3.5). Also report which document is stale so Dre can fix it.

### 2.2 AudD capture loop numbers
- Interval is 15 s (the report says a comment and a debug string wrongly say 10 s). Confirm, and list the stale strings.
- Clip length is 6 s. Confirm.
- Post-match pause is 60 s (`auddPausedRef`). Confirm.
- Null → one retry after 3 s. Confirm.
- No server-side rate limit or monthly guard on `/api/audd/identify`. Confirm.
- Current `return=` parameter sent to AudD (expected: `return=song` only). Confirm, in `server/audd.js`.

### 2.3 Device picker
- `enumerateDevices`, the `audioinput` filter, the `<select>`, and `deviceId: {exact}` in the `getUserMedia` constraints. Confirm all exist in `GameScreen.jsx`.
- `selectedDeviceId` isn't persisted between sessions. Confirm.
- DSP flags (`echoCancellation`, `noiseSuppression`, `autoGainControl`) are all `false`. Confirm. These must stay false: turning them on flips Android into voice-call audio mode and breaks Bluetooth speaker routing.

### 2.4 Matching
- `songMatchesPick`: confirm the ID-first rule and the string fallback, the split tokens (`, & ft feat`), and the absence of any normalization.
- List the concrete failure cases you can show from the code (e.g. "Beyoncé" vs "Beyonce", "P!nk", "AC/DC", a leading "The", "X & The Y" bands).
- Check that the static artist pool in `dynamic-songs.js` doesn't store a stable ID for each artist (e.g. MusicBrainz ID). Confirm whether it does or doesn't.

### 2.5 Manual mode
- The report notes the manual mark-as-played grid may iterate an always-empty `songPool`. Check its current state. The project backlog says it should show only songs that players picked, not the full pool.

---

## 3. Proposals to assess

For each: feasibility, risk, effort (S/M/L), files touched, and your recommendation (do / modify / drop).

### 3.1 NEW: listening that knows the song's length (the biggest cost lever, missing from the original report)
**Idea:** after a confirmed match, don't resume the 15 s loop after a fixed 60 s. Estimate how much of the song is left and sleep until shortly before it ends.

- AudD responses include a `timecode` field: where in the track the clip matched, e.g. `"01:12"`.
- Track length is available if extra metadata is requested via `return=`. Candidates:
  - `musicbrainz`: recording `length` in ms
  - `apple_music`: `durationInMillis`
  - `spotify`: `duration_ms`
- **Verify the exact field names and response shapes against docs.audd.io before planning around them.** The field names above come from the reviewer's knowledge and haven't been checked.
- **Prefer `musicbrainz`** for length and IDs, to keep Spotify-sourced data out of the public path (see 3.4). Note that requesting extra `return` sources may affect response size or latency. Check whether it changes AudD pricing; it shouldn't, but confirm.
- **Sketch:** `remaining = length − timecode − clipOffset`, then sleep `max(minPause, remaining − buffer)` with a buffer of about 10–15 s, then go back to normal listening.
  - Fallback when the length is missing: today's 60 s pause.
  - Cap the sleep at a sensible maximum (e.g. 6 min) to guard against bad data.
- **Handling skips:** the host may skip a track mid-song. Options to assess:
  - (a) a slow check every 60–90 s while asleep
  - (b) a "New song" button that wakes the loop immediately
  - (c) both

  Recommend one.
- **Where the logic lives:** client (`GameScreen.jsx`, which already owns `auddPausedRef`) or server. The server already dedupes with `auddLastTrack`, but the client drives capture timing. Recommend one.
- **Expected impact to estimate:** today it's about 150–300 AudD requests per room-hour. With this change, ideally about 1–2 per song plus misses, maybe 20–40 per room-hour. Give your own estimate with your reasoning. This decides whether family play fits the $5/1k tier and what a public launch costs on the $450/100k tier.

### 3.2 NEW: rethink the 3 s retry on a miss
- Today a null triggers a retry 3 s later. In a noisy room the second clip is probably just as bad, so the retry roughly doubles the cost exactly where it helps least.
- **Assess:**
  - dropping the retry
  - retrying only when the clip's loudness (RMS) was above a threshold
  - or retrying with a longer clip

  Pairs with 3.3.

### 3.3 Longer clips + silence check (from the original report)
- Clip length from 6 s to about 10–12 s (AudD reportedly processes about 12 s; verify).
- Compute loudness (RMS) with an `AnalyserNode` on the existing stream and skip POSTing near-silent clips.
- **Check:**
  - `MediaRecorder` behavior with longer clips on iOS Safari and Android Chrome
  - the effect on upload size and the server's body-size limit
  - whether a 12 s clip inside a 15 s loop leaves enough headroom

### 3.4 Artist-name normalization + aliases (from the original report, extended)
- Apply Unicode NFKD, strip accents and punctuation, collapse whitespace, and drop a leading "the". Apply this to **both** sides of the string compare in `songMatchesPick`.
- **Extension:** a small hand-maintained alias map for known problem artists in the static pool (stylized names, "& The …" bands).
- **Future option to assess, not necessarily Phase 1:** add MusicBrainz artist IDs to the static pool, and request `return=musicbrainz` from AudD, so mic matches can be exact by ID the way Spotify matches are. Avoid relying on AudD's `spotify` return block for this: Spotify-sourced metadata brings Spotify's terms back into the public path.
- Ask whether the tokenizer should treat `x` / `with` / `vs` as separators too, and what false positives that would risk.

### 3.5 AudD budget guard (from the original report, corrected)
- Count AudD calls per day and per month, and degrade or refuse past a ceiling (`AUDD_MONTHLY_LIMIT` env).
- **Correction:** an **in-memory** counter resets on every Railway redeploy, and Railway redeploys on every push to main. That makes it nearly useless as a spending guard. If SQLite or a volume exists (2.1), store the counter there. If nothing persistent exists, propose the lightest durable option, e.g. a small JSON file on a Railway volume, matching how `leaderboard.json` persists, and say whether a volume is actually mounted.
- Define what happens when the cap is hit. Suggestion: the room falls back to Manual mode with a host-facing notice, not a silent failure.
- Add simple logging (requests per room, match rate) so real per-room-hour numbers replace the estimates.

### 3.6 Persist the input device + loopback guidance (from the original report, moved lower)
- Save `selectedDeviceId` to `localStorage`, restore it on mount, and fall back to `''` if that device is no longer listed.
- Add a short host-facing note near the picker: "For best results at a loud party, pick a line-in / loopback device (PulseAudio/PipeWire monitor, BlackHole on macOS, VB-Cable on Windows) or a USB audio interface." Also add it to `README_pandora-bingo.md`.
- **Why it's lower priority:** loopback only helps hosts on a desktop. Public hosts will probably be on phones, where mobile browsers can't capture the phone's own audio or Bluetooth output. It's still worth doing because it's small, and it's a real win for Dre's own family parties (he DJs, and his Pop!_OS box has PulseAudio monitor sources).
- Optional: assess `getDisplayMedia({audio:true})` tab-audio capture as a desktop alternative (Chrome desktop only; asks the host to pick a tab every session).

### 3.7 Lock Spotify off for public builds (from the original report)
- Confirm `SPOTIFY_ENABLED=false` hides every Spotify path: the UI option, the `/auth/spotify` routes, and polling.
- Confirm whether the routes still respond when the flag is off. If they do, recommend gating them on the server, not just hiding them in the UI.
- Document "Spotify = family-only" in `README_pandora-bingo.md` and `pandora-bingo-CLAUDE.md`.

### 3.8 ACRCloud adapter (from the original report, optional)
- Don't plan this for Phase 1. Just say whether `server/audd.js` has a shape that makes a second recognizer easy to add later (a common `identify(buffer) → {title, artist, ids?, timecode?, length?}` interface), and whether to shape the 3.1 and 3.4 changes around that interface now.

---

## 4. Reviewer's proposed Phase-1 order (assess and adjust)

Ordered so the work that helps **every** host on **every** device comes first, and desktop-only loopback comes later:

1. Fix whichever document is wrong about the stats DB (2.1). It sets up 3.5.
2. Artist-name normalization + aliases (3.4). S. Fixes misses for every source except Spotify.
3. Listening that knows the song's length (3.1). M. The biggest cost cut.
4. Retry rethink + silence check + longer clips (3.2, 3.3). S.
5. Durable AudD budget guard + usage logging (3.5). S–M.
6. Persist the input device + loopback guidance (3.6). S.
7. Spotify public-build lockdown + docs (3.7). S.

Disagree wherever the code points another way. Wherever something ought to land before a public beta, say so.

---

## 5. Things to flag but not solve

- **Spotify Development Mode limits.** The report says a 25-user allowlist. The reviewer believes Spotify may have tightened Development Mode in 2026 (fewer users, Premium required) but isn't sure. Don't guess. Flag it for Dre to check on the Spotify developer dashboard.
- **AudD's written terms of service** haven't been read yet (Open Question 6 in the original report). That's the main legal gap before monetizing. Note it; no code depends on it.
- **ACRCloud pricing** ("from ~$99/mo") came from an aggregator site, not ACRCloud. Treat it as unverified.
- **Phone vs. desktop hosts** for public play is the main undecided product question. Point out where your plan would change depending on the answer.

---

## 6. Deliverable format

Write `MUSIC_SOURCE_ASSESSMENT_pandora-bingo.md` in the repo root with:

1. **Summary.** 5–8 lines: what you'd build first and why.
2. **Verification table** for Section 2: claim | Confirmed/Wrong/Partly | evidence (file:line) | note.
3. **Proposal assessments** for Section 3: one block each, covering feasibility / risk / effort / files / recommendation.
4. **Revised Phase-1 plan.** An ordered list of files and the change for each, with no code. Include a request-count estimate (per room-hour) before and after.
5. **Numbered open questions** for Dre.
6. **Doc fixes needed:** any stale comments, README, CLAUDE.md, or project-instruction lines you found.

**Constraints:**
- Read every source file before you comment on it.
- No code changes this session.
- If you do any web lookups (e.g. AudD docs), cite the URL and say what you checked.
- Mark anything you couldn't verify as **unverified**. Don't fill gaps from memory.
- End with the `git add` / `git commit` / `git push` commands for adding the assessment document. Dre runs these himself.
