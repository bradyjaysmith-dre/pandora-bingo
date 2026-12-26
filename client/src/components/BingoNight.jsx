// Bingo Night — classic 5x5 song bingo, church-basement style.
//
// Server side lives in server/game.js (gameMode 'bingo') + server/bingo-pools.js.
// Cards daub themselves: when a song is detected (mic / Spotify) or the host
// marks it, the server matches its title to the room's song pool and every
// card holding that song gets daubed. The look comes from the room's theme
// pack (client/src/bingo/themes.jsx), so every player sees the same night.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import socket from '../socket.js';
import { getBingoTheme } from '../bingo/themes.jsx';
import { playWin } from '../sounds.js';
import { T } from '../theme.js';

const CENTER = 12;
const LETTERS = ['B', 'I', 'N', 'G', 'O'];
const LINES = (() => {
  const l = [];
  for (let r = 0; r < 5; r++) l.push([0, 1, 2, 3, 4].map(c => r * 5 + c));
  for (let c = 0; c < 5; c++) l.push([0, 1, 2, 3, 4].map(r => r * 5 + c));
  l.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return l;
})();
const DAUBER_KEY = 'pandora_bingo_dauber';

// ── Helpers ─────────────────────────────────────────────────────────────────
export function useBingo(room) {
  const theme = getBingoTheme(room && room.bingoTheme);
  const songs = (room && room.bingoSongs) || [];
  const songsById = useMemo(() => new Map(songs.map(s => [s.id, s])), [songs]);
  const playedSongs = (room && room.playedSongs) || [];
  const ids = (s) => s.bingoIds || (s.bingoId ? [s.bingoId] : []);
  const called = new Set(playedSongs.flatMap(ids));
  // Called squares in the order they came up (first play of each).
  const calledOrder = [];
  const seen = new Set();
  playedSongs.forEach(s => ids(s).forEach(id => {
    if (!seen.has(id)) { seen.add(id); calledOrder.push(songsById.get(id)); }
  }));
  const unmatched = playedSongs.filter(s => !ids(s).length);
  // Artist themes (Road Trip): squares are artists, any song by them daubs.
  const byArtist = !!(room && room.bingoMatchBy === 'artist');
  const word = byArtist ? 'artist' : 'song';
  return { theme, songs, songsById, called, calledOrder: calledOrder.filter(Boolean), unmatched, byArtist, word, ids };
}

function winningLine(card, called) {
  if (!card) return null;
  return LINES.find(line => line.every(i => i === CENTER || called.has(card[i]))) || null;
}

function songsAway(card, called) {
  if (!card) return null;
  let best = 5;
  for (const line of LINES) {
    const miss = line.filter(i => i !== CENTER && !called.has(card[i])).length;
    if (miss < best) best = miss;
  }
  return best;
}

function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function ordinal(n) { return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`; }

function useNow(ms = 500) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

function useDauber(theme) {
  const [idx, setIdx] = useState(() => {
    try { return Number(localStorage.getItem(DAUBER_KEY)) || 0; } catch { return 0; }
  });
  const choose = (i) => { setIdx(i); try { localStorage.setItem(DAUBER_KEY, String(i)); } catch {} };
  return [theme.daubers[idx % theme.daubers.length], idx % theme.daubers.length, choose];
}

const btn = {
  appearance: 'none', border: 'none', cursor: 'pointer', fontFamily: T.fontBody, fontWeight: 800,
  minHeight: 48, borderRadius: 12, fontSize: 16, padding: '0 18px',
};

// ── The card ────────────────────────────────────────────────────────────────
export function BingoCard({ theme, card, songsById, called, winLine, canSwap, onTap, dauber, mini }) {
  const c = theme.card;
  const winSet = new Set(winLine || []);
  const Free = theme.FreeSquare;
  return (
    <div style={{
      background: c.frame, borderRadius: mini ? 10 : 16, padding: mini ? 5 : 8,
      boxShadow: mini ? 'none' : `0 0 0 3px ${c.frameEdge}, 0 12px 28px rgba(0,0,0,.5)`,
      margin: mini ? 0 : '8px 2px',
    }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: mini ? 3 : 5, marginBottom: mini ? 3 : 5 }}>
        {LETTERS.map((l, i) => (
          <div key={l} style={{
            textAlign: 'center', fontFamily: T.fontDisplay, fontSize: mini ? 12 : 26, lineHeight: 1.25,
            color: c.headerBg ? c.header[i] : c.headerInk,
            background: c.headerBg || c.header[i], borderRadius: mini ? 3 : 8,
          }}>{l}</div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: mini ? 3 : 5 }}>
        {card.map((id, i) => {
          const center = i === CENTER;
          const song = center ? null : songsById.get(id);
          const daubed = !center && called.has(id);
          const win = winSet.has(i);
          return (
            <button key={i} onClick={() => onTap && onTap(i)} disabled={!onTap || (center && canSwap)}
              aria-label={center ? `Free square` : `${song ? song.title : ''}${daubed ? ', called' : ''}`}
              style={{
                appearance: 'none', border: 'none', padding: mini ? 1 : 3, cursor: onTap ? 'pointer' : 'default',
                WebkitTapHighlightColor: 'transparent',
                position: 'relative', aspectRatio: mini ? '1 / 1' : '1 / 1.1', borderRadius: mini ? 3 : 7, overflow: 'hidden',
                background: center ? c.freeBg : c.paper,
                outline: win ? `3px solid ${c.winGlow}` : (canSwap && !center ? `2px dashed ${c.frame}` : 'none'), outlineOffset: -3,
                boxShadow: win ? `0 0 12px ${c.winGlow}` : 'inset 0 -2px 0 rgba(0,0,0,.12)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
              {center ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <Free size={mini ? 22 : 46} />
                  {!mini && <div style={{ fontFamily: T.fontLabel, color: c.winGlow, fontSize: 11, letterSpacing: 2, marginTop: -2 }}>{theme.freeLabel}</div>}
                </div>
              ) : (
                <span style={{
                  fontFamily: T.fontBody, fontWeight: 800, color: c.ink, lineHeight: 1.12, textAlign: 'center',
                  fontSize: mini ? 5.5 : 'clamp(9.5px, 2.75vw, 13px)', wordBreak: 'break-word', hyphens: 'auto',
                }}>{song ? song.short : '?'}</span>
              )}
              {daubed && (
                <span aria-hidden="true" style={{
                  position: 'absolute', inset: mini ? '8%' : '9%', borderRadius: '50%', pointerEvents: 'none',
                  background: `radial-gradient(circle, ${dauber}99 0 56%, ${dauber}66 60%, transparent 71%)`,
                  animation: mini ? 'none' : 'bnStamp .45s ease-out both',
                }} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Sheets (swap / square info) ─────────────────────────────────────────────
function Sheet({ theme, title, onClose, children }) {
  const c = theme.card;
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1500, background: 'rgba(0,0,0,.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: c.paper, color: c.ink, width: '100%', maxWidth: 560, maxHeight: '78vh', borderRadius: '18px 18px 0 0',
        display: 'flex', flexDirection: 'column', paddingBottom: 'env(safe-area-inset-bottom)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', padding: '12px 14px', borderBottom: '1px solid rgba(0,0,0,.12)' }}>
          <div style={{ flex: 1, fontFamily: T.fontDisplay, fontSize: 19, color: c.frame }}>{title}</div>
          <button onClick={onClose} style={{ ...btn, background: 'transparent', color: c.ink, minHeight: 44, padding: '0 10px', opacity: 0.7 }}>Close</button>
        </div>
        <div style={{ overflowY: 'auto', padding: '6px 10px 14px' }}>{children}</div>
      </div>
    </div>
  );
}

function SwapSheet({ theme, card, index, songs, songsById, called, onPick, onCustom, onClose, byArtist }) {
  const word = byArtist ? 'artist' : 'song';
  const current = songsById.get(card[index]);
  const onCard = new Set(card);
  const options = songs.filter(s => !onCard.has(s.id) && !called.has(s.id)).sort((a, b) => a.short.localeCompare(b.short));
  return (
    <Sheet theme={theme} title={`Trade this ${word}`} onClose={onClose}>
      <div style={{ fontSize: 15, margin: '6px 4px 10px', opacity: 0.8 }}>
        Swapping out <b>{current ? current.title : ''}</b>.
      </div>
      {onCustom && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontWeight: 800, margin: '0 4px 6px' }}>Put any {word} here</div>
          <SongSearch theme={theme} kind={byArtist ? 'artist' : 'track'} placeholder={byArtist ? 'Search any artist' : 'Search any song or artist'} onPick={onCustom} />
          <div style={{ fontWeight: 800, margin: '14px 4px 6px' }}>Or pick one from the list</div>
        </div>
      )}
      {options.map(s => (
        <button key={s.id} onClick={() => onPick(s.id)} style={{
          ...btn, display: 'block', width: '100%', textAlign: 'left', background: '#fff', color: theme.card.ink,
          marginBottom: 6, border: '1px solid rgba(0,0,0,.12)', padding: '8px 12px', minHeight: 52,
        }}>
          <div style={{ fontSize: 16 }}>{s.title}</div>
          {!byArtist && <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.65 }}>{s.artist} and others</div>}
        </button>
      ))}
      {!options.length && <div style={{ padding: 12 }}>No other songs left to swap in.</div>}
    </Sheet>
  );
}

function InfoSheet({ theme, song, called, onClose, byArtist }) {
  const Free = theme.FreeSquare;
  return (
    <Sheet theme={theme} title={song ? 'This square' : 'Free square'} onClose={onClose}>
      {song ? (
        <div style={{ padding: 6, fontSize: 16 }}>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{song.title}</div>
          <div style={{ opacity: 0.7, marginTop: 2 }}>{byArtist ? `Any song by ${song.title} counts, featured spots too.` : `Any version counts, like ${song.artist}'s.`}</div>
          {song.fact && (
            <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 10, background: 'rgba(0,0,0,.06)', fontSize: 15, lineHeight: 1.35 }}>
              <span style={{ fontWeight: 800 }}>Did you know? </span>{song.fact}
            </div>
          )}
          <div style={{ marginTop: 10, fontWeight: 800, color: theme.card.frame }}>
            {called.has(song.id) ? '✓ Called — daubed' : 'Not called yet'}
          </div>
        </div>
      ) : (
        <div style={{ padding: 6, fontSize: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
          <div style={{ background: theme.card.freeBg, borderRadius: 12, padding: 8, flexShrink: 0 }}><Free size={70} /></div>
          <div>{theme.freeInfo}</div>
        </div>
      )}
    </Sheet>
  );
}

// ── Song search (Apple's free catalog search, /api/itunes/search) ──────────
// Used by advanced setup: the host adds songs to the list, players put any
// song on a square. `dark` styles it for the app's dark screens.
export function SongSearch({ theme, placeholder, onPick, dark, kind = 'track' }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); return; }
    const my = ++seq.current;
    setLoading(true);
    const t = setTimeout(() => {
      fetch(`/api/itunes/search?q=${encodeURIComponent(term)}&type=${kind === 'artist' ? 'artist' : 'track'}`)
        .then(r => r.json())
        .then(list => {
          if (my !== seq.current) return;
          const rows = Array.isArray(list) ? list.slice(0, 10) : [];
          // Artist results come back as { name, id }; show them like songs.
          setResults(kind === 'artist' ? rows.map(a => ({ id: a.id, title: a.name, artist: a.name })) : rows);
        })
        .catch(() => { if (my === seq.current) setResults([]); })
        .finally(() => { if (my === seq.current) setLoading(false); });
    }, 350);
    return () => clearTimeout(t);
  }, [q]);
  const pick = (title, artist) => { onPick(title, artist); setQ(''); setResults([]); };
  const fg = dark ? T.cream : theme.card.ink;
  const rowBg = dark ? 'rgba(255,255,255,.06)' : '#fff';
  const border = dark ? '1px solid rgba(255,255,255,.15)' : '1px solid rgba(0,0,0,.12)';
  return (
    <div>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder || 'Search songs'}
        style={{ width: '100%', boxSizing: 'border-box', minHeight: 46, borderRadius: 10, border, padding: '0 12px',
          fontSize: 16, fontFamily: T.fontBody, background: dark ? 'rgba(0,0,0,.25)' : '#fff', color: fg }} />
      {loading && <div style={{ fontSize: 13, opacity: 0.6, margin: '6px 4px', color: fg }}>Searching…</div>}
      {results.map(r => (
        <button key={r.id} onClick={() => pick(r.title, r.artist)} style={{
          ...btn, display: 'block', width: '100%', textAlign: 'left', background: rowBg, color: fg,
          marginTop: 6, border, padding: '6px 12px', minHeight: 48,
        }}>
          <div style={{ fontSize: 15 }}>{r.title}</div>
          {kind !== 'artist' && <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.65 }}>{r.artist}</div>}
        </button>
      ))}
      {q.trim().length >= 2 && !loading && (
        <button onClick={() => pick(q.trim(), kind === 'artist' ? q.trim() : '')} style={{
          ...btn, display: 'block', width: '100%', textAlign: 'left', background: 'transparent', color: fg,
          marginTop: 6, border: '1px dashed rgba(127,127,127,.6)', padding: '6px 12px', minHeight: 44, fontSize: 14,
        }}>Use "{q.trim()}" as typed</button>
      )}
    </div>
  );
}

// Host, advanced setup: add songs to the room's list (lobby or swap time).
export function BingoPoolEditor({ room }) {
  const { theme, songs, byArtist, word } = useBingo(room);
  const added = songs.filter(s => s.custom);
  const onCards = new Set(room.players.flatMap(p => p.card || []));
  return (
    <div style={{ background: 'rgba(0,0,0,.2)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 14, padding: 12, margin: '12px 0', textAlign: 'left' }}>
      <div style={{ fontFamily: T.fontDisplay, fontSize: 18, color: T.cream }}>Add {word}s to the list</div>
      <div style={{ fontSize: 13, color: T.muted, margin: '2px 0 8px' }}>
        {songs.length} {word}s on the {theme.label} list{added.length ? `, ${added.length} added by you and the players` : ''}. Added {word}s can go on cards and get detected.
      </div>
      <SongSearch theme={theme} dark kind={byArtist ? 'artist' : 'track'} placeholder={`Search ${byArtist ? 'an artist' : 'a song'} to add`} onPick={(title, artist) => socket.emit('host:bingo_add_song', { title, artist })} />
      {added.length > 0 && (
        <div style={{ marginTop: 10 }}>
          {added.map(s => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderTop: '1px solid rgba(255,255,255,.08)' }}>
              <div style={{ flex: 1, minWidth: 0, color: T.cream, fontSize: 14 }}>
                <b>{s.title}</b> <span style={{ color: T.muted }}>{byArtist ? '' : `· ${s.artist}`}{s.addedBy === 'player' ? ' · a player' : ''}</span>
              </div>
              {!onCards.has(s.id) && (
                <button onClick={() => socket.emit('host:bingo_remove_song', { songId: s.id })} aria-label={`Remove ${s.title}`}
                  style={{ ...btn, minHeight: 36, padding: '0 10px', fontSize: 13, background: 'transparent', color: T.muted, border: '1px solid rgba(255,255,255,.2)' }}>
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } finally { document.body.removeChild(ta); }
  return Promise.resolve();
}

// Host, advanced setup: cards are locked; build the playlist, then start.
export function BingoPlaylistPrep({ room }) {
  const { songsById, byArtist, word } = useBingo(room);
  const [copied, setCopied] = useState(false);
  const counts = new Map();
  room.players.forEach(p => (p.card || []).forEach((id, i) => {
    if (i === CENTER) return;
    counts.set(id, (counts.get(id) || 0) + 1);
  }));
  const list = [...counts.entries()]
    .map(([id, n]) => ({ song: songsById.get(id), n }))
    .filter(x => x.song)
    .sort((a, b) => b.n - a.n || a.song.title.localeCompare(b.song.title));
  const text = list.map(x => byArtist ? x.song.title : `${x.song.title} — ${x.song.artist}`).join('\n');
  return (
    <div style={{ background: 'rgba(0,0,0,.2)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 14, padding: 12, margin: '12px 0', textAlign: 'left' }}>
      <div style={{ fontFamily: T.fontDisplay, fontSize: 20, color: T.cream }}>Set up your playlist</div>
      <div style={{ fontSize: 14, color: T.creamDim, margin: '4px 0 10px', lineHeight: 1.4 }}>
        Cards are locked. These {list.length} {word}s are on at least one card. {byArtist
          ? 'Put songs by them in your playlist (Spotify, Apple Music, whatever you are playing from), then start the music.'
          : 'Put them in your playlist (Spotify, Apple Music, whatever you are playing from), then start the music.'} {byArtist ? 'Artists' : 'Songs'} on more cards are listed first. Other songs won't hurt; they just can't daub.
      </div>
      <button onClick={() => copyText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}
        style={{ ...btn, width: '100%', background: 'rgba(255,255,255,.1)', color: T.cream, border: '1px solid rgba(255,255,255,.25)', marginBottom: 8 }}>
        {copied ? '✓ Copied' : `Copy the ${word} list`}
      </button>
      <div style={{ maxHeight: 280, overflowY: 'auto', borderRadius: 10, background: 'rgba(0,0,0,.2)', padding: '4px 10px' }}>
        {list.map(({ song, n }) => (
          <div key={song.id} style={{ display: 'flex', gap: 8, padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,.06)', fontSize: 14 }}>
            <div style={{ flex: 1, minWidth: 0, color: T.cream }}>
              <b>{song.title}</b> <span style={{ color: T.muted }}>{byArtist ? '' : `· ${song.artist}`}{song.custom ? ' · added' : ''}</span>
            </div>
            <div style={{ color: T.goldBright, fontWeight: 800, whiteSpace: 'nowrap' }}>{n} card{n === 1 ? '' : 's'}</div>
          </div>
        ))}
      </div>
      <button onClick={() => socket.emit('host:force_start')}
        style={{ ...btn, width: '100%', marginTop: 12, background: T.gold, color: T.ink, boxShadow: T.shadowGold }}>
        ▶ Start the music
      </button>
    </div>
  );
}

function Banner({ color, children }) {
  return (
    <div style={{
      background: color, color: '#fff', borderRadius: 14, padding: '10px 14px', margin: '10px 0', textAlign: 'center',
      boxShadow: '0 6px 16px rgba(0,0,0,.35)', border: '2px solid rgba(255,255,255,.22)',
    }}>{children}</div>
  );
}

// ── Now playing + every song played ─────────────────────────────────────────
// The last song heard (detected or marked), whether or not it's on the cards,
// with a button to see every song played so far.
function NowPlaying({ room, onShowAll }) {
  const { songsById, ids, byArtist } = useBingo(room);
  const played = room.playedSongs || [];
  const now = played[played.length - 1];
  const hits = now ? ids(now).map(id => songsById.get(id)).filter(Boolean) : [];
  return (
    <Banner color="#2E7D4F">
      <div style={{ fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', fontFamily: T.fontLabel, opacity: 0.85 }}>
        {room.phase === 'ended' ? 'Last song' : now ? 'Now playing' : 'Bingo Night'}
      </div>
      <div style={{ fontFamily: T.fontDisplay, fontSize: 19, lineHeight: 1.15 }}>{now ? now.title : 'Listening for the first song…'}</div>
      {now && now.artist && now.artist !== now.title && <div style={{ fontSize: 14, opacity: 0.9 }}>{now.artist}</div>}
      {now && (
        <div style={{ fontSize: 13, marginTop: 4, fontWeight: 800, opacity: 0.95 }}>
          {hits.length ? `✓ Daubs ${hits.map(h => h.short || h.title).join(' + ')}` : `Not on the cards${byArtist ? ' (artist not listed)' : ''}`}
        </div>
      )}
      {room.phase !== 'ended' && hits.find(h => h.fact) && (
        <div style={{ fontSize: 13, marginTop: 6, lineHeight: 1.35, opacity: 0.95 }}>
          <span style={{ fontWeight: 800 }}>Did you know? </span>{hits.find(h => h.fact).fact}
        </div>
      )}
      {played.length > 0 && (
        <button onClick={onShowAll} style={{ ...btn, marginTop: 8, minHeight: 40, fontSize: 14, background: 'rgba(255,255,255,.16)', color: '#fff', border: '1px solid rgba(255,255,255,.35)' }}>
          All songs played ({played.length})
        </button>
      )}
    </Banner>
  );
}

function PlayedSheet({ room, me, onClose }) {
  const { theme, songsById, ids } = useBingo(room);
  const mine = new Set((me && me.card) || []);
  const played = [...(room.playedSongs || [])].reverse();
  return (
    <Sheet theme={theme} title={`Songs played (${played.length})`} onClose={onClose}>
      {played.map((s, i) => {
        const hits = ids(s).map(id => songsById.get(id)).filter(Boolean);
        const onMine = hits.some(h => mine.has(h.id));
        return (
          <div key={i} style={{ padding: '8px 6px', borderBottom: '1px solid rgba(0,0,0,.1)' }}>
            <div style={{ fontWeight: 800, fontSize: 16 }}>{s.title}</div>
            {s.artist && s.artist !== s.title && <div style={{ fontSize: 13, opacity: 0.7 }}>{s.artist}</div>}
            <div style={{ fontSize: 13, fontWeight: 800, marginTop: 2, color: onMine ? theme.card.frame : hits.length ? '#2E7D4F' : 'rgba(0,0,0,.45)' }}>
              {onMine ? `✓ On your card: ${hits.filter(h => mine.has(h.id)).map(h => h.short || h.title).join(' + ')}`
                : hits.length ? `On the cards: ${hits.map(h => h.short || h.title).join(' + ')}` : 'Not on the cards'}
            </div>
          </div>
        );
      })}
      {!played.length && <div style={{ padding: 12 }}>Nothing played yet.</div>}
    </Sheet>
  );
}

// ── Card + swap + status, used on both the swap screen and in the game ──────
export function BingoCardPanel({ room, me }) {
  const { theme, songs, songsById, called, calledOrder, byArtist, word } = useBingo(room);
  const [showPlayed, setShowPlayed] = useState(false);
  const [dauber, dauberIdx, chooseDauber] = useDauber(theme);
  const [swapIndex, setSwapIndex] = useState(null);
  const [info, setInfo] = useState(null);
  const now = useNow();
  if (!me || !me.card) return <div style={{ color: T.muted, padding: 20, textAlign: 'center' }}>Dealing your card…</div>;

  const swapLeft = me.swapUntil ? me.swapUntil - now : 0;
  const canSwap = swapLeft > 0 && room.phase !== 'ended';
  const myLine = winningLine(me.card, called);
  const myWin = (room.bingoWinners || []).find(w => w.playerId === me.id);
  const away = songsAway(me.card, called);
  const last = calledOrder[calledOrder.length - 1];
  const c = theme.card;

  let banner = null;
  if (canSwap) {
    banner = (
      <Banner color={c.frame}>
        <div style={{ fontFamily: T.fontDisplay, fontSize: 20 }}>Swap time · {fmtClock(swapLeft)}</div>
        <div style={{ fontSize: 14, marginTop: 2 }}>
          {room.bingoCustom ? `Tap any ${word} to trade it, or search for any ${word} you want.` : `Tap any ${word} you don't like and trade it for another.`}
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap', marginTop: 8 }}>
          <button onClick={() => socket.emit('player:bingo_new_card')}
            style={{ ...btn, background: 'transparent', color: c.paper, border: `2px solid ${c.paper}`, minHeight: 44, fontSize: 15 }}>
            🎲 New card
          </button>
          {!me.confirmed || room.phase === 'playing' ? (
            <button onClick={() => socket.emit('player:bingo_ready')}
              style={{ ...btn, background: c.paper, color: c.frame, minHeight: 44, fontSize: 15 }}>
              I'm happy with my card
            </button>
          ) : null}
        </div>
      </Banner>
    );
  } else if (room.phase === 'picking') {
    banner = (
      <Banner color="#2E7D4F">
        <div style={{ fontFamily: T.fontDisplay, fontSize: 19 }}>Card locked in!</div>
        <div style={{ fontSize: 14 }}>
          {room.bingoCurating ? 'The host is setting up the playlist. The music starts soon.'
            : room.bingoCustom ? 'Waiting for everyone to finish their cards.'
            : room.bingoSwapEndsAt ? `The music starts in ${fmtClock(room.bingoSwapEndsAt - now)}, or sooner if everyone's ready.` : 'Waiting for the music to start.'}
        </div>
      </Banner>
    );
  } else if (room.phase === 'playing' || room.phase === 'ended') {
    banner = <NowPlaying room={room} onShowAll={() => setShowPlayed(true)} />;
  }

  return (
    <div>
      {banner}
      {myWin && (
        <div style={{ textAlign: 'center', fontFamily: T.fontDisplay, fontSize: 22, color: T.goldBright, margin: '6px 0' }}>
          You got BINGO · {ordinal(myWin.place)} place!
        </div>
      )}
      <BingoCard theme={theme} card={me.card} songsById={songsById} called={called} winLine={myLine} canSwap={canSwap}
        dauber={dauber} onTap={(i) => (canSwap ? (i !== CENTER && setSwapIndex(i)) : setInfo(i))} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', margin: '6px 4px 0' }}>
        <div style={{ fontSize: 14, color: T.creamDim, fontWeight: 700 }}>
          {room.phase === 'playing' || room.phase === 'ended'
            ? (myLine ? 'BINGO!' : away === 1 ? `One ${word} away!` : `${away} ${word}s from a line`)
            : `${calledOrder.length} called`}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }} aria-label="Dauber color">
          <span style={{ fontSize: 12, color: T.muted }}>Dauber</span>
          {theme.daubers.map((col, i) => (
            <button key={col} onClick={() => chooseDauber(i)} aria-label={`Dauber color ${i + 1}`}
              style={{ appearance: 'none', width: 28, height: 28, borderRadius: 14, cursor: 'pointer', padding: 0,
                background: col, border: i === dauberIdx ? `3px solid ${T.cream}` : '2px solid rgba(0,0,0,.25)' }} />
          ))}
        </div>
      </div>
      {swapIndex != null && (
        <SwapSheet theme={theme} byArtist={byArtist} card={me.card} index={swapIndex} songs={songs} songsById={songsById} called={called}
          onPick={(songId) => { socket.emit('player:bingo_swap', { index: swapIndex, songId }); setSwapIndex(null); }}
          onCustom={room.bingoCustom ? (title, artist) => { socket.emit('player:bingo_custom_square', { index: swapIndex, title, artist }); setSwapIndex(null); } : null}
          onClose={() => setSwapIndex(null)} />
      )}
      {info != null && (
        <InfoSheet theme={theme} byArtist={byArtist} song={info === CENTER ? null : songsById.get(me.card[info])} called={called} onClose={() => setInfo(null)} />
      )}
      {showPlayed && <PlayedSheet room={room} me={me} onClose={() => setShowPlayed(false)} />}
    </div>
  );
}

// ── Theme header (title + decoration) ───────────────────────────────────────
export function BingoHeader({ room, small }) {
  const { theme } = useBingo(room);
  const Decor = theme.Decor;
  return (
    <div style={{ textAlign: 'center' }}>
      {Decor && <Decor />}
      <div style={{ fontFamily: T.fontDisplay, fontSize: small ? 24 : 32, color: T.cream, lineHeight: 1.1, marginTop: 4,
        textShadow: `3px 3px 0 ${theme.card.frame}` }}>{theme.title}</div>
    </div>
  );
}

// ── Swap screen (the "picking" phase) ───────────────────────────────────────
export function BingoSwapScreen({ room, playerId, isHost }) {
  const me = room.players.find(p => p.id === playerId);
  const ready = room.players.filter(p => p.confirmed).length;
  return (
    <div style={{ maxWidth: 560, margin: '0 auto', padding: '0 12px', paddingTop: 'calc(64px + env(safe-area-inset-top))',
      paddingBottom: 'calc(24px + env(safe-area-inset-bottom))' }}>
      <BingoHeader room={room} />
      <div style={{ textAlign: 'center', color: T.creamDim, fontSize: 15, margin: '6px 0 2px' }}>
        Here's your card. Songs daub themselves when they play. Any line wins.
      </div>
      <BingoCardPanel room={room} me={me} />
      <div style={{ textAlign: 'center', color: T.muted, fontSize: 14, marginTop: 10 }}>
        {ready} of {room.players.length} player{room.players.length === 1 ? '' : 's'} ready
      </div>
      {isHost && room.bingoCustom && room.bingoCurating && <BingoPlaylistPrep room={room} />}
      {isHost && room.bingoCustom && !room.bingoCurating && (
        <>
          <button onClick={() => socket.emit('host:bingo_lock_cards')}
            style={{ ...btn, width: '100%', marginTop: 12, background: T.gold, color: T.ink, boxShadow: T.shadowGold }}>
            Lock the cards & set up the playlist
          </button>
          <div style={{ textAlign: 'center', fontSize: 13, color: T.muted, marginTop: 6 }}>
            Cards lock by themselves when swap time ends or everyone's ready.
          </div>
          <BingoPoolEditor room={room} />
        </>
      )}
      {isHost && !room.bingoCustom && (
        <button onClick={() => socket.emit('host:force_start')}
          style={{ ...btn, width: '100%', marginTop: 12, background: T.gold, color: T.ink, boxShadow: T.shadowGold }}>
          ▶ Start the music now (ends swap time)
        </button>
      )}
    </div>
  );
}

// ── Caller board: what's been called + who's close ──────────────────────────
export function BingoCallerBoard({ room, playerId }) {
  const { theme, songs, called, calledOrder, unmatched, word } = useBingo(room);
  const [showPlayed, setShowPlayed] = useState(false);
  const me = room.players.find(p => p.id === playerId);
  const c = theme.card;
  const sorted = [...songs].sort((a, b) => a.short.localeCompare(b.short));
  const winners = room.bingoWinners || [];
  const rows = room.players.filter(p => p.card).map(p => ({
    p, away: songsAway(p.card, called), win: winners.find(w => w.playerId === p.id),
  })).sort((a, b) => ((a.win ? a.win.place : 99) - (b.win ? b.win.place : 99)) || a.away - b.away || a.p.name.localeCompare(b.p.name));
  const last = calledOrder[calledOrder.length - 1];
  return (
    <div>
      <div style={{ background: c.frame, color: '#fff', borderRadius: 14, padding: '12px 14px', textAlign: 'center', marginBottom: 12 }}>
        <div style={{ fontFamily: T.fontLabel, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', opacity: 0.85 }}>
          {calledOrder.length} of {songs.length} called
        </div>
        <div style={{ fontFamily: T.fontDisplay, fontSize: 22, lineHeight: 1.15, marginTop: 2 }}>{last ? last.title : 'Nothing called yet'}</div>
      </div>
      {(room.phase === 'playing' || room.phase === 'ended') && <NowPlaying room={room} onShowAll={() => setShowPlayed(true)} />}
      {showPlayed && <PlayedSheet room={room} me={me} onClose={() => setShowPlayed(false)} />}

      <div style={{ fontFamily: T.fontLabel, fontSize: 13, color: T.muted, letterSpacing: 1, textTransform: 'uppercase', margin: '4px 2px 6px' }}>Who's close</div>
      <div style={{ display: 'grid', gap: 6, marginBottom: 16 }}>
        {rows.map(({ p, away, win }) => (
          <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10,
            background: T.panel, border: `1px solid ${win ? T.gold : T.edge}` }}>
            <span style={{ fontWeight: 800, color: p.connected === false ? T.muted : T.cream }}>{p.name}{p.id === playerId ? ' (you)' : ''}</span>
            <span style={{ fontWeight: 800, color: win ? T.goldBright : away === 1 ? T.orange : T.muted }}>
              {win ? `🏆 BINGO · ${ordinal(win.place)}` : away === 1 ? `Needs 1 ${word}!` : `${away} away`}
            </span>
          </div>
        ))}
      </div>

      <div style={{ fontFamily: T.fontLabel, fontSize: 13, color: T.muted, letterSpacing: 1, textTransform: 'uppercase', margin: '4px 2px 6px' }}>The board</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 120px), 1fr))', gap: 5 }}>
        {sorted.map(s => {
          const lit = called.has(s.id);
          return (
            <div key={s.id} style={{
              padding: '8px 8px', borderRadius: 8, fontSize: 13, fontWeight: 800, lineHeight: 1.15, minHeight: 44,
              display: 'flex', alignItems: 'center',
              background: lit ? c.paper : T.panelAlt, color: lit ? c.ink : T.muted,
              border: `1px solid ${lit ? c.winGlow : T.edge}`, boxShadow: lit ? `0 0 10px ${c.winGlow}55` : 'none',
            }}>{s.short}</div>
          );
        })}
      </div>
      {unmatched.length > 0 && (
        <div style={{ fontSize: 13, color: T.muted, marginTop: 12 }}>
          Played, but not on the cards: {unmatched.slice(-4).map(u => u.title).join(' · ')}
        </div>
      )}
    </div>
  );
}

// ── Host: mark songs by hand ────────────────────────────────────────────────
export function BingoHostMarkList({ room }) {
  const { songs, called, byArtist, word } = useBingo(room);
  const [filter, setFilter] = useState('');
  const [confirmUnmark, setConfirmUnmark] = useState(null);
  const playing = room.phase === 'playing';
  const list = [...songs].sort((a, b) => a.title.localeCompare(b.title))
    .filter(s => !filter || s.title.toLowerCase().includes(filter.toLowerCase()));
  return (
    <div>
      <input value={filter} onChange={e => setFilter(e.target.value)} placeholder={`Find ${byArtist ? 'an artist' : 'a song'}`}
        style={{ width: '100%', boxSizing: 'border-box', fontSize: 16, minHeight: 46, borderRadius: 10, padding: '0 12px', marginBottom: 8,
          background: T.panelAlt, color: T.cream, border: `1px solid ${T.edge}` }} />
      {!playing && <div style={{ fontSize: 13, color: T.muted, marginBottom: 6 }}>You can mark {word}s once the music starts.</div>}
      <div style={{ display: 'grid', gap: 5 }}>
        {list.map(s => {
          const isCalled = called.has(s.id);
          if (confirmUnmark === s.id) {
            return (
              <div key={s.id} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '6px 8px', borderRadius: 10, background: T.panel, border: `1px solid ${T.orange}` }}>
                <span style={{ flex: 1, color: T.cream, fontSize: 14 }}>Un-mark "{s.short}"?</span>
                <button onClick={() => { socket.emit('host:bingo_unmark', { songId: s.id }); setConfirmUnmark(null); }}
                  style={{ ...btn, minHeight: 40, fontSize: 14, background: T.orange, color: '#fff', padding: '0 12px' }}>Un-mark</button>
                <button onClick={() => setConfirmUnmark(null)}
                  style={{ ...btn, minHeight: 40, fontSize: 14, background: 'transparent', color: T.muted, padding: '0 10px' }}>Keep</button>
              </div>
            );
          }
          return (
            <button key={s.id} disabled={!playing}
              onClick={() => isCalled ? setConfirmUnmark(s.id) : socket.emit('host:play_song', { songTitle: s.title, songArtist: s.artist })}
              style={{ ...btn, display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: 8, textAlign: 'left',
                minHeight: 46, fontSize: 15, padding: '0 12px', opacity: playing ? 1 : 0.5,
                background: isCalled ? 'rgba(var(--pb-green-rgb),0.14)' : T.panel, color: T.cream,
                border: `1px solid ${isCalled ? 'rgba(var(--pb-green-rgb),0.45)' : T.edge}` }}>
              <span>{s.title}</span>
              <span style={{ color: isCalled ? T.green : T.gold, whiteSpace: 'nowrap', fontSize: 13 }}>{isCalled ? '✓ Called' : 'Mark'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Daub toasts + the BINGO celebration ─────────────────────────────────────
export function BingoEvents({ room, playerId, addToast }) {
  const [bingo, setBingo] = useState(null);
  const toastRef = useRef(addToast);
  toastRef.current = addToast;
  useEffect(() => {
    const onCalled = ({ matched, title }) => {
      toastRef.current(matched ? `🎵 Called: ${title}` : `🎵 ${title} (not on the cards)`, matched ? 'var(--pb-gold)' : 'var(--pb-muted)');
    };
    const onBingo = ({ winners }) => { setBingo({ winners, at: Date.now() }); try { playWin(); } catch {} };
    socket.on('game:bingo_called', onCalled);
    socket.on('game:bingo', onBingo);
    return () => { socket.off('game:bingo_called', onCalled); socket.off('game:bingo', onBingo); };
  }, []);
  if (!bingo) return null;
  return <BingoOverlay room={room} bingo={bingo} playerId={playerId} onClose={() => setBingo(null)} />;
}

function BingoOverlay({ room, bingo, playerId, onClose }) {
  const { theme, songsById, called } = useBingo(room);
  const flakes = useMemo(() => Array.from({ length: 28 }).map((_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 4, dur: 5 + Math.random() * 5, size: 5 + Math.random() * 7, key: i,
    color: theme.id === 'christmas' ? '#fff' : theme.daubers[i % theme.daubers.length],
  })), [bingo.at]); // eslint-disable-line
  const names = bingo.winners.map(w => w.name);
  const mine = bingo.winners.some(w => w.playerId === playerId);
  const first = room.players.find(p => p.id === bingo.winners[0].playerId);
  const Celebrate = theme.Celebrate;
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1600, background: 'rgba(15,8,4,.9)', overflow: 'hidden',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 20, textAlign: 'center' }}>
      {flakes.map(f => (
        <span key={f.key} style={{ position: 'absolute', top: 0, left: `${f.left}%`, width: f.size, height: f.size, borderRadius: '50%',
          background: f.color, opacity: 0.85, animation: `bnFall ${f.dur}s linear ${f.delay}s infinite` }} />
      ))}
      <div style={{ animation: 'bnPop .5s ease-out both' }}><Celebrate size={96} /></div>
      <div style={{ fontFamily: T.fontDisplay, fontSize: 64, color: T.goldBright, textShadow: `4px 4px 0 ${theme.card.frame}`, lineHeight: 1, marginTop: 6,
        animation: 'bnPop .5s .15s ease-out both' }}>BINGO!</div>
      <div style={{ fontFamily: T.fontDisplay, fontSize: 26, color: '#fff', marginTop: 8 }}>{mine ? 'You did it!' : names.join(' & ')}</div>
      <div style={{ fontFamily: T.fontLabel, color: T.cream, fontSize: 15, letterSpacing: 1, marginTop: 4 }}>
        {ordinal(bingo.winners[0].place)} place{names.length > 1 ? ' (tie)' : ''}
      </div>
      {first && first.card && (
        <div style={{ width: 200, marginTop: 14 }}>
          <BingoCard theme={theme} card={first.card} songsById={songsById} called={called} winLine={bingo.winners[0].line}
            dauber={theme.daubers[0]} mini />
        </div>
      )}
      <div style={{ color: T.cream, opacity: 0.7, fontSize: 13, marginTop: 14 }}>Tap anywhere to keep playing</div>
    </div>
  );
}
