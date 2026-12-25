// ─────────────────────────────────────────────────────────────────────────────
// Christmas event — one-off, song-based bingo for the Smith family.
//
// Deliberately separate from the normal game so nothing there changes:
//   • its own Socket.io namespace (/xmas) and its own events
//   • one fixed event room, so the join link needs no room code
//   • its own state file on the /data volume (xmas-event.json), so a redeploy
//     or restart mid-party doesn't wipe everyone's cards
//
// Flow: lobby → host deals cards → each player has 5 minutes from their deal
// to swap songs → playing (songs get marked by the host's manual taps, the
// host phone's mic via AudD, or the host's Spotify now-playing) → ended.
// Win: any full row, column or diagonal (the turkey center is free). The game
// keeps going after the first BINGO so the host can play for 2nd/3rd place.
// ─────────────────────────────────────────────────────────────────────────────
const fs = require('fs');
const crypto = require('crypto');
const SpotifyWebApi = require('spotify-web-api-node');
const { dataPath } = require('./dataDir');
const { XMAS_SONGS, matchXmasSong } = require('./xmas-songs');

const STATE_FILE = dataPath('xmas-event.json');
const SWAP_MS = 5 * 60 * 1000;
const CENTER = 12;
const MAX_PLAYERS = 40;
const SONG_IDS = new Set(XMAS_SONGS.map(s => s.id));

const LINES = (() => {
  const l = [];
  for (let r = 0; r < 5; r++) l.push([0, 1, 2, 3, 4].map(c => r * 5 + c));
  for (let c = 0; c < 5; c++) l.push([0, 1, 2, 3, 4].map(r => r * 5 + c));
  l.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return l;
})();

function freshEvent(hostToken = null) {
  return {
    phase: 'lobby',          // lobby | swap | playing | ended
    hostToken,               // secret held in the host's browser; never sent to players
    hostId: null,
    dealtAt: null,
    swapEndsAt: null,        // when the shared 5-minute swap window ends
    players: {},             // id → { id, name, card, swapUntil, joinedAt, connected }
    played: [],              // [{ songId, title, artist, at, source }]
    unmatched: [],           // recent detections that aren't on the song list
    winners: [],             // [{ playerId, name, at, line, songId }]
    source: 'manual',        // manual | mic | spotify (what the host is using)
    nowPlaying: null,        // { title, artist, songId|null }
    round: 1,
  };
}

let ev = load();

function load() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const data = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      Object.values(data.players || {}).forEach(p => { p.connected = false; });
      return { ...freshEvent(), ...data };
    }
  } catch (e) {
    console.error('[xmas] could not read state file, starting fresh:', e.message);
  }
  return freshEvent();
}

let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    fs.writeFile(STATE_FILE, JSON.stringify(ev), (err) => {
      if (err) console.error('[xmas] save failed:', err.message);
    });
  }, 500);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function dealCard() {
  const ids = shuffle(XMAS_SONGS.map(s => s.id)).slice(0, 24);
  ids.splice(CENTER, 0, 'TURKEY');
  return ids;
}

function playedSet() { return new Set(ev.played.map(p => p.songId)); }

function completedLine(card, played) {
  if (!card) return null;
  for (const line of LINES) {
    if (line.every(i => i === CENTER || played.has(card[i]))) return line;
  }
  return null;
}

// Add anyone who now has a line to the winners list. Returns the new winners.
function checkWinners(songId) {
  const played = playedSet();
  const fresh = [];
  for (const p of Object.values(ev.players)) {
    if (!p.card || ev.winners.some(w => w.playerId === p.id)) continue;
    const line = completedLine(p.card, played);
    if (line) {
      const w = { playerId: p.id, name: p.name, at: Date.now(), line, songId: songId || null };
      ev.winners.push(w);
      fresh.push(w);
    }
  }
  return fresh;
}

// After an un-mark, drop winners whose line no longer holds.
function revalidateWinners() {
  const played = playedSet();
  ev.winners = ev.winners.filter(w => {
    const p = ev.players[w.playerId];
    return p && p.card && w.line.every(i => i === CENTER || played.has(p.card[i]));
  });
}

function publicState() {
  return {
    phase: ev.phase,
    hostId: ev.hostId,
    dealtAt: ev.dealtAt,
    swapEndsAt: ev.swapEndsAt,
    players: Object.values(ev.players).map(p => ({
      id: p.id, name: p.name, card: p.card, swapUntil: p.swapUntil, connected: p.connected, joinedAt: p.joinedAt,
    })).sort((a, b) => a.joinedAt - b.joinedAt),
    played: ev.played,
    unmatched: ev.unmatched.slice(-8),
    winners: ev.winners,
    source: ev.source,
    nowPlaying: ev.nowPlaying,
    round: ev.round,
    songs: XMAS_SONGS.map(({ id, title, short, artist }) => ({ id, title, short, artist })),
    serverNow: Date.now(),
  };
}

function registerXmas(io) {
  const nsp = io.of('/xmas');
  const broadcast = () => { save(); nsp.emit('xmas:state', publicState()); };

  // ── Marking a song as played (shared by manual / mic / Spotify) ───────────
  function markSong(songId, source, meta = {}) {
    if (!SONG_IDS.has(songId)) return { error: 'Not on the song list' };
    if (ev.phase !== 'playing') return { error: 'The game has not started yet' };
    if (ev.played.some(p => p.songId === songId)) return { already: true };
    const song = XMAS_SONGS.find(s => s.id === songId);
    ev.played.push({ songId, title: song.title, artist: meta.artist || song.artist, at: Date.now(), source });
    const fresh = checkWinners(songId);
    console.log(`[xmas] played ${song.title} via ${source}${fresh.length ? ` — BINGO: ${fresh.map(w => w.name).join(', ')}` : ''}`);
    broadcast();
    nsp.emit('xmas:played', { songId, title: song.title, source });
    if (fresh.length) nsp.emit('xmas:bingo', { winners: fresh, place: ev.winners.length - fresh.length + 1 });
    return { ok: true };
  }

  function handleDetected(title, artist, source) {
    if (!title) return;
    const song = matchXmasSong(title);
    ev.nowPlaying = { title, artist: artist || '', songId: song ? song.id : null };
    if (song) {
      markSong(song.id, source, { artist });
    } else {
      const last = ev.unmatched[ev.unmatched.length - 1];
      if (!last || last.title !== title) ev.unmatched.push({ title, artist: artist || '', at: Date.now(), source });
      ev.unmatched = ev.unmatched.slice(-20);
      console.log(`[xmas] heard "${title}" (${artist}) via ${source} — not on the list`);
      broadcast();
    }
  }

  // ── Swap window → playing ─────────────────────────────────────────────────
  setInterval(() => {
    if (ev.phase === 'swap' && ev.swapEndsAt && Date.now() >= ev.swapEndsAt) {
      ev.phase = 'playing';
      console.log('[xmas] swap window over — playing');
      broadcast();
    }
  }, 1000);

  // ── Spotify now-playing (host's own account) ──────────────────────────────
  // Uses its own API client so it never clobbers the normal game's token.
  const sp = new SpotifyWebApi({
    clientId: process.env.SPOTIFY_CLIENT_ID,
    clientSecret: process.env.SPOTIFY_CLIENT_SECRET,
    redirectUri: process.env.SPOTIFY_REDIRECT_URI,
  });
  let spTokens = null;
  let spTimer = null;
  let spLastId = null;
  function stopSpotify() {
    if (spTimer) clearInterval(spTimer);
    spTimer = null; spTokens = null; spLastId = null;
  }
  function startSpotify(tokens) {
    stopSpotify();
    spTokens = { ...tokens, expiresAt: Date.now() + (Number(tokens.expiresIn) || 3600) * 1000 };
    spTimer = setInterval(async () => {
      if (!spTokens || ev.phase !== 'playing') return;
      try {
        if (Date.now() > spTokens.expiresAt - 60000 && spTokens.refreshToken) {
          sp.setRefreshToken(spTokens.refreshToken);
          const r = await sp.refreshAccessToken();
          spTokens.accessToken = r.body.access_token;
          spTokens.expiresAt = Date.now() + r.body.expires_in * 1000;
        }
        sp.setAccessToken(spTokens.accessToken);
        const data = await sp.getMyCurrentPlayingTrack();
        const item = data.body && data.body.item;
        if (!item || item.id === spLastId) return;
        spLastId = item.id;
        handleDetected(item.name, (item.artists || []).map(a => a.name).join(', '), 'spotify');
      } catch (err) {
        console.error('[xmas] Spotify poll error:', err.message);
      }
    }, 5000);
  }

  nsp.on('connection', (socket) => {
    const isHost = () => socket.data.isHost === true;
    const me = () => ev.players[socket.data.playerId];
    const ack = (cb, payload) => { if (typeof cb === 'function') cb(payload); };
    const safe = (name, fn) => socket.on(name, (...args) => {
      try { fn(...args); } catch (err) {
        console.error(`[xmas:${name}]`, err);
        const cb = args[args.length - 1];
        ack(cb, { error: 'Something went wrong. Try again.' });
      }
    });

    socket.emit('xmas:state', publicState());

    // Join or rejoin. playerId is made in the browser and kept in localStorage.
    safe('xmas:join', ({ playerId, name, hostToken } = {}, cb) => {
      const id = String(playerId || '').slice(0, 64);
      const cleanName = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 24);
      if (!id) return ack(cb, { error: 'Missing player id' });

      let host = false;
      if (hostToken) {
        const key = process.env.XMAS_HOST_KEY;
        if (!ev.hostToken || ev.hostToken === hostToken || (key && hostToken === key)) {
          if (!ev.hostToken || (key && hostToken === key)) ev.hostToken = hostToken;
          host = true;
        } else {
          return ack(cb, { error: 'Someone else is already hosting this game.' });
        }
      }

      let p = ev.players[id];
      if (!p) {
        if (!cleanName) return ack(cb, { error: 'Type your name first' });
        const taken = Object.values(ev.players).some(o => o.name.toLowerCase() === cleanName.toLowerCase());
        if (taken) return ack(cb, { error: `"${cleanName}" is already playing. Add an initial or a nickname.` });
        if (Object.keys(ev.players).length >= MAX_PLAYERS) return ack(cb, { error: 'The game is full.' });
        p = { id, name: cleanName, card: null, swapUntil: null, joinedAt: Date.now(), connected: true };
        ev.players[id] = p;
        // Joined after the cards were dealt: deal now, with their own 5 minutes.
        if (ev.phase === 'swap' || ev.phase === 'playing') {
          p.card = dealCard();
          p.swapUntil = Date.now() + SWAP_MS;
        }
        console.log(`[xmas] ${cleanName} joined${host ? ' (host)' : ''}`);
      }
      p.connected = true;
      socket.data.playerId = id;
      socket.data.isHost = host;
      if (host) ev.hostId = id;
      ack(cb, { ok: true, isHost: host });
      broadcast();
    });

    // Swap one square for a song that isn't on the card and hasn't played.
    safe('xmas:swap', ({ index, songId } = {}, cb) => {
      const p = me();
      if (!p || !p.card) return ack(cb, { error: 'No card yet' });
      if (!p.swapUntil || Date.now() > p.swapUntil) return ack(cb, { error: 'Your swap time is over' });
      const i = Number(index);
      if (!Number.isInteger(i) || i < 0 || i > 24 || i === CENTER) return ack(cb, { error: "That square can't be swapped" });
      if (!SONG_IDS.has(songId)) return ack(cb, { error: 'Unknown song' });
      if (p.card.includes(songId)) return ack(cb, { error: 'That song is already on your card' });
      if (playedSet().has(songId)) return ack(cb, { error: 'That song already played' });
      p.card[i] = songId;
      ack(cb, { ok: true });
      broadcast();
    });

    // Done swapping early (just closes your own window).
    safe('xmas:done_swapping', (_ = {}, cb) => {
      const p = me();
      if (p && p.swapUntil && p.swapUntil > Date.now()) p.swapUntil = Date.now();
      ack(cb, { ok: true });
      broadcast();
    });

    // ── Host controls ───────────────────────────────────────────────────────
    const hostOnly = (name, fn) => safe(name, (data = {}, cb) => {
      if (!isHost()) return ack(cb, { error: 'Only the host can do that' });
      fn(data, cb);
    });

    hostOnly('xmas:host:deal', (_, cb) => {
      if (ev.phase !== 'lobby') return ack(cb, { error: 'Cards are already dealt' });
      const now = Date.now();
      ev.dealtAt = now;
      ev.swapEndsAt = now + SWAP_MS;
      Object.values(ev.players).forEach(p => { p.card = dealCard(); p.swapUntil = ev.swapEndsAt; });
      ev.phase = 'swap';
      console.log(`[xmas] dealt ${Object.keys(ev.players).length} cards`);
      ack(cb, { ok: true });
      broadcast();
    });

    hostOnly('xmas:host:start', (_, cb) => {
      if (ev.phase !== 'swap') return ack(cb, { error: 'Deal the cards first' });
      // Host chose to start early: close everyone's swap time now.
      const now = Date.now();
      Object.values(ev.players).forEach(p => { if (p.swapUntil && p.swapUntil > now) p.swapUntil = now; });
      ev.swapEndsAt = now;
      ev.phase = 'playing';
      ack(cb, { ok: true });
      broadcast();
    });

    hostOnly('xmas:host:mark', ({ songId }, cb) => ack(cb, markSong(songId, 'manual')));

    hostOnly('xmas:host:unmark', ({ songId }, cb) => {
      ev.played = ev.played.filter(p => p.songId !== songId);
      revalidateWinners();
      ack(cb, { ok: true });
      broadcast();
    });

    hostOnly('xmas:host:detected', ({ title, artist }, cb) => {
      handleDetected(String(title || '').slice(0, 200), String(artist || '').slice(0, 200), 'mic');
      ack(cb, { ok: true });
    });

    hostOnly('xmas:host:source', ({ source }, cb) => {
      if (!['manual', 'mic', 'spotify'].includes(source)) return ack(cb, { error: 'Unknown source' });
      ev.source = source;
      if (source !== 'spotify') stopSpotify();
      ack(cb, { ok: true });
      broadcast();
    });

    hostOnly('xmas:host:spotify', ({ accessToken, refreshToken, expiresIn }, cb) => {
      if (process.env.SPOTIFY_ENABLED === 'false') return ack(cb, { error: 'Spotify is turned off on this server' });
      if (!accessToken) return ack(cb, { error: 'Missing Spotify token' });
      startSpotify({ accessToken, refreshToken, expiresIn });
      ev.source = 'spotify';
      ack(cb, { ok: true });
      broadcast();
    });

    hostOnly('xmas:host:kick', ({ playerId }, cb) => {
      if (playerId === ev.hostId) return ack(cb, { error: "You can't remove yourself" });
      delete ev.players[playerId];
      ev.winners = ev.winners.filter(w => w.playerId !== playerId);
      ack(cb, { ok: true });
      broadcast();
    });

    hostOnly('xmas:host:end', (_, cb) => {
      ev.phase = 'ended';
      stopSpotify();
      ack(cb, { ok: true });
      broadcast();
    });

    // New round: same players, fresh cards on the next deal.
    hostOnly('xmas:host:new_round', (_, cb) => {
      const keep = ev.players;
      const { hostToken, hostId, source, round } = ev;
      ev = freshEvent(hostToken);
      ev.hostId = hostId;
      ev.source = source;
      ev.round = round + 1;
      Object.values(keep).forEach(p => { ev.players[p.id] = { ...p, card: null, swapUntil: null }; });
      ack(cb, { ok: true });
      broadcast();
    });

    safe('disconnect', () => {
      const p = me();
      if (p) {
        // Only mark offline if no other socket is still holding this player.
        const stillHere = [...nsp.sockets.values()].some(s => s.id !== socket.id && s.data.playerId === p.id);
        if (!stillHere) { p.connected = false; nsp.emit('xmas:state', publicState()); }
      }
    });
  });

  console.log(`[xmas] Christmas event ready at /xmas (phase ${ev.phase}, ${Object.keys(ev.players).length} players)`);
}

module.exports = { registerXmas, _test: { dealCard, completedLine, LINES } };
