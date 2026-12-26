#!/usr/bin/env node
// Game-night report from the event log (server/eventLog.js).
//
// Usage:
//   node scripts/analyze-night.js --fetch            download the last 2 days from production, then report
//   node scripts/analyze-night.js --fetch 2026-12-27 download that day (repeatable), then report
//   node scripts/analyze-night.js path/to/*.jsonl    report on files you already have
//   options: --url <base>  (default https://pandora-bingo.up.railway.app)
//            --room <CODE> only that room
//
// --fetch reads ADMIN_TOKEN from server/.env (or the environment) and saves the
// files to docs/logs/events/ (gitignored). A US evening spans two UTC days,
// which is why --fetch takes the last 2 days by default.
//
// Answers, per game, theme and song: did a miss come from "not in AudD",
// a "noisy clip", "our bug" or "not on the list", and where detection stalled.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'docs', 'logs', 'events');

// ── Thresholds (tune as real data comes in) ──────────────────────────────────
const SILENCE_RMS = 0.015;   // phone skips clips below this (GameScreen.jsx)
const QUIET_RMS = 0.03;      // sent, but borderline quiet
const CLIP_PCT_NOISY = 1;    // % of samples at the ceiling = distorted
const STALL_SEC = 60;        // no clip at all (sent or skipped) for this long = stalled
const MAX_SLEEP_SEC = 420;   // after a match the phone may sleep up to 6 min (+ margin)
const WINDOW_MIN = 5;        // timeline bucket size

// ── Args ─────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
let baseUrl = 'https://pandora-bingo.up.railway.app';
let roomFilter = null;
let fetchDays = null;
const files = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--url') baseUrl = args[++i];
  else if (a === '--room') roomFilter = String(args[++i]).toUpperCase();
  else if (a === '--fetch') {
    fetchDays = fetchDays || [];
    if (args[i + 1] && /^\d{4}-\d{2}-\d{2}$/.test(args[i + 1])) fetchDays.push(args[++i]);
  } else if (a === '-h' || a === '--help') {
    console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 17).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
    process.exit(0);
  } else files.push(a);
}

function adminToken() {
  if (process.env.ADMIN_TOKEN) return process.env.ADMIN_TOKEN;
  try {
    const env = fs.readFileSync(path.join(ROOT, 'server', '.env'), 'utf8');
    const m = env.match(/^ADMIN_TOKEN=(.+)$/m);
    if (m) return m[1].trim();
  } catch {}
  return null;
}

async function fetchLogs(days) {
  const token = adminToken();
  if (!token) { console.error('No ADMIN_TOKEN in server/.env or the environment.'); process.exit(1); }
  const headers = { Authorization: `Bearer ${token}` };
  if (!days.length) {
    const d = new Date();
    const y = new Date(d.getTime() - 86400000);
    days = [y.toISOString().slice(0, 10), d.toISOString().slice(0, 10)];
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const got = [];
  for (const day of days) {
    const r = await fetch(`${baseUrl}/api/admin/logs?day=${day}`, { headers });
    if (r.status === 404) {
      const probe = await fetch(`${baseUrl}/api/admin/logs`, { headers });
      if (probe.status === 404) { console.error('Server refused the token (or ADMIN_TOKEN is not set there).'); process.exit(1); }
      console.log(`(no log on the server for ${day})`);
      continue;
    }
    if (!r.ok) { console.error(`Download ${day} failed: HTTP ${r.status}`); continue; }
    const file = path.join(OUT_DIR, `${day}.jsonl`);
    fs.writeFileSync(file, await r.text());
    console.log(`saved ${path.relative(ROOT, file)}`);
    got.push(file);
  }
  return got;
}

// ── Load ─────────────────────────────────────────────────────────────────────
function load(paths) {
  const events = [];
  for (const p of paths) {
    for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { events.push(JSON.parse(line)); } catch {}
    }
  }
  events.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
  return roomFilter ? events.filter(e => e.room === roomFilter) : events;
}

// ── Classify one recognition attempt ─────────────────────────────────────────
// Returns one of: worked, not-on-list, not-in-audd, noisy-clip, our-bug,
// skipped-silent, capped, duplicate-ok.
function classify(e) {
  switch (e.outcome) {
    case 'matched-on-list':
    case 'matched':
      return 'worked';
    case 'matched-off-list':
      return 'not-on-list';
    case 'gated':
      return 'gated'; // dropped by the Apple Music filter (off-list title in bingo, or a non-bingo room)
    case 'skipped-silent':
      return 'skipped-silent';
    case 'capped':
      return 'capped';
    case 'timeout':
    case 'server-error':
      return 'our-bug';
    case 'error':
      // AudD error codes: 300-ish = couldn't fingerprint the audio (bad clip);
      // 900-ish = key / limit problems (ours to fix).
      if (e.auddErrorCode && e.auddErrorCode >= 900) return 'our-bug';
      if (e.auddErrorCode && e.auddErrorCode >= 300 && e.auddErrorCode < 400) return 'noisy-clip';
      return 'our-bug';
    case 'no-match': {
      const quiet = e.rms != null && e.rms < QUIET_RMS;
      const distorted = e.clipPct != null && e.clipPct >= CLIP_PCT_NOISY;
      return quiet || distorted ? 'noisy-clip' : 'not-in-audd';
    }
    default:
      return 'other';
  }
}

const LABELS = {
  'worked': 'Worked (counted)',
  'not-on-list': 'Heard, not on the theme list',
  'gated': 'Heard, dropped by Apple Music filter',
  'not-in-audd': 'No match at a good level (not in AudD?)',
  'noisy-clip': 'No match, quiet/distorted clip (noise)',
  'our-bug': 'Our bug (error / timeout / key / limit)',
  'skipped-silent': 'Skipped on the phone (too quiet)',
  'capped': 'Refused: monthly AudD limit',
  'other': 'Other',
};

// ── Helpers ──────────────────────────────────────────────────────────────────
const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '-');
const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);
const mt = (ts) => new Date(ts).toLocaleTimeString('en-US', { timeZone: 'America/Denver', hour: 'numeric', minute: '2-digit' });
const count = (arr, fn) => arr.reduce((m, x) => { const k = fn(x); m[k] = (m[k] || 0) + 1; return m; }, {});
function table(rows, headers) {
  const w = headers.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i]).length)));
  const line = (r) => r.map((c, i) => (i === 0 ? pad(c, w[i]) : lpad(c, w[i]))).join('  ');
  console.log('  ' + line(headers));
  console.log('  ' + w.map(n => '-'.repeat(n)).join('  '));
  rows.forEach(r => console.log('  ' + line(r)));
}

// ── Report ───────────────────────────────────────────────────────────────────
function report(events) {
  if (!events.length) { console.log('No events found.'); return; }
  const rec = events.filter(e => e.type === 'recognition');
  const games = new Map(); // game id → { meta, events }
  for (const e of events) {
    if (!e.game) continue;
    if (!games.has(e.game)) games.set(e.game, { id: e.game, events: [] });
    games.get(e.game).events.push(e);
  }

  console.log(`\n=== Pandora Bingo game-night report ===`);
  console.log(`${events.length} events, ${mt(events[0].ts)} – ${mt(events[events.length - 1].ts)} (Mountain), ${games.size} game(s)`);
  const sent = rec.filter(e => !e.skippedSilent && e.outcome !== 'capped');
  console.log(`AudD calls: ${sent.length}${sent.length ? ` (month count at end: ${sent[sent.length - 1].monthCount ?? '?'})` : ''}`);

  // Overall breakdown
  section('Why songs were or weren\'t counted (all games)');
  breakdown(rec);

  for (const g of games.values()) gameReport(g);

  // Per theme / per song
  section('Per song (bingo rooms): what happened each time AudD named it');
  const named = rec.filter(e => e.title && e.mode === 'bingo');
  const byTheme = count(named, e => e.theme || '?');
  for (const theme of Object.keys(byTheme)) {
    console.log(`\n  Theme: ${theme}`);
    const rows = Object.entries(count(named.filter(e => (e.theme || '?') === theme), e => e.title))
      .sort((a, b) => b[1] - a[1])
      .map(([title]) => {
        const es = named.filter(e => (e.theme || '?') === theme && e.title === title);
        const c = count(es, classify);
        return [title.slice(0, 44), es.length, c['worked'] || 0, c['not-on-list'] || 0, c['gated'] || 0];
      });
    table(rows, ['Title', 'calls', 'counted', 'off-list', 'filtered']);
  }

  // Add-to-list suggestions
  section('Add to the list? (heard more than once, not on the theme list)');
  const off = named.filter(e => e.outcome === 'matched-off-list' || (e.outcome === 'gated' && e.poolMatch === 'off-list'));
  const offRows = Object.entries(count(off, e => `${e.theme}|${e.title}|${e.artist}`))
    .filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1])
    .map(([k, n]) => { const [theme, title, artist] = k.split('|'); return [`${title} — ${artist}`.slice(0, 54), theme, n]; });
  if (offRows.length) table(offRows, ['Song', 'theme', 'calls']); else console.log('  none');

  // AudD errors
  const errs = rec.filter(e => e.outcome === 'error' || e.outcome === 'timeout' || e.outcome === 'server-error');
  if (errs.length) {
    section('Errors');
    table(Object.entries(count(errs, e => `${e.outcome} ${e.auddErrorCode ?? ''} ${e.auddErrorMessage || e.errorMessage || ''}`.trim()))
      .map(([k, n]) => [k.slice(0, 70), n]), ['Error', 'count']);
  }

  // Latency
  const lat = sent.map(e => e.latencyMs).filter(n => typeof n === 'number').sort((a, b) => a - b);
  if (lat.length) {
    const q = (p) => lat[Math.min(lat.length - 1, Math.floor(p * lat.length))];
    console.log(`\nAudD response time: median ${q(0.5)} ms, 90th pct ${q(0.9)} ms, max ${lat[lat.length - 1]} ms`);
  }
  console.log('');
}

function section(title) { console.log(`\n── ${title} ${'─'.repeat(Math.max(0, 70 - title.length))}`); }

function breakdown(recs) {
  const c = count(recs, classify);
  const total = recs.length;
  const rows = Object.keys(LABELS).filter(k => c[k]).map(k => [LABELS[k], c[k], pct(c[k], total)]);
  if (rows.length) table(rows, ['Outcome', 'clips', 'share']); else console.log('  no clips');
}

function gameReport(g) {
  const es = g.events;
  const first = es[0];
  const started = es.find(e => e.type === 'game_started');
  const ended = es.find(e => e.type === 'game_ended');
  const rec = es.filter(e => e.type === 'recognition');
  const songs = es.filter(e => e.type === 'song_called');
  const theme = (es.find(e => e.theme) || {}).theme;
  section(`Game ${g.id} · ${first.mode || '?'}${theme ? ` / ${theme}` : ''} · ${mt(first.ts)}`);

  const joins = es.filter(e => e.type === 'player_joined').length;
  console.log(`  players at start: ${started ? started.players : '?'}, joined during the night: ${joins}, at end: ${ended ? `${ended.connected} connected of ${ended.players}` : '(no end event)'}`);
  if (started) console.log(`  started by: ${started.trigger}${started.pickPhaseSec != null ? `, pick/swap phase took ${Math.round(started.pickPhaseSec / 60 * 10) / 10} min` : ''}`);
  if (ended) console.log(`  ended: ${ended.reason} after ${ended.minutes ?? '?'} min, ${ended.songsCalled} songs called${ended.onList != null ? ` (${ended.onList} on the list)` : ''}${ended.bingos != null ? `, ${ended.bingos} bingo(s)` : ''}`);

  const bySource = count(songs.filter(e => !e.alreadyPlayed), e => e.source);
  const unmarks = es.filter(e => e.type === 'host_unmark').length;
  console.log(`  songs called: ${Object.entries(bySource).map(([k, v]) => `${v} ${k}`).join(', ') || 'none'}; host un-marks (wrong detections): ${unmarks}`);
  const manual = songs.filter(e => e.source === 'manual' && !e.alreadyPlayed);
  if (manual.length) console.log(`  marked by hand (detection missed them): ${manual.map(e => e.title).join('; ')}`);

  const bingos = es.filter(e => e.type === 'bingo').sort((a, b) => a.place - b.place);
  if (bingos.length) console.log(`  first bingo: minute ${bingos[0].minute}, after ${bingos[0].songsCalled} songs`);

  if (rec.length) {
    console.log('');
    breakdown(rec);
    timeline(rec, started, ended);
  }
}

function timeline(rec, started, ended) {
  const t0 = new Date((started || rec[0]).ts).getTime();
  const tEnd = new Date((ended || rec[rec.length - 1]).ts).getTime();
  const buckets = new Map();
  for (const e of rec) {
    const b = Math.floor((new Date(e.ts).getTime() - t0) / (WINDOW_MIN * 60000));
    if (!buckets.has(b)) buckets.set(b, []);
    buckets.get(b).push(e);
  }
  const last = Math.max(0, Math.floor((tEnd - t0) / (WINDOW_MIN * 60000)));
  console.log(`\n  Timeline (${WINDOW_MIN}-min windows from game start):`);
  const rows = [];
  for (let b = Math.min(0, ...buckets.keys()); b <= last; b++) {
    const es = buckets.get(b) || [];
    const c = count(es, classify);
    const rms = es.map(e => e.rms).filter(n => typeof n === 'number');
    rows.push([
      `${b * WINDOW_MIN}–${(b + 1) * WINDOW_MIN} min`,
      es.filter(e => !e.skippedSilent).length,
      c['worked'] || 0,
      (c['not-on-list'] || 0) + (c['gated'] || 0),
      (c['not-in-audd'] || 0) + (c['noisy-clip'] || 0),
      c['our-bug'] || 0,
      c['skipped-silent'] || 0,
      rms.length ? (rms.reduce((a, x) => a + x, 0) / rms.length).toFixed(3) : '-',
      es.length ? '' : '<-- nothing',
    ]);
  }
  table(rows, ['window', 'sent', 'counted', 'off/filt', 'no match', 'bug', 'silent', 'avg rms', '']);

  // Stalls: gaps between consecutive clips (sent or skipped) while the game ran.
  // After a match the phone sleeps until near the song's end (up to 6 min) with
  // a wake-check, so a gap after a match is expected unless it's very long.
  const inGame = rec.filter(e => { const t = new Date(e.ts).getTime(); return t >= t0 && t <= tEnd; });
  const SLEEPS = new Set(['matched-on-list', 'matched-off-list', 'matched']);
  const stalls = [];
  for (let i = 1; i < inGame.length; i++) {
    const prev = inGame[i - 1];
    const gap = (new Date(inGame[i].ts) - new Date(prev.ts)) / 1000;
    const limit = SLEEPS.has(prev.outcome) ? MAX_SLEEP_SEC : STALL_SEC;
    if (gap > limit) stalls.push([mt(prev.ts), Math.round(gap), prev.outcome]);
  }
  if (stalls.length) {
    console.log(`\n  Possible stalls (no clips for over ${STALL_SEC}s, or over ${MAX_SLEEP_SEC}s after a match):`);
    stalls.slice(0, 20).forEach(([at, s, after]) => console.log(`    from ${at}: ${s}s (after ${after})`));
    if (stalls.length > 20) console.log(`    ...and ${stalls.length - 20} more`);
  }
}

(async () => {
  if (fetchDays) files.push(...await fetchLogs(fetchDays));
  if (!files.length) {
    console.error('Nothing to read. Use --fetch, or pass .jsonl files. --help for usage.');
    process.exit(1);
  }
  report(load(files));
})();
