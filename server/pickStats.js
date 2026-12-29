// server/pickStats.js
// Long-term, crowdsourced pick statistics: what players choose and whether it
// came up. Kept as running totals in pick-stats.json on the data volume, so
// it stays small (it grows with the number of distinct artists/songs, not
// with the number of games) and is never pruned. The raw per-game detail is
// in the event log (picks_submitted / square_swapped), which is pruned after
// 90 days.
//
// Privacy (LOGGING_PLAN_pandora-bingo.md §6): no player names, no player ids,
// no playlist names. Only artist names and song titles, which come from search
// results. Free-typed Bingo squares in song themes are left out.
//
// Totals are added when a game ends (picks + whether they played) and when a
// Bingo square is swapped. Games abandoned before they end are only in the
// raw event log.

const fs = require('fs');
const path = require('path');
const { dataPath, migrateIfNeeded } = require('./dataDir');

const FILE = dataPath('pick-stats.json');
migrateIfNeeded('pick-stats.json');

const MAX_NAME = 80;
const SAVE_DELAY_MS = 5000;

function empty() {
  return { version: 1, since: new Date().toISOString(), updated: null, games: {}, artists: {}, bingoSongs: {} };
}

function load() {
  try {
    if (fs.existsSync(FILE)) {
      const d = JSON.parse(fs.readFileSync(FILE, 'utf8'));
      if (d && d.version === 1) return { ...empty(), ...d };
    }
  } catch (e) {
    console.error('pickStats load error:', e.message);
  }
  return empty();
}

let data = load();

// Write to a temp file, then rename over the real one, so a restart mid-save
// never leaves a half-written file. Saves are batched (one per few seconds).
let saveTimer = null;
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = null; saveNow(); }, SAVE_DELAY_MS);
  saveTimer.unref();
}
function saveNow() {
  try {
    data.updated = new Date().toISOString();
    const tmp = `${FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, FILE);
  } catch (e) {
    console.error('pickStats save error:', e.message);
  }
}
function flush() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; saveNow(); }
}
// Railway sends SIGTERM before a redeploy. Listening for a signal turns off
// Node's default exit, so flush, then raise it again (the listener is gone by
// then, so the default exit runs).
['SIGTERM', 'SIGINT'].forEach((sig) => process.once(sig, () => { flush(); process.kill(process.pid, sig); }));
process.once('beforeExit', flush);

// ── Helpers ──────────────────────────────────────────────────────────────────
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
const keyOf = (s) => clean(s).normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[’'`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '');

function bump(obj, field, n = 1) { obj[field] = (obj[field] || 0) + n; }

function artistRec(name) {
  const k = keyOf(name);
  if (!k) return null;
  if (!data.artists[k]) data.artists[k] = { name: clean(name), byMode: {} };
  return data.artists[k];
}
function modeRec(rec, mode) {
  if (!rec.byMode[mode]) rec.byMode[mode] = {};
  return rec.byMode[mode];
}

// A pick as sent by the phone ({ id, name, ... }), trimmed to what we keep.
function slimPick(p) {
  if (!p || typeof p !== 'object') return null;
  const name = clean(p.name || p.artist || p.title);
  return name ? { name, ...(p.id ? { id: String(p.id).slice(0, 40) } : {}) } : null;
}
function slimPicks(list, max = 20) {
  return (Array.isArray(list) ? list : []).slice(0, max).map(slimPick).filter(Boolean);
}

// ── Pick modes (standard, party, newlywed, gongshow, djbattle) ───────────────
// `matches(song, pick)` is game.songMatchesPick bound to the room's pick mode.
// Per artist and mode: picked (main picks), backup, gonged, guessed, hit (a main
// pick that played), gongHit (a gong that played), and played (songs by this
// artist that came up in pick-mode games).
function recordPickGame(room, matches) {
  const mode = room.gameMode || 'standard';
  bump(data.games, mode);
  const played = room.playedSongs || [];
  const roles = [['picks', 'picked', 'hit'], ['backups', 'backup', 'backupHit'],
    ['gongs', 'gonged', 'gongHit'], ['guesses', 'guessed', null]];
  room.players.forEach((p) => {
    if (!p.confirmed) return;
    if (mode === 'djbattle' && p.id === room.hostId) return; // the DJ doesn't pick
    roles.forEach(([listKey, countField, hitField]) => {
      slimPicks(p[listKey]).forEach((pick) => {
        const rec = artistRec(pick.name);
        if (!rec) return;
        const m = modeRec(rec, mode);
        bump(rec, countField); bump(m, countField);
        if (hitField && played.some((s) => matches(s, pick))) { bump(rec, hitField); bump(m, hitField); }
      });
    });
  });
  played.forEach((s) => {
    const rec = artistRec(s.artist);
    if (!rec) return;
    bump(rec, 'played'); bump(modeRec(rec, mode), 'played');
  });
  scheduleSave();
}

// ── Bingo Night ──────────────────────────────────────────────────────────────
// Per theme song (theme:id) or added song (custom:artist|title): onCards (cards
// that held it when the game ended), played, swappedIn, swappedOut, added.
function bingoKey(room, song) {
  if (!song) return null;
  if (!song.custom) return `${room.bingoTheme || 'classic'}:${song.id}`;
  const byArtist = room.bingoMatchBy === 'artist';
  // Song themes: a typed square has no artist, so it's free text; leave it out.
  if (!byArtist && (!song.artist || song.artist === 'Unknown artist')) return null;
  const k = byArtist ? keyOf(song.title) : `${keyOf(song.artist)}|${keyOf(song.title)}`;
  return k ? `custom:${k}` : null;
}
function bingoRec(room, song) {
  const k = bingoKey(room, song);
  if (!k) return null;
  if (!data.bingoSongs[k]) {
    data.bingoSongs[k] = { title: clean(song.title), artist: clean(song.artist), theme: song.custom ? null : (room.bingoTheme || 'classic') };
    if (song.custom) data.bingoSongs[k].custom = true;
  }
  return data.bingoSongs[k];
}
const songById = (room, id) => (room.bingoSongs || []).find((s) => s.id === id);

function recordBingoSwap(room, outId, inId) {
  const out = bingoRec(room, songById(room, outId));
  const into = bingoRec(room, songById(room, inId));
  if (out) bump(out, 'swappedOut');
  if (into) bump(into, 'swappedIn');
  scheduleSave();
}

function recordBingoAdded(room, song) {
  const rec = bingoRec(room, song);
  if (rec) { bump(rec, 'added'); scheduleSave(); }
}

function recordBingoGame(room) {
  bump(data.games, `bingo:${room.bingoTheme || 'classic'}`);
  const onCards = new Map();
  room.players.forEach((p) => (p.card || []).forEach((id) => onCards.set(id, (onCards.get(id) || 0) + 1)));
  const playedIds = new Set();
  (room.playedSongs || []).forEach((s) => (s.bingoIds || (s.bingoId ? [s.bingoId] : [])).forEach((id) => playedIds.add(id)));
  (room.bingoSongs || []).forEach((song) => {
    const cards = onCards.get(song.id) || 0;
    const wasPlayed = playedIds.has(song.id);
    if (!cards && !wasPlayed) return;
    const rec = bingoRec(room, song);
    if (!rec) return;
    if (cards) bump(rec, 'onCards', cards);
    if (wasPlayed) bump(rec, 'played');
  });
  scheduleSave();
}

// ── Game end (one call per game, from index.js logGameEnded) ─────────────────
const recorded = new Set(); // game ids already counted, so two end paths can't double-count
function recordGame(room, gameId, matches) {
  if (!room || !gameId || recorded.has(gameId)) return;
  recorded.add(gameId);
  if (recorded.size > 5000) recorded.clear();
  try {
    if (room.gameMode === 'bingo') recordBingoGame(room);
    else recordPickGame(room, matches);
  } catch (e) {
    console.error('pickStats record error:', e.message);
  }
}

function get() { return data; }

module.exports = { recordGame, recordBingoSwap, recordBingoAdded, slimPicks, get, flush, FILE };
