// Christmas event song pool (songs, not artists).
//
// Each card holds 24 of these + the turkey center square, so with ~45 songs
// every card has a little over half the pool. That keeps hits coming often
// enough for a family evening, and leaves ~20 off-card songs to swap in.
//
// `short` is what fits on a bingo square on a phone. `aliases` are the extra
// title spellings a recognizer (AudD / Spotify) may report; matching is by
// normalized title, so any artist's version counts.

const XMAS_SONGS = [
  { id: 'aiwfc',      title: 'All I Want for Christmas Is You', short: 'All I Want for Christmas Is You', artist: 'Mariah Carey' },
  { id: 'jbrock',     title: 'Jingle Bell Rock', short: 'Jingle Bell Rock', artist: 'Bobby Helms' },
  { id: 'rockin',     title: "Rockin' Around the Christmas Tree", short: "Rockin' Around the Christmas Tree", artist: 'Brenda Lee',
    aliases: ['rocking around the christmas tree'] },
  { id: 'lastxmas',   title: 'Last Christmas', short: 'Last Christmas', artist: 'Wham!' },
  { id: 'feliz',      title: 'Feliz Navidad', short: 'Feliz Navidad', artist: 'José Feliciano' },
  { id: 'wonderful',  title: "It's the Most Wonderful Time of the Year", short: 'Most Wonderful Time of the Year', artist: 'Andy Williams',
    aliases: ['the most wonderful time of the year', 'most wonderful time of the year'] },
  { id: 'hollyjolly', title: 'A Holly Jolly Christmas', short: 'Holly Jolly Christmas', artist: 'Burl Ives',
    aliases: ['holly jolly christmas'] },
  { id: 'beginning',  title: "It's Beginning to Look a Lot Like Christmas", short: 'Beginning to Look a Lot Like Christmas', artist: 'Michael Bublé',
    aliases: ['its beginning to look a lot like christmas', 'beginning to look a lot like christmas', 'it s beginning to look a lot like christmas'] },
  { id: 'letitsnow',  title: 'Let It Snow! Let It Snow! Let It Snow!', short: 'Let It Snow!', artist: 'Dean Martin',
    aliases: ['let it snow'] },
  { id: 'whitexmas',  title: 'White Christmas', short: 'White Christmas', artist: 'Bing Crosby' },
  { id: 'xmassong',   title: 'The Christmas Song (Chestnuts Roasting on an Open Fire)', short: 'The Christmas Song (Chestnuts)', artist: 'Nat King Cole',
    aliases: ['christmas song', 'chestnuts roasting on an open fire', 'christmas song merry christmas to you'] },
  { id: 'merrylittle',title: 'Have Yourself a Merry Little Christmas', short: 'Have Yourself a Merry Little Christmas', artist: 'Judy Garland' },
  { id: 'santacomin', title: "Santa Claus Is Comin' to Town", short: "Santa Claus Is Comin' to Town", artist: 'Bruce Springsteen',
    aliases: ['santa claus is coming to town'] },
  { id: 'sleighride', title: 'Sleigh Ride', short: 'Sleigh Ride', artist: 'The Ronettes' },
  { id: 'winterwond', title: 'Winter Wonderland', short: 'Winter Wonderland', artist: 'Darlene Love' },
  { id: 'silverbells',title: 'Silver Bells', short: 'Silver Bells', artist: 'Bing Crosby' },
  { id: 'bluexmas',   title: 'Blue Christmas', short: 'Blue Christmas', artist: 'Elvis Presley' },
  { id: 'runrudolph', title: 'Run Rudolph Run', short: 'Run Rudolph Run', artist: 'Chuck Berry',
    aliases: ['run run rudolph'] },
  { id: 'rudolph',    title: 'Rudolph the Red-Nosed Reindeer', short: 'Rudolph the Red-Nosed Reindeer', artist: 'Gene Autry' },
  { id: 'frosty',     title: 'Frosty the Snowman', short: 'Frosty the Snowman', artist: 'Gene Autry' },
  { id: 'jinglebells',title: 'Jingle Bells', short: 'Jingle Bells', artist: 'Frank Sinatra' },
  { id: 'herecomes',  title: 'Here Comes Santa Claus', short: 'Here Comes Santa Claus', artist: 'Gene Autry',
    aliases: ['here comes santa claus right down santa claus lane'] },
  { id: 'homeforxmas',title: "I'll Be Home for Christmas", short: "I'll Be Home for Christmas", artist: 'Bing Crosby' },
  { id: 'babycold',   title: "Baby, It's Cold Outside", short: "Baby, It's Cold Outside", artist: 'Dean Martin' },
  { id: 'santababy',  title: 'Santa Baby', short: 'Santa Baby', artist: 'Eartha Kitt' },
  { id: 'wonderfulxt',title: 'Wonderful Christmastime', short: 'Wonderful Christmastime', artist: 'Paul McCartney' },
  { id: 'happyxmas',  title: 'Happy Xmas (War Is Over)', short: 'Happy Xmas (War Is Over)', artist: 'John Lennon',
    aliases: ['happy xmas', 'happy christmas war is over'] },
  { id: 'theyknow',   title: "Do They Know It's Christmas?", short: "Do They Know It's Christmas?", artist: 'Band Aid' },
  { id: 'merryevery', title: 'Merry Christmas Everyone', short: 'Merry Christmas Everyone', artist: "Shakin' Stevens" },
  { id: 'underneath', title: 'Underneath the Tree', short: 'Underneath the Tree', artist: 'Kelly Clarkson' },
  { id: 'mistletoe',  title: 'Mistletoe', short: 'Mistletoe', artist: 'Justin Bieber' },
  { id: 'babyplease', title: 'Christmas (Baby Please Come Home)', short: 'Christmas (Baby Please Come Home)', artist: 'Darlene Love' },
  { id: 'saintnick',  title: 'Little Saint Nick', short: 'Little Saint Nick', artist: 'The Beach Boys' },
  { id: 'grinch',     title: "You're a Mean One, Mr. Grinch", short: "You're a Mean One, Mr. Grinch", artist: 'Thurl Ravenscroft',
    aliases: ['mr grinch'] },
  { id: 'silentnight',title: 'Silent Night', short: 'Silent Night', artist: 'Bing Crosby' },
  { id: 'holynight',  title: 'O Holy Night', short: 'O Holy Night', artist: 'Josh Groban',
    aliases: ['oh holy night'] },
  { id: 'joyworld',   title: 'Joy to the World', short: 'Joy to the World', artist: 'Nat King Cole' },
  { id: 'deckhalls',  title: 'Deck the Halls', short: 'Deck the Halls', artist: 'Nat King Cole',
    aliases: ['deck the hall'] },
  { id: 'drummerboy', title: 'The Little Drummer Boy', short: 'Little Drummer Boy', artist: 'Bing Crosby & David Bowie',
    aliases: ['little drummer boy', 'peace on earth little drummer boy'] },
  { id: 'carolbells', title: 'Carol of the Bells', short: 'Carol of the Bells', artist: 'Pentatonix' },
  { id: 'hark',       title: 'Hark! The Herald Angels Sing', short: 'Hark! The Herald Angels Sing', artist: 'Mariah Carey' },
  { id: 'treefarm',   title: 'Christmas Tree Farm', short: 'Christmas Tree Farm', artist: 'Taylor Swift' },
  { id: 'santatell',  title: 'Santa Tell Me', short: 'Santa Tell Me', artist: 'Ariana Grande' },
  { id: 'stepinto',   title: 'Step Into Christmas', short: 'Step Into Christmas', artist: 'Elton John' },
  { id: 'pleasecome', title: 'Please Come Home for Christmas', short: 'Please Come Home for Christmas', artist: 'Eagles' },
];

// Normalize a title for comparison: strip accents, apostrophes, punctuation,
// a leading "the", and collapse whitespace.
function normTitle(str) {
  let s = (str || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.startsWith('the ')) s = s.slice(4);
  return s;
}

// Every normalized form a played title could reasonably match on: the whole
// title, the title with any "(...)"/"[...]" removed, and the title cut at a
// " - " suffix ("White Christmas - Remastered 2019").
function titleCandidates(title) {
  const raw = String(title || '');
  const noDash = raw.split(/\s[-–—]\s/)[0];
  const forms = [raw, noDash, raw.replace(/[(\[][^)\]]*[)\]]/g, ' '), noDash.replace(/[(\[][^)\]]*[)\]]/g, ' ')];
  return [...new Set(forms.map(normTitle).filter(Boolean))];
}

const INDEX = new Map(); // normalized title → song id
for (const song of XMAS_SONGS) {
  const keys = [song.title, ...(song.aliases || [])];
  for (const k of keys) {
    for (const c of titleCandidates(k)) {
      // Never index a bare "christmas" (Darlene Love's parenthetical strips to it).
      if (c === 'christmas') continue;
      if (!INDEX.has(c)) INDEX.set(c, song.id);
    }
  }
}

// Find the pool song a detected title belongs to, or null.
function matchXmasSong(title) {
  for (const c of titleCandidates(title)) {
    if (INDEX.has(c)) return XMAS_SONGS.find(s => s.id === INDEX.get(c)) || null;
  }
  return null;
}

module.exports = { XMAS_SONGS, matchXmasSong, normTitle };
