/**
 * audd-usage.js — durable AudD request budget guard.
 *
 * Counts AudD recognition calls per calendar month (and per day, for logging)
 * and refuses further calls once AUDD_MONTHLY_LIMIT is reached, so a forgotten
 * room can't run up the bill. Must be DURABLE: an in-memory counter would reset
 * on every Railway redeploy (which happens on every push to main), making it
 * useless as a spend guard — so this persists to audd-usage.json on the Railway
 * volume, exactly like leaderboard.json (falls back to the server dir in local
 * dev where no volume is mounted).
 *
 * Default limit targets the $5 Starter tier (1,000 req/mo) with headroom.
 */

const fs = require('fs');
const { dataPath, migrateIfNeeded } = require('./dataDir');

const USAGE_FILE = dataPath('audd-usage.json');
migrateIfNeeded('audd-usage.json');

// $5 Starter tier = 1,000 requests/month; default to 900 for headroom. Override
// with AUDD_MONTHLY_LIMIT in Railway when moving to a higher tier.
const MONTHLY_LIMIT = Number(process.env.AUDD_MONTHLY_LIMIT) || 900;

function load() {
  try {
    if (fs.existsSync(USAGE_FILE)) return JSON.parse(fs.readFileSync(USAGE_FILE, 'utf8'));
  } catch {}
  return { month: null, monthCount: 0, day: null, dayCount: 0, rooms: {} };
}

function save(data) {
  try { fs.writeFileSync(USAGE_FILE, JSON.stringify(data, null, 2)); }
  catch (e) { console.error('audd-usage save error:', e.message); }
}

// UTC calendar keys so the rollover point is stable regardless of server TZ.
function periodKeys(now = new Date()) {
  const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const day = `${month}-${String(now.getUTCDate()).padStart(2, '0')}`;
  return { month, day };
}

// Reset the month/day counters (mutating `db`) when the calendar period changes.
function rollover(db) {
  const { month, day } = periodKeys();
  if (db.month !== month) { db.month = month; db.monthCount = 0; db.rooms = {}; }
  if (db.day !== day) { db.day = day; db.dayCount = 0; }
  return db;
}

/** True if another AudD call is within the monthly budget. Read-only. */
function allowed() {
  return rollover(load()).monthCount < MONTHLY_LIMIT;
}

/**
 * Record one AudD call. Attributes it to a room (for per-room usage + match
 * rate) when a room code is given. `matched` = whether AudD identified a song.
 * Returns the current status after recording.
 */
function record(roomCode, matched) {
  const db = rollover(load());
  db.monthCount += 1;
  db.dayCount += 1;
  if (roomCode) {
    const r = db.rooms[roomCode] || { calls: 0, matches: 0 };
    r.calls += 1;
    if (matched) r.matches += 1;
    db.rooms[roomCode] = r;
  }
  save(db);
  return status(db);
}

/** Current usage snapshot. Pass an already-loaded+rolled db to avoid re-reading. */
function status(db) {
  const d = rollover(db || load());
  return {
    month: d.month,
    monthCount: d.monthCount,
    dayCount: d.dayCount,
    limit: MONTHLY_LIMIT,
    remaining: Math.max(0, MONTHLY_LIMIT - d.monthCount),
  };
}

module.exports = { allowed, record, status, MONTHLY_LIMIT };
