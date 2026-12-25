// Single source of truth for game-mode copy, shared between HomeScreen.jsx
// (host picking a mode) and LobbyScreen.jsx (players seeing what mode the
// host picked) — keeps the two descriptions from drifting out of sync.
export const GAME_MODES = {
  standard: {
    label: 'Standard',
    accent: 'var(--pb-gold)',
    description: 'Pick 5 songs or artists you predict will play. First to match wins.',
  },
  party: {
    label: 'Party',
    accent: 'var(--pb-aqua)',
    isNew: true,
    description: 'Fast and social. Pick artists from the playlist that’s actually playing, so your picks keep coming up. Everyone sees the pick board — but who picked each artist stays secret until it plays.',
  },
  newlywed: {
    label: 'Newlywed Bingo',
    accent: 'var(--pb-pink)',
    isNew: true,
    description: 'Pick 5 mains + 3 backups + 3 secret guesses. Sabotage opponents, earn wildcards.',
  },
  gongshow: {
    label: 'Gong Show Bingo',
    accent: 'var(--pb-orange)',
    isNew: true,
    description: "Pick 10 songs + 5 secret gong songs. Gong another player's pick to cancel their point — but duplicate gongers cancel each other and lose a point.",
  },
  bingo: {
    label: 'Bingo Night',
    accent: 'var(--pb-green-lt)',
    isNew: true,
    description: 'Classic bingo with a 5×5 card of songs. Trade songs you don’t like, then squares daub themselves as the songs play. Any line wins — and theme nights change the whole look.',
  },
  djbattle: {
    label: 'DJ Battle',
    accent: 'var(--pb-blue)',
    isNew: true,
    description: 'Host plays their own playlist. Players pick artists they think will play. Score when you guess right — host scores when nobody guesses their artist.',
  },
};
