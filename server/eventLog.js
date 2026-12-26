// server/eventLog.js
// Append-only recognition + gameplay log, one JSON object per line, one file
// per UTC day: <data dir>/logs/YYYY-MM-DD.jsonl (Railway volume in production,
// server/logs/ in local dev). Read later by scripts/analyze-night.js.
//
// Privacy (see LOGGING_PLAN_pandora-bingo.md §6): never log player names, IPs,
// user agents, device labels or audio. Players appear only as a short hash of
// their random per-room id, salted with a secret that changes every day.
//
// Retention: files older than 90 days are deleted, and the folder is capped at
// 50 MB (oldest first). Checked at startup and then every 6 hours.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR } = require('./dataDir');

const LOG_DIR = path.join(DATA_DIR, 'logs');
const KEEP_DAYS = 90;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;

try { fs.mkdirSync(LOG_DIR, { recursive: true }); }
catch (e) { console.error('eventLog: cannot create log dir:', e.message); }

const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);

// Writes go through one promise chain so lines never interleave or reorder.
let chain = Promise.resolve();
function log(type, fields = {}) {
  const line = JSON.stringify({ ts: new Date().toISOString(), type, ...fields }) + '\n';
  const file = path.join(LOG_DIR, `${dayKey()}.jsonl`);
  chain = chain
    .then(() => fs.promises.appendFile(file, line))
    .catch((e) => console.error('eventLog write error:', e.message));
}

// ── Anonymous player ids ─────────────────────────────────────────────────────
let salt = { day: null, value: null };
function playerTag(playerId) {
  if (!playerId) return null;
  const today = dayKey();
  if (salt.day !== today) salt = { day: today, value: crypto.randomBytes(16).toString('hex') };
  return crypto.createHash('sha256').update(salt.value + String(playerId)).digest('hex').slice(0, 10);
}

// ── Game numbering ───────────────────────────────────────────────────────────
// "Play again" reuses the room code, so each room counts its games: ABC123#1,
// ABC123#2, ... Lets the analysis tell back-to-back games in one room apart.
const gameNo = new Map(); // roomCode → current game number
function newGame(roomCode) {
  const n = (gameNo.get(roomCode) || 0) + 1;
  gameNo.set(roomCode, n);
  return gameId(roomCode);
}
function gameId(roomCode) {
  if (!roomCode) return null;
  if (!gameNo.has(roomCode)) gameNo.set(roomCode, 1);
  return `${roomCode}#${gameNo.get(roomCode)}`;
}
function forgetRoom(roomCode) { gameNo.delete(roomCode); }

// Common room fields for every event.
function roomFields(room) {
  if (!room) return {};
  return {
    room: room.code,
    game: gameId(room.code),
    mode: room.gameMode || null,
    theme: room.gameMode === 'bingo' ? (room.bingoTheme || null) : null,
    source: room.musicSource || null,
  };
}

// ── Retention ────────────────────────────────────────────────────────────────
function prune() {
  try {
    const files = fs.readdirSync(LOG_DIR)
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f))
      .sort(); // oldest first (ISO dates sort lexically)
    const cutoff = dayKey(new Date(Date.now() - KEEP_DAYS * 86400000));
    let kept = [];
    for (const f of files) {
      if (f.slice(0, 10) < cutoff) fs.unlinkSync(path.join(LOG_DIR, f));
      else kept.push({ f, size: fs.statSync(path.join(LOG_DIR, f)).size });
    }
    let total = kept.reduce((a, k) => a + k.size, 0);
    while (total > MAX_TOTAL_BYTES && kept.length > 1) {
      const oldest = kept.shift();
      fs.unlinkSync(path.join(LOG_DIR, oldest.f));
      total -= oldest.size;
    }
  } catch (e) {
    console.error('eventLog prune error:', e.message);
  }
}
prune();
setInterval(prune, 6 * 3600 * 1000).unref();

// List and read day files (for the admin download route in a later step).
function listDays() {
  try { return fs.readdirSync(LOG_DIR).filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, 10)).sort(); }
  catch { return []; }
}
function dayFile(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return null;
  const f = path.join(LOG_DIR, `${day}.jsonl`);
  return fs.existsSync(f) ? f : null;
}

module.exports = { log, playerTag, newGame, gameId, forgetRoom, roomFields, listDays, dayFile, LOG_DIR };
