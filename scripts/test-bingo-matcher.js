// Checks server/bingo-pools.js matchSong() against real AudD titles from the
// 2026-12-25 Bingo Night. Run: node scripts/test-bingo-matcher.js
const { matchSong, getSongs, listThemes } = require('../server/bingo-pools');

// [theme, AudD title, expected song id or null]
const CASES = [
  // On the Christmas list
  ['christmas', "Do They Know It's Christmas?", 'any'],
  ['christmas', 'Happy Xmas (War is Over)', 'any'],
  ['christmas', 'Blue Christmas', 'any'],
  ['christmas', 'Joy to the World', 'any'],
  ['christmas', 'Frosty The Snow Man', 'frosty'],                       // space bug
  ['christmas', 'Here Comes Sant Right a Claus (Down Santa Claus Lane)', 'herecomes'], // garbled
  ['christmas', "Rockin' Around The Christmas Tree - Single Version", 'any'],
  ['christmas', 'Let It Snow! Let It Snow! Let It Snow!', 'letitsnow'],
  // Not on the Christmas list: must stay unmatched (no false daubs)
  ['christmas', 'Merry Christmas Darling (Spotify Singles Holiday)', null],
  ['christmas', 'Merry Christmas, Happy Holidays', null],
  ['christmas', 'Holiday Road', null],
  ['christmas', 'Where Are You Christmas?', null],
  ['christmas', 'Like It\'s Christmas', null],
  ['christmas', 'Santa, Can’t You Hear Me', null],
  ['christmas', 'TRUE', null],
  ['christmas', 'Christmas', null],
  // 80s
  ['eighties', 'Take on Me', 'any'],
  ['eighties', 'Summer Of \'69', 'summer69'],
  ['christmas', 'Mele Kalikimaka (Merry Christmas)', 'mele'],
  ['christmas', 'This Christmas', 'thisxmas'],
  ['eighties', 'TRUE', 'true'],
];

let fail = 0;
for (const [theme, title, want] of CASES) {
  const got = matchSong(theme, title);
  const ok = want === 'any' ? !!got : want === null ? !got : got && got.id === want;
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} [${theme}] "${title}" -> ${got ? got.id : 'none'}${ok ? '' : ` (wanted ${want})`}`);
}

// Every list title must match itself, in its own theme.
for (const { id: theme } of listThemes()) {
  for (const s of getSongs(theme)) {
    const got = matchSong(theme, s.title);
    if (!got || got.id !== s.id) { fail++; console.log(`FAIL [${theme}] own title "${s.title}" -> ${got ? got.id : 'none'}`); }
  }
}

console.log(fail ? `\n${fail} failure(s)` : '\nall passed');
process.exit(fail ? 1 : 0);
