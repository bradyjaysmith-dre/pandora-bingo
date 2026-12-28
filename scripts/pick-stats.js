#!/usr/bin/env node
// Crowdsourced pick report from the running totals (server/pickStats.js).
//
// Usage:
//   node scripts/pick-stats.js --fetch          download pick-stats.json from production, then report
//   node scripts/pick-stats.js path/to/file     report on a copy you already have
//   options: --url <base>  (default https://pandora-bingo.up.railway.app)
//            --top <n>     rows per list (default 15)
//            --mode <m>    only one pick mode (standard, party, newlywed, gongshow, djbattle)
//
// --fetch reads ADMIN_TOKEN from server/.env (or the environment) and saves the
// file to docs/logs/pick-stats-<date>.json (gitignored).
//
// Answers: which artists players pick most, which picks actually come up (hit
// rate), what plays a lot but nobody picks, what people bet against (gongs),
// and in Bingo Night which songs get swapped off or onto cards.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'docs', 'logs');

const args = process.argv.slice(2);
let baseUrl = 'https://pandora-bingo.up.railway.app';
let top = 15;
let modeFilter = null;
let doFetch = false;
let file = null;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--url') baseUrl = args[++i];
  else if (a === '--top') top = Number(args[++i]) || top;
  else if (a === '--mode') modeFilter = args[++i];
  else if (a === '--fetch') doFetch = true;
  else if (a === '-h' || a === '--help') {
    console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 17).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
    process.exit(0);
  } else file = a;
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

async function fetchStats() {
  const token = adminToken();
  if (!token) { console.error('No ADMIN_TOKEN in server/.env or the environment.'); process.exit(1); }
  const r = await fetch(`${baseUrl}/api/admin/pick-stats`, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 404) { console.error('Server refused the token (or ADMIN_TOKEN is not set there, or this server is older than the pick-stats change).'); process.exit(1); }
  if (!r.ok) { console.error(`Download failed: HTTP ${r.status}`); process.exit(1); }
  const text = await r.text();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const out = path.join(OUT_DIR, `pick-stats-${new Date().toISOString().slice(0, 10)}.json`);
  fs.writeFileSync(out, text);
  console.log(`saved ${path.relative(ROOT, out)}`);
  return out;
}

const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '-');
function table(rows, head) {
  if (!rows.length) { console.log('  (nothing yet)'); return; }
  const all = [head, ...rows].map(r => r.map(String));
  const w = head.map((_, i) => Math.max(...all.map(r => r[i].length)));
  all.forEach((r, j) => {
    console.log('  ' + r.map((c, i) => (i === 0 ? c.padEnd(w[i]) : c.padStart(w[i]))).join('  '));
    if (j === 0) console.log('  ' + w.map(n => '-'.repeat(n)).join('  '));
  });
}

function report(d) {
  console.log(`\nPick stats since ${(d.since || '').slice(0, 10)}, last updated ${(d.updated || '').slice(0, 16).replace('T', ' ')} UTC`);
  console.log('\nGames counted');
  table(Object.entries(d.games || {}).sort((a, b) => b[1] - a[1]), ['mode', 'games']);

  // Per-artist numbers, either overall or for one mode.
  const artists = Object.values(d.artists || {}).map(a => {
    const s = modeFilter ? (a.byMode || {})[modeFilter] || {} : a;
    return { name: a.name, picked: s.picked || 0, hit: s.hit || 0, played: s.played || 0,
      backup: s.backup || 0, gonged: s.gonged || 0, gongHit: s.gongHit || 0, guessed: s.guessed || 0 };
  });
  const label = modeFilter ? ` (${modeFilter})` : '';

  console.log(`\nMost-picked artists${label}  (hit rate = picks that came up)`);
  table(artists.filter(a => a.picked).sort((a, b) => b.picked - a.picked || b.hit - a.hit).slice(0, top)
    .map(a => [a.name, a.picked, a.hit, pct(a.hit, a.picked), a.played]), ['artist', 'picked', 'hit', 'hit rate', 'played']);

  console.log(`\nPicked often but rarely came up${label}  (good playlist candidates, or picks to steer away from)`);
  table(artists.filter(a => a.picked >= 3).sort((a, b) => a.hit / a.picked - b.hit / b.picked || b.picked - a.picked).slice(0, top)
    .map(a => [a.name, a.picked, a.hit, pct(a.hit, a.picked)]), ['artist', 'picked', 'hit', 'hit rate']);

  console.log(`\nPlayed a lot but rarely picked${label}  (players don't think of them)`);
  table(artists.filter(a => a.played >= 2).sort((a, b) => (b.played - b.picked) - (a.played - a.picked)).slice(0, top)
    .map(a => [a.name, a.played, a.picked]), ['artist', 'played', 'picked']);

  const gonged = artists.filter(a => a.gonged);
  if (gonged.length) {
    console.log(`\nMost-gonged artists${label}  (bets that they won't play)`);
    table(gonged.sort((a, b) => b.gonged - a.gonged).slice(0, top)
      .map(a => [a.name, a.gonged, a.gongHit, pct(a.gongHit, a.gonged)]), ['artist', 'gonged', 'played anyway', 'rate']);
  }

  // Bingo Night, per theme.
  if (modeFilter) return;
  const songs = Object.values(d.bingoSongs || {});
  if (!songs.length) return;
  const themes = [...new Set(songs.map(s => s.theme || 'added songs'))];
  for (const t of themes) {
    const list = songs.filter(s => (s.theme || 'added songs') === t);
    const name = s => `${s.title}${s.artist && s.artist !== s.title ? ` - ${s.artist}` : ''}`.slice(0, 50);
    console.log(`\nBingo Night: ${t}`);
    const swapped = list.filter(s => s.swappedOut || s.swappedIn);
    if (swapped.length) {
      console.log('  Swapped off cards most (players don\'t want these):');
      table(swapped.sort((a, b) => ((b.swappedOut || 0) - (b.swappedIn || 0)) - ((a.swappedOut || 0) - (a.swappedIn || 0))).slice(0, top)
        .map(s => [name(s), s.swappedOut || 0, s.swappedIn || 0]), ['song', 'off', 'on']);
    }
    console.log('  On cards vs played:');
    table(list.sort((a, b) => (b.onCards || 0) - (a.onCards || 0)).slice(0, top)
      .map(s => [name(s), s.onCards || 0, s.played || 0, s.added || 0]), ['song', 'on cards', 'played', 'added']);
  }
}

(async () => {
  if (doFetch) file = await fetchStats();
  if (!file) { console.error('Nothing to read. Use --fetch, or pass a pick-stats.json file. --help for usage.'); process.exit(1); }
  report(JSON.parse(fs.readFileSync(file, 'utf8')));
})();
