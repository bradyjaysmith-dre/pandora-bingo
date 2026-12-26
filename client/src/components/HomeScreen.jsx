import React, { useState, useEffect } from 'react';
import socket from '../socket.js';
import { GAME_MODES } from '../gameModeInfo.js';
import { C, SKINS, getTheme, setTheme } from '../theme.js';
import { BINGO_THEME_LIST, getBingoTheme } from '../bingo/themes.jsx';

const GENRES = ['Pop', 'Hip-Hop', 'Rock', 'R&B', 'Country', 'Electronic'];

function StageCurtains() {
  const curtainStyle = (side) => ({
    position: 'fixed',
    top: 0,
    [side]: 0,
    width: 48,
    height: '100vh',
    background: `linear-gradient(${side === 'left' ? 'to right' : 'to left'}, ${C.curtain}, rgba(92,26,26,0.6), transparent)`,
    zIndex: 0,
    pointerEvents: 'none',
  });
  return (
    <>
      <div style={curtainStyle('left')} />
      <div style={curtainStyle('right')} />
    </>
  );
}

export default function HomeScreen({ spotifyConnected, spotifyAccessToken, onLeaderboard }) {
  const [mode, setMode] = useState('home');
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  // const [genre, setGenre] = useState(''); // Genre picker retired — pool driven by playlist name
  const [matchTarget, setMatchTarget] = useState(5);
  const [timeLimit, setTimeLimit] = useState(60);
  // const [pickMode, setPickMode] = useState('artists'); // Song mode retired — always artists
  const [musicSource, setMusicSource] = useState('audd'); // Default to mic detection
  const [gameMode, setGameMode] = useState('standard');
  const [showMoreModes, setShowMoreModes] = useState(false);
  const [blindMode, setBlindMode] = useState(false);
  const [djPickCount, setDjPickCount] = useState(5);
  const [playlistName, setPlaylistName] = useState('');
  const [playlistHint, setPlaylistHint] = useState('');
  // Spotify playlist picker — seeds the artist pool from the real playlist so picks reliably hit
  const [playlistId, setPlaylistId] = useState(null);
  const [playlists, setPlaylists] = useState([]);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);
  const [playlistsError, setPlaylistsError] = useState(null);
  const [djHostTarget, setDjHostTarget] = useState(10);
  const [djPenaltyEnabled, setDjPenaltyEnabled] = useState(false);
  const [djPenaltyAmount, setDjPenaltyAmount] = useState(1.0);
  const [spotifyAvailable, setSpotifyAvailable] = useState(false);
  const [spotifyNotWhitelisted, setSpotifyNotWhitelisted] = useState(false);
  const [skin, setSkin] = useState(getTheme()); // app appearance (local to this device)
  const [bingoTheme, setBingoTheme] = useState('classic'); // Bingo Night theme night (shared with the whole room)
  const [bingoCustom, setBingoCustom] = useState(false);   // Bingo Night advanced setup: custom songs + playlist step
  const isBingo = gameMode === 'bingo';

  // Fetch server config to determine which music sources to show
  useEffect(() => {
    fetch('/api/config')
      .then(r => r.json())
      .then(cfg => setSpotifyAvailable(!!cfg.spotifyAvailable))
      .catch(() => setSpotifyAvailable(false));
  }, []);

  // Load the host's Spotify playlists once connected on the Spotify source, so
  // they can pick which playlist drives the pick pool.
  useEffect(() => {
    if (musicSource !== 'spotify' || !spotifyAccessToken) { setPlaylists([]); return; }
    let cancelled = false;
    setPlaylistsLoading(true);
    setPlaylistsError(null);
    fetch(`/api/spotify/playlists?access_token=${encodeURIComponent(spotifyAccessToken)}`)
      .then(r => r.ok ? r.json() : Promise.reject(new Error('Could not load playlists')))
      .then(list => { if (!cancelled) setPlaylists(Array.isArray(list) ? list : []); })
      .catch(() => { if (!cancelled) setPlaylistsError('Could not load your playlists — you can still start without one.'); })
      .finally(() => { if (!cancelled) setPlaylistsLoading(false); });
    return () => { cancelled = true; };
  }, [musicSource, spotifyAccessToken]);

  // Restore host settings saved before Spotify OAuth redirect
  useEffect(() => {
    // Check if Spotify returned a whitelist error
    const spotifyError = sessionStorage.getItem('pandora_spotify_error');
    if (spotifyError) {
      try {
        const e = JSON.parse(spotifyError);
        if (e.notWhitelisted) setSpotifyNotWhitelisted(true);
      } catch {}
      sessionStorage.removeItem('pandora_spotify_error');
    }

    const saved = sessionStorage.getItem('pandora_pre_spotify');
    if (saved) {
      try {
        const s = JSON.parse(saved);
        if (s.name) setName(s.name);
        // if (s.genre) setGenre(s.genre); // Genre retired
        if (s.matchTarget) setMatchTarget(s.matchTarget);
        if (s.timeLimit) setTimeLimit(s.timeLimit);
        // if (s.pickMode) setPickMode(s.pickMode); // Song mode retired
        if (s.musicSource) setMusicSource(s.musicSource);
        if (s.gameMode) { setGameMode(s.gameMode); if (!['standard', 'party', 'bingo'].includes(s.gameMode)) setShowMoreModes(true); }
        if (s.blindMode !== undefined) setBlindMode(s.blindMode);
        if (s.djPickCount) setDjPickCount(s.djPickCount);
        if (s.playlistName) setPlaylistName(s.playlistName);
        if (s.playlistHint) setPlaylistHint(s.playlistHint);
        if (s.djHostTarget) setDjHostTarget(s.djHostTarget);
        if (s.djPenaltyEnabled !== undefined) setDjPenaltyEnabled(s.djPenaltyEnabled);
        if (s.djPenaltyAmount != null) setDjPenaltyAmount(s.djPenaltyAmount);
        if (s.bingoTheme) setBingoTheme(s.bingoTheme);
        if (s.bingoCustom !== undefined) setBingoCustom(!!s.bingoCustom);
        setMode('host');
      } catch {}
      sessionStorage.removeItem('pandora_pre_spotify');
    }
  }, []);

  const s = {
    outer: {
      position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh',
      padding: 16,
      paddingTop: 'max(16px, env(safe-area-inset-top))',
      paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
    },
    card: {
      position: 'relative', zIndex: 1,
      borderRadius: 16,
      padding: 28,
      width: '100%',
      maxWidth: 460,
      border: `3px solid ${C.gold}`,
      boxShadow: `var(--pb-shadow-card), 0 12px 26px rgba(0,0,0,0.5)`,
    },
    titleWrap: { textAlign: 'center', marginBottom: 24 },
    title: {
      fontFamily: "'Shrikhand', cursive",
      fontSize: 30,
      fontWeight: 900,
      color: C.amber,
      textShadow: `0 0 12px rgba(var(--pb-gold-rgb),0.7), 0 0 30px rgba(var(--pb-gold-rgb),0.3)`,
      letterSpacing: 2,
      marginBottom: 6,
    },
    sub: { fontSize: 13, color: C.muted, lineHeight: 1.5 },
    label: { fontSize: 11, fontWeight: 700, color: C.indigo, textTransform: 'uppercase', letterSpacing: '0.07em', display: 'block', marginBottom: 6 },
    input: {
      width: '100%', padding: '10px 13px', borderRadius: 8,
      background: C.panelAlt, color: C.text, border: `1px solid ${C.border}`,
      fontSize: 14, marginBottom: 16, boxSizing: 'border-box',
    },
    btnPrimary: {
      width: '100%', padding: '13px 20px', borderRadius: 999, border: `3px solid ${C.text}`,
      cursor: 'pointer', background: C.magenta, color: C.text,
      fontWeight: 800, fontSize: 15, marginBottom: 16,
      boxShadow: 'var(--pb-shadow-pink)',
      transition: 'transform 0.08s, box-shadow 0.08s',
      fontFamily: "'Nunito', sans-serif",
      letterSpacing: 0.5,
    },
    btnSecondary: {
      width: '100%', padding: '11px 20px', borderRadius: 8, border: `1px solid ${C.border}`,
      cursor: 'pointer', background: 'transparent', color: C.muted,
      fontWeight: 600, fontSize: 14, transition: 'border-color 0.2s',
    },
    btnSpotify: {
      width: '100%', padding: '11px 20px', borderRadius: 8, border: 'none',
      cursor: 'pointer', background: '#1DB954', color: '#fff',
      fontWeight: 700, fontSize: 15, marginBottom: 10,
    },
    genreGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginBottom: 16 },
    genreBtn: (sel) => ({
      padding: '10px 12px', borderRadius: 8,
      border: sel ? `2px solid ${C.cyan}` : `1px solid ${C.border}`,
      cursor: 'pointer',
      background: sel ? C.cyanDim : C.panelAlt,
      color: sel ? C.cyan : C.muted,
      fontWeight: 700, fontSize: 14, textAlign: 'center',
      boxShadow: sel ? `0 0 8px rgba(var(--pb-aqua-rgb),0.2)` : 'none',
      transition: 'all 0.15s',
    }),
    row: { display: 'flex', gap: 12, marginBottom: 16 },
    numInput: { flex: 1, padding: '10px 12px', borderRadius: 8, background: C.panelAlt, color: C.text, border: `1px solid ${C.border}`, fontSize: 14 },
    back: { background: 'none', border: 'none', color: C.cyan, cursor: 'pointer', fontSize: 13, marginBottom: 16, padding: 0 },
    toggle: { display: 'flex', borderRadius: 8, overflow: 'hidden', border: `1px solid ${C.border}`, marginBottom: 16 },
    toggleBtn: (active) => ({
      flex: 1, padding: '10px 0', border: 'none', cursor: 'pointer',
      fontSize: 13, fontWeight: 700,
      background: active ? C.cyan : C.panelAlt,
      color: active ? 'var(--pb-panel-alt)' : C.muted,
    }),
    desc: { fontSize: 12, color: C.muted, marginBottom: 16, lineHeight: 1.5 },
    divider: { borderTop: `1px solid ${C.border}`, margin: '16px 0' },
    spotifyBadge: {
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '8px 12px', borderRadius: 8,
      background: 'var(--pb-green-dk)', border: '1px solid var(--pb-green-dk)', marginBottom: 16,
    },
    spotifyBadgeText: { fontSize: 13, color: 'var(--pb-green-lt)', fontWeight: 600 },
    sourceCard: (active) => ({
      padding: '12px 14px', borderRadius: 8,
      border: active ? `2px solid ${C.cyan}` : `1px solid ${C.border}`,
      cursor: 'pointer',
      background: active ? C.cyanDim : C.panelAlt,
      marginBottom: 8,
      boxShadow: active ? `0 0 8px rgba(var(--pb-aqua-rgb),0.15)` : 'none',
    }),
    sourceTitle: (active) => ({ fontSize: 14, fontWeight: 700, color: active ? C.cyan : C.text, marginBottom: 2 }),
    sourceSub: { fontSize: 12, color: C.muted },
    gameModeCard: (active, accent) => ({
      padding: '14px 16px', borderRadius: 8,
      border: active ? `2px solid ${accent}` : `1px solid ${C.border}`,
      cursor: 'pointer',
      background: active
        ? (accent === 'var(--pb-green-lt)' ? 'rgba(var(--pb-green-rgb),0.12)' : accent === 'var(--pb-gold)' ? 'rgba(var(--pb-gold-rgb),0.1)' : accent === 'var(--pb-orange)' ? 'rgba(var(--pb-orange-rgb),0.1)' : accent === 'var(--pb-pink)' ? 'rgba(var(--pb-pink-rgb),0.1)' : accent === 'var(--pb-blue)' ? 'rgba(var(--pb-blue-rgb),0.1)' : 'rgba(var(--pb-aqua-rgb),0.1)')
        : C.panelAlt,
      marginBottom: 8,
      boxShadow: active ? `0 0 10px ${accent}33` : 'none',
    }),
    gameModeTitle: (active, accent) => ({ fontSize: 14, fontWeight: 700, color: active ? accent : C.text, marginBottom: 2 }),
    gameModeSub: { fontSize: 12, color: C.muted, lineHeight: 1.4 },
    badge: (bg, color, border) => ({
      display: 'inline-block', padding: '2px 8px', borderRadius: 10,
      fontSize: 11, fontWeight: 700, background: bg, color, border: `1px solid ${border}`, marginLeft: 6,
    }),
    checkRow: {
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '12px 14px', borderRadius: 8,
      background: C.panelAlt, border: `1px solid ${C.border}`,
      marginBottom: 8, cursor: 'pointer',
    },
    checkLabel: { fontSize: 14, color: C.text, fontWeight: 600 },
    checkSub: { fontSize: 12, color: C.muted, marginTop: 2 },
    checkBox: (on) => ({
      width: 20, height: 20, borderRadius: 4,
      border: `2px solid ${on ? 'var(--pb-orange)' : C.border}`,
      background: on ? 'var(--pb-orange)' : 'transparent',
      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    }),
  };

  const connectSpotify = () => {
    sessionStorage.setItem('pandora_pre_spotify', JSON.stringify({
      name, matchTarget, timeLimit, musicSource, gameMode, blindMode,
      djPickCount, playlistName, playlistHint, djHostTarget, djPenaltyEnabled, djPenaltyAmount, bingoTheme, bingoCustom,
    }));
    window.location.href = '/auth/spotify';
  };

  const hostGame = () => {
    if (!name.trim()) { alert('Enter your name'); return; }
    // Standard mode doesn't require a playlist name today — the artist pool
    // isn't actually driven by it yet (dynamic-songs.js just returns a
    // shuffled static pool regardless of name). Other modes still require it:
    // DJ Battle and Newlywed/Gong Show show/use the name more directly.
    if (!['standard', 'party', 'bingo'].includes(gameMode) && !playlistName.trim()) { alert('Enter a playlist name'); return; }
    if (musicSource === 'spotify' && !spotifyConnected) { alert('Connect your Spotify account first'); return; }
    const resolvedSource = (musicSource === 'spotify' && !spotifyAvailable) ? 'manual' : musicSource;
    socket.emit('host:create', {
      hostName: name.trim(), matchTarget, timeLimit,
      musicSource: resolvedSource, gameMode, blindMode,
      djPickCount, playlistName: playlistName.trim(), playlistHint: playlistHint.trim(),
      playlistId: resolvedSource === 'spotify' && !isBingo ? playlistId : null,
      djHostTarget, djPenaltyEnabled, djPenaltyAmount,
      bingoTheme: isBingo ? bingoTheme : undefined,
      bingoCustom: isBingo ? bingoCustom : undefined,
    });
  };

  const joinGame = () => {
    if (!name.trim()) { alert('Enter your name'); return; }
    if (!roomCode.trim()) { alert('Enter room code'); return; }
    socket.emit('player:join', { playerName: name.trim(), roomCode: roomCode.trim().toUpperCase() });
  };

  const effectiveMaxTarget = 10;
  const matchTargetLabel = gameMode === 'gongshow' ? 'Points to win' : gameMode === 'djbattle' ? 'Points to win' : 'Matches to win';

  if (mode === 'home') return (
    <div style={s.outer}>
      <StageCurtains />
      <div className="wood" style={{ ...s.card, position: 'relative', zIndex: 1 }}>
        <div style={s.titleWrap}>
          <div className="bulbs" style={{ ...s.title, display: 'inline-block', padding: '10px 22px' }}>PANDORA BINGO</div>
          <div style={s.sub}>Pick songs or artists you think will play.<br />First to match wins the stage.</div>
        </div>
        <label style={s.label}>Your name</label>
        <input style={s.input} value={name} onChange={e => setName(e.target.value)} placeholder="Enter your name" />
        <button style={s.btnPrimary} onClick={() => setMode('host')}>Host a Game</button>
        <button style={s.btnSecondary} onClick={() => setMode('join')}>Join a Game</button>
        <button
          style={{ ...s.btnSecondary, marginTop: 6, color: C.amber, borderColor: 'rgba(var(--pb-gold-rgb),0.35)', fontSize: 13 }}
          onClick={onLeaderboard}
        >
          🏆 Leaderboard
        </button>
      </div>
    </div>
  );

  if (mode === 'join') return (
    <div style={s.outer}>
      <StageCurtains />
      <div className="wood" style={s.card}>
        <button style={s.back} onClick={() => setMode('home')}>← Back</button>
        <div style={s.titleWrap}>
          <div style={s.title}>JOIN GAME</div>
          <div style={s.sub}>Enter your name and room code</div>
        </div>
        <label style={s.label}>Your name</label>
        <input style={s.input} value={name} onChange={e => setName(e.target.value)} placeholder="Enter your name" />
        <label style={s.label}>Room code</label>
        <input
          style={{
            ...s.input,
            textTransform: 'uppercase',
            letterSpacing: 6,
            fontSize: 22,
            fontFamily: "'Shrikhand', cursive",
            color: C.amber,
            textShadow: `0 0 8px rgba(var(--pb-gold-rgb),0.5)`,
            textAlign: 'center',
          }}
          value={roomCode}
          onChange={e => setRoomCode(e.target.value)}
          placeholder="XXXXXX"
          maxLength={6}
        />
        <button style={s.btnPrimary} onClick={joinGame}>Join Room</button>
      </div>
    </div>
  );

  // Host settings
  return (
    <div style={s.outer}>
      <StageCurtains />
      <div className="wood" style={s.card}>
        <button style={s.back} onClick={() => setMode('home')}>← Back</button>
        <div style={{ fontFamily: "'Shrikhand', cursive", fontSize: 18, fontWeight: 800, color: C.amber, marginBottom: 4, textShadow: `0 0 8px rgba(var(--pb-gold-rgb),0.5)` }}>GAME SETTINGS</div>

        <label style={s.label}>Your name</label>
        <input style={s.input} value={name} onChange={e => setName(e.target.value)} placeholder="Enter your name" />

        <div style={s.divider} />
        <label style={s.label}>Game mode</label>

        <div style={s.gameModeCard(gameMode === 'standard', GAME_MODES.standard.accent)} onClick={() => setGameMode('standard')}>
          <div style={s.gameModeTitle(gameMode === 'standard', GAME_MODES.standard.accent)}>{GAME_MODES.standard.label}</div>
          <div style={s.gameModeSub}>{GAME_MODES.standard.description}</div>
        </div>

        <div
          style={s.gameModeCard(gameMode === 'party', GAME_MODES.party.accent)}
          onClick={() => { setGameMode('party'); setMatchTarget(3); }}
        >
          <div style={s.gameModeTitle(gameMode === 'party', GAME_MODES.party.accent)}>
            {GAME_MODES.party.label}
            <span style={s.badge('rgba(var(--pb-aqua-rgb),0.15)', GAME_MODES.party.accent, 'rgba(var(--pb-aqua-rgb),0.4)')}>NEW</span>
          </div>
          <div style={s.gameModeSub}>{GAME_MODES.party.description}</div>
        </div>

        <div style={s.gameModeCard(isBingo, GAME_MODES.bingo.accent)} onClick={() => setGameMode('bingo')}>
          <div style={s.gameModeTitle(isBingo, GAME_MODES.bingo.accent)}>
            {GAME_MODES.bingo.label}
            <span style={s.badge('rgba(var(--pb-green-rgb),0.15)', GAME_MODES.bingo.accent, 'rgba(var(--pb-green-rgb),0.45)')}>NEW</span>
          </div>
          <div style={s.gameModeSub}>{GAME_MODES.bingo.description}</div>
        </div>

        {isBingo && (
          <div style={{ padding: '12px 14px', borderRadius: 8, background: 'rgba(var(--pb-green-rgb),0.08)', border: '1px solid rgba(var(--pb-green-rgb),0.3)', marginBottom: 8 }}>
            <label style={{ ...s.label, color: GAME_MODES.bingo.accent }}>Theme night <span style={{ color: C.muted, fontWeight: 400, textTransform: 'none', fontSize: 10 }}>(everyone in the room sees it)</span></label>
            <select style={{ ...s.input, cursor: 'pointer', marginBottom: 6 }} value={bingoTheme} onChange={e => setBingoTheme(e.target.value)}>
              {BINGO_THEME_LIST.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.5 }}>
              {getBingoTheme(bingoTheme).byArtist
                ? 'Sets the artists on the cards and the look of the card. Any song by a listed artist daubs their square.'
                : "Sets the songs on the cards and the look of the card. Play songs from that list: any artist's version counts."}
              No time limit; you end the game when you're ready.
            </div>
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={bingoCustom} onChange={e => setBingoCustom(e.target.checked)}
                style={{ width: 20, height: 20, marginTop: 1, flexShrink: 0, accentColor: 'var(--pb-green)' }} />
              <span style={{ fontSize: 13, color: C.text, lineHeight: 1.45 }}>
                <b>Advanced: custom songs</b>
                <span style={{ display: 'block', fontSize: 11, color: C.muted }}>
                  You can add songs to the list, and players can search any song onto a square during swap time.
                  Then the cards lock and you get a song list to build your playlist before the music starts.
                </span>
              </span>
            </label>
          </div>
        )}

        <div
          style={s.checkRow}
          onClick={() => {
            const next = !showMoreModes;
            setShowMoreModes(next);
            if (!next && gameMode !== 'standard') setGameMode('standard');
          }}
        >
          <div>
            <div style={s.checkLabel}>More game modes</div>
            <div style={s.checkSub}>Newlywed, Gong Show, DJ Battle</div>
          </div>
          <div style={s.checkBox(showMoreModes)}>
            {showMoreModes && <span style={{ color: '#fff', fontSize: 13, fontWeight: 800 }}>✓</span>}
          </div>
        </div>

        {showMoreModes && (
          <>
            <div style={s.gameModeCard(gameMode === 'newlywed', GAME_MODES.newlywed.accent)} onClick={() => setGameMode('newlywed')}>
              <div style={s.gameModeTitle(gameMode === 'newlywed', GAME_MODES.newlywed.accent)}>
                {GAME_MODES.newlywed.label}
                <span style={s.badge('rgba(var(--pb-gold-rgb),0.15)', C.amber, 'rgba(var(--pb-gold-rgb),0.4)')}>NEW</span>
              </div>
              <div style={s.gameModeSub}>{GAME_MODES.newlywed.description}</div>
            </div>

            <div style={s.gameModeCard(gameMode === 'gongshow', GAME_MODES.gongshow.accent)} onClick={() => setGameMode('gongshow')}>
              <div style={s.gameModeTitle(gameMode === 'gongshow', GAME_MODES.gongshow.accent)}>
                {GAME_MODES.gongshow.label}
                <span style={s.badge('rgba(var(--pb-orange-rgb),0.15)', 'var(--pb-orange)', 'rgba(var(--pb-orange-rgb),0.4)')}>NEW</span>
              </div>
              <div style={s.gameModeSub}>{GAME_MODES.gongshow.description}</div>
            </div>

            <div style={s.gameModeCard(gameMode === 'djbattle', GAME_MODES.djbattle.accent)} onClick={() => { setGameMode('djbattle'); setTimeLimit(40); }}>
              <div style={s.gameModeTitle(gameMode === 'djbattle', GAME_MODES.djbattle.accent)}>
                {GAME_MODES.djbattle.label}
                <span style={s.badge('rgba(var(--pb-aqua-rgb),0.15)', 'var(--pb-aqua)', 'rgba(var(--pb-aqua-rgb),0.4)')}>NEW</span>
              </div>
              <div style={s.gameModeSub}>{GAME_MODES.djbattle.description}</div>
            </div>
          </>
        )}

        {gameMode === 'djbattle' && (
          <div style={{ padding: '14px 16px', borderRadius: 8, background: 'rgba(var(--pb-aqua-rgb),0.07)', border: '1px solid rgba(var(--pb-aqua-rgb),0.25)', marginBottom: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--pb-aqua)', fontWeight: 700, marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.07em' }}>Playlist details</div>
            <label style={{ ...s.label, color: 'var(--pb-aqua)' }}>Playlist name <span style={{ color: C.muted, fontWeight: 400, textTransform: 'none' }}>(shown to players)</span></label>
            <input
              style={{ ...s.input, marginBottom: 10, border: '1px solid rgba(var(--pb-aqua-rgb),0.4)' }}
              value={playlistName}
              onChange={e => setPlaylistName(e.target.value)}
              placeholder="e.g. My 2000s Throwback Mix"
            />
            <label style={{ ...s.label, color: 'var(--pb-aqua)' }}>Hint for players <span style={{ color: C.muted, fontWeight: 400, textTransform: 'none' }}>(optional)</span></label>
            <input
              style={{ ...s.input, marginBottom: 10, border: '1px solid rgba(var(--pb-aqua-rgb),0.4)' }}
              value={playlistHint}
              onChange={e => setPlaylistHint(e.target.value)}
              placeholder="e.g. All artists who peaked in the 2000s"
            />
            <details>
              <summary style={{ fontSize: 12, color: 'var(--pb-aqua)', fontWeight: 700, cursor: 'pointer', marginBottom: 10 }}>
                Advanced DJ settings <span style={{ color: C.muted, fontWeight: 400 }}>(defaults work fine for most games)</span>
              </summary>

              <label style={{ ...s.label, color: 'var(--pb-aqua)', marginTop: 10 }}>Artists per player</label>
              <input
                type="number"
                style={{ ...s.numInput, width: '100%', boxSizing: 'border-box', marginBottom: 0, border: '1px solid rgba(var(--pb-aqua-rgb),0.4)' }}
                min={1} max={15}
                value={djPickCount}
                onChange={e => setDjPickCount(Math.max(1, Math.min(15, parseInt(e.target.value) || 1)))}
              />
              <div style={{ fontSize: 11, color: C.muted, marginTop: 4, marginBottom: 10 }}>How many artists each player picks (1–15). Default: 5.</div>

              <label style={{ ...s.label, color: 'var(--pb-aqua)' }}>DJ score target <span style={{ color: C.muted, fontWeight: 400, textTransform: 'none' }}>(DJ's own win threshold)</span></label>
              <input
                type="number"
                style={{ ...s.numInput, width: '100%', boxSizing: 'border-box', marginBottom: 0, border: '1px solid rgba(var(--pb-aqua-rgb),0.4)' }}
                min={1} max={50}
                value={djHostTarget}
                onChange={e => setDjHostTarget(Math.max(1, parseInt(e.target.value) || 1))}
              />
              <div style={{ fontSize: 11, color: C.muted, marginTop: 4, marginBottom: 10 }}>DJ wins when reaching this score. Default: 10.</div>

              <div
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 8, background: 'rgba(var(--pb-aqua-rgb),0.06)', border: `1px solid ${djPenaltyEnabled ? 'rgba(var(--pb-aqua-rgb),0.5)' : 'rgba(var(--pb-aqua-rgb),0.2)'}`, marginBottom: 6, cursor: 'pointer' }}
                onClick={() => setDjPenaltyEnabled(!djPenaltyEnabled)}
              >
                <div>
                  <div style={{ fontSize: 13, color: djPenaltyEnabled ? 'var(--pb-aqua)' : C.text, fontWeight: 700 }}>⚡ DJ penalty mode</div>
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>DJ loses points when a player correctly guesses an artist.</div>
                </div>
                <div style={{ width: 20, height: 20, borderRadius: 4, border: `2px solid ${djPenaltyEnabled ? 'var(--pb-aqua)' : C.border}`, background: djPenaltyEnabled ? 'var(--pb-aqua)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {djPenaltyEnabled && <span style={{ color: '#fff', fontSize: 13, fontWeight: 800 }}>✓</span>}
                </div>
              </div>

              {djPenaltyEnabled && (
                <>
                  <label style={{ ...s.label, color: 'var(--pb-aqua)' }}>Penalty amount <span style={{ color: C.muted, fontWeight: 400, textTransform: 'none' }}>(points lost per matched song)</span></label>
                  <input
                    type="number"
                    style={{ ...s.numInput, width: '100%', boxSizing: 'border-box', marginBottom: 0, border: '1px solid rgba(var(--pb-aqua-rgb),0.4)' }}
                    min={0.1} max={5} step={0.1}
                    value={djPenaltyAmount}
                    onChange={e => {
                      const v = parseFloat(e.target.value);
                      if (!isNaN(v)) setDjPenaltyAmount(Math.round(Math.max(0.1, Math.min(5, v)) * 10) / 10);
                    }}
                  />
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>Default: 1.0. One decimal place allowed.</div>
                </>
              )}
            </details>
          </div>
        )}

        {gameMode === 'gongshow' && (
          <div style={s.checkRow} onClick={() => setBlindMode(!blindMode)}>
            <div>
              <div style={s.checkLabel}>🙈 Blind mode</div>
              <div style={s.checkSub}>Your own picks are hidden from you until each song plays.</div>
            </div>
            <div style={s.checkBox(blindMode)}>
              {blindMode && <span style={{ color: '#fff', fontSize: 13, fontWeight: 800 }}>✓</span>}
            </div>
          </div>
        )}

        <div style={s.divider} />
        <label style={s.label}>Music source</label>
        <div style={s.sourceCard(musicSource === 'manual')} onClick={() => setMusicSource('manual')}>
          <div style={s.sourceTitle(musicSource === 'manual')}>Manual</div>
          <div style={s.sourceSub}>Host marks songs as they play. Works with any music source.</div>
        </div>
        <div style={s.sourceCard(musicSource === 'audd')} onClick={() => setMusicSource('audd')}>
          <div style={s.sourceTitle(musicSource === 'audd')}>🎙 Auto-detect (mic)</div>
          <div style={s.sourceSub}>Host's device listens via microphone and identifies songs automatically. Works with any music app.</div>
        </div>
        {musicSource === 'audd' && (
          <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(var(--pb-blue-rgb),0.08)', border: '1px solid rgba(var(--pb-blue-rgb),0.25)', marginBottom: 8 }}>
            <div style={{ fontSize: 12, color: C.indigo, fontWeight: 600, marginBottom: 4 }}>How it works</div>
            <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.5 }}>
              When the game starts, your browser will ask for microphone permission. It captures short audio clips every ~15 seconds and identifies the song automatically — no setup required.
            </div>
          </div>
        )}
        {spotifyAvailable && (
          <>
            <div
              style={{
                ...s.sourceCard(musicSource === 'spotify' && !spotifyNotWhitelisted),
                opacity: spotifyNotWhitelisted ? 0.5 : 1,
                cursor: spotifyNotWhitelisted ? 'not-allowed' : 'pointer',
              }}
              onClick={() => !spotifyNotWhitelisted && setMusicSource('spotify')}
            >
              <div style={s.sourceTitle(musicSource === 'spotify' && !spotifyNotWhitelisted)}>
                Spotify {spotifyNotWhitelisted && <span style={{ fontSize: 11, color: 'var(--pb-orange)', fontWeight: 600 }}>— not whitelisted</span>}
              </div>
              <div style={s.sourceSub}>
                {spotifyNotWhitelisted
                  ? 'Your account is not whitelisted for this app. Use mic detection instead.'
                  : 'Auto-detects songs from Spotify. Requires Spotify account.'}
              </div>
            </div>
            {spotifyNotWhitelisted && (
              <div style={{ padding: '8px 12px', borderRadius: 8, background: 'rgba(var(--pb-orange-rgb),0.07)', border: '1px solid rgba(var(--pb-orange-rgb),0.25)', marginBottom: 8, fontSize: 12, color: 'var(--pb-orange-lt)', lineHeight: 1.5 }}>
                Your Spotify account isn't approved for this app's developer mode. Mic detection will be used instead — it works with any music source.
              </div>
            )}
            {musicSource === 'spotify' && !spotifyNotWhitelisted && (
              <div style={{ marginBottom: 16 }}>
                {spotifyConnected ? (
                  <>
                    <div style={s.spotifyBadge}>
                      <span style={{ fontSize: 16 }}>✓</span>
                      <span style={s.spotifyBadgeText}>Spotify connected</span>
                    </div>
                    {/* Playlist picker — seeds the pick pool from the playlist's real artists.
                        Not used by Bingo Night: its cards come from the theme's song list. */}
                    {isBingo ? (
                      <div style={{ fontSize: 11, color: C.muted, marginTop: 8, lineHeight: 1.5 }}>
                        Play songs from the theme night's list in Spotify; each one daubs itself about 5 seconds after it starts.
                      </div>
                    ) : <>
                    <label style={{ ...s.label, marginTop: 12 }}>Playlist for this game <span style={{ color: C.muted, fontWeight: 400, textTransform: 'none', fontSize: 10 }}>(recommended)</span></label>
                    <select
                      style={{ ...s.input, cursor: 'pointer' }}
                      value={playlistId || ''}
                      onChange={e => {
                        const id = e.target.value || null;
                        setPlaylistId(id);
                        const p = playlists.find(pl => pl.id === id);
                        if (p) setPlaylistName(p.name);
                      }}
                    >
                      <option value="">{playlistsLoading ? 'Loading your playlists…' : '— No playlist (random artist pool) —'}</option>
                      {playlists.map(p => (
                        <option key={p.id} value={p.id}>{p.name}{p.trackCount ? ` (${p.trackCount})` : ''}</option>
                      ))}
                    </select>
                    <div style={{ fontSize: 11, color: C.muted, marginTop: 6, lineHeight: 1.5 }}>
                      {playlistId
                        ? 'Players will pick from the artists actually on this playlist, so their picks are guaranteed to come up as it plays.'
                        : 'Pick the playlist you’ll actually play. Without one, players pick from a generic artist pool that may not match what plays.'}
                    </div>
                    {playlistsError && <div style={{ fontSize: 11, color: 'var(--pb-orange-lt)', marginTop: 6 }}>{playlistsError}</div>}
                    </>}
                  </>
                ) : (
                  <button style={s.btnSpotify} onClick={connectSpotify}>Connect Spotify</button>
                )}
              </div>
            )}
          </>
        )}

        <div style={s.divider} />
        {/* ── Pick mode retired — artist mode only ──────────────────────────
        <label style={s.label}>Pick mode</label>
        {gameMode === 'djbattle' ? (
          <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(var(--pb-aqua-rgb),0.08)', border: '1px solid rgba(var(--pb-aqua-rgb),0.25)', marginBottom: 8 }}>
            <div style={{ fontSize: 13, color: 'var(--pb-aqua)', fontWeight: 700 }}>Artist mode only</div>
            <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>DJ Battle always uses artist mode.</div>
          </div>
        ) : (
          <div style={s.toggle}>
            <button style={s.toggleBtn(pickMode === 'songs')} onClick={() => setPickMode('songs')}>Songs</button>
            <button style={s.toggleBtn(pickMode === 'artists')} onClick={() => setPickMode('artists')}>Artists</button>
          </div>
        )}
        ── End pick mode ── */}

        {/* ── Genre picker retired — pool driven by playlist name ────────────
        <label style={s.label}>Genre</label>
        <div style={s.genreGrid}>
          {GENRES.map(g => (
            <button key={g} style={s.genreBtn(genre === g)} onClick={() => setGenre(g)}>{g}</button>
          ))}
        </div>
        ── End genre picker ── */}

        {/* ── Universal playlist name (all modes) ── */}
        {gameMode !== 'djbattle' && !isBingo && (
          <>
            <label style={s.label}>Playlist name <span style={{ color: C.muted, fontWeight: 400, textTransform: 'none', fontSize: 10 }}>{gameMode === 'standard' ? '(optional)' : '(used to suggest artists to players)'}</span></label>
            <input
              style={s.input}
              value={playlistName}
              onChange={e => setPlaylistName(e.target.value)}
              placeholder="e.g. 2000s Hip-Hop Throwback"
            />
          </>
        )}

        {!isBingo && <div style={s.row}>
          <div style={{ flex: 1 }}>
            <label style={s.label}>{matchTargetLabel}</label>
            <input type="number" style={s.numInput}
              min={1} max={effectiveMaxTarget}
              value={matchTarget}
              onChange={e => setMatchTarget(Math.min(effectiveMaxTarget, parseInt(e.target.value) || 1))}
            />
          </div>
          <div style={{ flex: 1 }}>
            <label style={s.label}>Time limit (min)</label>
            <input type="number" style={s.numInput} min={5} max={60} step={5} value={timeLimit} onChange={e => setTimeLimit(parseInt(e.target.value))} />
          </div>
        </div>}

        <div style={s.divider} />
        <label style={s.label}>App theme <span style={{ color: C.muted, fontWeight: 400, textTransform: 'none', fontSize: 10 }}>(this device)</span></label>
        <select
          style={{ ...s.input, cursor: 'pointer', marginBottom: 20 }}
          value={skin}
          onChange={e => { const id = e.target.value; setSkin(id); setTheme(id); }}
        >
          {SKINS.map(sk => <option key={sk.id} value={sk.id}>{sk.label}</option>)}
        </select>

        <button style={s.btnPrimary} onClick={hostGame}>Create Room</button>
      </div>
    </div>
  );
}
