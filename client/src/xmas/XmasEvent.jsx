// Smith Family Christmas Bingo — one-off, song-based event at /xmas.
// Players open /xmas, type a name, and they're in (no room code, no sign-in).
// The host opens /xmas/host on their own phone to deal cards and run the music.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { LegLamp, BBGun, Turkey, Garland } from './XmasArt.jsx';
import { useXmasMic } from './useXmasMic.js';
import { useWakeLock } from '../hooks/useWakeLock.js';
import { playWin, playHit } from '../sounds.js';

const X = {
  wood: '#3B2416', woodDk: '#2A180E', woodLt: '#55341F',
  cream: '#F6ECD4', paper: '#FBF4E2', ink: '#2B1A10', inkSoft: '#6E5440',
  red: '#B5222B', redDk: '#7E1419', green: '#1F5A35', greenDk: '#143D24',
  gold: '#E2A93B', goldLt: '#F7D27A', glow: '#FFD98A',
};
const FONT_TITLE = "'Shrikhand', cursive";
const FONT_LABEL = "'Righteous', cursive";
const FONT_BODY = "'Nunito', system-ui, sans-serif";
const CENTER = 12;
const LINES = (() => {
  const l = [];
  for (let r = 0; r < 5; r++) l.push([0, 1, 2, 3, 4].map(c => r * 5 + c));
  for (let c = 0; c < 5; c++) l.push([0, 1, 2, 3, 4].map(r => r * 5 + c));
  l.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return l;
})();

const socket = io('/xmas', {
  autoConnect: false, reconnection: true, reconnectionAttempts: Infinity,
  reconnectionDelay: 1000, reconnectionDelayMax: 5000, timeout: 20000,
});

function randomId() {
  if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  return 'p-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}
function stored(key, make) {
  let v = localStorage.getItem(key);
  if (!v && make) { v = make(); localStorage.setItem(key, v); }
  return v;
}
function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function ordinal(n) { return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`; }

// How many more songs a card needs for its closest line.
function songsAway(card, played) {
  if (!card) return null;
  let best = 5;
  for (const line of LINES) {
    const miss = line.filter(i => i !== CENTER && !played.has(card[i])).length;
    if (miss < best) best = miss;
  }
  return best;
}
function winningLine(card, played) {
  if (!card) return null;
  return LINES.find(line => line.every(i => i === CENTER || played.has(card[i]))) || null;
}

const CSS = `
.xm-page{min-height:100vh;min-height:100dvh;color:${X.cream};font-family:${FONT_BODY};
  background:
    radial-gradient(ellipse at 50% -10%, rgba(255,200,110,.18), transparent 60%),
    repeating-linear-gradient(90deg, ${X.wood} 0 46px, ${X.woodDk} 46px 48px, ${X.woodLt} 48px 50px, ${X.wood} 50px 96px);
  padding-bottom:calc(24px + env(safe-area-inset-bottom));}
.xm-bulb{animation:xmTwinkle 2.4s ease-in-out infinite}
@keyframes xmTwinkle{0%,100%{opacity:1}50%{opacity:.55}}
@keyframes xmGlow{0%,100%{filter:drop-shadow(0 0 10px rgba(255,210,120,.7))}50%{filter:drop-shadow(0 0 26px rgba(255,210,120,1))}}
@keyframes xmStamp{0%{transform:scale(1.8);opacity:0}60%{transform:scale(.92);opacity:.9}100%{transform:scale(1);opacity:.85}}
@keyframes xmPop{0%{transform:scale(.6);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes xmSnow{0%{transform:translateY(-10vh)}100%{transform:translateY(110vh)}}
.xm-lamp{animation:xmGlow 3s ease-in-out infinite}
.xm-btn{appearance:none;border:none;cursor:pointer;font-family:${FONT_BODY};font-weight:800;min-height:48px;border-radius:12px;font-size:16px;padding:0 18px}
.xm-btn:disabled{opacity:.5;cursor:default}
.xm-sq{appearance:none;border:none;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
`;

export default function XmasEvent() {
  const isHostPage = window.location.pathname.replace(/\/+$/, '').startsWith('/xmas/host');
  const playerId = useMemo(() => stored('pb_xmas_pid', randomId), []);
  const hostToken = useMemo(() => {
    if (!isHostPage) return null;
    const key = new URLSearchParams(window.location.search).get('key');
    if (key) localStorage.setItem('pb_xmas_host', key);
    return stored('pb_xmas_host', randomId);
  }, [isHostPage]);

  const [st, setSt] = useState(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [joined, setJoined] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [name, setName] = useState(localStorage.getItem('pb_xmas_name') || '');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [bingo, setBingo] = useState(null);
  const [connected, setConnected] = useState(false);
  const toastTimer = useRef(null);
  const wantJoin = useRef(localStorage.getItem('pb_xmas_joined') === '1');

  const showToast = useCallback((msg, ms = 3500) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  }, []);

  const emit = useCallback((event, data = {}) => new Promise((resolve) => {
    socket.emit(event, data, (res) => {
      if (res && res.error) showToast(res.error);
      resolve(res || {});
    });
  }), [showToast]);

  const doJoin = useCallback(async (nm) => {
    setBusy(true);
    const res = await emit('xmas:join', { playerId, name: nm, hostToken });
    setBusy(false);
    if (res.ok) {
      setJoined(true); setIsHost(!!res.isHost);
      wantJoin.current = true;
      localStorage.setItem('pb_xmas_joined', '1');
      if (nm) localStorage.setItem('pb_xmas_name', nm);
    } else if (res.error && /player id|name first/i.test(res.error)) {
      wantJoin.current = false;
    }
    return res;
  }, [emit, playerId, hostToken]);

  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    document.title = 'Smith Family Christmas Bingo';
    const onState = (s) => { setSt(s); setOffset(s.serverNow - Date.now()); };
    const onBingo = ({ winners, place }) => { setBingo({ winners, place, at: Date.now() }); try { playWin(); } catch {} };
    const onPlayed = ({ title }) => { showToast(`🎵 ${title}`); try { playHit(); } catch {} };
    socket.on('xmas:state', onState);
    socket.on('xmas:bingo', onBingo);
    socket.on('xmas:played', onPlayed);
    socket.on('connect', () => {
      setConnected(true);
      if (wantJoin.current) doJoin(localStorage.getItem('pb_xmas_name') || '');
    });
    socket.on('disconnect', () => setConnected(false));
    socket.connect();
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => { clearInterval(t); socket.removeAllListeners(); socket.disconnect(); style.remove(); };
  }, []); // eslint-disable-line

  const serverNow = now + offset;
  const me = st && st.players.find(p => p.id === playerId);
  const songsById = useMemo(() => {
    const m = new Map();
    (st ? st.songs : []).forEach(s => m.set(s.id, s));
    return m;
  }, [st && st.songs]); // eslint-disable-line
  const played = useMemo(() => new Set((st ? st.played : []).map(p => p.songId)), [st]);
  const hostName = st && st.players.find(p => p.id === st.hostId)?.name;

  useWakeLock(joined && isHost);

  if (!st) {
    return (
      <div className="xm-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <LegLamp size={70} />
          <div style={{ fontFamily: FONT_LABEL, marginTop: 12, letterSpacing: 1 }}>Warming up the lamp…</div>
        </div>
      </div>
    );
  }

  const showJoin = !joined || !me;

  return (
    <div className="xm-page">
      <Garland />
      {toast && (
        <div style={{ position: 'fixed', top: 'calc(56px + env(safe-area-inset-top))', left: '50%', transform: 'translateX(-50%)', zIndex: 50,
          background: X.paper, color: X.ink, padding: '10px 16px', borderRadius: 10, fontWeight: 800, fontSize: 15,
          boxShadow: '0 6px 20px rgba(0,0,0,.45)', maxWidth: '90vw', textAlign: 'center' }}>{toast}</div>
      )}
      {!connected && joined && (
        <div style={{ textAlign: 'center', fontSize: 13, color: X.goldLt, padding: 4 }}>Reconnecting…</div>
      )}
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '0 12px' }}>
        {showJoin
          ? <JoinScreen st={st} isHostPage={isHostPage} name={name} setName={setName} busy={busy} onJoin={doJoin} />
          : st.phase === 'lobby' || !me.card
            ? <Lobby st={st} me={me} isHost={isHost} hostName={hostName} emit={emit} />
            : <CardScreen st={st} me={me} isHost={isHost} serverNow={serverNow} songsById={songsById} played={played} emit={emit} hostName={hostName} />}
        {joined && isHost && me && <HostPanel st={st} emit={emit} played={played} songsById={songsById} showToast={showToast} />}
      </div>
      {bingo && <BingoOverlay bingo={bingo} st={st} myId={playerId} songsById={songsById} played={played} onClose={() => setBingo(null)} />}
    </div>
  );
}

// ── Join ────────────────────────────────────────────────────────────────────
function Title({ small }) {
  return (
    <div style={{ textAlign: 'center', marginTop: small ? 4 : 8 }}>
      <div style={{ fontFamily: FONT_LABEL, fontSize: small ? 12 : 14, letterSpacing: 3, color: X.goldLt, textTransform: 'uppercase' }}>The Smith Family</div>
      <div style={{ fontFamily: FONT_TITLE, fontSize: small ? 28 : 38, lineHeight: 1.05, color: X.cream,
        textShadow: `3px 3px 0 ${X.red}, 0 0 18px rgba(255,200,110,.35)` }}>Christmas Bingo</div>
    </div>
  );
}

function JoinScreen({ st, isHostPage, name, setName, busy, onJoin }) {
  const count = st.players.length;
  const submit = (e) => { e.preventDefault(); if (name.trim()) onJoin(name.trim()); };
  return (
    <div>
      <Title />
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 4, margin: '6px 0 4px' }}>
        <div className="xm-lamp" style={{ flexShrink: 0 }}><LegLamp size={96} /></div>
        <div style={{ flex: '0 1 220px', paddingBottom: 30 }}>
          <BBGun width={210} style={{ maxWidth: '100%', transform: 'rotate(-8deg)' }} />
        </div>
      </div>
      <form onSubmit={submit} style={{ background: X.paper, color: X.ink, borderRadius: 16, padding: 18,
        boxShadow: `0 0 0 4px ${X.red}, 0 0 0 7px ${X.cream}, 0 12px 30px rgba(0,0,0,.5)`, margin: '8px 6px' }}>
        <div style={{ fontFamily: FONT_TITLE, fontSize: 22, color: X.green, textAlign: 'center' }}>
          {isHostPage ? "You're the host" : "You're invited!"}
        </div>
        <div style={{ fontSize: 15, textAlign: 'center', margin: '4px 0 14px', color: X.inkSoft }}>
          {isHostPage ? 'Join with your name. You get a card too, plus the host controls.' : 'Type your name and tap Join. That’s it.'}
        </div>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" maxLength={24} autoComplete="given-name"
          style={{ width: '100%', boxSizing: 'border-box', fontSize: 18, minHeight: 52, borderRadius: 12, border: `2px solid ${X.green}`,
            padding: '0 14px', fontFamily: FONT_BODY, fontWeight: 800, color: X.ink, background: '#fff' }} />
        <button className="xm-btn" type="submit" disabled={busy || !name.trim()}
          style={{ width: '100%', marginTop: 12, background: X.red, color: '#fff', fontSize: 19, minHeight: 54, boxShadow: `0 4px 0 ${X.redDk}` }}>
          {busy ? 'Joining…' : '🎄 Join the game'}
        </button>
        {count > 0 && (
          <div style={{ fontSize: 13, color: X.inkSoft, textAlign: 'center', marginTop: 10 }}>
            Already here: {st.players.map(p => p.name).join(', ')}
          </div>
        )}
      </form>
    </div>
  );
}

// ── Lobby ───────────────────────────────────────────────────────────────────
function Lobby({ st, me, isHost, hostName }) {
  return (
    <div>
      <Title small />
      <div className="xm-lamp" style={{ display: 'flex', justifyContent: 'center', margin: '4px 0' }}>
        <LegLamp size={74} />
      </div>
      <Panel>
        <div style={{ fontFamily: FONT_TITLE, fontSize: 22, color: X.green, textAlign: 'center' }}>You're in, {me.name}!</div>
        <div style={{ textAlign: 'center', fontSize: 15, color: X.inkSoft, marginTop: 4 }}>
          {st.phase === 'lobby'
            ? (isHost ? 'Deal the cards below when everyone’s here.' : `Waiting for ${hostName || 'the host'} to deal the cards.`)
            : 'Dealing your card…'}
        </div>
        <PlayerChips players={st.players} hostId={st.hostId} />
      </Panel>
    </div>
  );
}

function Panel({ children, style }) {
  return (
    <div style={{ background: X.paper, color: X.ink, borderRadius: 14, padding: 14, margin: '10px 0',
      boxShadow: '0 8px 22px rgba(0,0,0,.45)', ...style }}>{children}</div>
  );
}

function PlayerChips({ players, hostId }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginTop: 12 }}>
      {players.map(p => (
        <span key={p.id} style={{ background: p.connected ? X.green : '#9b8a78', color: '#fff', borderRadius: 999, padding: '6px 12px',
          fontWeight: 800, fontSize: 14 }}>
          {p.name}{p.id === hostId ? ' ⭐' : ''}
        </span>
      ))}
    </div>
  );
}

// ── Card screen ─────────────────────────────────────────────────────────────
function CardScreen({ st, me, isHost, serverNow, songsById, played, emit, hostName }) {
  const [swapIndex, setSwapIndex] = useState(null);
  const [info, setInfo] = useState(null);
  const swapLeft = me.swapUntil ? me.swapUntil - serverNow : 0;
  const canSwap = swapLeft > 0 && st.phase !== 'ended';
  const myLine = winningLine(me.card, played);
  const myWin = st.winners.findIndex(w => w.playerId === me.id);
  const lastPlayed = st.played[st.played.length - 1];

  useEffect(() => { if (!canSwap) setSwapIndex(null); }, [canSwap]);

  let banner;
  if (canSwap) {
    banner = (
      <Banner color={X.red}>
        <div style={{ fontFamily: FONT_TITLE, fontSize: 20 }}>Swap time · {fmtClock(swapLeft)}</div>
        <div style={{ fontSize: 14, marginTop: 2 }}>Tap any song you don't like and trade it for another.</div>
        <button className="xm-btn" onClick={() => emit('xmas:done_swapping')}
          style={{ marginTop: 8, background: X.cream, color: X.red, minHeight: 44, fontSize: 15 }}>I'm happy with my card</button>
      </Banner>
    );
  } else if (st.phase === 'swap') {
    banner = (
      <Banner color={X.green}>
        <div style={{ fontFamily: FONT_TITLE, fontSize: 19 }}>Card locked in!</div>
        <div style={{ fontSize: 14 }}>The music starts in {fmtClock(st.swapEndsAt - serverNow)}{isHost ? ', or start it now below.' : '.'}</div>
      </Banner>
    );
  } else if (st.phase === 'playing') {
    banner = (
      <Banner color={X.green}>
        <div style={{ fontSize: 13, letterSpacing: 2, textTransform: 'uppercase', fontFamily: FONT_LABEL, opacity: 0.85 }}>
          {st.nowPlaying ? 'Now playing' : lastPlayed ? 'Last song' : 'Music time'}
        </div>
        <div style={{ fontFamily: FONT_TITLE, fontSize: 19, lineHeight: 1.15 }}>
          {st.nowPlaying ? st.nowPlaying.title : lastPlayed ? lastPlayed.title : 'Listening for the first song…'}
        </div>
        {st.nowPlaying && !st.nowPlaying.songId && <div style={{ fontSize: 13 }}>Not on anyone's card</div>}
      </Banner>
    );
  } else if (st.phase === 'ended') {
    banner = (
      <Banner color={X.redDk}>
        <div style={{ fontFamily: FONT_TITLE, fontSize: 20 }}>That's a wrap!</div>
        <div style={{ fontSize: 14 }}>{st.winners.length ? `Winners: ${st.winners.map(w => w.name).join(', ')}` : 'No BINGO this time.'}</div>
      </Banner>
    );
  }

  return (
    <div>
      <Title small />
      {banner}
      {myWin >= 0 && (
        <div style={{ textAlign: 'center', fontFamily: FONT_TITLE, fontSize: 22, color: X.goldLt, margin: '6px 0', textShadow: `2px 2px 0 ${X.red}` }}>
          You got BINGO · {ordinal(myWin + 1)} place!
        </div>
      )}
      <BingoCard card={me.card} songsById={songsById} played={played} winLine={myLine} canSwap={canSwap}
        onTap={(i) => canSwap ? setSwapIndex(i) : setInfo(i)} />
      <div style={{ textAlign: 'center', fontSize: 13, color: X.goldLt, marginTop: 6 }}>
        {st.played.length} song{st.played.length === 1 ? '' : 's'} played · {me.name}'s card
      </div>
      <Standings st={st} played={played} />
      <PlayedList st={st} />
      {swapIndex != null && (
        <SwapSheet card={me.card} index={swapIndex} st={st} songsById={songsById} played={played}
          onPick={async (songId) => { const r = await emit('xmas:swap', { index: swapIndex, songId }); if (r.ok) setSwapIndex(null); }}
          onClose={() => setSwapIndex(null)} />
      )}
      {info != null && (
        <InfoSheet song={info === CENTER ? null : songsById.get(me.card[info])} played={played} onClose={() => setInfo(null)} />
      )}
    </div>
  );
}

function Banner({ color, children }) {
  return (
    <div style={{ background: color, color: '#fff', borderRadius: 14, padding: '10px 14px', margin: '10px 0', textAlign: 'center',
      boxShadow: '0 6px 16px rgba(0,0,0,.4)', border: `2px solid rgba(255,255,255,.25)` }}>{children}</div>
  );
}

function BingoCard({ card, songsById, played, winLine, canSwap, onTap, mini }) {
  const letters = ['B', 'I', 'N', 'G', 'O'];
  const winSet = new Set(winLine || []);
  return (
    <div style={{ background: X.red, borderRadius: mini ? 10 : 16, padding: mini ? 5 : 8,
      boxShadow: mini ? 'none' : `0 0 0 3px ${X.cream}, 0 0 0 6px ${X.green}, 0 14px 30px rgba(0,0,0,.55)`, margin: mini ? 0 : '8px 4px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: mini ? 3 : 5, marginBottom: mini ? 3 : 5 }}>
        {letters.map((l, i) => (
          <div key={l} style={{ textAlign: 'center', fontFamily: FONT_TITLE, fontSize: mini ? 13 : 26, color: i % 2 ? X.goldLt : '#fff',
            textShadow: `2px 2px 0 ${X.redDk}`, lineHeight: 1.1 }}>{l}</div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: mini ? 3 : 5 }}>
        {card.map((id, i) => {
          const center = i === CENTER;
          const song = center ? null : songsById.get(id);
          const marked = center || played.has(id);
          const win = winSet.has(i);
          return (
            <button key={i} className="xm-sq" onClick={() => onTap && onTap(i)} disabled={!onTap || (center && canSwap)}
              aria-label={center ? 'Free square: half-eaten turkey' : `${song ? song.title : ''}${marked ? ', played' : ''}`}
              style={{ position: 'relative', aspectRatio: mini ? '1 / 1' : '1 / 1.12', borderRadius: mini ? 4 : 8, overflow: 'hidden',
                background: center ? X.greenDk : X.paper,
                outline: win ? `3px solid ${X.goldLt}` : canSwap && !center ? `2px dashed ${X.red}` : 'none', outlineOffset: -3,
                boxShadow: win ? `0 0 12px ${X.glow}` : 'inset 0 -2px 0 rgba(0,0,0,.12)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: mini ? 1 : 3 }}>
              {center ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <Turkey size={mini ? 26 : 50} />
                  {!mini && <div style={{ fontFamily: FONT_LABEL, color: X.goldLt, fontSize: 11, letterSpacing: 2, marginTop: -4 }}>FREE</div>}
                </div>
              ) : (
                <span style={{ fontWeight: 800, color: X.ink, fontSize: mini ? 6 : 'clamp(9.5px, 2.75vw, 13px)', lineHeight: 1.12,
                  textAlign: 'center', wordBreak: 'break-word', hyphens: 'auto' }}>{song ? song.short : '?'}</span>
              )}
              {marked && !center && (
                <span aria-hidden="true" style={{ position: 'absolute', inset: mini ? '8%' : '10%', borderRadius: '50%',
                  background: 'radial-gradient(circle, rgba(181,34,43,.55) 0 58%, rgba(181,34,43,.35) 60%, transparent 72%)',
                  animation: mini ? 'none' : 'xmStamp .45s ease-out both', pointerEvents: 'none' }} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Sheet({ title, onClose, children }) {
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 40, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: X.paper, color: X.ink, width: '100%', maxWidth: 560, maxHeight: '78vh',
        borderRadius: '18px 18px 0 0', display: 'flex', flexDirection: 'column', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div style={{ display: 'flex', alignItems: 'center', padding: '12px 14px', borderBottom: '1px solid #e3d6bb' }}>
          <div style={{ flex: 1, fontFamily: FONT_TITLE, fontSize: 19, color: X.green }}>{title}</div>
          <button className="xm-btn" onClick={onClose} style={{ background: 'transparent', color: X.inkSoft, minHeight: 44, padding: '0 10px' }}>Close</button>
        </div>
        <div style={{ overflowY: 'auto', padding: '6px 10px 14px' }}>{children}</div>
      </div>
    </div>
  );
}

function SwapSheet({ card, index, st, songsById, played, onPick, onClose }) {
  const current = songsById.get(card[index]);
  const onCard = new Set(card);
  const options = st.songs.filter(s => !onCard.has(s.id) && !played.has(s.id)).sort((a, b) => a.short.localeCompare(b.short));
  return (
    <Sheet title="Trade this song" onClose={onClose}>
      <div style={{ fontSize: 15, margin: '6px 4px 10px', color: X.inkSoft }}>
        Swapping out <b style={{ color: X.ink }}>{current ? current.title : ''}</b>. Pick the song you'd rather have:
      </div>
      {options.map(s => (
        <button key={s.id} className="xm-btn" onClick={() => onPick(s.id)}
          style={{ display: 'block', width: '100%', textAlign: 'left', background: '#fff', color: X.ink, marginBottom: 6,
            border: '1px solid #e3d6bb', padding: '8px 12px', minHeight: 52 }}>
          <div style={{ fontSize: 16 }}>{s.title}</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: X.inkSoft }}>{s.artist} and others</div>
        </button>
      ))}
      {!options.length && <div style={{ padding: 12 }}>No other songs left to swap in.</div>}
    </Sheet>
  );
}

function InfoSheet({ song, played, onClose }) {
  return (
    <Sheet title={song ? 'This square' : 'Free square'} onClose={onClose}>
      {song ? (
        <div style={{ padding: 6, fontSize: 16 }}>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{song.title}</div>
          <div style={{ color: X.inkSoft, marginTop: 2 }}>Any version counts, like {song.artist}'s.</div>
          <div style={{ marginTop: 10, fontWeight: 800, color: played.has(song.id) ? X.red : X.green }}>
            {played.has(song.id) ? '✓ Played' : 'Not played yet'}
          </div>
        </div>
      ) : (
        <div style={{ padding: 6, fontSize: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
          <Turkey size={80} />
          <div>The dog got to the turkey before dinner. It's a free square, so it counts for every line.</div>
        </div>
      )}
    </Sheet>
  );
}

function Standings({ st, played }) {
  const rows = st.players.filter(p => p.card).map(p => ({ p, away: songsAway(p.card, played),
    win: st.winners.findIndex(w => w.playerId === p.id) })).sort((a, b) =>
    (a.win >= 0 ? a.win : 99) - (b.win >= 0 ? b.win : 99) || a.away - b.away || a.p.name.localeCompare(b.p.name));
  if (!rows.length) return null;
  return (
    <Panel>
      <div style={{ fontFamily: FONT_TITLE, fontSize: 18, color: X.green, marginBottom: 6 }}>Who's close</div>
      {rows.map(({ p, away, win }) => (
        <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 2px', borderTop: '1px solid #eadfc6', fontSize: 15 }}>
          <span style={{ fontWeight: 800, color: p.connected ? X.ink : '#9b8a78' }}>{p.name}</span>
          <span style={{ fontWeight: 800, color: win >= 0 ? X.red : away === 1 ? X.red : X.inkSoft }}>
            {win >= 0 ? `🏆 BINGO · ${ordinal(win + 1)}` : away === 1 ? 'Needs 1 song!' : `${away} songs away`}
          </span>
        </div>
      ))}
    </Panel>
  );
}

function PlayedList({ st }) {
  if (!st.played.length) return null;
  return (
    <Panel>
      <div style={{ fontFamily: FONT_TITLE, fontSize: 18, color: X.green, marginBottom: 6 }}>Songs played</div>
      {[...st.played].reverse().map((p, i) => (
        <div key={p.songId} style={{ padding: '6px 2px', borderTop: '1px solid #eadfc6', fontSize: 15 }}>
          <span style={{ color: X.inkSoft, fontWeight: 800, marginRight: 8 }}>{st.played.length - i}.</span>
          <span style={{ fontWeight: 800 }}>{p.title}</span>
        </div>
      ))}
    </Panel>
  );
}

// ── BINGO celebration ───────────────────────────────────────────────────────
function BingoOverlay({ bingo, st, myId, songsById, played, onClose }) {
  const flakes = useMemo(() => Array.from({ length: 26 }).map((_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 4, dur: 5 + Math.random() * 5, size: 4 + Math.random() * 6, key: i,
  })), [bingo.at]); // eslint-disable-line
  const names = bingo.winners.map(w => w.name);
  const mine = bingo.winners.some(w => w.playerId === myId);
  const first = st.players.find(p => p.id === bingo.winners[0].playerId);
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(20,10,5,.88)', overflow: 'hidden',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 20, textAlign: 'center' }}>
      {flakes.map(f => (
        <span key={f.key} style={{ position: 'absolute', top: 0, left: `${f.left}%`, width: f.size, height: f.size, borderRadius: '50%',
          background: '#fff', opacity: 0.8, animation: `xmSnow ${f.dur}s linear ${f.delay}s infinite` }} />
      ))}
      <div className="xm-lamp" style={{ animation: 'xmPop .5s ease-out both, xmGlow 2s ease-in-out infinite' }}><LegLamp size={110} /></div>
      <div style={{ fontFamily: FONT_TITLE, fontSize: 64, color: X.goldLt, textShadow: `4px 4px 0 ${X.red}`, lineHeight: 1, marginTop: 6, animation: 'xmPop .5s .15s ease-out both' }}>BINGO!</div>
      <div style={{ fontFamily: FONT_TITLE, fontSize: 26, color: '#fff', marginTop: 8 }}>
        {mine ? 'You did it!' : names.join(' & ')}
      </div>
      <div style={{ fontFamily: FONT_LABEL, color: X.cream, fontSize: 15, letterSpacing: 1, marginTop: 4 }}>
        {ordinal(bingo.place)} place{names.length > 1 ? ' (tie)' : ''}
      </div>
      {first && first.card && (
        <div style={{ width: 200, marginTop: 14 }}>
          <BingoCard card={first.card} songsById={songsById} played={played} winLine={bingo.winners[0].line} mini />
        </div>
      )}
      <div style={{ color: X.cream, opacity: 0.7, fontSize: 13, marginTop: 14 }}>Tap anywhere to keep playing</div>
    </div>
  );
}

// ── Host controls ───────────────────────────────────────────────────────────
function HostPanel({ st, emit, played, songsById, showToast }) {
  const [spotifyOk, setSpotifyOk] = useState(false);
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState(true);
  const link = `${window.location.origin}/xmas`;
  const mic = useXmasMic(useCallback((title, artist) => { emit('xmas:host:detected', { title, artist }); }, [emit]));

  useEffect(() => {
    fetch('/api/config').then(r => r.json()).then(c => setSpotifyOk(!!c.spotifyAvailable)).catch(() => {});
  }, []);

  // Coming back from the Spotify sign-in: hand the token to the server once.
  useEffect(() => {
    const raw = sessionStorage.getItem('pb_xmas_spotify_tokens');
    if (!raw) return;
    sessionStorage.removeItem('pb_xmas_spotify_tokens');
    try {
      const t = JSON.parse(raw);
      emit('xmas:host:spotify', t).then(r => { if (r.ok) showToast('Spotify connected. Songs you play will mark themselves.'); });
    } catch {}
  }, []); // eslint-disable-line

  useEffect(() => { if (st.source !== 'mic' && mic.status !== 'off') mic.stop(); }, [st.source]); // eslint-disable-line

  const share = async () => {
    const text = 'Join our Christmas bingo! Tap the link and type your name:';
    if (navigator.share) {
      try { await navigator.share({ title: 'Smith Family Christmas Bingo', text, url: link }); return; } catch { /* fall through to copy */ }
    }
    try { await navigator.clipboard.writeText(link); showToast('Link copied'); } catch { showToast(link, 6000); }
  };

  const connectSpotify = () => {
    sessionStorage.setItem('pb_xmas_spotify_return', '1');
    window.location.href = '/auth/spotify';
  };

  const songs = [...st.songs].sort((a, b) => a.title.localeCompare(b.title))
    .filter(s => !filter || s.title.toLowerCase().includes(filter.toLowerCase()));
  const sourceBtn = (id, label) => (
    <button className="xm-btn" onClick={() => emit('xmas:host:source', { source: id })}
      style={{ flex: 1, minHeight: 44, fontSize: 14, padding: '0 6px', background: st.source === id ? X.green : '#fff',
        color: st.source === id ? '#fff' : X.ink, border: `2px solid ${X.green}` }}>{label}</button>
  );

  return (
    <Panel style={{ border: `3px solid ${X.gold}`, marginTop: 18 }}>
      <button className="xm-btn" onClick={() => setOpen(o => !o)} style={{ width: '100%', background: 'transparent', color: X.green, fontFamily: FONT_TITLE, fontSize: 20, textAlign: 'left', padding: 0 }}>
        ⭐ Host controls {open ? '▾' : '▸'}
      </button>
      {open && (
        <div>
          <Section label="Invite the family">
            <div style={{ fontFamily: FONT_LABEL, fontSize: 16, background: '#fff', border: '1px dashed #c9b48a', borderRadius: 8, padding: '10px 12px', wordBreak: 'break-all' }}>{link}</div>
            <button className="xm-btn" onClick={share} style={{ width: '100%', marginTop: 8, background: X.red, color: '#fff' }}>Share or copy the link</button>
          </Section>

          <Section label={`Game · ${st.players.length} player${st.players.length === 1 ? '' : 's'}`}>
            {st.phase === 'lobby' && (
              <button className="xm-btn" disabled={!st.players.length} onClick={() => emit('xmas:host:deal')}
                style={{ width: '100%', background: X.green, color: '#fff', fontSize: 18 }}>🃏 Deal the cards (starts 5-min swap time)</button>
            )}
            {st.phase === 'swap' && (
              <button className="xm-btn" onClick={() => emit('xmas:host:start')} style={{ width: '100%', background: X.green, color: '#fff' }}>
                ▶ Start the music now (ends swap time)
              </button>
            )}
            {st.phase === 'playing' && (
              <button className="xm-btn" onClick={() => { if (window.confirm('End the game for everyone?')) emit('xmas:host:end'); }}
                style={{ width: '100%', background: '#fff', color: X.red, border: `2px solid ${X.red}` }}>End the game</button>
            )}
            {(st.phase === 'ended' || st.phase === 'playing') && (
              <button className="xm-btn" onClick={() => { if (window.confirm('Start a new round? Everyone stays in and gets a new card when you deal.')) emit('xmas:host:new_round'); }}
                style={{ width: '100%', marginTop: 8, background: X.gold, color: X.ink }}>New round (same people)</button>
            )}
          </Section>

          {st.phase !== 'lobby' && (
            <Section label="How songs get marked">
              <div style={{ display: 'flex', gap: 6 }}>
                {sourceBtn('manual', 'I’ll tap them')}
                {sourceBtn('mic', 'Phone mic')}
                {spotifyOk && sourceBtn('spotify', 'My Spotify')}
              </div>
              {st.source === 'mic' && (
                <div style={{ marginTop: 10, fontSize: 14 }}>
                  <div style={{ color: X.inkSoft, marginBottom: 6 }}>Keep this phone near the speaker with the screen on. It listens for a few seconds at a time.</div>
                  {mic.status === 'off' || mic.status === 'error'
                    ? <button className="xm-btn" onClick={mic.start} style={{ width: '100%', background: X.green, color: '#fff' }}>🎙 Start listening</button>
                    : (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="xm-btn" onClick={mic.nextSong} style={{ flex: 1, background: X.green, color: '#fff', fontSize: 15 }}>New song ▶</button>
                        <button className="xm-btn" onClick={mic.stop} style={{ flex: 1, background: '#fff', color: X.ink, border: '1px solid #c9b48a', fontSize: 15 }}>Stop</button>
                      </div>
                    )}
                  <div style={{ marginTop: 6, fontWeight: 800 }}>
                    {mic.status === 'listening' && '👂 Listening…'}
                    {mic.status === 'identifying' && '🔎 Checking the song…'}
                    {mic.status === 'requesting' && 'Asking for the microphone…'}
                    {mic.last && <span style={{ fontWeight: 600 }}> Last heard: {mic.last.title}</span>}
                  </div>
                  {mic.error && <div style={{ color: X.red, marginTop: 4 }}>{mic.error}</div>}
                </div>
              )}
              {st.source === 'spotify' && (
                <div style={{ marginTop: 10, fontSize: 14 }}>
                  <div style={{ color: X.inkSoft, marginBottom: 6 }}>Play the music from your own Spotify. Each new song marks itself about 5 seconds after it starts.</div>
                  <button className="xm-btn" onClick={connectSpotify} style={{ width: '100%', background: '#1DB954', color: '#fff' }}>Connect my Spotify</button>
                </div>
              )}
              {st.unmatched.length > 0 && (
                <div style={{ marginTop: 10, fontSize: 13, color: X.inkSoft }}>
                  Heard, but not on the cards: {st.unmatched.slice(-3).map(u => u.title).join(' · ')}
                </div>
              )}
            </Section>
          )}

          {st.phase !== 'lobby' && (
            <Section label={`Mark by hand · ${st.played.length} played`}>
              <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Find a song"
                style={{ width: '100%', boxSizing: 'border-box', fontSize: 16, minHeight: 46, borderRadius: 10, border: '1px solid #c9b48a', padding: '0 12px', marginBottom: 6 }} />
              {st.phase !== 'playing' && <div style={{ fontSize: 13, color: X.inkSoft, marginBottom: 6 }}>You can mark songs once the music starts.</div>}
              <div style={{ maxHeight: 340, overflowY: 'auto' }}>
                {songs.map(s => {
                  const isPlayed = played.has(s.id);
                  return (
                    <button key={s.id} className="xm-btn" disabled={st.phase !== 'playing'}
                      onClick={() => {
                        if (isPlayed) { if (window.confirm(`Un-mark "${s.title}"?`)) emit('xmas:host:unmark', { songId: s.id }); }
                        else emit('xmas:host:mark', { songId: s.id });
                      }}
                      style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', textAlign: 'left', gap: 8,
                        background: isPlayed ? '#f3d7d4' : '#fff', color: X.ink, border: '1px solid #e3d6bb', marginBottom: 5, minHeight: 46, fontSize: 15, padding: '0 12px' }}>
                      <span>{s.title}</span>
                      <span style={{ color: isPlayed ? X.red : X.green, whiteSpace: 'nowrap', fontSize: 13 }}>{isPlayed ? '✓ Played' : 'Mark'}</span>
                    </button>
                  );
                })}
              </div>
            </Section>
          )}

          <Section label="Players">
            {st.players.map(p => (
              <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', fontSize: 15 }}>
                <span style={{ fontWeight: 800, color: p.connected ? X.ink : '#9b8a78' }}>{p.name}{p.id === st.hostId ? ' ⭐' : ''}{p.connected ? '' : ' (away)'}</span>
                {p.id !== st.hostId && (
                  <button className="xm-btn" onClick={() => { if (window.confirm(`Remove ${p.name} from the game?`)) emit('xmas:host:kick', { playerId: p.id }); }}
                    style={{ background: 'transparent', color: X.red, minHeight: 40, fontSize: 14, padding: '0 8px' }}>Remove</button>
                )}
              </div>
            ))}
          </Section>
        </div>
      )}
    </Panel>
  );
}

function Section({ label, children }) {
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ fontFamily: FONT_LABEL, fontSize: 13, letterSpacing: 1.5, textTransform: 'uppercase', color: X.inkSoft, marginBottom: 6 }}>{label}</div>
      {children}
    </div>
  );
}

