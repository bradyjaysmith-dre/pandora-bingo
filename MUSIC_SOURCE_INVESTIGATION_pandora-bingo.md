# Music Source Investigation — Pandora Bingo

**Date:** 2026-12-12
**Author:** Claude (research + recommendation, no code changes this session)
**Status:** Research for decision. Nothing in this document has been implemented. Terms quoted were fetched live on 2026-12-12 (see each citation). **I am not a lawyer; every "allowed / not allowed" call below is my reading of the published terms, and the rows marked for legal/brother review should be treated as open.**

---

## 1. Recommendation (read this first)

**Investigate the line-in / loopback mic path first — it is the only option that is both terms-clean for a public, monetized game and a small amount of work on top of code we already have.** The device picker (`enumerateDevices` + `deviceId` constraint) is *already built* in `GameScreen.jsx`; it just isn't persisted and isn't documented to hosts. Feeding AudD a clean system-audio signal (a virtual loopback device like PulseAudio monitor / BlackHole / VB-Cable on a desktop host, or a USB audio interface) instead of a room mic is the single biggest reliability win at a loud party, costs nothing in new licensing, and keeps AudD — which is the **only** music source whose terms plainly permit a commercial, public game — as the engine. **Spotify must be treated as family-only and sunset for public use** (its Developer Policy flatly bans games — III.2 — and caps non-reviewed apps at 25 whitelisted users; a game can't pass the review needed to lift that). **Last.fm is not a viable public/monetized path**: its API is contractually personal/non-commercial, now requires a paid Pro account, needs Last.fm's prior *written* approval for any public-facing page, and its 50,000-requests/month cap works out to roughly **70 room-hours a month** at our polling rate. So: Phase 1 = make the mic path excellent via loopback/line-in + AudD tuning; keep Spotify for private family games behind the existing `SPOTIFY_ENABLED` flag; park Last.fm unless your brother wants to pursue a paid Last.fm commercial agreement.

---

## 2. How detection works today (end to end)

Three selectable music sources (`musicSource` on the room, chosen in `HomeScreen.jsx`, default `'audd'`):

### AudD — mic fingerprinting (default)
1. Host picks "🎙 Auto-detect (mic)". When the room enters `phase === 'playing'` and the client is the host, `startAuddListening()` runs (`GameScreen.jsx:685`).
2. `getUserMedia({ audio: {...} })` opens a mic stream. Constraints (`GameScreen.jsx:690`): `echoCancellation:false, noiseSuppression:false, autoGainControl:false, channelCount:1`, and `deviceId:{exact}` **if** a device was picked. All three DSP features are deliberately off (good — they'd hurt fingerprinting).
3. A capture loop runs: an immediate capture, then `setInterval(captureAndIdentify, 15000)` — **every 15 s** (note: the debug string and a comment say "10 s"; the real interval is 15 s — stale comment).
4. Each capture records a **6-second** clip via `MediaRecorder` (`audio/webm;codecs=opus`), POSTs the raw blob to `/api/audd/identify`.
5. Server (`server/index.js:94`) buffers the body and calls `audd.identify()` (`server/audd.js`), which builds a multipart form (`api_token` from `AUDD_API_KEY` env, `return=song`) and POSTs to `https://api.audd.io/`. Returns `{title, artist}` or `null`. **Key never leaves the server.**
6. On a **match**, the client emits `socket 'host:audd_song'`; the server calls `game.playSong(roomCode, title, artist, null)` and then **pauses captures for 60 s** (`auddPausedRef`) so the same song isn't re-sent. On a **null**, it retries **once after 3 s**, then gives up until the next interval tick.
7. Server-side, `auddLastTrack` map dedupes identical consecutive identifications per room; the client also skips a log entry identical to the previous one.

**Effective AudD request budget (not currently capped anywhere):** base rate ≈ 240 requests/room-hour (one every 15 s), plus up to ~240 retries/hour on nulls, minus ~4 skipped captures per 60 s match-pause. Realistically **~150–300 AudD requests per room-hour**; a quiet/no-match room trends toward the ~480 worst case. There is **no server-side rate limit or monthly budget guard** — the only throttles are the 15 s interval and the 60 s post-match pause.

### Spotify — OAuth + now-playing polling
1. Host connects via OAuth (`/auth/spotify` → `server/spotify.js`, scopes include `user-read-currently-playing`, `playlist-read-private`, `user-modify-playback-state`, `streaming`).
2. Tokens held **in server memory** (`spotifyTokens` Map, keyed by room), auto-refreshed ~60 s before expiry.
3. `startSpotifyPolling()` (`index.js:661`) polls `getMyCurrentPlayingTrack()` **every 5 s**. On a track-ID change it calls `game.playSong(..., track)` with the full track object (including `artistIds`).
4. **Playlist seeding:** if the host picks one of their playlists, `spotify.getPlaylistArtists()` pages the playlist and `seedArtistPool()` fills the room's pick pool with the playlist's real artists, so picks reliably hit. Falls back to the static 200-artist pool (`dynamic-songs.js`) otherwise.
5. Availability is gated by `SPOTIFY_ENABLED` env (`/api/config` → `spotifyAvailable`); the client also tracks a `notWhitelisted` error. This reflects Spotify's **Development Mode 25-user allowlist** — anyone not on the Spotify dashboard allowlist can't authorize.

### Manual
Host marks songs by hand. (Note: per DEV_PLAN Session 6, the manual mark-as-played grid was broken because it iterated the now-always-empty `songPool`; check current state before relying on it.)

### Detected track → artist match
`game.playSong` → `songMatchesPick` (`game.js:202`). All rooms are artist-mode (song mode retired). Match logic:
- **ID match first** (Spotify only): `pick.id && song.artistIds.includes(pick.id)` — exact, unambiguous.
- **String fallback** (AudD/manual): lowercases the detected `artist`, splits on `, & ft feat`, and checks any token `=== pick.name.toLowerCase().trim()`. **No diacritic/punctuation normalization** — "Beyoncé"≠"Beyonce", "P!nk"≠"Pink", "AC/DC" tokenized oddly. This is a real, fixable source of missed matches for the mic path.

**No database.** State is in-memory; only `leaderboard.json`/`feedback.json` persist. (`server/stats-db.js` referenced in the task prompt does **not exist** — it was planned and never built; confirmed in `pandora-bingo-CLAUDE.md`.) AudD stats are kept client-side in `localStorage` only.

---

## 3. Terms review (fetched live 2026-12-12)

### Spotify
**Developer Policy** — <https://developer.spotify.com/policy> — **loaded OK**, page states **effective 7 January 2027**.
**Developer Terms** — <https://developer.spotify.com/terms> — **loaded OK**, effective 8 December 2026.

- **Games / competitions — fatal for this use case.** Policy **III.2: "Do not create a game, including trivia quizzes."** Pandora Bingo is a game built on Spotify data. This applies to *any* use — private or public.
- **Business / venue use.** Policy **III.10: "Do not build products or services which are targeted for use by businesses, such as in-store or by retail employees."** (Relevant if you ever target bars/venues.)
- **Analysis.** (Task referenced III.13; the live page's III-series I could extract centred on III.2/III.10. I did **not** get a verbatim III.13 block, so I'm not citing its exact wording — flag as unverified.)
- **Commercial use / monetization.** Policy **IV.2**: commercial uses "are not permitted" for Streaming apps except limited cases, prohibiting "the sale of advertising, sponsorships, or promotions on the Streaming SDA itself." Terms **VI.2**: Spotify "may … limit the number of service calls … or restrict the availability of features" at "sole discretion, without notice." Terms **VI.7**: extended access (needed past the 25-user dev cap) "requires business entity status, use-case approval, and ongoing compliance monitoring."
- **Caching/storage.** Terms **IV.3.1**: "You may not create persistent copies of, store, aggregate or create compilations … You must promptly delete such Spotify Content once those specific needs are met." **IV.3.2**: local caching limited to metadata/cover art. Policy **I.1.b**: delete a user's personal data within **5 days** of disconnection.
- **Attribution.** Policy **II.4.b**: metadata/cover art/previews must link back to the content on Spotify.
- **Accounts.** Policy **VII.1.a**: link a developer account to a Spotify account; per-app Security Codes.

**Does any path keep Spotify usable for private use only, and what's the risk?** Technically **no fully-compliant path exists even for private use** — III.2 bans the game category outright. In practice a Development-Mode app with a hand-maintained ≤25-user allowlist is low-enforcement-risk for family play (this is what `SPOTIFY_ENABLED` + the whitelist already gate). **The hard ceiling is structural:** you cannot lift the 25-user cap without Spotify's quota-extension review (Terms VI.7), and that review would reject a game (III.2). So Spotify can *never* scale to public use, and monetization is independently restricted (IV.2). Keep it strictly family/friends, behind the flag, and don't build anything public on it.

### Last.fm
**API Terms of Service** — <https://www.last.fm/api/tos> — WebFetch returned **HTTP 402** (whole domain blocks the fetcher); I retrieved the **full page via the browser**. Clauses below are verbatim from the live page.
**Terms of Use** — <https://www.last.fm/legal/terms> — same 402; retrieved via browser, **updated 14 September 2026**.

- **Pro account now required.** Intro + **2.2**: "You must be a registered User and maintain an active Pro account to have access to … the API … If your Pro account … is … no longer active, your right … terminates immediately." (Independently corroborated: API keys require an active Last.fm Pro sub, ~$5/mo, from Dec 1 2026 — see sources below.)
- **Personal / non-commercial only.** Header: "Use of the API under these terms is specific to small, non-commercial, personal projects only." **3** and **4.1** grant a licence "solely for non-commercial purposes." **Commercial use requires prior written consent**: "If you wish to use the Last.fm API for any commercial purposes, you must contact us for approval before use … Any use … for commercial purposes without obtaining a commercial use agreement constitutes a material breach" (partners@last.fm).
- **Public pages need prior written approval.** **2.5**: "You agree to only give public access to pages using Last.fm's web services that have been previously approved by Last.fm in writing."
- **Rate limit / cap.** **4.4**: "your API requests must not exceed an average of two requests per second over any rolling five-minute period and no more than **50,000 requests per calendar month**, each aggregated across all API keys, accounts and applications owned or controlled by you."
- **API keys.** **2.4**: "no more than three (3) active API keys at any time."
- **Caching/storage.** **4.3.4**: temporary storage only, **50 MB "Reasonable Usage Cap"**, "must not keep … a permanent or static copy," no systematic collection. **4.3.5**: no AI training on the data.
- **Attribution.** **2.5 / 4.2.2**: must display a "powered by AudioScrobbler and Last.fm" logo linking back, and link artist/track/user pages to the matching Last.fm catalogue pages.
- **Terms of Use reinforcement.** Site Terms **§3** grants only a "personal … non-commercial … licence"; **§6** (Acceptable Use) prohibits "any commercial purpose or activity without the prior written consent of Last.fm, including … inserting your own or a third party's advertising"; **§8** says competitions are governed by separate T&Cs.

**Requests per room-hour at our polling rate.** If a Last.fm now-playing source mirrored the current Spotify poll (one `user.getRecentTracks` every **5 s**): **720 requests/room-hour** → the 50,000/month cap = **~69 room-hours/month across the entire service** (the cap is aggregated across *all* keys/accounts you control, so you can't shard around it). The 2 req/s-over-5-min limit also caps you at **~10 concurrent rooms** at 5 s polling. At a gentler **15 s** poll: 240/room-hour → **~208 room-hours/month**, ~40 concurrent rooms. Either way this is **family-scale only** — and even that is a *personal, non-commercial* licence that forbids ads/subscriptions and requires written approval before any public page. **Last.fm is not a lawful public/monetized path without a negotiated commercial agreement.** The one genuine attraction (Spotify can scrobble to Last.fm, so we read Last.fm instead of touching Spotify's dev platform) doesn't rescue it, because Last.fm's own terms are the binding constraint.

### AudD
**Pricing / terms** — <https://audd.io/> — **loaded OK** (docs at docs.audd.io; no standalone ToS link surfaced on the landing page — see Open Question 6).

- **Commercial use is the product.** AudD is a paid commercial recognition API; the site explicitly supports commercial apps (content analysis, UGC scanning, copyright). **Nothing bans a game.** This is the key differentiator vs. Spotify/Last.fm.
- **Pricing (verified from audd.io):** 300 free trial requests on signup; **Starter $5/mo = 1,000 requests**, overage **$0.005/request ($5 per 1,000)**; **100,000/mo = $450**; 200,000/mo = $850; 500,000/mo = $1,800. (Real-time "stream monitoring" is a different product: $45/stream/mo against the full catalogue.)
- **Storage:** "audio is fingerprinted and then discarded" — they keep fingerprints, not recordings. We store nothing sensitive server-side today.

**Does commercial/public use change our plan or cost?** No *terms* change — it's already commercial-OK. **Cost scales with play volume.** At ~150–300 requests/room-hour (§2), the $5 Starter tier (1,000 req) covers only **~3–6 room-hours/month** — fine for family, nowhere near public. A public launch would need the **$450/mo (100k req ≈ 330–660 room-hours)** tier or higher, i.e. AudD becomes a real COGS line that ads/subscription pricing must cover. **This is the main lever the loopback/line-in work also improves:** cleaner audio → more first-try matches → fewer retries → fewer AudD calls per room-hour → lower cost *and* better reliability.

### Alternatives surveyed (verified facts only)

- **ACRCloud** (music recognition API). Commercial use allowed; usage-based, free tier ~1,000 recognitions/mo, **paid tiers from ~$99/mo**, commercial/high-volume pricing is quote-based (contact sales). Server-side REST → fits our stack like AudD (drop-in alternative/second source). Sources: [apis.io ACRCloud](https://apis.io/providers/acrcloud/), [ACRCloud plans](https://apis.io/plans/acrcloud/acrcloud-plans-pricing/), [AudD comparison](https://audd.io/resources/articles/best-song-recognition-apis-for-mobile-apps).
- **ShazamKit (Apple).** Governed by the Apple Developer Program License Agreement + Apple Music Identity Guidelines. Commercial apps allowed, **but** you "may not use or compare the data … for the purpose of improving or creating another audio recognition service," no compliance/royalty-audit use, and must link to Apple Music when showing catalog content. **Native Apple framework only (iOS/macOS) — does not fit our web/PWA stack at all**; only relevant if the planned React Native rewrite ships an iOS app. Sources: [Apple Developer Program License Agreement](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/), [ShazamKit forum](https://developer.apple.com/forums/thread/699409).
- **Apple MusicKit.** Not a recognition API (it's playback/library for Apple Music subscribers). DPLA restricts calling MusicKit "for purposes unrelated to facilitating access to your users' Apple Music subscriptions"; App Review **5.2.5** bans Apple Music previews "as the soundtrack to a game." **Wrong tool and game-hostile.** Source: [Apple DPLA](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/).
- **Deezer API.** Effectively closed: Deezer **disabled creation of new API access for individuals** (community manager, persisting through 2026) citing abuse/rights-holder agreements; terms are non-commercial, no local copies. **Not available to us.** Source: [Deezer API community thread](https://en.deezercommunity.com/features-feedback-44/api-auth-impossible-80857), [multi-scrobbler issue #175](https://github.com/FoxxMD/multi-scrobbler/issues/175).
- **YouTube / YouTube Music.** No official recognition API; the YouTube Data API is metadata/playlists only (10,000-unit/day quota) and there's no sanctioned "what's playing now" fingerprinting. Unofficial `ytmusicapi` exists but is unsanctioned. **Not a fit for live detection.** Source: [ytmusicapi](https://pypi.org/project/ytmusicapi/), [musicfetch YT Music](https://musicfetch.io/services/youtube-music/api).
- **AcoustID / MusicBrainz / Chromaprint** (not re-verified this session, flagged for follow-up): open-source fingerprinting, free, but a much smaller/less-mainstream fingerprint DB and heavier integration — weak for Top-40 party detection. Open Question 7.

**Last.fm Pro requirement — corroborating sources:** [Home Assistant #194071](https://github.com/home-assistant/core/issues/194071), [subwave #2401](https://github.com/perminder-klair/subwave/issues/2401), [linuxundich writeup](https://linuxundich.de/en/lastfm-api-pro-navidrome-scrobbling/).

---

## 4. Compliance table

| Source | Private game | Public game | With monetization | Key clause / fact | Cost |
|---|---|---|---|---|---|
| **Spotify** | ⚠️ Tolerated in Dev Mode ≤25 users, but **technically still banned** (games prohibited) | ❌ No — can't lift 25-user cap; review rejects games | ❌ No | Policy **III.2** "Do not create a game"; Terms **VI.7** extended-access review; **IV.2** commercial limits | Free API, but **unscalable** |
| **Last.fm** | ⚠️ Only as a *personal, non-commercial* project, with Pro, ~70 room-hrs/mo | ❌ Not without written approval (**2.5**) | ❌ No — needs negotiated commercial agreement | **ToS 3/4.1** non-commercial; **2.2** Pro required; **4.4** 50k req/mo + 2 req/s; **2.5** public pages pre-approved | **~$5/mo Pro** (personal only) |
| **AudD** | ✅ Yes | ✅ Yes | ✅ Yes (commercial by design) | No game/commercial ban; audio discarded after fingerprinting | $5/mo (1k req) → **$450/mo (100k)**; $0.005/req |
| **ACRCloud** | ✅ Yes | ✅ Yes | ✅ Yes | Commercial usage-based plans | Free ~1k/mo; **from ~$99/mo**; high-vol quote-based |
| **ShazamKit** | ✅ (iOS/macOS apps) | ✅ | ✅ (w/ Apple Music link rules) | Apple DPLA; no "build a rival recognizer" | Free w/ Apple Developer ($99/yr) — **native only, not web** |
| **Apple MusicKit** | ❌ game-hostile, not recognition | ❌ | ❌ | App Review **5.2.5** (no Apple Music as game soundtrack) | n/a |
| **Deezer** | ❌ API closed to new individual access | ❌ | ❌ | New API access disabled | n/a |
| **YouTube (Data API)** | ❌ not a live-recognition fit | ❌ | ❌ | Metadata only, 10k units/day | Free quota |

Legend: ✅ permitted / ⚠️ conditional-or-risky / ❌ not permitted or not feasible. **All Spotify and Last.fm rows warrant legal sign-off before any public move.**

---

## 5. Ranked options (tradeoffs, effort, decisions needed)

1. **Loopback / line-in feed into the existing mic path + AudD tuning — Effort: S–M.**
   Best reliability-per-effort and fully terms-clean for public+monetized. Desktop host routes system audio (Spotify/Apple Music/whatever's playing) through a virtual loopback (PulseAudio monitor on your Pop!_OS box; BlackHole on macOS; VB-Cable on Windows) or a USB interface → selectable in the device picker we already have → AudD gets a pristine signal with no room noise. *Decision needed:* are public hosts expected to be at a computer (desktop loopback) or on a phone (where loopback/line-in is largely impossible — see §6)? This determines how far it carries you for a phone-first public audience.

2. **AudD cost-and-accuracy hardening — Effort: S.** Longer clip (~10–12 s, AudD recommends ~12 s), a silence/level gate to skip dead-air captures, artist-name normalization, and a server-side monthly request budget/guard. Lowers AudD spend and raises match rate regardless of source. Pairs with #1. *Decision needed:* set a monthly AudD spend ceiling.

3. **Add ACRCloud as a second/fallback recognizer — Effort: M.** Same stack shape as AudD; gives redundancy, price leverage, and a hedge if AudD quality/pricing disappoints. *Decision needed:* worth running two vendors, or pick one after a bake-off?

4. **Keep Spotify as a private-only, flagged family source — Effort: ~0 (already done).** Leave `SPOTIFY_ENABLED` on only for family deployments; ensure the public build ships with it **off**. *Decision needed (brother/legal):* are we comfortable continuing even family use given III.2? (Low risk, but it's a technical violation.)

5. **Last.fm now-playing — Effort: M (code) but blocked on terms.** The commented hook in `spotify.js:127` could be built quickly, but it only ever yields a *personal, non-commercial, ~70-room-hour/month, written-approval-required* source. Only pursue if your brother wants to **negotiate a paid Last.fm commercial agreement** (partners@last.fm). Otherwise **do not build it for public use.** *Decision needed:* pursue the commercial conversation or drop it?

6. **ShazamKit (future, only if the React Native/iOS rewrite happens) — Effort: L.** Native, free, excellent catalog — but iOS/macOS only, so it's a rewrite-era option, not a web option.

---

## 6. Technical assessment — line-in / mic improvements

**What already exists (don't rebuild):** `GameScreen.jsx` already calls `enumerateDevices` (`:547`), filters `audioinput`, renders a device `<select>` (`:1237`), and passes `deviceId:{exact:selectedDeviceId}` into `getUserMedia` (`:692`). DSP is already disabled (good for fingerprinting). **Gaps:** `selectedDeviceId` isn't persisted (resets to browser default every session); labels only appear after first permission grant; hosts get no guidance that a loopback/line-in device is the reliable choice.

- **USB audio interface.** *Desktop (Chrome/Edge/Firefox):* appears as an `audioinput` device → works with the existing picker today. *Android:* USB-audio-class devices sometimes appear to `getUserMedia`, but support is inconsistent per device/OEM. *iOS Safari:* restrictive; external input selection is unreliable and there's no background capture.
- **Virtual loopback** (route the player's *output* back in as an input — zero room noise, the single biggest accuracy win): *PulseAudio/PipeWire "Monitor of <sink>"* on Linux/Pop!_OS (already present on your machine), *BlackHole* on macOS, *VB-Cable* on Windows. All surface as an `audioinput` → already selectable. **This is the recommended desktop-host setup.**
- **`getDisplayMedia` tab/system audio.** Chrome on **desktop** can capture tab audio (and system audio on Windows) via `getDisplayMedia({audio:true})` — good for a browser-based player (Spotify Web, YouTube). Limits: macOS Chrome captures tab audio only (no system audio); Firefox/Safari limited; **no mobile support**; requires a user-gesture picker each session. A viable *alternative* to loopback for desktop hosts who play music in a browser tab.
- **What PWAs/browsers cannot do (confirmed by our own code — detection already pauses on background):** no background audio capture; cannot capture the phone's **own** playback or **Bluetooth** output from a mobile browser; iOS is the most restrictive. **Implication:** a phone-only host at a loud party is the hardest case and loopback/line-in largely won't help there — it mainly helps desktop hosts. This is why Open Question 1 (desktop vs phone host) drives the whole recommendation's payoff.

**Matching-accuracy ideas (cheap wins):**
- **Clip length:** raise from 6 s toward ~10–12 s (AudD processes ~12 s) — more matches per call.
- **Level gate:** compute RMS via an `AnalyserNode` and skip near-silent clips — fewer wasted AudD calls and fewer nulls/retries (direct cost saving).
- **Polling cadence:** keep ~15 s between captures, but consider backing off further right after a confirmed match (already a 60 s pause) and probing a touch more often during "no match" stretches.
- **Artist-name normalization** (`game.js:213`): add Unicode NFKD + strip diacritics/punctuation before the string compare so "Beyoncé"/"Beyonce", "P!nk"/"Pink", "AC/DC" match. Low-risk, helps every non-Spotify source.
- **Server-side AudD budget guard:** track per-day/month request counts and refuse/degrade past a ceiling, so a forgotten room can't run up the bill.

---

## 7. Proposed Phase-1 plan (targeted changes — files + what, not code)

1. **Persist the input-device choice.** `client/src/components/GameScreen.jsx` — save `selectedDeviceId` to `localStorage` and restore it on mount; keep `''` (browser default) as fallback. (Picker UI already exists.)
2. **Surface loopback/line-in guidance to the host.** `GameScreen.jsx` (AudD panel ~`:1230`) and `README_pandora-bingo.md` — short "For best results at a party, select a line-in / loopback device (e.g. PulseAudio monitor, BlackHole, VB-Cable) or a USB interface" note near the picker.
3. **Lengthen the capture clip + add a silence gate.** `GameScreen.jsx` `captureAndIdentify` (`:600`) — clip 6 s → ~10–12 s; add an `AnalyserNode` RMS check to skip dead-air captures before POSTing.
4. **Normalize artist names in matching.** `server/game.js` `songMatchesPick` (`:202`) — NFKD + diacritic/punctuation stripping on both sides of the string fallback.
5. **Add a server-side AudD request budget/guard.** `server/index.js` (`/api/audd/identify` `:94`) + a small in-memory counter (and/or `AUDD_MONTHLY_LIMIT` env) — count calls, log/deny past a ceiling. (No DB needed; in-memory is consistent with current architecture.)
6. **Lock Spotify off for public builds.** Ensure the public deployment sets `SPOTIFY_ENABLED=false` (already supported, `index.js:48`); document that Spotify is **family-only** in `README_pandora-bingo.md` and `pandora-bingo-CLAUDE.md`.
7. **(Optional, if pursuing #3 in §5) ACRCloud adapter.** New `server/acrcloud.js` mirroring `audd.js`'s shape + a source switch — only if a bake-off is wanted.

*Explicitly NOT in Phase 1:* building the Last.fm hook for public use; any ShazamKit/MusicKit work (rewrite-era).

---

## 8. Open questions (numbered)

1. **Desktop vs phone host for public play?** The loopback/line-in payoff is large for desktop hosts and small-to-nil for phone-only hosts (§6). Which do we optimize for? *(Drives the whole recommendation.)*
2. **AudD monthly spend ceiling?** What's the acceptable COGS/month at launch — i.e. which AudD tier ($5 / $450 / higher) do we budget, and should the server hard-cap requests to stay under it? *(Brother — ties to monetization model.)*
3. **Spotify family use despite III.2 — acceptable?** It's a technical violation even privately; low enforcement risk but nonzero. Keep for family, or retire entirely? **⚖️ Legal review + brother.**
4. **Pursue a Last.fm commercial agreement?** The only lawful public path for Last.fm is a negotiated deal (partners@last.fm). Worth a conversation, or drop Last.fm? **⚖️ Legal / brother.**
5. **One recognizer or two?** Commit to AudD alone, or add ACRCloud for redundancy/price leverage/quality hedge? *(Suggest a short bake-off before deciding.)*
6. **AudD's actual written ToS.** The landing page surfaced pricing but **no standalone Terms-of-Service link**; before monetizing we should obtain and read AudD's commercial terms directly (storage, attribution, liability). **⚖️ Needs the real contract — unverified this session.**
7. **AcoustID/MusicBrainz as a free fallback?** Not verified this session; worth a quick check only if we want a free tier — but likely too weak on mainstream catalog for party detection. *(Mark uncertain.)*
8. **Pages I could not fetch.** Last.fm pages **blocked WebFetch with HTTP 402** across the whole domain; I retrieved the API ToS and Terms of Use **via the browser** instead and quoted them verbatim (good). I did **not** obtain a verbatim Spotify Policy **III.13** block — treat any III.13 ("analysis") specifics as **unverified**. Everything else above is from a loaded source.
