const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { ARTIST_ALIASES } = require('./dynamic-songs');
const bingoPools = require('./bingo-pools');
// getSongPool / getArtistPool retained for reference but no longer used at room creation.
// Pool is now generated from playlist name via dynamic-songs.js (artist-only).
// const { getSongPool, getArtistPool } = require('./songs');

const rooms = new Map();

function makePlayer(id, name) {
  return {
    id, name,
    picks: [], confirmed: false, score: 0,
    connected: true, lateJoin: false,
    // Newlywed
    backups: [], guesses: [], backupDebt: 0, guessHits: 0, wildcards: [],
    // Gong Show
    gongs: [], revealedPicks: [], revealedGongs: [],
    // DJ Battle (host only uses hostScore; players use score)
    // Bingo Night: 25 song ids (center = FREE) + this player's swap deadline
    card: null, swapUntil: null,
  };
}

function createRoom({ hostId, hostName, matchTarget, timeLimit, musicSource, gameMode, blindMode, djPickCount, playlistName, playlistId, playlistHint, djHostTarget, djPenaltyEnabled, djPenaltyAmount, bingoTheme, bingoCustom }) {
  const code = Math.random().toString(36).slice(2, 8).toUpperCase();
  const room = {
    code, hostId, matchTarget, timeLimit,
    pickMode: 'artists', // Song mode retired — artist-only across all game modes
    musicSource: musicSource || 'manual',
    gameMode: gameMode || 'standard',
    blindMode: blindMode || false,
    // Playlist name used by all modes (replaces genre for pool generation)
    playlistName: playlistName || '',
    // Spotify playlist id (when the host picked a real playlist) — used to seed
    // the artist pool from the playlist's actual tracks so picks reliably hit.
    playlistId: playlistId || null,
    // DJ Battle fields
    djPickCount: djPickCount || 5,
    playlistHint: playlistHint || '',
    djHostTarget: djHostTarget || 10,       // DJ's separate score target
    djPenaltyEnabled: djPenaltyEnabled || false, // penalise DJ when a song is matched
    djPenaltyAmount: djPenaltyAmount != null ? djPenaltyAmount : 1.0, // points deducted per matched song
    hostScore: 0, // DJ Battle: host points (songs nobody guessed)
    spotifyJamLink: null, // Spotify Group Session (Jam) link shared by host
    phase: 'lobby',
    players: [makePlayer(hostId, hostName)],
    songPool: [],   // Retained for compatibility; not populated at creation
    artistPool: [], // Populated async by index.js after room creation
    playedSongs: [],
    startedAt: null, endsAt: null, winner: null,
    coinFlip: false, tiedPlayers: null,
    bingoCustom: !!bingoCustom, // Bingo Night advanced setup (custom songs + playlist step)
  };
  setBingoTheme(room, bingoTheme);
  rooms.set(code, room);
  return room;
}

function getRoom(code) { return rooms.get(code) || null; }

function joinRoom(code, { playerId, playerName }) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  const maxPlayers = room.gameMode === 'bingo' ? BINGO_MAX_PLAYERS : 10;
  if (room.players.length >= maxPlayers) return { error: 'Room is full' };

  const existing = room.players.find(p => p.id === playerId);
  if (existing) {
    existing.connected = true;
    return { room, rejoined: true };
  }

  const player = makePlayer(playerId, playerName);
  if (room.gameMode === 'bingo') {
    // Joined after cards were dealt: deal one now, with their own swap time.
    // Mid-game joiners go straight to their card (no pick screen).
    if (room.phase === 'picking' || room.phase === 'playing') dealBingoCard(room, player);
    if (room.phase === 'playing') player.confirmed = true;
  } else if (room.phase === 'playing') player.lateJoin = true;
  room.players.push(player);
  return { room, rejoined: false };
}

function rejoinRoom(code, playerId) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  const player = room.players.find(p => p.id === playerId);
  if (!player) return { error: 'Player not found in room' };
  player.connected = true;
  return { room };
}

function playerDisconnect(code, playerId) {
  const room = getRoom(code);
  if (!room) return;
  const player = room.players.find(p => p.id === playerId);
  if (player) player.connected = false;
}

// Explicit leave (as opposed to a dropped connection): actually removes the
// player from the room so they stop blocking pick-phase completion and don't
// linger in the player list forever.
function removePlayer(code, playerId) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  room.players = room.players.filter(p => p.id !== playerId);
  if (room.players.length === 0) {
    deleteRoom(code);
    return { room: null, roomDeleted: true };
  }
  return { room };
}

function resetRoom(code, { matchTarget, timeLimit, musicSource, gameMode, blindMode, djPickCount, playlistName, playlistId, playlistHint, djHostTarget, djPenaltyEnabled, djPenaltyAmount, bingoTheme, bingoCustom }) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  if (bingoCustom !== undefined) room.bingoCustom = !!bingoCustom;
  room.matchTarget = matchTarget;
  room.timeLimit = timeLimit;
  room.pickMode = 'artists'; // Song mode retired
  room.musicSource = musicSource || 'manual';
  room.gameMode = gameMode || 'standard';
  room.blindMode = blindMode || false;
  room.djPickCount = djPickCount || 5;
  room.playlistName = playlistName || '';
  // Preserve the existing playlist on replay if the reset didn't supply one.
  room.playlistId = (playlistId !== undefined) ? (playlistId || null) : room.playlistId;
  room.playlistHint = playlistHint || '';
  room.djHostTarget = djHostTarget || 10;
  room.djPenaltyEnabled = djPenaltyEnabled || false;
  room.djPenaltyAmount = djPenaltyAmount != null ? djPenaltyAmount : 1.0;
  room.hostScore = 0;
  room.spotifyJamLink = null;
  room.phase = 'lobby';
  room.songPool = [];
  room.artistPool = []; // Repopulated async by index.js after reset
  room.playedSongs = [];
  room.startedAt = null;
  room.endsAt = null;
  room.winner = null;
  room.coinFlip = false;
  room.tiedPlayers = null;
  // Keep the same theme night on replay unless the reset picked a new one.
  setBingoTheme(room, bingoTheme !== undefined ? bingoTheme : room.bingoTheme);
  room.players.forEach(p => {
    p.picks = []; p.confirmed = false; p.score = 0;
    p.backups = []; p.guesses = []; p.backupDebt = 0; p.guessHits = 0; p.wildcards = [];
    p.gongs = []; p.revealedPicks = []; p.revealedGongs = []; p.lateJoin = false;
    p.card = null; p.swapUntil = null;
  });
  return { room };
}

function submitPicks(code, playerId, picks) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  const player = room.players.find(p => p.id === playerId);
  if (!player) return { error: 'Player not found' };
  player.picks = picks;
  player.confirmed = true;
  player.lateJoin = false;
  return { room };
}

function submitNewlywedPicks(code, playerId, { mains, backups, guesses }) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  const player = room.players.find(p => p.id === playerId);
  if (!player) return { error: 'Player not found' };
  player.picks = mains;
  player.backups = backups;
  player.guesses = guesses;
  player.confirmed = true;
  player.lateJoin = false;
  return { room };
}

function submitGongShowPicks(code, playerId, { mains, gongs }) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  const player = room.players.find(p => p.id === playerId);
  if (!player) return { error: 'Player not found' };
  player.picks = mains;
  player.gongs = gongs;
  player.confirmed = true;
  player.lateJoin = false;
  return { room };
}

function toggleBlindMode(code) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  room.blindMode = !room.blindMode;
  return { room };
}

function startGame(code) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  room.phase = 'picking';
  if (room.gameMode === 'bingo') {
    // Bingo Night's "picking" phase is the swap window: deal every card now.
    const swapUntil = Date.now() + BINGO_SWAP_MS;
    room.bingoSwapEndsAt = swapUntil;
    room.bingoCurating = false;
    room.players.forEach(p => dealBingoCard(room, p, swapUntil));
  }
  return { room };
}

function startCountdown(code) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  room.phase = 'playing';
  room.startedAt = Date.now();
  if (room.gameMode === 'bingo') {
    // No clock: the host calls songs until they end the game. Starting the
    // music closes everyone's swap time (late joiners still get their own).
    const now = Date.now();
    room.endsAt = null;
    room.bingoSwapEndsAt = now;
    room.bingoCurating = false;
    room.players.forEach(p => {
      if (!p.card) dealBingoCard(room, p, now);
      if (p.swapUntil && p.swapUntil > now) p.swapUntil = now;
      p.confirmed = true;
    });
  } else {
    room.endsAt = Date.now() + room.timeLimit * 60 * 1000;
  }
  return { room };
}

// Collaborator separators: comma / ampersand / "ft" / "feat". Used to split a
// detected artist string like "Drake & Future" into individual artists so a pick
// of either one matches. Deliberately does NOT include "x"/"with"/"vs"/"and"
// (false-positive risk, and bands legitimately contain "and").
const COLLAB_SPLIT = /\s*[,&]\s*|\s+ft\.?\s+|\s+feat\.?\s+/;

// Normalize an artist name for string comparison: NFKD-decompose, strip combining
// diacritics (Beyoncé → beyonce), drop apostrophes (Guns N' Roses → guns n roses),
// turn any other punctuation into spaces (P!nk → p nk → collapsed), collapse
// whitespace, drop a leading "the" (The Weeknd → weeknd), then apply the alias map.
function normalizeArtist(str) {
  let s = (str || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')   // strip combining diacritical marks
    .toLowerCase()
    .replace(/[’'`]/g, '')         // apostrophes (straight + curly) vanish, not become spaces
    .replace(/[^a-z0-9]+/g, ' ')        // all other punctuation → space
    .replace(/\s+/g, ' ')
    .trim();
  if (s.startsWith('the ')) s = s.slice(4);
  return ARTIST_ALIASES[s] || s;
}

// Does a detected song's artist match a pick's artist name?
// Matches the whole normalized string (so band names containing "&"/"+"/"and"
// like "Mumford & Sons" match) AND each collaborator token (so "Drake & Future"
// matches a pick of either). Normalization is applied symmetrically to both sides.
function artistMatches(songArtist, pickName) {
  const pickNorm = normalizeArtist(pickName);
  if (!pickNorm) return false;
  if (normalizeArtist(songArtist) === pickNorm) return true;
  return (songArtist || '').split(COLLAB_SPLIT).some(t => normalizeArtist(t) === pickNorm);
}

// Match a played song against a pick.
// All rooms now use artist mode — song mode is retained in comments for future re-enablement.
// ID-based matching is preferred (Spotify IDs are exact and unambiguous).
// Falls back to normalized artist string matching (see artistMatches).
function songMatchesPick(song, pick, pickMode) {
  // pickMode is always 'artists' — song mode retired
  // if (pickMode === 'songs') {
  //   if (pick.id && song.id) return pick.id === song.id;
  //   return song.title === pick.title;
  // }

  // Artist mode: ID match first (Spotify), then normalized string fallback (AudD/manual)
  if (pick.id && song.artistIds && song.artistIds.length) {
    return song.artistIds.includes(pick.id);
  }
  return artistMatches(song.artist, pick.name);
}

function recalcScores(room) {
  room.players.forEach(p => {
    if (!p.confirmed) return;
    p.score = p.picks.filter(pick =>
      room.playedSongs.some(played => songMatchesPick(played, pick, room.pickMode))
    ).length;
  });
}

function songInPlayerEight(song, player, pickMode) {
  return [...(player.picks || []), ...(player.backups || [])].some(pick => songMatchesPick(song, pick, pickMode));
}

function assignWildcard(room, player) {
  const pool = room.pickMode === 'artists' ? room.artistPool : room.songPool;
  const playedTitles = new Set(room.playedSongs.map(s => s.title));
  const allPicked = new Set([
    ...player.picks.map(p => room.pickMode === 'artists' ? p.name : p.title),
    ...player.backups.map(p => room.pickMode === 'artists' ? p.name : p.title),
    ...player.wildcards.map(p => room.pickMode === 'artists' ? p.name : p.title),
  ]);
  const eligible = pool.filter(item => {
    const key = room.pickMode === 'artists' ? item.name : item.title;
    return !playedTitles.has(item.title) && !allPicked.has(key);
  });
  if (!eligible.length) return null;
  const wildcard = eligible[Math.floor(Math.random() * eligible.length)];
  player.wildcards.push(wildcard);
  return wildcard;
}

function calcNewlywedBackupDebtCleared(player, room) {
  const allInsurance = [...(player.backups || []), ...(player.wildcards || [])];
  return allInsurance.filter(pick =>
    room.playedSongs.some(p => songMatchesPick(p, pick, room.pickMode))
  ).length >= player.backupDebt;
}

// songData can be a full track object { id, title, artist, artistIds } from Spotify,
// or just { title, artist } for manual mode / static pool fallback.
function playSong(code, songTitle, songArtist, songData) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  if (room.gameMode === 'bingo' && room.phase !== 'playing') return { error: 'The music hasn’t started yet' };

  // Deduplicate: if we have an ID, check by ID; otherwise by title
  const trackId = songData && songData.id;
  if (trackId && room.playedSongs.find(s => s.id === trackId)) return { room, alreadyPlayed: true };
  if (!trackId && room.playedSongs.find(s => s.title === songTitle)) return { room, alreadyPlayed: true };

  let song;
  if (songData && songData.id) {
    // Full Spotify track object — use directly
    song = songData;
  } else {
    // Try static pool first, then construct from args
    song = room.songPool.find(s => s.title === songTitle);
    if (!song) {
      if (songArtist) song = { title: songTitle, artist: songArtist };
      else return { error: 'Song not found' };
    }
  }
  room.playedSongs.push(song);

  if (room.gameMode === 'newlywed') return playSongNewlywed(room, song);
  if (room.gameMode === 'gongshow') return playSongGongShow(room, song);
  if (room.gameMode === 'djbattle') return playSongDJBattle(room, song);
  if (room.gameMode === 'party') return playSongParty(room, song);
  if (room.gameMode === 'bingo') return playSongBingo(room, song);

  recalcScores(room);
  const winner = room.players.find(p => p.confirmed && p.score >= room.matchTarget);
  if (winner) { room.winner = winner; room.phase = 'ended'; }
  return { room, winner: winner || null };
}

// Party mode: casual, high-engagement. Picks are seeded from the real playlist
// so matches happen often. Every player who picked the played artist scores +1
// (pick-based, same as standard) and that pick is REVEALED — party mode hides
// who picked each artist until it plays, so each play is a little reveal moment.
// Deliberately does NOT end on reaching matchTarget: the party keeps going until
// the host wraps it up, so the music/vibe is never cut off mid-song. endGame()
// then picks the winner by top score.
function playSongParty(room, song) {
  recalcScores(room);
  const scorers = [];
  room.players.forEach(p => {
    if (!p.confirmed) return;
    const pick = (p.picks || []).find(pk => songMatchesPick(song, pk, room.pickMode));
    if (!pick) return;
    const key = pick.id || pick.name;
    const already = (p.revealedPicks || []).some(r => (r.id || r.name) === key);
    if (!already) {
      p.revealedPicks = [...(p.revealedPicks || []), pick];
      scorers.push({ playerId: p.id, playerName: p.name });
    }
  });
  return { room, winner: null, partyEvents: { artist: song.artist, title: song.title, scorers } };
}

function playSongNewlywed(room, song) {
  recalcScores(room);
  const newWildcards = [];

  room.players.forEach(guesser => {
    if (!guesser.confirmed) return;
    if (!(guesser.guesses || []).some(g => songMatchesPick(song, g, room.pickMode))) return;
    let anyHit = false;
    room.players.forEach(target => {
      if (target.id === guesser.id || !target.confirmed) return;
      if (songInPlayerEight(song, target, room.pickMode)) {
        const total = (target.backups || []).length + (target.wildcards || []).length;
        if (target.backupDebt < total) target.backupDebt += 1;
        anyHit = true;
      }
    });
    if (anyHit) {
      guesser.guessHits = (guesser.guessHits || 0) + 1;
      if (guesser.guessHits === 2) {
        const wc = assignWildcard(room, guesser);
        if (wc) newWildcards.push({ playerId: guesser.id, playerName: guesser.name, wildcard: wc });
      }
    }
  });

  const winner = room.players.find(p =>
    p.confirmed && p.score >= room.matchTarget && calcNewlywedBackupDebtCleared(p, room)
  );
  if (winner) { room.winner = winner; room.phase = 'ended'; }
  return { room, winner: winner || null, newWildcards };
}

function playSongGongShow(room, song) {
  const mainPickers = room.players.filter(p =>
    p.confirmed && (p.picks || []).some(pick => songMatchesPick(song, pick, room.pickMode))
  );
  const gongers = room.players.filter(p =>
    p.confirmed && (p.gongs || []).some(g => songMatchesPick(song, g, room.pickMode))
  );

  // Reveal picks/gongs for blind mode
  mainPickers.forEach(p => {
    const pick = p.picks.find(pk => songMatchesPick(song, pk, room.pickMode));
    if (pick) p.revealedPicks = [...(p.revealedPicks || []), pick];
  });
  gongers.forEach(p => {
    const g = p.gongs.find(gk => songMatchesPick(song, gk, room.pickMode));
    if (g) p.revealedGongs = [...(p.revealedGongs || []), g];
  });

  const events = [];

  if (gongers.length === 0) {
    mainPickers.forEach(p => {
      p.score += 1;
      events.push({ type: 'point', playerId: p.id, playerName: p.name });
    });
  } else if (gongers.length === 1) {
    mainPickers.forEach(p =>
      events.push({ type: 'gong', playerId: p.id, playerName: p.name, gongerName: gongers[0].name })
    );
    events.push({ type: 'gong_fired', playerId: gongers[0].id, playerName: gongers[0].name });
  } else {
    mainPickers.forEach(p => {
      p.score += 1;
      events.push({ type: 'point', playerId: p.id, playerName: p.name });
    });
    gongers.forEach(p => {
      p.score -= 1;
      events.push({ type: 'backfire', playerId: p.id, playerName: p.name });
    });
    events.push({ type: 'gong_cancelled', gongerNames: gongers.map(p => p.name) });
  }

  const winner = room.players.find(p => p.confirmed && p.score >= room.matchTarget);
  if (winner) { room.winner = winner; room.phase = 'ended'; }
  return { room, winner: winner || null, gongEvents: events };
}

// ─── DJ Battle scoring ────────────────────────────────────────────────────────
// Players are all non-host confirmed players.
// When a song plays:
//   - Any player who picked that artist scores +1 (independently; duplicates both score)
//   - If NO player picked that artist, the host scores +1
//   - If djPenaltyEnabled and at least one player scored, host loses djPenaltyAmount
// Host wins by reaching djHostTarget; players win by reaching matchTarget.
// Both race their own independent thresholds — first to their own target wins.
function playSongDJBattle(room, song) {
  const scoringPlayers = room.players.filter(p =>
    p.confirmed &&
    p.id !== room.hostId &&
    (p.picks || []).some(pick => songMatchesPick(song, pick, room.pickMode))
  );

  const djEvents = [];
  const hostTarget = room.djHostTarget || 10;
  const penaltyEnabled = room.djPenaltyEnabled || false;
  const penaltyAmount = room.djPenaltyAmount != null ? room.djPenaltyAmount : 1.0;

  if (scoringPlayers.length > 0) {
    // Players scored — each gets +1 independently
    scoringPlayers.forEach(p => {
      p.score += 1;
      djEvents.push({ type: 'player_point', playerId: p.id, playerName: p.name });
    });
    // Penalty: DJ loses points when any player scores
    if (penaltyEnabled) {
      room.hostScore = Math.round(((room.hostScore || 0) - penaltyAmount) * 10) / 10;
      djEvents.push({ type: 'host_penalty', amount: penaltyAmount });
    }
  } else {
    // Nobody guessed it — host scores +1
    room.hostScore = Math.round(((room.hostScore || 0) + 1) * 10) / 10;
    djEvents.push({ type: 'host_point' });
  }

  // Check for winner: each side races their own independent target
  const playerWinner = room.players.find(p =>
    p.confirmed && p.id !== room.hostId && p.score >= room.matchTarget
  );
  const hostWon = room.hostScore >= hostTarget;

  if (playerWinner) {
    room.winner = playerWinner;
    room.phase = 'ended';
  } else if (hostWon) {
    const host = room.players.find(p => p.id === room.hostId);
    room.winner = { ...host, isHostWin: true };
    room.phase = 'ended';
  }

  return { room, winner: room.winner || null, djEvents };
}

function addTime(code, minutes) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  if (!room.endsAt) return { room }; // Bingo Night has no clock
  room.endsAt += minutes * 60 * 1000;
  return { room };
}

function endGame(code) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found' };
  room.phase = 'ended';
  if (!room.winner && room.gameMode === 'bingo' && room.bingoWinners.length) {
    room.winner = room.players.find(p => p.id === room.bingoWinners[0].playerId) || null;
  }
  if (!room.winner) {
    if (room.gameMode === 'djbattle') {
      return endGameDJBattle(room);
    }
    const eff = p => {
      if (!p.confirmed) return -Infinity;
      if (room.gameMode !== 'newlywed') return p.score;
      return calcNewlywedBackupDebtCleared(p, room) ? p.score : p.score - 0.5;
    };
    const scores = room.players.map(eff).filter(s => s > -Infinity);
    if (!scores.length) return { room };
    const top = Math.max(...scores);
    const tied = room.players.filter(p => eff(p) === top);
    if (tied.length === 1) {
      room.winner = tied[0];
    } else {
      room.winner = tied[Math.floor(Math.random() * tied.length)];
      room.coinFlip = true;
      room.tiedPlayers = tied.map(p => p.name);
    }
  }
  return { room };
}

function endGameDJBattle(room) {
  const nonHostPlayers = room.players.filter(p => p.confirmed && p.id !== room.hostId);
  const hostScore = room.hostScore || 0;
  const hostTarget = room.djHostTarget || 10;

  // Normalise scores to their respective targets for fair comparison
  // (host racing to djHostTarget, players racing to matchTarget)
  const hostProgress = hostScore / hostTarget;
  const playerTopScore = nonHostPlayers.length ? Math.max(...nonHostPlayers.map(p => p.score)) : -Infinity;
  const playerTopProgress = playerTopScore / (room.matchTarget || 1);

  if (hostProgress > playerTopProgress) {
    const host = room.players.find(p => p.id === room.hostId);
    room.winner = { ...host, isHostWin: true };
  } else if (playerTopProgress > hostProgress) {
    const topPlayers = nonHostPlayers.filter(p => p.score === playerTopScore);
    if (topPlayers.length === 1) {
      room.winner = topPlayers[0];
    } else {
      room.winner = topPlayers[Math.floor(Math.random() * topPlayers.length)];
      room.coinFlip = true;
      room.tiedPlayers = topPlayers.map(p => p.name);
    }
  } else {
    // Tied on progress — coin flip among all tied
    const tied = nonHostPlayers.filter(p => p.score === playerTopScore);
    const host = room.players.find(p => p.id === room.hostId);
    const allTied = [{ ...host, isHostWin: true }, ...tied];
    room.winner = allTied[Math.floor(Math.random() * allTied.length)];
    room.coinFlip = true;
    room.tiedPlayers = [host.name + ' (DJ)', ...tied.map(p => p.name)];
  }

  return { room };
}

// ─── Bingo Night ──────────────────────────────────────────────────────────────
// A classic 5x5 card of song titles (center = FREE). Cards are dealt when the
// host starts; the "picking" phase is a swap window (trade songs you don't
// like). Squares daub themselves when a song is detected or marked: a played
// song's TITLE is matched against the room's theme pool, so any artist's
// version counts. Any full row/column/diagonal is BINGO; the game keeps going
// for 2nd/3rd place until the host ends it.
const BINGO_SWAP_MS = 5 * 60 * 1000;
const BINGO_MAX_PLAYERS = 30;
const BINGO_CENTER = 12;
const BINGO_LINES = (() => {
  const l = [];
  for (let r = 0; r < 5; r++) l.push([0, 1, 2, 3, 4].map(c => r * 5 + c));
  for (let c = 0; c < 5; c++) l.push([0, 1, 2, 3, 4].map(r => r * 5 + c));
  l.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return l;
})();

function setBingoTheme(room, themeId) {
  room.bingoTheme = bingoPools.resolveTheme(themeId);
  room.bingoSongs = room.gameMode === 'bingo' ? bingoPools.getSongs(room.bingoTheme) : [];
  room.bingoMatchBy = bingoPools.matchBy(room.bingoTheme); // 'title' or 'artist'
  room.bingoWinners = [];   // [{ playerId, name, line, place, at }]
  room.bingoSwapEndsAt = null;
  room.bingoCurating = false; // advanced setup: cards locked, host preparing the playlist
  room.bingoCustomSeq = 0;
}

function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Deal a fresh card from the room's theme pool, with a swap deadline.
function dealBingoCard(room, player, swapUntil) {
  const ids = shuffled(room.bingoSongs.map(s => s.id)).slice(0, 24);
  ids.splice(BINGO_CENTER, 0, bingoPools.FREE);
  player.card = ids;
  player.swapUntil = swapUntil || (Date.now() + BINGO_SWAP_MS);
}

// A played song can daub several squares in an artist theme (featured artists).
function playedIds(s) {
  return s.bingoIds || (s.bingoId ? [s.bingoId] : []);
}

function bingoCalledIds(room) {
  return new Set(room.playedSongs.flatMap(playedIds));
}

function bingoLine(card, called) {
  if (!card) return null;
  return BINGO_LINES.find(line => line.every(i => i === BINGO_CENTER || called.has(card[i]))) || null;
}

// Re-score every card (score = daubed squares, excluding FREE) and add anyone
// who now has a line to the winners. Returns the newly added winners.
function recalcBingo(room) {
  const called = bingoCalledIds(room);
  const fresh = [];
  room.players.forEach(p => {
    if (!p.card) { p.score = 0; return; }
    p.score = p.card.filter((id, i) => i !== BINGO_CENTER && called.has(id)).length;
    if (room.bingoWinners.some(w => w.playerId === p.id)) return;
    const line = bingoLine(p.card, called);
    if (line) {
      const w = { playerId: p.id, name: p.name, line, place: room.bingoWinners.length + 1, at: Date.now() };
      room.bingoWinners.push(w);
      fresh.push(w);
    }
  });
  // Same-song winners share a place (a tie).
  if (fresh.length > 1) fresh.forEach(w => { w.place = fresh[0].place; });
  return fresh;
}

function playSongBingo(room, song) {
  // playSong already pushed `song`; work out what was called before it.
  const before = new Set(room.playedSongs.filter(s => s !== song).flatMap(playedIds));
  const matches = matchBingoSongs(room, song.title, song.artist);
  song.bingoIds = matches.map(m => m.id);
  song.bingoId = song.bingoIds[0] || null;
  const fresh = song.bingoIds.filter(id => !before.has(id));
  const winners = fresh.length ? recalcBingo(room) : [];
  const byArtist = room.bingoMatchBy === 'artist';
  const label = !matches.length ? song.title
    : byArtist ? `${matches.map(m => m.title).join(' + ')} (${song.title})` : matches[0].title;
  return {
    room, winner: null,
    bingoEvents: { matched: matches.length > 0, songId: song.bingoId, songIds: song.bingoIds, title: label, winners },
  };
}

function swapBingoSquare(code, playerId, index, songId) {
  const room = getRoom(code);
  if (!room || room.gameMode !== 'bingo') return { error: 'Room not found' };
  const p = room.players.find(pl => pl.id === playerId);
  if (!p || !p.card) return { error: 'No card yet' };
  if (!p.swapUntil || Date.now() > p.swapUntil) return { error: 'Your swap time is over' };
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i > 24 || i === BINGO_CENTER) return { error: "That square can't be swapped" };
  if (!room.bingoSongs.some(s => s.id === songId)) return { error: 'Unknown song' };
  if (p.card.includes(songId)) return { error: 'That song is already on your card' };
  if (bingoCalledIds(room).has(songId)) return { error: 'That song already played' };
  const removed = p.card[i];
  p.card[i] = songId;
  if (room.phase === 'playing') recalcBingo(room);
  return { room, removed };
}

// "I'm happy with my card": closes this player's swap time and, during the
// swap window, counts as ready (the game starts when everyone is).
function bingoReady(code, playerId) {
  const room = getRoom(code);
  if (!room || room.gameMode !== 'bingo') return { error: 'Room not found' };
  const p = room.players.find(pl => pl.id === playerId);
  if (!p) return { error: 'Player not found' };
  if (p.swapUntil && p.swapUntil > Date.now()) p.swapUntil = Date.now();
  p.confirmed = true;
  return { room };
}

// Host un-marks a song (a wrong detection): drop it and any BINGO it caused.
function unmarkBingoSong(code, songId) {
  const room = getRoom(code);
  if (!room || room.gameMode !== 'bingo') return { error: 'Room not found' };
  // Drop that square from each played song; a song left with no squares is
  // removed entirely, so it can be detected again.
  room.playedSongs = room.playedSongs.filter(s => {
    const ids = playedIds(s);
    if (!ids.includes(songId)) return true;
    s.bingoIds = ids.filter(id => id !== songId);
    s.bingoId = s.bingoIds[0] || null;
    return s.bingoIds.length > 0;
  });
  const called = bingoCalledIds(room);
  room.bingoWinners = room.bingoWinners.filter(w => {
    const p = room.players.find(pl => pl.id === w.playerId);
    return p && p.card && w.line.every(i => i === BINGO_CENTER || called.has(p.card[i]));
  });
  room.bingoWinners.forEach((w, i) => { w.place = i + 1; });
  recalcBingo(room);
  return { room };
}

// The room's song for a played title: the theme list first, then songs added
// in advanced setup. Only songs actually in the room's pool count.
function matchBingoSongs(room, title, artist) {
  if (!room || !room.bingoSongs) return [];
  if (room.bingoMatchBy === 'artist') {
    // Artist squares: every listed artist credited on the song daubs.
    if (!artist) return [];
    return room.bingoSongs.filter(s => [s.artist, ...(s.artistAliases || [])].some(n => artistMatches(artist, n)));
  }
  const themeHit = bingoPools.matchSong(room.bingoTheme, title);
  if (themeHit && room.bingoSongs.some(s => s.id === themeHit.id)) return [themeHit];
  const custom = bingoPools.matchInSongs(room.bingoSongs.filter(s => s.custom), title);
  return custom ? [custom] : [];
}

function matchBingoSong(room, title, artist) {
  return matchBingoSongs(room, title, artist)[0] || null;
}

// Add a song to the room's pool (advanced setup), or return the existing one
// if the title is already there.
function addBingoSong(room, title, artist, addedBy) {
  const t = String(title || '').trim().slice(0, 120);
  const a = String(artist || '').trim().slice(0, 120);
  if (!t) return { error: 'Song title needed' };
  const byArtist = room.bingoMatchBy === 'artist';
  const existing = byArtist ? matchBingoSong(room, t, t) : matchBingoSong(room, t);
  if (existing) return { song: existing, existed: true };
  if (room.bingoSongs.length >= 200) return { error: 'The song list is full' };
  room.bingoCustomSeq = (room.bingoCustomSeq || 0) + 1;
  const short = t.replace(/\s*[(\[][^)\]]*[)\]]/g, '').split(/\s[-–—]\s/)[0].trim() || t;
  const song = byArtist
    ? { id: `c${room.bingoCustomSeq}`, title: t, short: t, artist: t, custom: true, addedBy }
    : { id: `c${room.bingoCustomSeq}`, title: t, short, artist: a || 'Unknown artist', custom: true, addedBy };
  room.bingoSongs.push(song);
  return { song, existed: false };
}

function canEditPool(room) {
  return room && room.gameMode === 'bingo' && room.bingoCustom && !room.bingoCurating &&
    (room.phase === 'lobby' || room.phase === 'picking');
}

// Host adds a song to the pool (advanced setup), in the lobby or during swap time.
function hostAddBingoSong(code, title, artist) {
  const room = getRoom(code);
  if (!canEditPool(room)) return { error: 'Songs can only be added before the cards are locked' };
  const r = addBingoSong(room, title, artist, 'host');
  return r.error ? r : { room, ...r };
}

// Host removes a song they added (not a theme song), if no card holds it.
function hostRemoveBingoSong(code, songId) {
  const room = getRoom(code);
  if (!canEditPool(room)) return { error: 'Songs can only be removed before the cards are locked' };
  const song = room.bingoSongs.find(s => s.id === songId);
  if (!song || !song.custom) return { error: 'Only added songs can be removed' };
  if (room.players.some(p => p.card && p.card.includes(songId))) return { error: 'That song is on a card already' };
  room.bingoSongs = room.bingoSongs.filter(s => s.id !== songId);
  return { room };
}

function myOpenSwap(room, playerId) {
  if (!room || room.gameMode !== 'bingo') return { error: 'Room not found' };
  const p = room.players.find(pl => pl.id === playerId);
  if (!p || !p.card) return { error: 'No card yet' };
  if (!p.swapUntil || Date.now() > p.swapUntil) return { error: 'Your swap time is over' };
  return { p };
}

// "New card": deal a fresh random card, keeping the player's swap deadline.
function newBingoCard(code, playerId) {
  const room = getRoom(code);
  const { p, error } = myOpenSwap(room, playerId);
  if (error) return { error };
  const called = bingoCalledIds(room);
  const ids = shuffled(room.bingoSongs.map(s => s.id).filter(id => !called.has(id))).slice(0, 24);
  if (ids.length < 24) return { error: 'Not enough songs for a new card' };
  ids.splice(BINGO_CENTER, 0, bingoPools.FREE);
  p.card = ids;
  if (room.phase === 'playing') recalcBingo(room);
  return { room };
}

// Advanced setup: put any song (from search) on one of my squares. The song
// joins the room's pool so it can be detected.
function customBingoSquare(code, playerId, index, title, artist) {
  const room = getRoom(code);
  if (!room || !room.bingoCustom) return { error: 'Custom songs are off in this room' };
  const { p, error } = myOpenSwap(room, playerId);
  if (error) return { error };
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i > 24 || i === BINGO_CENTER) return { error: "That square can't be changed" };
  const r = addBingoSong(room, title, artist, 'player');
  if (r.error) return r;
  if (p.card.includes(r.song.id)) return { error: 'That song is already on your card' };
  if (bingoCalledIds(room).has(r.song.id)) return { error: 'That song already played' };
  const removed = p.card[i];
  p.card[i] = r.song.id;
  if (room.phase === 'playing') recalcBingo(room);
  return { room, song: r.song, existed: r.existed, removed };
}

// Advanced setup: close everyone's swap time and let the host prepare the
// playlist before the music starts.
function lockBingoCards(code) {
  const room = getRoom(code);
  if (!room || room.gameMode !== 'bingo' || room.phase !== 'picking') return { error: 'Not in swap time' };
  const now = Date.now();
  room.players.forEach(p => {
    if (!p.card) dealBingoCard(room, p, now);
    if (p.swapUntil && p.swapUntil > now) p.swapUntil = now;
    p.confirmed = true;
  });
  room.bingoSwapEndsAt = null;
  room.bingoCurating = true;
  return { room };
}

function deleteRoom(code) { rooms.delete(code); }

module.exports = {
  createRoom, getRoom, joinRoom, rejoinRoom, playerDisconnect, removePlayer, resetRoom,
  submitPicks, submitNewlywedPicks, submitGongShowPicks,
  toggleBlindMode, startGame, startCountdown,
  playSong, addTime, endGame, deleteRoom,
  swapBingoSquare, bingoReady, unmarkBingoSong,
  matchBingoSong, matchBingoSongs, hostAddBingoSong, hostRemoveBingoSong, newBingoCard, customBingoSquare, lockBingoCards,
  listBingoThemes: bingoPools.listThemes,
  songMatchesPick,
  _bingo: { BINGO_LINES, BINGO_CENTER, bingoLine },
};
