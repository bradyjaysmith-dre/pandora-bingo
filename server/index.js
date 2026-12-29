require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const { getGenres, getSongPool, getArtistPool } = require('./songs');
const game = require('./game');
const spotify = require('./spotify');
const audd = require('./audd');
const auddUsage = require('./audd-usage');
const lb = require('./leaderboard');
const feedback = require('./feedback');
const { getDynamicPool } = require('./dynamic-songs');
const eventLog = require('./eventLog');
const pickStats = require('./pickStats');

const app = express();
const PORT = process.env.PORT || 3009;

// ── Origin resolution ────────────────────────────────────────────────────────
// On Replit, REPLIT_DEV_DOMAIN or REPLIT_DOMAINS is set.
// Locally, we allow the Vite dev server origins.
function getAllowedOrigins() {
  const origins = [];
  // Replit: single public URL
  if (process.env.REPLIT_DEV_DOMAIN) {
    origins.push(`https://${process.env.REPLIT_DEV_DOMAIN}`);
  }
  if (process.env.REPLIT_DOMAINS) {
    process.env.REPLIT_DOMAINS.split(',').forEach(d => origins.push(`https://${d.trim()}`));
  }
  // Local dev origins
  origins.push(
    'http://localhost:5174', 'http://localhost:5175', 'http://localhost:5176',
    'http://127.0.0.1:5174', 'http://127.0.0.1:5175', 'http://127.0.0.1:5176',
    'http://100.70.143.100:5174', 'http://100.70.143.100:5175', 'http://100.70.143.100:5176',
  );
  return origins;
}

// In production (Replit), the frontend is served from the same origin as the
// server, so CORS is only needed for local dev. We allow all origins in that
// mode to keep Replit previews working without knowing the exact subdomain.
const isProduction = !!(process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DOMAINS || process.env.NODE_ENV === 'production');

// SPOTIFY_ENABLED controls whether the Spotify source option is shown in the UI.
// Set to 'false' in Railway env vars to hide it from non-whitelisted guests.
// Defaults to true so local dev keeps working without extra config.
const SPOTIFY_ENABLED = process.env.SPOTIFY_ENABLED !== 'false';

// Apple Music confidence gate: drop AudD matches that don't resolve to a real
// Apple Music track (bootleg/mislabeled fingerprints usually don't), which filters
// out wrong-artist misattributions on noisy mic input. Default on; flip to 'false'
// in Railway to disable instantly without a redeploy if it over-drops good matches.
const AUDD_REQUIRE_APPLE_MUSIC = process.env.AUDD_REQUIRE_APPLE_MUSIC !== 'false';

app.use(cors({
  origin: isProduction ? true : getAllowedOrigins(),
  credentials: true,
}));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: isProduction ? true : getAllowedOrigins(),
    methods: ['GET', 'POST'],
  },
});

const spotifyTokens = new Map();
const nowPlayingIntervals = new Map();
const auddIntervals = new Map();
const bingoSwapTimers = new Map(); // roomCode → timeout that ends the Bingo Night swap window

function clearBingoSwapTimer(roomCode) {
  const t = bingoSwapTimers.get(roomCode);
  if (t) { clearTimeout(t); bingoSwapTimers.delete(roomCode); }
}

// ── Helper: derive the public base URL for Spotify redirects ─────────────────
function getPublicBaseUrl(req) {
  // Replit sets this
  if (process.env.REPLIT_DEV_DOMAIN) return `https://${process.env.REPLIT_DEV_DOMAIN}`;
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL;
  // Fall back to the request origin/host
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return `${proto}://${host}`;
}

// ── REST routes ──────────────────────────────────────────────────────────────

app.get('/api/genres', (req, res) => res.json(getGenres()));

// ── App config — tells the client which sources are available ────────────────
// spotifyAvailable is driven by SPOTIFY_ENABLED env var (default: true).
// Set SPOTIFY_ENABLED=false on Railway to hide Spotify from all users.
// build: id of the client build being served (client/dist/version.json,
// written by vite.config.js). Phones compare it with their own and reload
// when they're behind (client/src/hooks/useVersionCheck.js). null in dev.
const CLIENT_BUILD = (() => {
  try { return JSON.parse(require('fs').readFileSync(path.join(__dirname, '..', 'client', 'dist', 'version.json'), 'utf8')).build || null; }
  catch { return null; }
})();

app.get('/api/config', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ spotifyAvailable: SPOTIFY_ENABLED, build: CLIENT_BUILD });
});

// ── AudD audio fingerprinting proxy ─────────────────────────────────────────
// Accepts a raw audio blob (WebM/Opus from the host's MediaRecorder),
// forwards it to AudD, and returns { title, artist } or { result: null }.
// The API key never leaves the server.
// The host phone adds its own clip measurements as query fields, for the log:
// kind (normal/retry/wake), clipMs, rms, peak, clipPct.
function clipFields(q) {
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
  const kinds = ['normal', 'retry', 'wake'];
  return {
    kind: kinds.includes(q.kind) ? q.kind : null,
    clipMs: num(q.clipMs), rms: num(q.rms), peak: num(q.peak), clipPct: num(q.clipPct),
  };
}

app.post('/api/audd/identify', async (req, res) => {
  const roomCode = (req.query.room || '').toString().toUpperCase() || null;
  const clip = clipFields(req.query);
  const roomInfo = () => (roomCode && game.getRoom(roomCode)) ? eventLog.roomFields(game.getRoom(roomCode)) : { room: roomCode };

  // Durable monthly budget guard: refuse once the cap is hit so a forgotten
  // room can't run up the AudD bill. The client treats `capped` as a signal to
  // stop auto-detect and fall back to Manual marking (not a transient miss).
  if (!auddUsage.allowed()) {
    const st = auddUsage.status();
    console.warn(`[audd] monthly limit reached (${st.monthCount}/${st.limit}) — refusing room ${roomCode || '?'}`);
    eventLog.log('recognition', { ...roomInfo(), ...clip, outcome: 'capped' });
    return res.json({ capped: true, result: null });
  }

  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', async () => {
    try {
      const audioBuffer = Buffer.concat(chunks);
      if (!audioBuffer.length) return res.status(400).json({ error: 'Empty audio body' });
      const info = await audd.identifyDetailed(audioBuffer);
      const result = info.result;
      const st = auddUsage.record(roomCode, !!result);
      const who = result
        ? `${result.artist}${result.rawArtist && result.rawArtist !== result.artist ? ` (raw:${result.rawArtist})` : ''} — ${result.title}`
        : info.status === 'no-match' ? 'none' : `${info.status}${info.errorCode ? ` ${info.errorCode}` : ''}`;
      const apple = result ? (result.hasAppleMusic ? 'yes' : 'no') : '-';
      console.log(`[audd] room ${roomCode || '?'} call ${st.monthCount}/${st.limit} (day ${st.dayCount}) matched=${who} apple=${apple} ${info.latencyMs}ms`);

      // Is the title on this Bingo Night room's theme list?
      const room = roomCode ? game.getRoom(roomCode) : null;
      const isBingo = !!(room && room.gameMode === 'bingo');
      const listSong = (result && isBingo)
        ? (game.matchBingoSong(room, result.title, result.artist) || game.matchBingoSong(room, result.title, result.rawArtist))
        : null;

      // Apple Music confidence gate (see AUDD_REQUIRE_APPLE_MUSIC above).
      // Bingo Night exception: only the title counts there, and it has to be on
      // the theme's curated list, so an on-list title is trusted without Apple
      // Music data. (Many classic holiday recordings come back with none:
      // 143 correct matches were dropped this way on 2026-12-25.)
      let gated = false;
      if (result && AUDD_REQUIRE_APPLE_MUSIC && !result.hasAppleMusic) {
        if (listSong) {
          console.log(`[audd] room ${roomCode || '?'} gate bypassed (on ${room.bingoTheme} list as ${listSong.id}): ${who}`);
        } else {
          gated = true;
          console.log(`[audd] room ${roomCode || '?'} GATED (no Apple Music): ${who}`);
        }
      }

      let outcome;
      if (!result) outcome = info.status; // no-match / error / timeout
      else if (gated) outcome = 'gated';
      else if (!isBingo) outcome = 'matched';
      else outcome = listSong ? 'matched-on-list' : 'matched-off-list';

      eventLog.log('recognition', {
        ...(room ? eventLog.roomFields(room) : { room: roomCode }),
        ...clip,
        bytes: audioBuffer.length,
        mime: (req.headers['content-type'] || '').slice(0, 40) || null,
        auddStatus: info.status,
        auddErrorCode: info.errorCode ?? null,
        auddErrorMessage: info.errorMessage ?? null,
        httpStatus: info.httpStatus ?? null,
        latencyMs: info.latencyMs,
        title: result ? result.title : null,
        artist: result ? result.artist : null,
        rawArtist: result ? result.rawArtist : null,
        hasAppleMusic: result ? result.hasAppleMusic : null,
        timecode: result && result.timecode != null ? result.timecode : null,
        length: result && result.length != null ? result.length : null,
        gated,
        poolMatch: isBingo && result ? (listSong ? 'on-list' : 'off-list') : 'n/a',
        songId: listSong ? listSong.id : null,
        outcome,
        monthCount: st.monthCount,
      });

      if (gated) return res.json({ result: null, gated: true });
      res.json({ result }); // result is { title, artist, rawArtist, hasAppleMusic, timecode?, length?, ids? } or null
    } catch (err) {
      console.error('AudD identify error:', err.message);
      eventLog.log('recognition', { ...roomInfo(), ...clip, outcome: 'server-error', errorMessage: String(err.message).slice(0, 200) });
      res.status(500).json({ error: err.message });
    }
  });
});

// The host phone reports clips it did NOT send (too quiet), so a quiet room
// and a stalled detection loop can be told apart in the log.
app.post('/api/audd/skipped', (req, res) => {
  const roomCode = (req.query.room || '').toString().toUpperCase() || null;
  const room = roomCode ? game.getRoom(roomCode) : null;
  eventLog.log('recognition', {
    ...(room ? eventLog.roomFields(room) : { room: roomCode }),
    ...clipFields(req.query),
    skippedSilent: true,
    outcome: 'skipped-silent',
  });
  res.json({ ok: true });
});

// ── Event-log download (for scripts/analyze-night.js) ───────────────────────
// Off unless ADMIN_TOKEN is set in the environment; a missing or wrong token
// gets a 404, as if the route didn't exist. Token goes in the Authorization
// header (not the URL), so it never lands in access logs.
//   GET /api/admin/logs            → { days: ['2026-12-26', ...] }
//   GET /api/admin/logs?day=YYYY-MM-DD → that day's JSON Lines file
function adminOk(req) {
  const want = process.env.ADMIN_TOKEN;
  if (!want) return false;
  const got = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(got), b = Buffer.from(want);
  return a.length === b.length && require('crypto').timingSafeEqual(a, b);
}
app.get('/api/admin/logs', (req, res) => {
  if (!adminOk(req)) return res.status(404).end();
  if (!req.query.day) return res.json({ days: eventLog.listDays() });
  const file = eventLog.dayFile(String(req.query.day));
  if (!file) return res.status(404).json({ error: 'No log for that day' });
  res.type('application/x-ndjson').sendFile(file);
});

app.get('/api/admin/pick-stats', (req, res) => {
  if (!adminOk(req)) return res.status(404).end();
  res.json(pickStats.get());
});

app.get('/api/leaderboard', (req, res) => {
  res.json(lb.getLeaderboard());
});

// ── In-app bug reports ───────────────────────────────────────────────────────
// No accounts in this app, so no auth on submission — anyone can send a
// report. Kept deliberately simple per DEV_PLAN Session 6: a beta tester
// hitting a bug needs a way to tell Dre without a group chat message.
app.post('/api/feedback', (req, res) => {
  const { message, playerName, roomCode, gameMode, phase, isHost, userAgent, url } = req.body || {};
  if (!message || !message.trim()) return res.status(400).json({ error: 'Message is required' });
  feedback.record({
    message: message.trim().slice(0, 2000),
    playerName, roomCode, gameMode, phase, isHost, userAgent, url,
  });
  // Only the fact of a report goes to the event log; the text stays in feedback.json.
  eventLog.log('feedback_sent', { room: roomCode || null, mode: gameMode || null, phase: phase || null, isHost: !!isHost });
  res.json({ ok: true });
});

// Viewing reports is gated behind a shared-secret query param rather than a
// real auth system (this app has none) — set FEEDBACK_ADMIN_KEY in Railway
// to enable it; unset (default), the route 404s as if it doesn't exist.
app.get('/api/feedback', (req, res) => {
  const adminKey = process.env.FEEDBACK_ADMIN_KEY;
  if (!adminKey || req.query.key !== adminKey) return res.status(404).end();
  res.json(feedback.getAll());
});

app.get('/api/songs/:genre', (req, res) => {
  const pool = getSongPool(req.params.genre);
  if (!pool.length) return res.status(404).json({ error: 'Genre not found' });
  res.json(pool);
});

app.get('/api/artists/:genre', (req, res) => {
  const pool = getArtistPool(req.params.genre);
  if (!pool.length) return res.status(404).json({ error: 'Genre not found' });
  res.json(pool);
});

// When Spotify is disabled (public builds), every Spotify HTTP route 404s as if
// it doesn't exist — not just hidden in the UI. Spotify is family-only: its
// Developer Policy III.2 bans games, so public deployments set SPOTIFY_ENABLED=false.
// app.use path matching is prefix-based, so these two cover /auth/spotify,
// /auth/spotify/callback, /api/spotify/playlists and /api/spotify/search.
app.use(['/auth/spotify', '/api/spotify'], (req, res, next) => {
  if (!SPOTIFY_ENABLED) return res.status(404).end();
  next();
});

app.get('/auth/spotify', (req, res) => {
  res.redirect(spotify.getAuthUrl());
});

app.get('/auth/spotify/callback', async (req, res) => {
  const { code } = req.query;
  if (!code) return res.status(400).send('Missing code');
  try {
    const tokens = await spotify.handleCallback(code);
    const base = getPublicBaseUrl(req);
    res.redirect(
      `${base}/spotify-callback?access_token=${tokens.accessToken}&refresh_token=${tokens.refreshToken}&expires_in=${tokens.expiresIn}`
    );
  } catch (err) {
    console.error('Spotify auth error:', err);
    res.status(500).send('Spotify authentication failed');
  }
});

app.get('/api/spotify/playlists', async (req, res) => {
  const { access_token } = req.query;
  if (!access_token) return res.status(401).json({ error: 'No access token' });
  try {
    const playlists = await spotify.getUserPlaylists(access_token);
    res.json(playlists);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Search endpoint — used during pick phase so players can search the Spotify catalog.
// Requires the room code so the server can use the host's stored access token.
app.get('/api/spotify/search', async (req, res) => {
  const { q, type = 'track', room } = req.query;
  if (!q || !q.trim()) return res.json([]);
  // Get the host token for this room
  const tokens = spotifyTokens.get(room);
  if (!tokens) return res.status(401).json({ error: 'No Spotify token for this room' });
  try {
    if (type === 'artist') {
      const results = await spotify.searchArtists(tokens.accessToken, q.trim());
      res.json(results);
    } else {
      const results = await spotify.searchTracks(tokens.accessToken, q.trim());
      res.json(results);
    }
  } catch (err) {
    console.error('Spotify search error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── iTunes search — used during pick phase in AudD rooms ────────────────────
// Free, no key required. Returns tracks or artists from Apple's catalog.
// type=track returns songs; type=musicArtist returns artists.
app.get('/api/itunes/search', async (req, res) => {
  const { q, type = 'track' } = req.query;
  if (!q || !q.trim()) return res.json([]);
  try {
    const entity = type === 'artist' ? 'musicArtist' : 'song';
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q.trim())}&entity=${entity}&limit=15&media=music`;
    const response = await fetch(url);
    const data = await response.json();
    if (type === 'artist') {
      const seen = new Set();
      const results = (data.results || [])
        .filter(a => { if (seen.has(a.artistName)) return false; seen.add(a.artistName); return true; })
        .map(a => ({ name: a.artistName, id: String(a.artistId) }));
      res.json(results);
    } else {
      const results = (data.results || []).map(t => ({
        title: t.trackName,
        artist: t.artistName,
        id: String(t.trackId),
        albumArt: t.artworkUrl60 || null,
      }));
      res.json(results);
    }
  } catch (err) {
    console.error('iTunes search error:', err.message);
    res.status(500).json({ error: err.message });
  }
});
// Serve the Vite build from client/dist. The SPA catch-all must come AFTER
// all API routes so that /api/* and /auth/* are handled by Express first.
const clientDist = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDist));

// SPA fallback — anything not matched above serves index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

// ── Socket.io ────────────────────────────────────────────────────────────────

// Wraps a socket event handler so a thrown/rejected error is logged with
// room context and reported to the client instead of crashing the whole
// process (an uncaught exception inside a socket.io handler previously took
// every active room down at once — this was the likely cause of the
// unexplained host-side crash from the fire-pit playtest).
function wrapHandler(io, socket, eventName, handler) {
  socket.on(eventName, (...args) => {
    try {
      const result = handler(...args);
      if (result && typeof result.catch === 'function') {
        result.catch((err) => {
          console.error(`[socket:${eventName}] room=${socket.data && socket.data.roomCode || 'n/a'}`, err);
          socket.emit('error', { message: 'Something went wrong. Please try again.' });
        });
      }
    } catch (err) {
      console.error(`[socket:${eventName}] room=${socket.data && socket.data.roomCode || 'n/a'}`, err);
      socket.emit('error', { message: 'Something went wrong. Please try again.' });
    }
  });
}

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.emit('server:version', { build: CLIENT_BUILD });

  // ── Rejoin existing session ──────────────────────────────────────────────
  wrapHandler(io, socket, 'player:rejoin', ({ roomCode, playerId }) => {
    const result = game.rejoinRoom(roomCode, playerId);
    if (result.error) {
      console.warn('Rejoin failed:', playerId, 'room:', roomCode, '-', result.error);
      socket.emit('room:rejoin_failed', { message: result.error });
      return;
    }
    socket.join(roomCode);
    socket.data.roomCode = roomCode;
    socket.data.playerId = playerId;
    socket.data.isHost = result.room.hostId === playerId;
    socket.emit('room:rejoined', { room: result.room, playerId });
    io.to(roomCode).emit('lobby:updated', { room: result.room });
    console.log('Rejoined:', playerId, 'room:', roomCode, 'phase:', result.room.phase);
    eventLog.log('player_rejoined', { ...eventLog.roomFields(result.room), player: eventLog.playerTag(playerId), phase: result.room.phase, players: result.room.players.length });
  });

  // ── Create room ──────────────────────────────────────────────────────────
  wrapHandler(io, socket, 'host:create', ({ hostName, matchTarget, timeLimit, musicSource, gameMode, blindMode, djPickCount, playlistName, playlistId, playlistHint, djHostTarget, djPenaltyEnabled, djPenaltyAmount, bingoTheme, bingoCustom }) => {
    const hostId = uuidv4();
    const room = game.createRoom({ hostId, hostName, matchTarget, timeLimit, musicSource, gameMode, blindMode, djPickCount, playlistName, playlistId, playlistHint, djHostTarget, djPenaltyEnabled, djPenaltyAmount, bingoTheme, bingoCustom });
    socket.join(room.code);
    socket.data.roomCode = room.code;
    socket.data.playerId = hostId;
    socket.data.isHost = true;
    // Stop any lingering Spotify polling from a previous room on this socket
    stopSpotifyPolling(room.code);
    // Only associate the Spotify token if this room actually uses Spotify
    if (musicSource === 'spotify' && spotifyTokens.has(socket.id)) {
      spotifyTokens.set(room.code, spotifyTokens.get(socket.id));
      spotifyTokens.delete(socket.id);
      console.log('Migrated Spotify token to room', room.code);
    }
    socket.emit('room:created', { room, playerId: hostId });
    console.log('Room created:', room.code, 'by', hostName, 'mode:', gameMode, 'source:', musicSource, 'playlist:', playlistName, gameMode === 'bingo' ? `theme: ${room.bingoTheme}` : '');
    if (musicSource === 'audd') startAuddPolling(room.code);
    eventLog.forgetRoom(room.code);
    eventLog.newGame(room.code);
    eventLog.log('room_created', { ...eventLog.roomFields(room), host: eventLog.playerTag(hostId), matchTarget: room.matchTarget ?? null, timeLimit: room.timeLimit ?? null, bingoCustom: !!room.bingoCustom });
    // Register host in leaderboard
    lb.getOrCreate(hostName);
    // Kick off async artist pool generation — seed from the real Spotify
    // playlist when one was picked, else the static shuffled pool. Silent fail.
    seedArtistPool(room.code, playlistName, playlistId).catch(() => {});
  });

  // ── Reset room for new game ──────────────────────────────────────────────
  wrapHandler(io, socket, 'host:reset', ({ matchTarget, timeLimit, musicSource, gameMode, blindMode, djPickCount, playlistName, playlistId, playlistHint, djHostTarget, djPenaltyEnabled, djPenaltyAmount, bingoTheme, bingoCustom }) => {
    const { roomCode } = socket.data;
    stopSpotifyPolling(roomCode);
    clearBingoSwapTimer(roomCode);
    const result = game.resetRoom(roomCode, { matchTarget, timeLimit, musicSource, gameMode, blindMode, djPickCount, playlistName, playlistId, playlistHint, djHostTarget, djPenaltyEnabled, djPenaltyAmount, bingoTheme, bingoCustom });
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    io.to(roomCode).emit('room:reset', { room: result.room });
    eventLog.newGame(roomCode);
    eventLog.log('room_reset', { ...eventLog.roomFields(result.room), players: result.room.players.length });
    console.log('Room reset:', roomCode, 'mode:', result.room.gameMode, 'theme:', result.room.bingoTheme || '-', 'playlist:', playlistName);
    // Regenerate artist pool — seed from the Spotify playlist if one is set.
    seedArtistPool(roomCode, playlistName, playlistId).catch(() => {});
  });

  // ── Join ─────────────────────────────────────────────────────────────────
  wrapHandler(io, socket, 'player:join', ({ playerName, roomCode }) => {
    const playerId = uuidv4();
    // Check for duplicate name in this room
    const existingRoom = game.getRoom(roomCode);
    if (existingRoom) {
      const nameTaken = existingRoom.players.some(p => p.name.toLowerCase() === playerName.toLowerCase());
      if (nameTaken) {
        console.warn('Join rejected — name taken:', playerName, 'room:', roomCode);
        socket.emit('error', { message: 'That name is already taken in this room. Pick a different one!' });
        return;
      }
    }
    const result = game.joinRoom(roomCode, { playerId, playerName });
    if (result.error) {
      console.warn('Join failed:', playerName, 'room:', roomCode, '-', result.error);
      socket.emit('error', { message: result.error });
      return;
    }
    socket.join(roomCode);
    socket.data.roomCode = roomCode;
    socket.data.playerId = playerId;
    socket.data.isHost = false;
    const room = result.room;
    const player = room.players.find(p => p.id === playerId);
    socket.emit('room:joined', { room, playerId });
    io.to(roomCode).emit('lobby:updated', { room });
    if (room.phase === 'playing' && player && player.lateJoin) {
      socket.emit('game:picking', { room });
    }
    // Bingo Night: a late joiner was dealt a card on join. During the swap
    // window they go to the swap screen; mid-game, straight to their card.
    if (room.gameMode === 'bingo') {
      if (room.phase === 'picking') socket.emit('game:picking', { room });
      if (room.phase === 'playing') socket.emit('game:playing', { room });
    }
    // Register in leaderboard (no-op if already exists)
    lb.getOrCreate(playerName);
    console.log(playerName, result.rejoined ? 'rejoined' : 'joined', roomCode);
    eventLog.log(result.rejoined ? 'player_rejoined' : 'player_joined', { ...eventLog.roomFields(room), player: eventLog.playerTag(playerId), phase: room.phase, players: room.players.length, lateJoin: !!(player && player.lateJoin) });
  });

  // ── Start (move to pick phase) ───────────────────────────────────────────
  wrapHandler(io, socket, 'host:start', () => {
    const { roomCode } = socket.data;
    const result = game.startGame(roomCode);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    // In DJ Battle, the host doesn't pick — mark them confirmed immediately
    if (result.room.gameMode === 'djbattle') {
      const host = result.room.players.find(p => p.id === result.room.hostId);
      if (host) host.confirmed = true;
    }
    io.to(roomCode).emit('game:picking', { room: result.room });
    pickingStartedAt.set(roomCode, Date.now());
    eventLog.log('picking_started', { ...eventLog.roomFields(result.room), players: result.room.players.length, solo: !!result.room.soloMode });
    armBingoSwapTimer(roomCode);
  });

  // ── Solo start ───────────────────────────────────────────────────────────
  wrapHandler(io, socket, 'host:solo_start', () => {
    const { roomCode } = socket.data;
    const room = game.getRoom(roomCode);
    if (!room) { socket.emit('error', { message: 'Room not found' }); return; }
    room.soloMode = true;
    const result = game.startGame(roomCode);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    io.to(roomCode).emit('game:picking', { room: result.room });
    pickingStartedAt.set(roomCode, Date.now());
    eventLog.log('picking_started', { ...eventLog.roomFields(result.room), players: result.room.players.length, solo: !!result.room.soloMode });
    armBingoSwapTimer(roomCode);
  });

  // ── Standard picks ───────────────────────────────────────────────────────
  wrapHandler(io, socket, 'player:picks', ({ picks }) => {
    const { roomCode, playerId } = socket.data;
    const result = game.submitPicks(roomCode, playerId, picks);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    logPicksSubmitted(result.room, playerId, { picks });
    socket.emit('picks:confirmed');
    io.to(roomCode).emit('lobby:updated', { room: result.room });
    checkAllConfirmedAndStart(roomCode);
  });

  // ── Newlywed picks ───────────────────────────────────────────────────────
  wrapHandler(io, socket, 'player:newlywed_picks', ({ mains, backups, guesses }) => {
    const { roomCode, playerId } = socket.data;
    const result = game.submitNewlywedPicks(roomCode, playerId, { mains, backups, guesses });
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    logPicksSubmitted(result.room, playerId, { picks: mains, backups, guesses });
    socket.emit('picks:confirmed');
    io.to(roomCode).emit('lobby:updated', { room: result.room });
    checkAllConfirmedAndStart(roomCode);
  });

  // ── Gong Show picks ──────────────────────────────────────────────────────
  wrapHandler(io, socket, 'player:gongshow_picks', ({ mains, gongs }) => {
    const { roomCode, playerId } = socket.data;
    const result = game.submitGongShowPicks(roomCode, playerId, { mains, gongs });
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    logPicksSubmitted(result.room, playerId, { picks: mains, gongs });
    socket.emit('picks:confirmed');
    io.to(roomCode).emit('lobby:updated', { room: result.room });
    checkAllConfirmedAndStart(roomCode);
  });

  // ── Bingo Night ──────────────────────────────────────────────────────────
  wrapHandler(io, socket, 'player:bingo_swap', ({ index, songId } = {}) => {
    const { roomCode, playerId } = socket.data;
    const result = game.swapBingoSquare(roomCode, playerId, index, songId);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    eventLog.log('square_swapped', { ...eventLog.roomFields(result.room), player: eventLog.playerTag(playerId), phase: result.room.phase,
      out: bingoSongLabel(result.room, result.removed), in: bingoSongLabel(result.room, songId) });
    pickStats.recordBingoSwap(result.room, result.removed, songId);
    io.to(roomCode).emit('game:updated', { room: result.room });
  });

  wrapHandler(io, socket, 'player:bingo_ready', () => {
    const { roomCode, playerId } = socket.data;
    const result = game.bingoReady(roomCode, playerId);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    io.to(roomCode).emit('game:updated', { room: result.room });
    checkAllConfirmedAndStart(roomCode);
  });

  wrapHandler(io, socket, 'host:bingo_unmark', ({ songId } = {}) => {
    const { roomCode, isHost } = socket.data;
    if (!isHost) return;
    const result = game.unmarkBingoSong(roomCode, songId);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    eventLog.log('host_unmark', { ...eventLog.roomFields(result.room), songId: songId || null, minute: minutesIn(result.room) });
    io.to(roomCode).emit('game:updated', { room: result.room });
  });

  // ── Bingo advanced setup ───────────────────────────────────────────────
  function lockCards(roomCode, trigger) {
    clearBingoSwapTimer(roomCode);
    const result = game.lockBingoCards(roomCode);
    if (result.error) return result;
    io.to(roomCode).emit('game:updated', { room: result.room });
    eventLog.log('cards_locked', { ...eventLog.roomFields(result.room), trigger, poolSize: result.room.bingoSongs.length,
      customSongs: result.room.bingoSongs.filter(s => s.custom).length });
    return result;
  }

  function emitRoom(room) {
    io.to(room.code).emit(room.phase === 'lobby' ? 'lobby:updated' : 'game:updated', { room });
  }

  wrapHandler(io, socket, 'host:bingo_add_song', ({ title, artist } = {}) => {
    const { roomCode, isHost } = socket.data;
    if (!isHost) return;
    const result = game.hostAddBingoSong(roomCode, title, artist);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    emitRoom(result.room);
    if (!result.existed) {
      eventLog.log('pool_song_added', { ...eventLog.roomFields(result.room), by: 'host', title: result.song.title, artist: result.song.artist });
      pickStats.recordBingoAdded(result.room, result.song);
    }
  });

  wrapHandler(io, socket, 'host:bingo_remove_song', ({ songId } = {}) => {
    const { roomCode, isHost } = socket.data;
    if (!isHost) return;
    const result = game.hostRemoveBingoSong(roomCode, songId);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    emitRoom(result.room);
  });

  wrapHandler(io, socket, 'player:bingo_new_card', () => {
    const { roomCode, playerId } = socket.data;
    const result = game.newBingoCard(roomCode, playerId);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    io.to(roomCode).emit('game:updated', { room: result.room });
    eventLog.log('card_redealt', { ...eventLog.roomFields(result.room), player: eventLog.playerTag(playerId) });
  });

  wrapHandler(io, socket, 'player:bingo_custom_square', ({ index, title, artist } = {}) => {
    const { roomCode, playerId } = socket.data;
    const result = game.customBingoSquare(roomCode, playerId, index, title, artist);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    io.to(roomCode).emit('game:updated', { room: result.room });
    eventLog.log('custom_square', { ...eventLog.roomFields(result.room), player: eventLog.playerTag(playerId),
      title: result.song.title, artist: result.song.artist, newToPool: !result.existed,
      out: bingoSongLabel(result.room, result.removed) });
    pickStats.recordBingoSwap(result.room, result.removed, result.song.id);
    if (!result.existed) pickStats.recordBingoAdded(result.room, result.song);
  });

  wrapHandler(io, socket, 'host:bingo_lock_cards', () => {
    const { roomCode, isHost } = socket.data;
    if (!isHost) return;
    const result = lockCards(roomCode, 'host');
    if (result && result.error) socket.emit('error', { message: result.error });
  });

  // When the 5-minute swap window runs out, start the music for everyone.
  function armBingoSwapTimer(roomCode) {
    const room = game.getRoom(roomCode);
    if (!room || room.gameMode !== 'bingo' || room.phase !== 'picking' || !room.bingoSwapEndsAt) return;
    clearBingoSwapTimer(roomCode);
    const deadline = room.bingoSwapEndsAt;
    bingoSwapTimers.set(roomCode, setTimeout(() => {
      bingoSwapTimers.delete(roomCode);
      const r = game.getRoom(roomCode);
      if (!r || r.phase !== 'picking' || r.bingoSwapEndsAt !== deadline) return;
      r.players.forEach(p => { p.confirmed = true; });
      console.log('Bingo swap time over —', r.bingoCustom ? 'locking cards in' : 'starting', 'room', roomCode);
      checkAllConfirmedAndStart(roomCode, 'timer');
    }, Math.max(0, deadline - Date.now())));
  }

  function checkAllConfirmedAndStart(roomCode, trigger = 'all-ready') {
    const room = game.getRoom(roomCode);
    if (!room) return;
    if (room.phase === 'playing') return;
    if (room.phase !== 'picking') return;
    // In DJ Battle, the host doesn't pick — only non-host players need to confirm.
    const relevantPlayers = room.gameMode === 'djbattle'
      ? room.players.filter(p => p.id !== room.hostId)
      : room.players;
    const allConfirmed = relevantPlayers.length > 0 && relevantPlayers.every(p => p.confirmed);
    // Bingo advanced setup: once every card is set, lock them and hand the
    // host the playlist step. The music starts when the host says so.
    if (allConfirmed && room.gameMode === 'bingo' && room.bingoCustom) {
      if (!room.bingoCurating) lockCards(roomCode, trigger);
      return;
    }
    if (allConfirmed) {
      const startResult = game.startCountdown(roomCode);
      io.to(roomCode).emit('game:playing', { room: startResult.room });
      logGameStarted(startResult.room, trigger);
      scheduleTimer(roomCode);
      if (startResult.room.musicSource === 'spotify' && spotifyTokens.has(roomCode)) {
        console.log('Auto-starting Spotify polling for room', roomCode);
        startSpotifyPolling(roomCode);
      }
      if (startResult.room.musicSource === 'audd') {
        console.log('AudD source selected for room', roomCode, '— waiting for host mic clips');
      }
    }
  }

  // ── Force-start with grace period ─────────────────────────────────────────
  wrapHandler(io, socket, 'host:force_start', () => {
    const { roomCode, isHost } = socket.data;
    if (!isHost) return;
    const room = game.getRoom(roomCode);
    if (!room || room.phase !== 'picking') return;

    const GRACE_SECONDS = 30;

    // Confirm all unconfirmed players with whatever picks they have so far
    // (empty picks are fine — they just won't match anything)
    room.players.forEach(p => { if (!p.confirmed) p.confirmed = true; });

    // Start the game immediately
    const startResult = game.startCountdown(roomCode);
    if (startResult.error) { socket.emit('error', { message: startResult.error }); return; }

    // Broadcast: game is live, but grace period is active for slow pickers
    io.to(roomCode).emit('game:playing', { room: startResult.room });
    logGameStarted(startResult.room, 'host');
    clearBingoSwapTimer(roomCode);
    // Bingo cards are already dealt, so there's nothing for slow players to finish.
    if (startResult.room.gameMode !== 'bingo') io.to(roomCode).emit('game:grace_period', { seconds: GRACE_SECONDS });

    scheduleTimer(roomCode);
    if (startResult.room.musicSource === 'spotify' && spotifyTokens.has(roomCode)) {
      startSpotifyPolling(roomCode);
    }
    if (startResult.room.musicSource === 'audd') {
      console.log('AudD source selected for room', roomCode, '— waiting for host mic clips');
    }
  });

  wrapHandler(io, socket, 'host:countdown_done', () => {
    const { roomCode } = socket.data;
    const result = game.startCountdown(roomCode);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    io.to(roomCode).emit('game:playing', { room: result.room });
    logGameStarted(result.room, 'countdown');
    scheduleTimer(roomCode);
    const spotifyRoom = game.getRoom(roomCode);
    if (spotifyRoom && spotifyRoom.musicSource === 'spotify' && spotifyTokens.has(roomCode)) {
      startSpotifyPolling(roomCode);
    }
    if (spotifyRoom && spotifyRoom.musicSource === 'audd') {
      console.log('AudD source selected for room', roomCode, '— waiting for host mic clips');
    }
  });

  // ── Blind mode toggle (Gong Show) ────────────────────────────────────────
  wrapHandler(io, socket, 'host:toggle_blind', () => {
    const { roomCode } = socket.data;
    const result = game.toggleBlindMode(roomCode);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    io.to(roomCode).emit('game:updated', { room: result.room });
  });

  // ── Spotify ──────────────────────────────────────────────────────────────
  wrapHandler(io, socket, 'host:spotify_connect', async ({ accessToken, refreshToken }) => {
    if (!SPOTIFY_ENABLED) return; // Spotify is family-only; ignore when disabled
    const { roomCode } = socket.data;
    const key = roomCode || socket.id;
    spotifyTokens.set(key, { accessToken, refreshToken, connectedAt: Date.now(), expiresAt: Date.now() + 3600 * 1000 });
    socket.emit('spotify:connected');
    console.log('Spotify connected for', key);
  });

  wrapHandler(io, socket, 'host:spotify_start_polling', () => {
    const { roomCode } = socket.data;
    const room = game.getRoom(roomCode);
    if (!room || room.musicSource !== 'spotify') return;
    console.log('host:spotify_start_polling received for room', roomCode);
    startSpotifyPolling(roomCode);
  });

  wrapHandler(io, socket, 'host:spotify_stop_polling', () => stopSpotifyPolling(socket.data.roomCode));

  // ── AudD identified track ─────────────────────────────────────────────────
  // The host client sends this after a successful AudD identification.
  // We treat it the same as a Spotify-detected track change.
  wrapHandler(io, socket, 'host:audd_song', ({ title, artist }) => {
    const { roomCode } = socket.data;
    if (!title || !artist) return;
    const room = game.getRoom(roomCode);
    if (!room || room.phase !== 'playing') return;
    // Deduplicate: ignore if same song as last identification for this room
    const lastKey = auddLastTrack.get(roomCode);
    const thisKey = `${title}|||${artist}`.toLowerCase();
    if (lastKey === thisKey) return;
    auddLastTrack.set(roomCode, thisKey);
    console.log('AudD identified:', title, '|', artist, 'for room', roomCode);
    const result = game.playSong(roomCode, title, artist, null);
    if (result.error) return;
    logSongCalled(roomCode, result, 'audd', title, artist);
    if (result.alreadyPlayed) return;
    broadcastSongResult(roomCode, result, title);
  });

  // ── Manual song play ─────────────────────────────────────────────────────
  // songArtist is required in practice now — song mode is retired, so the
  // client always sends the artist name as both songTitle and songArtist
  // (see ManualMarkGrid in GameScreen.jsx). Without songArtist, game.playSong
  // can't match against room.songPool (always empty) or construct a artist-
  // matchable song object.
  wrapHandler(io, socket, 'host:play_song', ({ songTitle, songArtist }) => {
    const { roomCode } = socket.data;
    const result = game.playSong(roomCode, songTitle, songArtist || null);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    // The host tapping a song is the strongest "detection missed it" signal.
    logSongCalled(roomCode, result, 'manual', songTitle, songArtist);
    if (result.alreadyPlayed) return;
    broadcastSongResult(roomCode, result, songTitle);
  });

  wrapHandler(io, socket, 'host:add_time', () => {
    const { roomCode } = socket.data;
    const result = game.addTime(roomCode, 5);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    io.to(roomCode).emit('game:updated', { room: result.room });
  });

  wrapHandler(io, socket, 'host:set_jam_link', ({ link }) => {
    const { roomCode } = socket.data;
    const room = game.getRoom(roomCode);
    if (!room) return;
    // Accept a valid Spotify URL or clear it (empty string → null)
    room.spotifyJamLink = link && link.trim() ? link.trim() : null;
    io.to(roomCode).emit('game:updated', { room });
  });

  wrapHandler(io, socket, 'host:end_game', () => {
    const { roomCode } = socket.data;
    stopSpotifyPolling(roomCode);
    clearBingoSwapTimer(roomCode);
    stopAuddPolling(roomCode);
    const result = game.endGame(roomCode);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    recordLeaderboardResults(result.room);
    logGameEnded(result.room, 'host');
    io.to(roomCode).emit('game:over', { room: result.room });
  });

  // ── Explicit leave (non-host) ────────────────────────────────────────────
  // Unlike a dropped connection, this actually removes the player so they
  // stop blocking pick-phase completion and don't linger in the room forever.
  // Hosts leave via host:end_game instead — their room can't continue without them.
  wrapHandler(io, socket, 'player:leave', () => {
    const { roomCode, playerId, isHost } = socket.data;
    if (!roomCode || !playerId || isHost) return;
    const result = game.removePlayer(roomCode, playerId);
    if (result.error) { socket.emit('error', { message: result.error }); return; }
    socket.leave(roomCode);
    socket.data.roomCode = null;
    socket.data.playerId = null;
    if (!result.roomDeleted) {
      io.to(roomCode).emit('lobby:updated', { room: result.room });
      io.to(roomCode).emit('game:updated', { room: result.room });
      checkAllConfirmedAndStart(roomCode);
    }
    console.log(playerId, 'left room', roomCode);
    eventLog.log('player_left', { ...(result.room ? eventLog.roomFields(result.room) : { room: roomCode }), player: eventLog.playerTag(playerId), players: result.room ? result.room.players.length : 0, roomDeleted: !!result.roomDeleted });
  });

  // ── Disconnect ───────────────────────────────────────────────────────────
  wrapHandler(io, socket, 'disconnect', () => {
    const { roomCode, playerId } = socket.data;
    if (roomCode && playerId) {
      game.playerDisconnect(roomCode, playerId);
      const room = game.getRoom(roomCode);
      if (room) io.to(roomCode).emit('lobby:updated', { room });
      if (room) eventLog.log('player_disconnected', { ...eventLog.roomFields(room), player: eventLog.playerTag(playerId), phase: room.phase, connected: room.players.filter(p => p.connected).length });
    }
    console.log('Client disconnected:', socket.id);
  });
});

function recordLeaderboardResults(room) {
  if (!room || !room.players) return;
  room.players.forEach(p => {
    if (!p.confirmed || !p.name) return;
    lb.recordGameResult(p.name, {
      matches:  p.score || 0,
      won:      !!(room.winner && room.winner.id === p.id),
      pickMode: room.pickMode || 'songs',
    });
  });
}

// ── Event-log helpers (see server/eventLog.js) ──────────────────────────────
const pickingStartedAt = new Map(); // roomCode → ms, for how long the pick/swap phase took
function minutesIn(room) {
  return room && room.startedAt ? Math.round((Date.now() - room.startedAt) / 6000) / 10 : null;
}

function logGameStarted(room, trigger) {
  if (!room) return;
  eventLog.log('game_started', {
    ...eventLog.roomFields(room), trigger,
    players: room.players.length,
    pickPhaseSec: pickingStartedAt.has(room.code)
      ? Math.round((Date.now() - pickingStartedAt.get(room.code)) / 1000) : null,
  });
  pickingStartedAt.delete(room.code);
}

function logSongCalled(roomCode, result, source, title, artist) {
  const room = result.room || game.getRoom(roomCode);
  if (!room) return;
  const b = result.bingoEvents;
  eventLog.log('song_called', {
    ...eventLog.roomFields(room), source,
    title: title || null, artist: artist || null,
    songId: b ? b.songId : null,
    poolMatch: b ? (b.matched ? 'on-list' : 'off-list') : 'n/a',
    alreadyPlayed: !!result.alreadyPlayed,
    songsCalled: room.playedSongs.length,
    minute: minutesIn(room),
  });
  if (b && b.winners && b.winners.length) {
    b.winners.forEach(w => eventLog.log('bingo', {
      ...eventLog.roomFields(room), player: eventLog.playerTag(w.playerId), place: w.place,
      minute: minutesIn(room), songsCalled: room.playedSongs.length,
    }));
  }
}

// Raw pick record, one line per player per submission (names left out; picks
// trimmed to name + id). Roll-up totals are added at game end (pickStats).
function logPicksSubmitted(room, playerId, lists) {
  if (!room) return;
  const fields = {};
  Object.entries(lists).forEach(([k, v]) => { if (Array.isArray(v)) fields[k] = pickStats.slimPicks(v); });
  eventLog.log('picks_submitted', {
    ...eventLog.roomFields(room), player: eventLog.playerTag(playerId),
    playlistSeeded: !!room.playlistId, ...fields,
  });
}

function bingoSongLabel(room, id) {
  const s = id && (room.bingoSongs || []).find(x => x.id === id);
  return s ? { id: s.id, title: s.title, artist: s.artist } : null;
}

function logGameEnded(room, reason) {
  if (!room) return;
  const matches = (song, pick) => game.songMatchesPick(song, pick, room.pickMode);
  if (room.gameMode !== 'bingo') {
    const played = room.playedSongs || [];
    eventLog.log('pick_results', {
      ...eventLog.roomFields(room),
      players: room.players.filter(p => p.confirmed && (p.picks || []).length).map(p => ({
        player: eventLog.playerTag(p.id),
        hits: pickStats.slimPicks(p.picks).filter(pk => played.some(s => matches(s, pk))).map(pk => pk.name),
        picked: (p.picks || []).length,
      })),
    });
  }
  pickStats.recordGame(room, eventLog.gameId(room.code), matches);
  const played = room.playedSongs || [];
  eventLog.log('game_ended', {
    ...eventLog.roomFields(room), reason,
    minutes: minutesIn(room),
    songsCalled: played.length,
    onList: room.gameMode === 'bingo' ? played.filter(s => s.bingoId).length : null,
    bingos: room.gameMode === 'bingo' ? (room.bingoWinners || []).length : null,
    players: room.players.length,
    connected: room.players.filter(p => p.connected).length,
  });
}

function broadcastSongResult(roomCode, result, songTitle) {
  io.to(roomCode).emit('game:updated', { room: result.room });
  if (result.newWildcards && result.newWildcards.length > 0) {
    io.to(roomCode).emit('game:wildcards', { wildcards: result.newWildcards });
  }
  if (result.gongEvents && result.gongEvents.length > 0) {
    io.to(roomCode).emit('game:gong_events', { events: result.gongEvents, song: songTitle });
  }
  if (result.djEvents && result.djEvents.length > 0) {
    io.to(roomCode).emit('game:dj_events', { events: result.djEvents, song: songTitle });
  }
  if (result.partyEvents) {
    io.to(roomCode).emit('game:party_reveal', { ...result.partyEvents, song: songTitle });
  }
  if (result.bingoEvents) {
    const { matched, songId, title, winners } = result.bingoEvents;
    io.to(roomCode).emit('game:bingo_called', { matched, songId, title });
    if (winners.length) io.to(roomCode).emit('game:bingo', { winners });
  }
  if (result.winner) {
    recordLeaderboardResults(result.room);
    logGameEnded(result.room, 'winner');
    io.to(roomCode).emit('game:over', { room: result.room });
  }
}

// Populate a room's artist pick pool. When the host picked a real Spotify
// playlist (playlistId) and we have their token, seed from the playlist's
// actual artists so every pickable artist is genuinely on tonight's playlist
// — this is what makes picks reliably hit instead of being predictions over
// an unrelated shuffle. Falls back to the static shuffled pool otherwise.
async function seedArtistPool(roomCode, playlistName, playlistId) {
  let artists = null;
  const tokens = spotifyTokens.get(roomCode);
  if (playlistId && tokens && tokens.accessToken) {
    try {
      const fromPlaylist = await spotify.getPlaylistArtists(tokens.accessToken, playlistId);
      if (fromPlaylist && fromPlaylist.length) {
        artists = fromPlaylist;
        console.log(`[seed] artistPool seeded from playlist ${playlistId}: ${artists.length} artists, room ${roomCode}`);
      } else {
        console.warn(`[seed] playlist ${playlistId} returned no artists, falling back to static pool`);
      }
    } catch (err) {
      console.error('[seed] playlist seeding failed, falling back to static pool:', err.message);
    }
  }
  if (!artists) artists = (await getDynamicPool(playlistName)).artists;
  const r = game.getRoom(roomCode);
  if (r) {
    r.artistPool = artists;
    io.to(roomCode).emit('room:pool_updated', { songPool: [], artistPool: artists });
  }
}

function startSpotifyPolling(roomCode) {
  if (!SPOTIFY_ENABLED) return; // family-only; never poll in public builds
  if (nowPlayingIntervals.has(roomCode)) return;
  const roomCheck = game.getRoom(roomCode);
  if (!roomCheck || roomCheck.musicSource !== 'spotify') return;
  let lastTrackTitle = null;
  const interval = setInterval(async () => {
    const room = game.getRoom(roomCode);
    if (!room || room.phase === 'ended') { stopSpotifyPolling(roomCode); return; }
    if (room.phase !== 'playing') return;
    const tokens = spotifyTokens.get(roomCode);
    if (!tokens) return;
    try {
      // Auto-refresh token if it's close to expiry (tokens last 1 hour)
      if (tokens.expiresAt && Date.now() > tokens.expiresAt - 60000) {
        try {
          const refreshed = await spotify.refreshToken(tokens.refreshToken);
          tokens.accessToken = refreshed.accessToken;
          tokens.expiresAt = Date.now() + refreshed.expiresIn * 1000;
          spotifyTokens.set(roomCode, tokens);
          console.log('Spotify token refreshed for room', roomCode);
        } catch (refreshErr) {
          console.error('Token refresh failed:', refreshErr.message);
        }
      }
      const track = await spotify.getCurrentTrack(tokens.accessToken);
      // Accept track even if isPlaying is false — Spotify sometimes reports
      // false during brief gaps or on mobile. We still want to register the song.
      if (!track) return;
      if (track.isPlaying) {
        io.to(roomCode).emit('spotify:now_playing', { track });
      }
      console.log('Spotify track:', track.title, '|', track.artist, '| last:', lastTrackTitle);
      // Detect track change by ID (most reliable) then fall back to title
      const trackKey = track.id || track.title;
      if (trackKey !== lastTrackTitle) {
        lastTrackTitle = trackKey;
        console.log('New track detected:', track.title, '|', track.artist);
        const result = game.playSong(roomCode, track.title, track.artist, track);
        if (!result.error) logSongCalled(roomCode, result, 'spotify', track.title, track.artist);
        if (!result.error && !result.alreadyPlayed) {
          broadcastSongResult(roomCode, result, track.title);
        }
      }
    } catch (err) {
      console.error('Spotify polling error:', err.message);
    }
  }, 5000);
  nowPlayingIntervals.set(roomCode, interval);
  const startRoom = game.getRoom(roomCode);
  console.log('Spotify polling started for room', roomCode, 'phase:', startRoom ? startRoom.phase : 'NOT FOUND');
}

function stopSpotifyPolling(roomCode) {
  const interval = nowPlayingIntervals.get(roomCode);
  if (interval) {
    clearInterval(interval);
    nowPlayingIntervals.delete(roomCode);
    console.log('Spotify polling stopped for room', roomCode);
  }
}

// ── AudD server-side deduplication ───────────────────────────────────────────
// AudD identification is driven by the host client (mic capture + POST to
// /api/audd/identify), which then emits host:audd_song with the result.
// The server doesn't poll on its own — but we do track the last identified
// title here so the client can send clips freely without us double-counting
// the same song if two clips in a row both resolve to the same track.
const auddLastTrack = new Map(); // roomCode → last identified title

function startAuddPolling(roomCode) {
  // Nothing to set up on the server — detection is client-driven.
  // We just record that this room is in AudD mode so we can clean up on end.
  auddIntervals.set(roomCode, true);
  console.log('AudD mode active for room', roomCode);
}

function stopAuddPolling(roomCode) {
  if (auddIntervals.has(roomCode)) {
    auddIntervals.delete(roomCode);
    auddLastTrack.delete(roomCode);
    console.log('AudD mode cleared for room', roomCode);
  }
}

function scheduleTimer(roomCode) {
  const room = game.getRoom(roomCode);
  if (!room) return;
  const interval = setInterval(() => {
    const r = game.getRoom(roomCode);
    if (!r || r.phase === 'ended') { clearInterval(interval); return; }
    if (!r.endsAt) { clearInterval(interval); return; } // Bingo Night: no time limit
    const now = Date.now();
    if (now >= r.endsAt) {
      clearInterval(interval);
      stopSpotifyPolling(roomCode);
      stopAuddPolling(roomCode);
      const result = game.endGame(roomCode);
      recordLeaderboardResults(result.room);
      logGameEnded(result.room, 'time-up');
      io.to(roomCode).emit('game:over', { room: result.room });
    } else {
      io.to(roomCode).emit('game:tick', { secondsLeft: Math.ceil((r.endsAt - now) / 1000) });
    }
  }, 1000);
}

// Last-resort net: log and keep running instead of dying silently. Individual
// socket handlers are already caught by wrapHandler above; this catches
// anything else (timers, async pool-generation callbacks, etc.) so a crash
// always leaves a trace in Railway's logs.
process.on('uncaughtException', (err) => {
  console.error(`[uncaughtException] ${new Date().toISOString()}`, err);
});
process.on('unhandledRejection', (err) => {
  console.error(`[unhandledRejection] ${new Date().toISOString()}`, err);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Pandora Bingo server running on port ${PORT}`);
  if (isProduction) {
    console.log('Production mode: serving client/dist as static files');
  }
});
