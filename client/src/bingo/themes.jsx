// Bingo Night theme packs: the LOOK of a theme night.
//
// The card always reads as a real bingo card (B-I-N-G-O header, paper squares,
// ink daubs). A theme pack swaps its colors, the free-square art, a decoration
// above the card, and the art in the BINGO celebration. The song pool for each
// theme lives on the server (server/bingo-pools.js); the theme id ties the
// two together, and the host's choice is stored on the room so every player
// sees the same night.
//
// To add a theme night: add a pool to server/bingo-pools.js and an entry here
// with the same id. Anything left out falls back to CLASSIC.
import React from 'react';
import { Turkey, ChristmasDecor, LampInCrate } from './ChristmasArt.jsx';
import { Cassette, NeonSunset, Boombox } from './EightiesArt.jsx';
import { GasPump, DesertHighway, PackedCar } from './RoadTripArt.jsx';

// A plain star for the classic free square.
function FreeStar({ size = 48, color = '#E9B81E' }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <path d="M50 6 L61 37 L94 38 L68 58 L77 90 L50 71 L23 90 L32 58 L6 38 L39 37 Z"
        fill={color} stroke="#7A5A00" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}

// A row of hall-party bunting for the classic night.
function Bunting() {
  const colors = ['#2A5BD7', '#D7263D', '#E9B81E', '#2E9E4A', '#F08A1C'];
  const n = 13;
  return (
    <svg viewBox={`0 0 ${n * 30} 34`} preserveAspectRatio="none" width="100%" height="28" aria-hidden="true" style={{ display: 'block' }}>
      <path d={`M0 3 Q${n * 15} 14 ${n * 30} 3`} stroke="#8A6A50" strokeWidth="2" fill="none" />
      {Array.from({ length: n }).map((_, i) => {
        const x = i * 30 + 3;
        const sag = 3 + Math.sin((i / (n - 1)) * Math.PI) * 5;
        return <path key={i} d={`M${x} ${sag} L${x + 24} ${sag} L${x + 12} ${sag + 22} Z`} fill={colors[i % colors.length]} />;
      })}
    </svg>
  );
}

export const CLASSIC = {
  id: 'classic',
  label: 'Classic Party Hits',
  title: 'Bingo Night',
  card: {
    frame: '#1E3A7B',          // card border / background behind squares
    frameEdge: '#F4EAD0',      // thin rim around the frame
    header: ['#2A5BD7', '#D7263D', '#7A3FB0', '#2E9E4A', '#E06A10'], // B I N G O column colors (white letters stay readable on each)
    headerInk: '#FFFFFF',
    paper: '#FFFDF4',
    ink: '#1C1A17',
    freeBg: '#FFF4CC',
    winGlow: '#E9B81E',
  },
  daubers: ['#D7263D', '#2A5BD7', '#2E9E4A', '#9B3FD1', '#F08A1C'],
  FreeSquare: ({ size }) => <FreeStar size={size} />,
  freeLabel: 'FREE',
  freeInfo: "The free square counts for every line it's in.",
  Decor: Bunting,
  Celebrate: ({ size }) => <FreeStar size={size} />,
};

export const CHRISTMAS = {
  id: 'christmas',
  label: 'Christmas',
  title: 'Christmas Bingo Night',
  card: {
    frame: '#B5222B',
    frameEdge: '#F6ECD4',
    header: ['#FFFFFF', '#F7D27A', '#FFFFFF', '#F7D27A', '#FFFFFF'],
    headerInk: '#7E1419',
    paper: '#FBF4E2',
    ink: '#2B1A10',
    freeBg: '#143D24',
    winGlow: '#F7D27A',
    headerBg: '#7E1419',
  },
  daubers: ['#B5222B', '#1F5A35', '#2F6FD0', '#B8913A', '#7A2E8C'],
  FreeSquare: ({ size }) => <Turkey size={size} />,
  freeLabel: 'FREE',
  freeInfo: "The neighbor's hounds got to the turkey before dinner. It's a free square, so it counts for every line.",
  Decor: ChristmasDecor,
  Celebrate: ({ size }) => <LampInCrate size={size} />,
};

export const EIGHTIES = {
  id: 'eighties',
  label: '80s Night',
  title: '80s Bingo Night',
  card: {
    frame: '#1A0F33',          // midnight purple, like the sunset sky
    frameEdge: '#FF3EA5',      // hot-pink neon rim
    header: ['#FF3EA5', '#27E1F2', '#FFE66B', '#7CFF6B', '#FF7A3D'], // neon letters on the dark header bar
    headerInk: '#1A0F33',
    headerBg: '#100822',
    paper: '#FFFDF4',
    ink: '#1C1A17',
    freeBg: '#2A2238',
    winGlow: '#27E1F2',
  },
  daubers: ['#FF3EA5', '#27E1F2', '#7CFF6B', '#9B3FD1', '#FF7A3D'],
  FreeSquare: ({ size }) => <Cassette size={size} />,
  freeLabel: 'FREE',
  freeInfo: "Somebody's mixtape. It's a free square, so it counts for every line.",
  Decor: () => <NeonSunset height={80} />,
  Celebrate: ({ size }) => <Boombox size={size} />,
};

export const ROADTRIP = {
  id: 'roadtrip',
  label: 'Road Trip',
  title: 'Road Trip Bingo',
  byArtist: true,             // squares are artists (server: matchBy 'artist')
  card: {
    frame: '#A8432A',          // red rock
    frameEdge: '#F3DDB3',      // desert sand rim
    header: ['#FFFFFF', '#FFD447', '#FFFFFF', '#FFD447', '#FFFFFF'], // highway-sign letters
    headerInk: '#1E6B47',
    headerBg: '#1E6B47',       // highway-sign green
    paper: '#FFFBF0',
    ink: '#2A1A10',
    freeBg: '#1E6B47',
    winGlow: '#FFD447',
  },
  daubers: ['#D2462B', '#1E6B47', '#2F6FD0', '#E0A21B', '#7A3FB0'],
  FreeSquare: ({ size }) => <GasPump size={size} />,
  freeLabel: 'FREE',
  freeInfo: "Gas stop! It's a free square, so it counts for every line.",
  Decor: () => <DesertHighway height={80} />,
  Celebrate: ({ size }) => <PackedCar size={size} />,
};

export const BINGO_THEMES = { classic: CLASSIC, christmas: CHRISTMAS, eighties: EIGHTIES, roadtrip: ROADTRIP };
export const BINGO_THEME_LIST = Object.values(BINGO_THEMES).map(t => ({ id: t.id, label: t.label }));

export function getBingoTheme(id) {
  const t = BINGO_THEMES[id] || CLASSIC;
  return { ...CLASSIC, ...t, card: { ...CLASSIC.card, ...t.card } };
}
