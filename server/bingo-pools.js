// Bingo Night — song pools, one per theme night.
//
// A theme night is a song pool here (server: what goes on cards + how a played
// title is matched) plus a look on the client (client/src/bingo/themes.jsx:
// card colors, free-square art, decorations). The theme id ties the two
// together; add a night by adding a pool here and a look there.
//
// Each card holds 24 songs + the FREE center, so a pool of ~45 puts a little
// over half the pool on every card: hits come often enough for a party, and
// ~20 off-card songs are left to swap in.
//
// `short` is what fits on a square on a phone. `aliases` are extra title
// spellings a recognizer (AudD / Spotify) may report. Matching is by
// normalized TITLE, so any artist's version of the song counts.

const FREE = 'FREE';

const CLASSIC = [
  { id: 'dontstopbel', title: "Don't Stop Believin'", artist: 'Journey', aliases: ['dont stop believing'] },
  { id: 'sweetcar',    title: 'Sweet Caroline', artist: 'Neil Diamond' },
  { id: 'dancingq',    title: 'Dancing Queen', artist: 'ABBA' },
  { id: 'billiejean',  title: 'Billie Jean', artist: 'Michael Jackson' },
  { id: 'wannadance',  title: 'I Wanna Dance with Somebody', artist: 'Whitney Houston',
    aliases: ['i wanna dance with somebody who loves me', 'i want to dance with somebody'] },
  { id: 'prayer',      title: "Livin' on a Prayer", artist: 'Bon Jovi', aliases: ['living on a prayer'] },
  { id: 'september',   title: 'September', artist: 'Earth, Wind & Fire' },
  { id: 'uptown',      title: 'Uptown Funk', artist: 'Mark Ronson ft. Bruno Mars' },
  { id: 'shutupdance', title: 'Shut Up and Dance', artist: 'Walk the Moon' },
  { id: 'brightside',  title: 'Mr. Brightside', artist: 'The Killers', aliases: ['mr brightside', 'mister brightside'] },
  { id: 'heyya',       title: 'Hey Ya!', artist: 'OutKast' },
  { id: 'girlsfun',    title: 'Girls Just Want to Have Fun', artist: 'Cyndi Lauper', aliases: ['girls just wanna have fun'] },
  { id: 'dontstopme',  title: "Don't Stop Me Now", artist: 'Queen' },
  { id: 'bohemian',    title: 'Bohemian Rhapsody', artist: 'Queen' },
  { id: 'twistshout',  title: 'Twist and Shout', artist: 'The Beatles' },
  { id: 'respect',     title: 'Respect', artist: 'Aretha Franklin' },
  { id: 'stayin',      title: "Stayin' Alive", artist: 'Bee Gees', aliases: ['staying alive'] },
  { id: 'ymca',        title: 'Y.M.C.A.', artist: 'Village People', aliases: ['ymca'] },
  { id: 'celebration', title: 'Celebration', artist: 'Kool & The Gang' },
  { id: 'loveshack',   title: 'Love Shack', artist: "The B-52's" },
  { id: 'footloose',   title: 'Footloose', artist: 'Kenny Loggins' },
  { id: 'gotfeeling',  title: 'I Gotta Feeling', artist: 'Black Eyed Peas' },
  { id: 'wakemeup',    title: 'Wake Me Up Before You Go-Go', artist: 'Wham!', aliases: ['wake me up before you go go'] },
  { id: 'cantstop',    title: "Can't Stop the Feeling!", artist: 'Justin Timberlake' },
  { id: 'shakeitoff',  title: 'Shake It Off', artist: 'Taylor Swift' },
  { id: 'single',      title: 'Single Ladies (Put a Ring on It)', short: 'Single Ladies', artist: 'Beyoncé', aliases: ['single ladies'] },
  { id: 'crazylove',   title: 'Crazy in Love', artist: 'Beyoncé' },
  { id: 'hips',        title: "Hips Don't Lie", artist: 'Shakira' },
  { id: 'wannabe',     title: 'Wannabe', artist: 'Spice Girls' },
  { id: 'babyone',     title: '...Baby One More Time', short: 'Baby One More Time', artist: 'Britney Spears' },
  { id: 'byebye',      title: 'Bye Bye Bye', artist: '*NSYNC' },
  { id: 'sweetchild',  title: "Sweet Child o' Mine", artist: "Guns N' Roses", aliases: ['sweet child of mine'] },
  { id: 'allnight',    title: 'You Shook Me All Night Long', artist: 'AC/DC' },
  { id: 'poursugar',   title: 'Pour Some Sugar on Me', artist: 'Def Leppard' },
  { id: 'africa',      title: 'Africa', artist: 'Toto' },
  { id: 'takeonme',    title: 'Take On Me', artist: 'a-ha' },
  { id: 'eclipse',     title: 'Total Eclipse of the Heart', artist: 'Bonnie Tyler' },
  { id: 'survive',     title: 'I Will Survive', artist: 'Gloria Gaynor' },
  { id: 'browneyed',   title: 'Brown Eyed Girl', artist: 'Van Morrison' },
  { id: 'buttercup',   title: 'Build Me Up Buttercup', artist: 'The Foundations' },
  { id: 'partyusa',    title: 'Party in the U.S.A.', artist: 'Miley Cyrus', aliases: ['party in the usa'] },
  { id: 'rollingdeep', title: 'Rolling in the Deep', artist: 'Adele' },
  { id: 'blinding',    title: 'Blinding Lights', artist: 'The Weeknd' },
  { id: 'levitating',  title: 'Levitating', artist: 'Dua Lipa' },
  { id: 'badromance',  title: 'Bad Romance', artist: 'Lady Gaga' },
];

// Christmas pool — carried over from the 2026 /xmas build (PR #3, closed).
const CHRISTMAS = [
  { id: 'aiwfc',       title: 'All I Want for Christmas Is You', artist: 'Mariah Carey' },
  { id: 'jbrock',      title: 'Jingle Bell Rock', artist: 'Bobby Helms' },
  { id: 'rockin',      title: "Rockin' Around the Christmas Tree", artist: 'Brenda Lee', aliases: ['rocking around the christmas tree'] },
  { id: 'lastxmas',    title: 'Last Christmas', artist: 'Wham!' },
  { id: 'feliz',       title: 'Feliz Navidad', artist: 'José Feliciano' },
  { id: 'wonderful',   title: "It's the Most Wonderful Time of the Year", short: 'Most Wonderful Time of the Year', artist: 'Andy Williams',
    aliases: ['the most wonderful time of the year', 'most wonderful time of the year'] },
  { id: 'hollyjolly',  title: 'A Holly Jolly Christmas', short: 'Holly Jolly Christmas', artist: 'Burl Ives', aliases: ['holly jolly christmas'] },
  { id: 'beginning',   title: "It's Beginning to Look a Lot Like Christmas", short: 'Beginning to Look a Lot Like Christmas', artist: 'Michael Bublé',
    aliases: ['beginning to look a lot like christmas'] },
  { id: 'letitsnow',   title: 'Let It Snow! Let It Snow! Let It Snow!', short: 'Let It Snow!', artist: 'Dean Martin', aliases: ['let it snow'] },
  { id: 'whitexmas',   title: 'White Christmas', artist: 'Bing Crosby' },
  { id: 'xmassong',    title: 'The Christmas Song (Chestnuts Roasting on an Open Fire)', short: 'The Christmas Song (Chestnuts)', artist: 'Nat King Cole',
    aliases: ['christmas song', 'chestnuts roasting on an open fire', 'christmas song merry christmas to you'] },
  { id: 'merrylittle', title: 'Have Yourself a Merry Little Christmas', artist: 'Judy Garland' },
  { id: 'santacomin',  title: "Santa Claus Is Comin' to Town", artist: 'Bruce Springsteen', aliases: ['santa claus is coming to town'] },
  { id: 'sleighride',  title: 'Sleigh Ride', artist: 'The Ronettes' },
  { id: 'winterwond',  title: 'Winter Wonderland', artist: 'Darlene Love' },
  { id: 'silverbells', title: 'Silver Bells', artist: 'Bing Crosby' },
  { id: 'bluexmas',    title: 'Blue Christmas', artist: 'Elvis Presley' },
  { id: 'runrudolph',  title: 'Run Rudolph Run', artist: 'Chuck Berry', aliases: ['run run rudolph'] },
  { id: 'rudolph',     title: 'Rudolph the Red-Nosed Reindeer', artist: 'Gene Autry' },
  { id: 'frosty',      title: 'Frosty the Snowman', artist: 'Gene Autry' },
  { id: 'jinglebells', title: 'Jingle Bells', artist: 'Frank Sinatra' },
  { id: 'herecomes',   title: 'Here Comes Santa Claus', artist: 'Gene Autry', aliases: ['here comes santa claus right down santa claus lane'] },
  { id: 'homeforxmas', title: "I'll Be Home for Christmas", artist: 'Bing Crosby' },
  { id: 'babycold',    title: "Baby, It's Cold Outside", artist: 'Dean Martin' },
  { id: 'santababy',   title: 'Santa Baby', artist: 'Eartha Kitt' },
  { id: 'wonderfulxt', title: 'Wonderful Christmastime', artist: 'Paul McCartney' },
  { id: 'happyxmas',   title: 'Happy Xmas (War Is Over)', artist: 'John Lennon', aliases: ['happy xmas', 'happy christmas war is over'] },
  { id: 'theyknow',    title: "Do They Know It's Christmas?", artist: 'Band Aid' },
  { id: 'merryevery',  title: 'Merry Christmas Everyone', artist: "Shakin' Stevens" },
  { id: 'underneath',  title: 'Underneath the Tree', artist: 'Kelly Clarkson' },
  { id: 'mistletoe',   title: 'Mistletoe', artist: 'Justin Bieber' },
  { id: 'babyplease',  title: 'Christmas (Baby Please Come Home)', artist: 'Darlene Love' },
  { id: 'saintnick',   title: 'Little Saint Nick', artist: 'The Beach Boys' },
  { id: 'grinch',      title: "You're a Mean One, Mr. Grinch", artist: 'Thurl Ravenscroft', aliases: ['mr grinch'] },
  { id: 'silentnight', title: 'Silent Night', artist: 'Bing Crosby' },
  { id: 'holynight',   title: 'O Holy Night', artist: 'Josh Groban', aliases: ['oh holy night'] },
  { id: 'joyworld',    title: 'Joy to the World', artist: 'Nat King Cole' },
  { id: 'deckhalls',   title: 'Deck the Halls', artist: 'Nat King Cole', aliases: ['deck the hall'] },
  { id: 'drummerboy',  title: 'The Little Drummer Boy', short: 'Little Drummer Boy', artist: 'Bing Crosby & David Bowie',
    aliases: ['little drummer boy', 'peace on earth little drummer boy'] },
  { id: 'carolbells',  title: 'Carol of the Bells', artist: 'Pentatonix' },
  { id: 'hark',        title: 'Hark! The Herald Angels Sing', artist: 'Mariah Carey' },
  { id: 'treefarm',    title: 'Christmas Tree Farm', artist: 'Taylor Swift' },
  { id: 'santatell',   title: 'Santa Tell Me', artist: 'Ariana Grande' },
  { id: 'stepinto',    title: 'Step Into Christmas', artist: 'Elton John' },
  { id: 'pleasecome',  title: 'Please Come Home for Christmas', artist: 'Eagles' },
  // Added 2026-12-26: heard repeatedly at the 2026-12-25 game night but not on the list.
  { id: 'thisxmas',    title: 'This Christmas', artist: 'Donny Hathaway' },
  { id: 'xmastimehere',title: 'Christmas Time Is Here', artist: 'Vince Guaraldi Trio' },
  { id: 'fairytale',   title: 'Fairytale of New York', artist: 'The Pogues' },
  { id: 'drivinghome', title: 'Driving Home for Christmas', artist: 'Chris Rea' },
  { id: 'mele',        title: 'Mele Kalikimaka', artist: 'Bing Crosby', aliases: ['mele kalikimaka merry christmas'] },
  { id: 'hardcandy',   title: 'Hard Candy Christmas', artist: 'Dolly Parton' },
];

const EIGHTIES = [
  { id: 'takeonme',   title: 'Take On Me', artist: 'a-ha' },
  { id: 'billiejean', title: 'Billie Jean', artist: 'Michael Jackson' },
  { id: 'girlsfun',   title: 'Girls Just Want to Have Fun', artist: 'Cyndi Lauper', aliases: ['girls just wanna have fun'] },
  { id: 'prayer',     title: "Livin' on a Prayer", artist: 'Bon Jovi', aliases: ['living on a prayer'] },
  { id: 'dontstopbel',title: "Don't Stop Believin'", artist: 'Journey', aliases: ['dont stop believing'] },
  { id: 'sweetchild', title: "Sweet Child o' Mine", artist: "Guns N' Roses", aliases: ['sweet child of mine'] },
  { id: 'wakemeup',   title: 'Wake Me Up Before You Go-Go', artist: 'Wham!', aliases: ['wake me up before you go go'] },
  { id: 'footloose',  title: 'Footloose', artist: 'Kenny Loggins' },
  { id: 'africa',     title: 'Africa', artist: 'Toto' },
  { id: 'eclipse',    title: 'Total Eclipse of the Heart', artist: 'Bonnie Tyler' },
  { id: 'likevirgin', title: 'Like a Virgin', artist: 'Madonna' },
  { id: 'thriller',   title: 'Thriller', artist: 'Michael Jackson' },
  { id: 'beatit',     title: 'Beat It', artist: 'Michael Jackson' },
  { id: 'everybreath',title: 'Every Breath You Take', artist: 'The Police' },
  { id: 'dontyou',    title: "Don't You (Forget About Me)", short: "Don't You Forget About Me", artist: 'Simple Minds',
    aliases: ['dont you forget about me'] },
  { id: 'tainted',    title: 'Tainted Love', artist: 'Soft Cell' },
  { id: 'jessie',     title: "Jessie's Girl", artist: 'Rick Springfield' },
  { id: 'tiger',      title: 'Eye of the Tiger', artist: 'Survivor' },
  { id: 'egyptian',   title: 'Walk Like an Egyptian', artist: 'The Bangles' },
  { id: 'eileen',     title: 'Come On Eileen', artist: 'Dexys Midnight Runners' },
  { id: 'hungry',     title: 'Hungry Like the Wolf', artist: 'Duran Duran' },
  { id: 'nevergonna', title: 'Never Gonna Give You Up', artist: 'Rick Astley' },
  { id: 'hereigo',    title: 'Here I Go Again', artist: 'Whitesnake' },
  { id: 'poursugar',  title: 'Pour Some Sugar on Me', artist: 'Def Leppard' },
  { id: 'rocknroll',  title: "I Love Rock 'n' Roll", artist: 'Joan Jett & the Blackhearts',
    aliases: ['i love rock and roll', 'i love rock n roll'] },
  { id: 'material',   title: 'Material Girl', artist: 'Madonna' },
  { id: 'karma',      title: 'Karma Chameleon', artist: 'Culture Club' },
  { id: 'pressure',   title: 'Under Pressure', artist: 'Queen & David Bowie' },
  { id: 'bitesdust',  title: 'Another One Bites the Dust', artist: 'Queen' },
  { id: 'stayorgo',   title: 'Should I Stay or Should I Go', artist: 'The Clash' },
  { id: 'ghostbust',  title: 'Ghostbusters', artist: 'Ray Parker Jr.' },
  { id: 'timeafter',  title: 'Time After Time', artist: 'Cyndi Lauper' },
  { id: 'careless',   title: 'Careless Whisper', artist: 'George Michael' },
  { id: 'purplerain', title: 'Purple Rain', artist: 'Prince' },
  { id: 'doves',      title: 'When Doves Cry', artist: 'Prince' },
  { id: 'wedding',    title: 'White Wedding', artist: 'Billy Idol' },
  { id: 'sweetdreams',title: 'Sweet Dreams (Are Made of This)', short: 'Sweet Dreams', artist: 'Eurythmics',
    aliases: ['sweet dreams are made of this'] },
  { id: 'spinme',     title: 'You Spin Me Round (Like a Record)', short: 'You Spin Me Round', artist: 'Dead or Alive',
    aliases: ['you spin me round like a record', 'you spin me right round'] },
  { id: 'safety',     title: 'The Safety Dance', short: 'Safety Dance', artist: 'Men Without Hats' },
  { id: 'luftballons',title: '99 Luftballons', artist: 'Nena', aliases: ['99 red balloons', 'neunundneunzig luftballons'] },
  { id: 'danger',     title: 'Danger Zone', artist: 'Kenny Loggins' },
  { id: 'stelmo',     title: "St. Elmo's Fire (Man in Motion)", short: "St. Elmo's Fire", artist: 'John Parr',
    aliases: ['st elmos fire', 'saint elmos fire', 'man in motion'] },
  { id: 'wannadance', title: 'I Wanna Dance with Somebody', artist: 'Whitney Houston',
    aliases: ['i wanna dance with somebody who loves me', 'i want to dance with somebody'] },
  { id: 'likeprayer', title: 'Like a Prayer', artist: 'Madonna' },
  { id: 'downunder',  title: 'Down Under', artist: 'Men at Work' },
  // Added 2026-12-26: heard at the 2026-12-25 game night but not on the list.
  { id: 'summer69',   title: "Summer of '69", artist: 'Bryan Adams', aliases: ['summer of 69'] },
  { id: 'dancingdark',title: 'Dancing in the Dark', artist: 'Bruce Springsteen' },
  { id: 'howwill',    title: 'How Will I Know', artist: 'Whitney Houston' },
  { id: 'true',       title: 'True', artist: 'Spandau Ballet' },
];

// Road Trip — added 2026-12-26 for Dre's SLC → Las Vegas drive. Road and
// driving songs plus all-ages car sing-alongs (kids in the car: clean picks),
// with a few Las Vegas and Utah-band nods.
const ROADTRIP = [
  { id: 'lifehighway', title: 'Life Is a Highway', artist: 'Rascal Flatts' },
  { id: 'ontheroad',   title: 'On the Road Again', artist: 'Willie Nelson' },
  { id: 'borntobewild',title: 'Born to Be Wild', artist: 'Steppenwolf' },
  { id: 'route66',     title: 'Route 66', artist: 'Chuck Berry', aliases: ['get your kicks on route 66'] },
  { id: 'vivavegas',   title: 'Viva Las Vegas', artist: 'Elvis Presley' },
  { id: 'fastcar',     title: 'Fast Car', artist: 'Tracy Chapman' },
  { id: 'everywhere',  title: "I've Been Everywhere", artist: 'Johnny Cash' },
  { id: 'countryroads',title: 'Take Me Home, Country Roads', short: 'Country Roads', artist: 'John Denver', aliases: ['country roads'] },
  { id: 'dontstopbel', title: "Don't Stop Believin'", artist: 'Journey', aliases: ['dont stop believing'] },
  { id: 'ownway',      title: 'Go Your Own Way', artist: 'Fleetwood Mac' },
  { id: 'freefallin',  title: "Free Fallin'", artist: 'Tom Petty', aliases: ['free falling'] },
  { id: 'holidayroad', title: 'Holiday Road', artist: 'Lindsey Buckingham' },
  { id: 'bluesky',     title: 'Mr. Blue Sky', artist: 'Electric Light Orchestra' },
  { id: 'herecomessun',title: 'Here Comes the Sun', artist: 'The Beatles' },
  { id: 'sendme',      title: 'Send Me on My Way', artist: 'Rusted Root' },
  { id: 'sunshine',    title: 'Walking on Sunshine', artist: 'Katrina & the Waves' },
  { id: '500miles',    title: "I'm Gonna Be (500 Miles)", short: '500 Miles', artist: 'The Proclaimers', aliases: ['500 miles', 'im gonna be 500 miles'] },
  { id: 'ventura',     title: 'Ventura Highway', artist: 'America' },
  { id: 'hitroad',     title: 'Hit the Road Jack', artist: 'Ray Charles' },
  { id: 'mountain',    title: "Ain't No Mountain High Enough", artist: 'Marvin Gaye & Tammi Terrell' },
  { id: 'wagonwheel',  title: 'Wagon Wheel', artist: 'Darius Rucker' },
  { id: 'oldtown',     title: 'Old Town Road', artist: 'Lil Nas X' },
  { id: 'africa',      title: 'Africa', artist: 'Toto' },
  { id: 'bohemian',    title: 'Bohemian Rhapsody', artist: 'Queen' },
  { id: 'brightside',  title: 'Mr. Brightside', artist: 'The Killers' },
  { id: 'thunder',     title: 'Thunder', artist: 'Imagine Dragons' },
  { id: 'everybodytalks', title: 'Everybody Talks', artist: 'Neon Trees' },
  { id: 'sweetcaroline',  title: 'Sweet Caroline', artist: 'Neil Diamond' },
  { id: 'september',   title: 'September', artist: 'Earth, Wind & Fire' },
  { id: 'dancingqueen',title: 'Dancing Queen', artist: 'ABBA' },
  { id: 'happy',       title: 'Happy', artist: 'Pharrell Williams' },
  { id: 'cantstop',    title: "Can't Stop the Feeling!", artist: 'Justin Timberlake' },
  { id: 'shutupdance', title: 'Shut Up and Dance', artist: 'Walk the Moon' },
  { id: 'bestday',     title: 'Best Day of My Life', artist: 'American Authors' },
  { id: 'riptide',     title: 'Riptide', artist: 'Vance Joy' },
  { id: 'hohey',       title: 'Ho Hey', artist: 'The Lumineers' },
  { id: 'wakemeup',    title: 'Wake Me Up', artist: 'Avicii' },
  { id: 'sunflower',   title: 'Sunflower', artist: 'Post Malone & Swae Lee' },
  { id: 'luckbelady',  title: 'Luck Be a Lady', artist: 'Frank Sinatra' },
  { id: 'radarlove',   title: 'Radar Love', artist: 'Golden Earring' },
  { id: 'drivemycar',  title: 'Drive My Car', artist: 'The Beatles' },
  { id: 'lowrider',    title: 'Low Rider', artist: 'War' },
  { id: 'graceland',   title: 'Graceland', artist: 'Paul Simon' },
  { id: 'cruise',      title: 'Cruise', artist: 'Florida Georgia Line' },
  { id: 'sweethome',   title: 'Sweet Home Alabama', artist: 'Lynyrd Skynyrd' },
];

const THEMES = {
  classic:   { id: 'classic',   label: 'Classic Party Hits', songs: CLASSIC },
  christmas: { id: 'christmas', label: 'Christmas',          songs: CHRISTMAS },
  eighties:  { id: 'eighties',  label: '80s Night',          songs: EIGHTIES },
  roadtrip:  { id: 'roadtrip',  label: 'Road Trip',          songs: ROADTRIP },
};
const DEFAULT_THEME = 'classic';

// Normalize a title for comparison: strip accents, apostrophes, punctuation,
// a leading "the", and collapse whitespace.
function normTitle(str) {
  let s = (str || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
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
// title, the title with any "(...)"/"[...]" removed ("(feat. X)", "(Remastered)"),
// and the title cut at a " - " suffix ("White Christmas - Remastered 2019").
function titleCandidates(title) {
  const raw = String(title || '');
  const noDash = raw.split(/\s[-–—]\s/)[0];
  const noParens = (s) => s.replace(/[(\[][^)\]]*[)\]]/g, ' ');
  const forms = [raw, noDash, noParens(raw), noParens(noDash)];
  return [...new Set(forms.map(normTitle).filter(Boolean))];
}

// Keys never indexed: too generic to identify one song
// (e.g. Darlene Love's "Christmas (Baby Please Come Home)" strips to "christmas").
const NEVER_INDEX = new Set(['christmas']);

// Spaces removed, so "snow man" and "snowman" compare equal.
const compact = (c) => c.replace(/ /g, '');

// Fuzzy fallback: word-overlap (Dice) score between two normalized titles.
// Only titles of 3+ words take part, so short generic titles ("Last Christmas",
// "Merry Christmas") can never be confused with one another.
const FUZZY_MIN_WORDS = 3;
const FUZZY_MIN_SCORE = 0.8;
function wordOverlap(a, b) {
  const A = new Set(a.split(' '));
  const B = new Set(b.split(' '));
  if (A.size < FUZZY_MIN_WORDS || B.size < FUZZY_MIN_WORDS) return 0;
  let common = 0;
  for (const w of A) if (B.has(w)) common++;
  return (2 * common) / (A.size + B.size);
}

const INDEXES = {};  // themeId → Map(normalized title → song id)
const COMPACT = {};  // themeId → Map(normalized title without spaces → song id)
const FUZZY = {};    // themeId → [{ key, id }] for the word-overlap fallback
for (const theme of Object.values(THEMES)) {
  const index = new Map();
  const compactIndex = new Map();
  const fuzzy = [];
  for (const song of theme.songs) {
    for (const k of [song.title, ...(song.aliases || [])]) {
      for (const c of titleCandidates(k)) {
        if (NEVER_INDEX.has(c)) continue;
        if (!index.has(c)) index.set(c, song.id);
        if (!compactIndex.has(compact(c))) compactIndex.set(compact(c), song.id);
        fuzzy.push({ key: c, id: song.id });
      }
    }
  }
  INDEXES[theme.id] = index;
  COMPACT[theme.id] = compactIndex;
  FUZZY[theme.id] = fuzzy;
}

function resolveTheme(themeId) {
  return THEMES[themeId] ? themeId : DEFAULT_THEME;
}

// The songs a client needs to draw cards and the host's mark list.
function getSongs(themeId) {
  return THEMES[resolveTheme(themeId)].songs.map(({ id, title, short, artist }) => ({
    id, title, short: short || title, artist,
  }));
}

function listThemes() {
  return Object.values(THEMES).map(({ id, label, songs }) => ({ id, label, songCount: songs.length }));
}

// Find the pool song a played title belongs to, or null.
// Tries, in order: exact normalized title, the same with spaces removed
// ("Frosty The Snow Man" = "Frosty the Snowman"), then a word-overlap fallback
// for garbled titles ("Here Comes Sant Right a Claus (Down Santa Claus Lane)").
function matchSong(themeId, title) {
  const id = resolveTheme(themeId);
  const byId = (songId) => THEMES[id].songs.find(s => s.id === songId) || null;
  const cands = titleCandidates(title).filter(c => !NEVER_INDEX.has(c));
  for (const c of cands) {
    if (INDEXES[id].has(c)) return byId(INDEXES[id].get(c));
  }
  for (const c of cands) {
    if (COMPACT[id].has(compact(c))) return byId(COMPACT[id].get(compact(c)));
  }
  let best = null;
  let bestScore = 0;
  for (const c of cands) {
    for (const { key, id: songId } of FUZZY[id]) {
      const score = wordOverlap(c, key);
      if (score > bestScore) { bestScore = score; best = songId; }
    }
  }
  return bestScore >= FUZZY_MIN_SCORE ? byId(best) : null;
}

// Match a title against any list of songs (used for songs added in a room's
// advanced setup, which aren't in a theme index). Same rules as matchSong.
function matchInSongs(songs, title) {
  if (!songs || !songs.length) return null;
  const cands = titleCandidates(title).filter(c => !NEVER_INDEX.has(c));
  const keyed = [];
  for (const song of songs) {
    for (const k of [song.title, ...(song.aliases || [])]) {
      for (const c of titleCandidates(k)) if (!NEVER_INDEX.has(c)) keyed.push({ key: c, song });
    }
  }
  for (const c of cands) { const hit = keyed.find(k => k.key === c); if (hit) return hit.song; }
  for (const c of cands) { const hit = keyed.find(k => compact(k.key) === compact(c)); if (hit) return hit.song; }
  let best = null, bestScore = 0;
  for (const c of cands) for (const k of keyed) {
    const score = wordOverlap(c, k.key);
    if (score > bestScore) { bestScore = score; best = k.song; }
  }
  return bestScore >= FUZZY_MIN_SCORE ? best : null;
}

module.exports = { FREE, DEFAULT_THEME, resolveTheme, getSongs, listThemes, matchSong, matchInSongs, normTitle };
