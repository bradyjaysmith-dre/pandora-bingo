import React, { useState, useEffect, useRef, useCallback } from 'react';
import socket from '../socket.js';
import { playHit, playGong, playBackfire, playWildcard, playPenalty, playWin } from '../sounds.js';
import { useWakeLock } from '../hooks/useWakeLock.js';
import { useNotificationPermission, useAuddBackgroundReminder } from '../hooks/useAuddBackgroundReminder.js';
import { GC } from '../theme.js';
import { BingoCardPanel, BingoCallerBoard, BingoHostMarkList, BingoEvents, BingoHeader } from './BingoNight.jsx';

function formatTime(seconds) {
  if (!seconds && seconds !== 0) return '--:--';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m + ':' + String(s).padStart(2, '0');
}

// ─── Shared client-side match helper ──────────────────────────────────────────
// Mirrors server game.js songMatchesPick: ID-first, string fallback.
function pickMatchesSong(pick, song, isArtistMode) {
  if (isArtistMode) {
    if (pick.id && song.artistIds && song.artistIds.length) return song.artistIds.includes(pick.id);
    const pa = (song.artist || '').toLowerCase().split(/\s*[,&]\s*|\s+ft\.?\s+|\s+feat\.?\s+/).map(a => a.trim());
    return pa.some(a => a === (pick.name || '').toLowerCase().trim());
  }
  if (pick.id && song.id) return pick.id === song.id;
  return song.title === pick.title;
}

// ─── Standard card ────────────────────────────────────────────────────────────

function StandardCard({ me, room, isArtistMode }) {
  const s = cardStyles();
  const isMatched = (pick) => room.playedSongs.some(s => pickMatchesSong(pick, s, isArtistMode));

  return (
    <>
      <div style={s.grid}>
        {me.picks.map((pick, i) => {
          const matched = isMatched(pick);
          const matchedSongs = isArtistMode && matched ? room.playedSongs.filter(s => pickMatchesSong(pick, s, true)) : [];
          return (
            <div key={i} style={s.song(matched)}>
              <div style={s.songTitle(matched)}>{matched ? '✓ ' : ''}{isArtistMode ? pick.name : pick.title}</div>
              {!isArtistMode && <div style={s.songArtist(matched)}>{pick.artist}</div>}
              {isArtistMode && matched && <div style={s.songArtist(matched)}>{matchedSongs.map(p => p.title).join(', ')}</div>}
            </div>
          );
        })}
      </div>
      <PlayedList room={room} />
    </>
  );
}

// ─── Newlywed card ────────────────────────────────────────────────────────────

function NewlywedCard({ me, room, playerId, isArtistMode }) {
  const s = cardStyles();

  const smp = (song, pick) => pickMatchesSong(pick, song, isArtistMode);

  const isMainMatched = (pick) => room.playedSongs.some(s => smp(s, pick));
  const isBackupPlayed = (pick) => room.playedSongs.some(s => smp(s, pick));
  const isWildcardPlayed = (pick) => room.playedSongs.some(s => smp(s, pick));
  const isGuessHit = (pick) => {
    if (!isMainMatched(pick)) return false;
    return room.players.some(p => {
      if (p.id === playerId) return false;
      return [...(p.picks||[]),...(p.backups||[])].some(ep => pickMatchesSong(ep, { id: pick.id, title: pick.title, artist: pick.artist, artistIds: pick.artistIds }, isArtistMode));
    });
  };

  const debt = me.backupDebt || 0;
  const backupsPlayed = (me.backups||[]).filter(p => isBackupPlayed(p)).length;
  const wildcardsPlayed = (me.wildcards||[]).filter(p => isWildcardPlayed(p)).length;
  const totalDebtCleared = backupsPlayed + wildcardsPlayed;
  const debtRemaining = Math.max(0, debt - totalDebtCleared);

  const nwS = {
    debtBanner: { display:'flex', alignItems:'center', gap:10, padding:'10px 14px', borderRadius:8, marginBottom:14, background: debtRemaining > 0 ? GC.redDim : GC.greenDim, border:`1px solid ${debtRemaining > 0 ? 'rgba(var(--pb-orange-rgb),0.3)' : 'rgba(var(--pb-green-rgb),0.3)'}` },
    debtText: { fontSize:13, fontWeight:600, color: debtRemaining > 0 ? GC.red : GC.green, lineHeight:1.3 },
    wildcardBanner: { display:'flex', alignItems:'center', gap:10, padding:'10px 14px', borderRadius:8, marginBottom:14, background:GC.amberDim, border:'1px solid rgba(var(--pb-gold-rgb),0.3)' },
    sectionHeader: { display:'flex', alignItems:'center', gap:8, marginBottom:8 },
    sectionLabel: { fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:'0.05em' },
    guessRow: (hit) => ({ padding:'10px 12px', borderRadius:8, marginBottom:6, background: hit ? GC.greenDim : GC.alt, border:`1px solid ${hit ? 'rgba(var(--pb-green-rgb),0.3)' : GC.border}`, display:'flex', alignItems:'center', justifyContent:'space-between' }),
    guessBadge: (hit) => ({ fontSize:11, fontWeight:700, padding:'2px 8px', borderRadius:10, background: hit ? GC.greenDim : GC.panel, color: hit ? GC.green : GC.muted }),
  };

  return (
    <div>
      {debt > 0 && (
        <div style={nwS.debtBanner}>
          <span style={{fontSize:18}}>{debtRemaining > 0 ? '⚠️' : '✓'}</span>
          <div>
            <div style={nwS.debtText}>{debtRemaining > 0 ? `${debtRemaining} backup${debtRemaining>1?'s':''} still needed` : 'All obligations cleared!'}</div>
            {debtRemaining > 0 && <div style={{fontSize:11,color:'var(--pb-muted-lt)',marginTop:2}}>{totalDebtCleared} of {debt} cleared</div>}
          </div>
        </div>
      )}
      {(me.wildcards||[]).length > 0 && (
        <div style={nwS.wildcardBanner}>
          <span style={{fontSize:18}}>🃏</span>
          <div>
            <div style={{fontSize:13,fontWeight:600,color:'var(--pb-gold)'}}>Wildcard earned!</div>
            <div style={{fontSize:11,color:'var(--pb-gold)',marginTop:2}}>{(me.wildcards||[]).map(w => isArtistMode?w.name:w.title).join(', ')}</div>
          </div>
        </div>
      )}
      <div style={{marginBottom:16}}>
        <div style={nwS.sectionHeader}><span style={{...nwS.sectionLabel,color:'var(--pb-blue)'}}>Main picks</span><span style={{fontSize:11,color:'var(--pb-muted)'}}>{me.picks.filter(p=>isMainMatched(p)).length} / {room.matchTarget} matched</span></div>
        <div style={s.grid}>{(me.picks||[]).map((pick,i) => { const matched=isMainMatched(pick); return <div key={i} style={s.song(matched)}><div style={s.songTitle(matched)}>{matched?'✓ ':''}{isArtistMode?pick.name:pick.title}</div>{!isArtistMode&&<div style={s.songArtist(matched)}>{pick.artist}</div>}</div>; })}</div>
      </div>
      {(me.backups||[]).length > 0 && (
        <div style={{marginBottom:16}}>
          <div style={nwS.sectionHeader}><span style={{...nwS.sectionLabel,color:'var(--pb-gold)'}}>Backups</span><span style={{fontSize:11,color:'var(--pb-muted)'}}>{backupsPlayed} played</span></div>
          <div style={s.grid}>{(me.backups||[]).map((pick,i) => { const played=isBackupPlayed(pick); return <div key={i} style={{...s.song(false),border:played?'1px solid var(--pb-gold-dk)':'1px solid var(--pb-panel-edge)',background:played?'var(--pb-panel-alt)':'var(--pb-panel)'}}><div style={{...s.songTitle(false),color:played?'var(--pb-gold)':'var(--pb-muted-lt)'}}>{played?'✓ ':''}{isArtistMode?pick.name:pick.title}</div>{!isArtistMode&&<div style={s.songArtist(false)}>{pick.artist}</div>}</div>; })}</div>
        </div>
      )}
      {(me.wildcards||[]).length > 0 && (
        <div style={{marginBottom:16}}>
          <div style={nwS.sectionHeader}><span style={{...nwS.sectionLabel,color:'var(--pb-gold)'}}>🃏 Wildcards</span></div>
          <div style={s.grid}>{(me.wildcards||[]).map((pick,i) => { const played=isWildcardPlayed(pick); return <div key={i} style={{...s.song(false),border:'1px solid var(--pb-gold-dk)',background:played?'var(--pb-panel-alt)':'var(--pb-panel)'}}><div style={{...s.songTitle(false),color:played?'var(--pb-gold)':'var(--pb-gold)'}}>{played?'✓ ':''}🃏 {isArtistMode?pick.name:pick.title}</div>{!isArtistMode&&<div style={s.songArtist(false)}>{pick.artist}</div>}</div>; })}</div>
        </div>
      )}
      {(me.guesses||[]).length > 0 && (
        <div style={{marginBottom:16}}>
          <div style={nwS.sectionHeader}><span style={{...nwS.sectionLabel,color:'var(--pb-pink)'}}>🔒 Secret guesses</span><span style={{fontSize:11,color:'var(--pb-muted)'}}>{me.guessHits||0} hit</span></div>
          {(me.guesses||[]).map((pick,i) => { const hit=isGuessHit(pick); return <div key={i} style={nwS.guessRow(hit)}><span style={{fontSize:13,fontWeight:600,color:hit?'var(--pb-green-lt)':'var(--pb-cream)'}}>{isArtistMode?pick.name:pick.title}</span><span style={nwS.guessBadge(hit)}>{hit?'Hit!':'Watching...'}</span></div>; })}
        </div>
      )}
      <PlayedList room={room} />
    </div>
  );
}

// ─── Gong Show card ───────────────────────────────────────────────────────────

function GongShowCard({ me, room, isArtistMode }) {
  const s = cardStyles();
  const blind = room.blindMode;

  const smp = (song, pick) => pickMatchesSong(pick, song, isArtistMode);

  // In blind mode, only show revealed picks; otherwise show all
  const visiblePicks = blind
    ? (me.picks||[]).filter(pick => (me.revealedPicks||[]).some(r => isArtistMode ? r.name===pick.name : r.title===pick.title))
    : (me.picks||[]);

  const visibleGongs = blind
    ? (me.gongs||[]).filter(gong => (me.revealedGongs||[]).some(r => isArtistMode ? r.name===gong.name : r.title===gong.title))
    : (me.gongs||[]);

  const isMatched = (pick) => room.playedSongs.some(s => smp(s, pick));
  const isGonged = (pick) => {
    // Was this main pick cancelled by a single gong?
    if (!isMatched(pick)) return false;
    // Check gong events embedded in playedSongs context — we infer from score not going up
    // We show it based on revealedGongs from other players visible in room
    return room.players.some(p => p.id !== me.id && (p.revealedGongs||[]).some(g => isArtistMode ? g.name===pick.name : g.title===pick.title));
  };

  const gsS = {
    blindBanner: { display:'flex', alignItems:'center', gap:8, padding:'10px 14px', borderRadius:8, marginBottom:14, background:GC.alt, border:`1px solid ${GC.indigo}55` },
    blindText: { fontSize:13, color:GC.indigo, fontWeight:600 },
    sectionHeader: { fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:8, color:GC.muted },
    unrevealed: { fontSize:13, color:GC.muted, fontStyle:'italic', marginBottom:8 },
    gongItem: (fired) => ({ padding:'10px 12px', borderRadius:8, marginBottom:6, background: fired ? GC.redDim : GC.alt, border:`1px solid ${fired ? 'rgba(var(--pb-orange-rgb),0.3)' : GC.border}`, display:'flex', alignItems:'center', justifyContent:'space-between' }),
    gongBadge: (fired) => ({ fontSize:11, fontWeight:700, padding:'2px 8px', borderRadius:10, background: fired ? GC.redDim : GC.panel, color: fired ? GC.red : GC.muted }),
  };

  const hiddenMainCount = blind ? (me.picks||[]).length - visiblePicks.length : 0;
  const hiddenGongCount = blind ? (me.gongs||[]).length - visibleGongs.length : 0;

  return (
    <div>
      {blind && (
        <div style={gsS.blindBanner}>
          <span style={{fontSize:18}}>🙈</span>
          <div>
            <div style={gsS.blindText}>Blind mode is on</div>
            <div style={{fontSize:11,color:'var(--pb-muted-lt)',marginTop:2}}>Your picks reveal as songs play. Stay surprised!</div>
          </div>
        </div>
      )}

      {/* Main picks */}
      <div style={{marginBottom:16}}>
        <div style={gsS.sectionHeader}>🎵 Main picks — {me.score} pts</div>
        {hiddenMainCount > 0 && <div style={gsS.unrevealed}>🙈 {hiddenMainCount} pick{hiddenMainCount>1?'s':''} still hidden...</div>}
        <div style={s.grid}>
          {visiblePicks.map((pick, i) => {
            const matched = isMatched(pick);
            const gonged = isGonged(pick);
            const bg = gonged ? 'var(--pb-orange-dk)' : matched ? 'var(--pb-green-dk)' : 'var(--pb-panel)';
            const border = gonged ? 'var(--pb-orange-dk)' : matched ? 'var(--pb-green-dk)' : 'var(--pb-panel-edge)';
            const color = gonged ? 'var(--pb-orange)' : matched ? 'var(--pb-green-lt)' : 'var(--pb-cream)';
            return (
              <div key={i} style={{padding:'10px 12px',borderRadius:8,background:bg,border:`1px solid ${border}`}}>
                <div style={{fontSize:13,fontWeight:600,color,marginBottom:2}}>
                  {gonged ? '🔔 GONGED — ' : matched ? '✓ ' : ''}{isArtistMode ? pick.name : pick.title}
                </div>
                {!isArtistMode && <div style={{fontSize:12,color:'var(--pb-muted)'}}>{pick.artist}</div>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Gong picks */}
      <div style={{marginBottom:16}}>
        <div style={gsS.sectionHeader}>🔔 Gong picks</div>
        {hiddenGongCount > 0 && <div style={gsS.unrevealed}>🙈 {hiddenGongCount} gong{hiddenGongCount>1?'s':''} still hidden...</div>}
        {visibleGongs.map((gong, i) => {
          const fired = room.playedSongs.some(s => smp(s, gong));
          return (
            <div key={i} style={gsS.gongItem(fired)}>
              <span style={{fontSize:13,fontWeight:600,color:fired?'var(--pb-orange)':'var(--pb-cream)'}}>{isArtistMode?gong.name:gong.title}</span>
              <span style={gsS.gongBadge(fired)}>{fired?'Fired!':'Waiting...'}</span>
            </div>
          );
        })}
        {visibleGongs.length === 0 && hiddenGongCount === 0 && <div style={{fontSize:13,color:'var(--pb-edge-soft)',fontStyle:'italic'}}>No gongs placed yet.</div>}
      </div>

      <PlayedList room={room} />
    </div>
  );
}

// ─── DJ Battle card ───────────────────────────────────────────────────────────

function DJBattleCard({ me, room, playerId, isHost }) {
  const s = cardStyles();
  const purple = 'var(--pb-aqua)';
  const purpleDim = 'rgba(var(--pb-aqua-rgb),0.12)';

  const isMatched = (pick) => room.playedSongs.some(song => {
    // Artist mode matching (DJ Battle is always artist mode)
    if (pick.id && song.artistIds && song.artistIds.length) return song.artistIds.includes(pick.id);
    const pa = (song.artist || '').toLowerCase().split(/\s*[,&]\s*|\s+ft\.?\s+|\s+feat\.?\s+/).map(a => a.trim());
    return pa.some(a => a === (pick.name || '').toLowerCase().trim());
  });

  const djS = {
    playlistBox: {
      padding: '12px 14px', borderRadius: 8, marginBottom: 14,
      background: purpleDim, border: '1px solid rgba(var(--pb-aqua-rgb),0.3)',
    },
    playlistLabel: { fontSize: 11, fontWeight: 700, color: purple, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 },
    playlistName: { fontSize: 15, fontWeight: 700, color: GC.text, marginBottom: 4 },
    playlistHint: { fontSize: 13, color: GC.muted },
    hostScoreBox: {
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '10px 14px', borderRadius: 8, marginBottom: 14,
      background: 'rgba(var(--pb-aqua-rgb),0.07)', border: '1px solid rgba(var(--pb-aqua-rgb),0.2)',
    },
    hostScoreLabel: { fontSize: 12, color: purple, fontWeight: 600 },
    hostScoreVal: { fontSize: 22, fontWeight: 800, color: purple, fontFamily: "'Righteous', cursive" },
  };

  if (isHost) {
    // Host sees the scoreboard from their perspective — who's guessing what
    return (
      <div>
        {(room.playlistName || room.playlistHint) && (
          <div style={djS.playlistBox}>
            <div style={djS.playlistLabel}>Your playlist</div>
            {room.playlistName && <div style={djS.playlistName}>{room.playlistName}</div>}
            {room.playlistHint && <div style={djS.playlistHint}>{room.playlistHint}</div>}
          </div>
        )}
        <div style={djS.hostScoreBox}>
          <div>
            <div style={djS.hostScoreLabel}>🎧 Your score (DJ)</div>
            <div style={{ fontSize: 11, color: GC.muted, marginTop: 2 }}>Songs nobody guessed</div>
          </div>
          <div style={djS.hostScoreVal}>{room.hostScore || 0}<span style={{ fontSize: 14, opacity: 0.6 }}> / {room.djHostTarget || 10}</span></div>
        </div>
        {room.djPenaltyEnabled && (
          <div style={{ fontSize: 11, color: 'var(--pb-aqua)', marginTop: 4, marginBottom: 8, opacity: 0.8 }}>⚡ Penalty mode on — −{room.djPenaltyAmount} per player match</div>
        )}
        <PlayedList room={room} />
      </div>
    );
  }

  // Player view — show their picks and match status
  const matchedCount = (me.picks || []).filter(isMatched).length;
  return (
    <div>
      {(room.playlistName || room.playlistHint) && (
        <div style={djS.playlistBox}>
          <div style={djS.playlistLabel}>The playlist</div>
          {room.playlistName && <div style={djS.playlistName}>{room.playlistName}</div>}
          {room.playlistHint && <div style={djS.playlistHint}>{room.playlistHint}</div>}
        </div>
      )}

      {/* Host score indicator */}
      <div style={djS.hostScoreBox}>
        <div>
          <div style={djS.hostScoreLabel}>🎧 DJ score</div>
          <div style={{ fontSize: 11, color: GC.muted, marginTop: 2 }}>
            {room.djPenaltyEnabled ? `Unguessed · −${room.djPenaltyAmount} per match` : 'Unguessed artists'}
          </div>
        </div>
        <div style={djS.hostScoreVal}>{room.hostScore || 0}<span style={{ fontSize: 14, opacity: 0.6 }}> / {room.djHostTarget || 10}</span></div>
      </div>

      <div style={{ fontSize: 11, fontWeight: 700, color: purple, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>
        Your picks — {matchedCount} / {room.matchTarget} matched
      </div>
      <div style={s.grid}>
        {(me.picks || []).map((pick, i) => {
          const matched = isMatched(pick);
          const matchedSongs = matched
            ? room.playedSongs.filter(song => {
                if (pick.id && song.artistIds && song.artistIds.length) return song.artistIds.includes(pick.id);
                const pa = (song.artist || '').toLowerCase().split(/\s*[,&]\s*|\s+ft\.?\s+|\s+feat\.?\s+/).map(a => a.trim());
                return pa.some(a => a === (pick.name || '').toLowerCase().trim());
              })
            : [];
          return (
            <div key={i} style={s.song(matched)}>
              <div style={s.songTitle(matched)}>{matched ? '✓ ' : ''}{pick.name}</div>
              {matched && <div style={s.songArtist(matched)}>{matchedSongs.map(s => s.title).join(', ')}</div>}
            </div>
          );
        })}
      </div>
      <PlayedList room={room} />
    </div>
  );
}

// ─── Shared helpers ───────────────────────────────────────────────────────────

function PlayedList({ room }) {
  const s = cardStyles();
  if (!room.playedSongs || room.playedSongs.length === 0) return null;
  return (
    <div style={{marginTop:8}}>
      <div style={s.playedLabel}>Songs played ({room.playedSongs.length})</div>
      <div style={{display:'flex',flexWrap:'wrap',gap:6}}>
        {room.playedSongs.map((song, i) => (
          <div key={i} style={s.playedChip}>{song.title} <span style={{opacity:0.6}}>— {song.artist}</span></div>
        ))}
      </div>
    </div>
  );
}

// ─── Retro TV colour tokens (game screen) ────────────────────────────────────

function cardStyles() {
  return {
    grid: { display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(min(100%, 160px), 1fr))', gap:8, marginBottom:8 },
    song: (matched) => ({
      padding:'10px 12px', borderRadius:8,
      background: matched ? GC.greenDim : GC.alt,
      border: matched ? `1px solid rgba(var(--pb-green-rgb),0.35)` : `1px solid ${GC.border}`,
      boxShadow: matched ? '0 0 10px rgba(var(--pb-green-rgb),0.15)' : 'none',
      animation: matched ? 'pickHitPulse 0.7s ease-out' : 'none',
    }),
    songTitle: (matched) => ({ fontSize:13, fontWeight:600, color: matched ? GC.green : GC.text, marginBottom:2 }),
    songArtist: (matched) => ({ fontSize:12, color: matched ? GC.green : GC.muted }),
    playedLabel: { fontSize:11, color:GC.muted, textTransform:'uppercase', letterSpacing:'0.07em', fontWeight:700, marginBottom:8 },
    playedChip: { padding:'5px 11px', borderRadius:20, fontSize:12, background:GC.cyanDim, color:GC.cyan, border:'1px solid rgba(var(--pb-aqua-rgb),0.25)' },
  };
}

// ─── Spotify Jam (Group Session) components ───────────────────────────────────

// Host panel — shown in the Spotify host tab.
// Host pastes a Spotify Jam link; it's broadcast to all players via game:updated.
// ─── Manual click-to-mark grid ────────────────────────────────────────────────
// Shared by all three music sources' manual-marking UI (Spotify's and AudD's
// "didn't detect it" fallback, and Manual mode's primary marking screen).
// Song mode is retired — room.songPool is always empty — so this marks a
// predicted *artist* as played, not a song from a static pool.
function ManualMarkGrid({ predictedArtists, playedSongs, compact }) {
  if (predictedArtists.length === 0) {
    return <div style={{fontSize:12,color:'var(--pb-muted)'}}>No artists picked yet.</div>;
  }
  const itemStyle = (played) => ({
    padding: compact ? '8px 10px' : '10px 12px', borderRadius: 8,
    cursor: played ? 'default' : 'pointer',
    background: played ? 'rgba(var(--pb-aqua-rgb),0.15)' : 'var(--pb-panel)',
    border: played ? '1px solid rgba(var(--pb-aqua-rgb),0.3)' : '1px solid var(--pb-panel-edge)',
    opacity: played ? 0.55 : 1,
  });
  return (
    <div style={{display:'grid',gridTemplateColumns:`repeat(auto-fill, minmax(min(100%, ${compact ? 140 : 160}px), 1fr))`,gap:compact ? 6 : 8}}>
      {predictedArtists.map((name, i) => {
        const played = playedSongs.some(p => p.artist === name);
        return (
          <div
            key={i}
            style={itemStyle(played)}
            onClick={() => !played && socket.emit('host:play_song', { songTitle: name, songArtist: name })}
          >
            <div style={{fontSize: compact ? 12 : 13, fontWeight:600, color: played ? 'var(--pb-blue-lt)' : 'var(--pb-cream)'}}>
              {played ? '✓ ' : ''}{name}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SpotifyJamHostPanel({ room }) {
  const [input, setInput] = useState(room.spotifyJamLink || '');
  const [saved, setSaved] = useState(!!room.spotifyJamLink);

  const handleSave = () => {
    socket.emit('host:set_jam_link', { link: input });
    setSaved(true);
  };
  const handleClear = () => {
    setInput('');
    setSaved(false);
    socket.emit('host:set_jam_link', { link: '' });
  };

  return (
    <div style={{
      padding: '12px 14px', borderRadius: 8, marginBottom: 12,
      background: 'rgba(29,185,84,0.07)', border: '1px solid rgba(29,185,84,0.25)',
    }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: '#1DB954', marginBottom: 6 }}>
        🎵 Spotify Jam — sync players
      </div>
      {!saved ? (
        <>
          <div style={{ fontSize: 12, color: GC.muted, marginBottom: 8, lineHeight: 1.5 }}>
            In your Spotify app: tap the speaker icon → <strong style={{ color: GC.text }}>Start a Jam</strong> → Share → copy the link and paste it below.
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              style={{
                flex: 1, padding: '8px 10px', borderRadius: 6,
                background: GC.alt, color: GC.text,
                border: '1px solid rgba(29,185,84,0.4)',
                fontSize: 13, outline: 'none',
              }}
              value={input}
              onChange={e => { setInput(e.target.value); setSaved(false); }}
              placeholder="https://spotify.com/jam/..."
            />
            <button
              onClick={handleSave}
              disabled={!input.trim()}
              style={{
                padding: '8px 14px', borderRadius: 6, border: 'none',
                background: input.trim() ? '#1DB954' : 'var(--pb-panel-edge)',
                color: input.trim() ? '#fff' : GC.muted,
                fontWeight: 700, fontSize: 13, cursor: input.trim() ? 'pointer' : 'not-allowed',
                whiteSpace: 'nowrap',
              }}
            >
              Share
            </button>
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ fontSize: 13, color: 'var(--pb-green-lt)', fontWeight: 600 }}>
            ✓ Jam link shared with players
          </div>
          <button
            onClick={handleClear}
            style={{
              padding: '6px 12px', borderRadius: 6, fontSize: 12, fontWeight: 600,
              background: 'transparent', border: `1px solid ${GC.border}`,
              color: GC.muted, cursor: 'pointer',
            }}
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
}

// Player banner — shown above the tabs when host has shared a Jam link.
function SpotifyJamPlayerBanner({ link }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
      padding: '10px 14px', borderRadius: 8, marginBottom: 12,
      background: 'rgba(29,185,84,0.1)', border: '1px solid rgba(29,185,84,0.35)',
    }}>
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#1DB954', marginBottom: 2 }}>
          🎵 Host started a Spotify Jam
        </div>
        <div style={{ fontSize: 12, color: GC.muted }}>Join to hear the same music in sync</div>
      </div>
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          padding: '8px 14px', borderRadius: 6,
          background: '#1DB954', color: '#fff',
          fontWeight: 700, fontSize: 13,
          textDecoration: 'none', whiteSpace: 'nowrap', flexShrink: 0,
        }}
      >
        Join Jam ↗
      </a>
    </div>
  );
}

// ─── Main GameScreen ──────────────────────────────────────────────────────────

export default function GameScreen({ room, playerId, isHost, spotifyTokens, nowPlaying }) {
  const [tab, setTab] = useState(room.gameMode === 'party' ? 'board' : 'card');
  const [toasts, setToasts] = useState([]); // { id, message, color }

  // Sound tracking refs
  const prevPlayedSongsRef = useRef([]);
  const prevWildcardsLenRef = useRef(0);
  const prevBackupDebtRef = useRef(0);
  const prevPhaseRef = useRef(null);
  const prevGongEventsCountRef = useRef(0);

  // ── AudD mic detection state ─────────────────────────────────────────────
  const [auddStatus, setAuddStatus] = useState('idle'); // idle | requesting | listening | identifying | error
  const [auddLastResult, setAuddLastResult] = useState(null); // { title, artist } | null
  const [auddError, setAuddError] = useState('');
  const [auddLog, setAuddLog] = useState([]); // array of { title, artist } — detected songs this session
  const [audioDevices, setAudioDevices] = useState([]); // available audio input devices
  const DEVICE_KEY = 'pandora_audd_device';
  // '' = browser default. Persisted across sessions so a host's loopback/line-in
  // choice sticks; falls back to '' if the saved device is no longer present.
  const [selectedDeviceId, setSelectedDeviceId] = useState(() => {
    try { return localStorage.getItem(DEVICE_KEY) || ''; } catch { return ''; }
  });
  const selectDevice = useCallback((id) => {
    setSelectedDeviceId(id);
    try { if (id) localStorage.setItem(DEVICE_KEY, id); else localStorage.removeItem(DEVICE_KEY); } catch {}
  }, []);
  const auddStreamRef = useRef(null);
  const auddLoopRef = useRef(null);
  const auddActiveRef = useRef(false);
  const auddPausedRef = useRef(false);       // true while sleeping after a match
  const auddSleepTimerRef = useRef(null);    // setTimeout id for the sleep-until-song-end wake
  const auddPauseTicksRef = useRef(0);        // interval ticks elapsed during the current sleep
  // Back-off when nothing is matching (road noise, songs AudD doesn't know):
  // consecutive sent clips with no usable match, and ticks skipped since the
  // last capture. Saves the monthly AudD budget; any match resets it.
  const auddMissStreakRef = useRef(0);
  const auddBackoffTicksRef = useRef(0);
  // One capture at a time: in a dead zone a request can hang, and stacked-up
  // captures would all hit AudD at once when the signal comes back.
  const auddBusyRef = useRef(false);
  const auddLastMatchRef = useRef(null);     // { title, artist } of the song we're sleeping through
  const auddAudioCtxRef = useRef(null);      // AudioContext backing the silence gate
  const auddAnalyserRef = useRef(null);      // AnalyserNode for RMS level measurement

  // ── AudD capture-loop tuning ───────────────────────────────────────────────
  const AUDD_CLIP_MS = 10000;        // length of each recorded clip (~10s; AudD matches better with more audio)
  const AUDD_INTERVAL_MS = 18000;    // gap between captures while actively listening (leaves headroom past the 10s clip)
  const AUDD_RETRY_MS = 3000;        // delay before the single retry on a miss
  const AUDD_FALLBACK_PAUSE_MS = 60000;  // post-match pause when track length is unknown (legacy behavior)
  const AUDD_MIN_PAUSE_MS = 20000;   // never re-capture sooner than this after a match
  const AUDD_MAX_PAUSE_MS = 360000;  // cap the sleep at 6 min to survive bad length/timecode data
  const AUDD_END_BUFFER_MS = 12000;  // wake ~12s before the estimated song end
  const AUDD_WAKE_EVERY_TICKS = 8;   // during a sleep, do a wake-check every N interval ticks (~144s) to catch host skips (the "New song" button handles deliberate skips instantly)
  const AUDD_SILENCE_RMS = 0.015;    // clips whose average RMS is below this are treated as silence and not sent
  const AUDD_BACKOFF_AFTER = 3;      // misses in a row before slowing down (every 2nd tick, ~36s)
  const AUDD_BACKOFF_MORE = 6;       // misses in a row before slowing further (every 3rd tick, ~54s)

  const isAuddMode = room && room.musicSource === 'audd';

  // Enumerate audio input devices. Called on mount and again after first permission grant
  // (browser only exposes device labels after permission is granted).
  const refreshAudioDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter(d => d.kind === 'audioinput');
      setAudioDevices(inputs);
      // If nothing is selected yet and we have devices, keep '' (browser default)
    } catch (e) {
      // enumerateDevices not available — no selector shown
    }
  }, []);

  // Enumerate on mount so we at least get device IDs (labels need permission first)
  useEffect(() => {
    if (isAuddMode && isHost) refreshAudioDevices();
  }, [isAuddMode, isHost, refreshAudioDevices]);

  // If the saved device is no longer available, fall back to the browser default.
  // Only act once labels are populated (i.e. permission granted and the list is
  // real) so we don't clear a valid saved choice before the device list resolves.
  useEffect(() => {
    if (!selectedDeviceId) return;
    const haveLabels = audioDevices.some(d => d.label);
    if (haveLabels && !audioDevices.some(d => d.deviceId === selectedDeviceId)) {
      selectDevice('');
    }
  }, [audioDevices, selectedDeviceId, selectDevice]);

  const [auddDebugLog, setAuddDebugLog] = useState([]);
  const [showDebug, setShowDebug] = useState(false);
  const [showStats, setShowStats] = useState(false);

  // ── AudD stats ───────────────────────────────────────────────────────────
  // Per-game resets when a new game starts. Cumulative persists in localStorage.
  const STATS_KEY = 'pandora_audd_stats';
  const STATS_DEFAULT = { calls: 0, matches: 0, nulls: 0, retries: 0, skipped: 0 };
  const loadCumulative = () => {
    try { return { ...STATS_DEFAULT, ...(JSON.parse(localStorage.getItem(STATS_KEY)) || {}) }; }
    catch { return { ...STATS_DEFAULT }; }
  };
  const [gameStats, setGameStats] = useState({ ...STATS_DEFAULT });
  const [cumStats, setCumStats] = useState(loadCumulative);

  const recordStat = useCallback((type) => {
    setGameStats(prev => ({ ...prev, [type]: prev[type] + 1 }));
    setCumStats(prev => {
      const next = { ...prev, [type]: prev[type] + 1 };
      try { localStorage.setItem(STATS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  // Reset per-game stats when game phase changes to playing
  useEffect(() => {
    if (room && room.phase === 'playing') {
      setGameStats({ ...STATS_DEFAULT });
    }
  }, [room && room.phase]); // eslint-disable-line

  const auddDebug = (msg) => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setAuddDebugLog(prev => [...prev.slice(-30), `${time} ${msg}`]);
  };

  const captureAndIdentifyRef = useRef(null);
  const stopAuddRef = useRef(null); // set from stopAuddListening, so the cap handler can stop the loop
  const roomCodeRef = useRef(null); // current room code, for attributing AudD calls server-side
  useEffect(() => { roomCodeRef.current = room && room.code ? room.code : null; }, [room]);

  // How long to sleep after a match. When the recognizer returned the track
  // length and where the clip matched (timecode), sleep until shortly before the
  // song ends; otherwise fall back to the legacy fixed 60s pause. Clamped so bad
  // data can't make us sleep forever or re-fire instantly.
  const computeSleepMs = useCallback((result) => {
    if (result && typeof result.length === 'number' && typeof result.timecode === 'number' && result.length > 0) {
      const remainingMs = (result.length - result.timecode) * 1000;
      return Math.min(AUDD_MAX_PAUSE_MS, Math.max(AUDD_MIN_PAUSE_MS, remainingMs - AUDD_END_BUFFER_MS));
    }
    return AUDD_FALLBACK_PAUSE_MS;
  }, []); // eslint-disable-line

  // Capture one clip, POST to /api/audd/identify, act on the result.
  //   kind 'normal' — a scheduled capture (the one that may retry on a miss)
  //   kind 'retry'  — the single retry after a normal miss
  //   kind 'wake'   — a probe during a post-match sleep, to catch the host skipping
  const captureAndIdentify = useCallback(async (kind = 'normal') => {
    if (!auddActiveRef.current) return;

    // While sleeping through a matched song, swallow normal ticks — but every
    // AUDD_WAKE_EVERY_TICKS ticks, run a wake-check to notice an early song change.
    if (auddPausedRef.current && kind === 'normal') {
      auddPauseTicksRef.current += 1;
      if (auddPauseTicksRef.current >= AUDD_WAKE_EVERY_TICKS) {
        auddPauseTicksRef.current = 0;
        auddDebug('👂 Wake-check (did the song change?)');
        return captureAndIdentifyRef.current && captureAndIdentifyRef.current('wake');
      }
      return;
    }

    // Backing off after repeated misses: only every 2nd (or 3rd) tick captures.
    if (kind === 'normal' && auddMissStreakRef.current >= AUDD_BACKOFF_AFTER) {
      const every = auddMissStreakRef.current >= AUDD_BACKOFF_MORE ? 3 : 2;
      auddBackoffTicksRef.current += 1;
      if (auddBackoffTicksRef.current < every) return;
      auddBackoffTicksRef.current = 0;
    }

    if (auddBusyRef.current) { auddDebug('… previous capture still running, skipping'); return; }

    // Emit + log + schedule the sleep for a confirmed match. Skips re-emitting
    // when it's the same song we're already tracking (e.g. we woke a touch early).
    const handleMatch = (result) => {
      auddMissStreakRef.current = 0;
      auddBackoffTicksRef.current = 0;
      const { title, artist } = result;
      const last = auddLastMatchRef.current;
      const sameAsLast = last && last.title === title && last.artist === artist;
      if (!sameAsLast) {
        recordStat('matches');
        setAuddLastResult({ title, artist });
        setAuddLog(prev => {
          const l = prev[prev.length - 1];
          if (l && l.title === title && l.artist === artist) return prev;
          return [...prev, { title, artist }];
        });
        socket.emit('host:audd_song', { title, artist });
        auddLastMatchRef.current = { title, artist };
      }
      if (auddSleepTimerRef.current) clearTimeout(auddSleepTimerRef.current);
      auddPausedRef.current = true;
      auddPauseTicksRef.current = 0;
      const sleepMs = sameAsLast ? AUDD_MIN_PAUSE_MS : computeSleepMs(result);
      const hasLen = typeof result.length === 'number' && typeof result.timecode === 'number';
      auddDebug(hasLen
        ? `⏸ ~${Math.max(0, result.length - result.timecode)}s left — sleeping ${Math.round(sleepMs / 1000)}s`
        : `⏸ Match — length unknown, pausing ${Math.round(sleepMs / 1000)}s`);
      setAuddStatus('listening');
      auddSleepTimerRef.current = setTimeout(() => {
        auddPausedRef.current = false;
        auddSleepTimerRef.current = null;
        auddDebug('▶ Resuming captures');
      }, sleepMs);
    };

    auddBusyRef.current = true;
    try {
      const stream = auddStreamRef.current;
      if (!stream) { auddDebug('❌ No stream'); return; }

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/ogg;codecs=opus';

      auddDebug(`🎙 Recording ${Math.round(AUDD_CLIP_MS / 1000)}s (${kind})…`);
      if (kind === 'retry') recordStat('retries');
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

      // Silence gate: sample the analyser throughout the clip and average its RMS.
      const analyser = auddAnalyserRef.current;
      const buf = analyser ? new Float32Array(analyser.fftSize) : null;
      // Also tracks the loudest sample and how many samples hit the ceiling
      // (clipping = distortion), for the server's recognition log.
      let sumSq = 0, samples = 0, peak = 0, clipped = 0, total = 0;
      const rmsTimer = analyser ? setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let s = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = buf[i];
          s += v * v;
          const a = Math.abs(v);
          if (a > peak) peak = a;
          if (a >= 0.99) clipped += 1;
        }
        total += buf.length;
        sumSq += s / buf.length;
        samples += 1;
      }, 250) : null;
      const clipStarted = Date.now();

      await new Promise((resolve) => {
        recorder.onstop = resolve;
        recorder.start();
        setTimeout(() => recorder.stop(), AUDD_CLIP_MS);
      });
      if (rmsTimer) clearInterval(rmsTimer);

      if (!auddActiveRef.current) return;

      const rms = samples ? Math.sqrt(sumSq / samples) : null;
      // Clip measurements sent along to the server log (numbers only, no audio).
      const logQ = new URLSearchParams({ kind, clipMs: String(Date.now() - clipStarted) });
      if (roomCodeRef.current) logQ.set('room', roomCodeRef.current);
      if (rms != null) {
        logQ.set('rms', rms.toFixed(4));
        logQ.set('peak', peak.toFixed(3));
        logQ.set('clipPct', total ? (100 * clipped / total).toFixed(2) : '0');
      }

      // Skip near-silent clips entirely — saves an AudD call and a pointless retry.
      if (rms != null && rms < AUDD_SILENCE_RMS) {
        recordStat('skipped');
        auddDebug(`🤫 Near-silent (rms ${rms.toFixed(3)}) — skipped`);
        fetch(`/api/audd/skipped?${logQ}`, { method: 'POST' }).catch(() => {});
        setAuddStatus('listening');
        return;
      }

      const blob = new Blob(chunks, { type: mimeType });
      const kb = (blob.size / 1024).toFixed(1);
      auddDebug(`📦 Blob: ${kb} KB${rms != null ? ` (rms ${rms.toFixed(3)})` : ''} — sending to AudD…`);
      recordStat('calls');
      setAuddStatus('identifying');

      const arrayBuf = await blob.arrayBuffer();
      // Give up after 30s (the server allows AudD 20s) so a bad-signal request
      // can't hold the loop.
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const abortTimer = ctrl ? setTimeout(() => ctrl.abort(), 30000) : null;
      let data;
      try {
        const res = await fetch(`/api/audd/identify?${logQ}`, {
          method: 'POST',
          headers: { 'Content-Type': mimeType },
          body: arrayBuf,
          signal: ctrl ? ctrl.signal : undefined,
        });
        data = await res.json();
      } finally {
        if (abortTimer) clearTimeout(abortTimer);
      }

      if (!auddActiveRef.current) return;

      // Monthly budget reached server-side — stop auto-detect and tell the host
      // to use Manual marking, rather than silently retrying forever.
      if (data.capped) {
        auddDebug('🚫 Monthly auto-detect limit reached — stopping');
        setAuddError('Monthly auto-detect limit reached. Use Manual marking below for the rest of the month.');
        setAuddStatus('error');
        if (stopAuddRef.current) stopAuddRef.current();
        return;
      }

      // Server dropped a low-confidence match (no Apple Music entry → likely a
      // bootleg/wrong-artist fingerprint). Treated as a miss so a cleaner clip can retry.
      if (data.gated) {
        auddDebug('🚧 Low-confidence match dropped (no Apple Music) — waiting for a cleaner clip');
      }

      if (data.result && data.result.title && data.result.artist) {
        const result = data.result;
        const { title, artist } = result;
        if (kind === 'wake') {
          const last = auddLastMatchRef.current;
          if (last && last.title === title && last.artist === artist) {
            auddDebug('👂 Same song still playing — keep sleeping');
            setAuddStatus('listening');
            return;
          }
          auddDebug(`⏭ Song changed → ${artist} — ${title}`);
        } else {
          auddDebug(`✅ Match: ${artist} — ${title}`);
        }
        handleMatch(result);
      } else {
        recordStat('nulls');
        if (kind !== 'wake') auddMissStreakRef.current += 1;
        // Only the scheduled 'normal' capture retries, and not while backing
        // off. Silent clips never reach here, so a retry only follows a real-audio miss.
        if (kind === 'normal' && auddMissStreakRef.current < AUDD_BACKOFF_AFTER) {
          auddDebug('🔍 No match — retrying in 3s');
          setAuddStatus('listening');
          setTimeout(() => captureAndIdentifyRef.current && captureAndIdentifyRef.current('retry'), AUDD_RETRY_MS);
        } else {
          if (kind !== 'wake') setAuddLastResult(null);
          auddDebug(`🔍 No match (${kind === 'wake' ? 'still sleeping' : 'gave up'})`);
          setAuddStatus('listening');
        }
      }
    } catch (err) {
      auddDebug(`❌ Error: ${err.message}`);
      if (auddActiveRef.current) setAuddStatus('listening');
    } finally {
      auddBusyRef.current = false;
    }
  }, [recordStat, computeSleepMs]); // eslint-disable-line

  // Host pressed "New song" — cancel any sleep and capture immediately.
  const auddSkipToNext = useCallback(() => {
    if (auddSleepTimerRef.current) { clearTimeout(auddSleepTimerRef.current); auddSleepTimerRef.current = null; }
    auddPausedRef.current = false;
    auddPauseTicksRef.current = 0;
    auddLastMatchRef.current = null;
    auddMissStreakRef.current = 0;
    auddBackoffTicksRef.current = 0;
    auddDebug('⏭ Host: new song — capturing now');
    if (captureAndIdentifyRef.current) captureAndIdentifyRef.current('normal');
  }, []);

  // Keep ref in sync with latest version of the function
  useEffect(() => { captureAndIdentifyRef.current = captureAndIdentify; }, [captureAndIdentify]);

  // Start mic stream + polling loop
  const startAuddListening = useCallback(async () => {
    if (auddActiveRef.current) return;
    setAuddStatus('requesting');
    setAuddError('');
    try {
      const audioConstraints = selectedDeviceId
        ? {
            deviceId: { exact: selectedDeviceId },
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            channelCount: 1,
          }
        : {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            channelCount: 1,
          };
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
      auddStreamRef.current = stream;
      auddActiveRef.current = true;

      // Set up an AnalyserNode for the silence gate (RMS level of each clip).
      // Source is NOT connected to the destination — this only measures, never plays.
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) {
          const ctx = new Ctx();
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          const srcNode = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 2048;
          srcNode.connect(analyser);
          auddAudioCtxRef.current = ctx;
          auddAnalyserRef.current = analyser;
        }
      } catch (e) {
        // No analyser → silence gate simply disabled (every clip is sent, as before)
        auddAnalyserRef.current = null;
      }

      setAuddStatus('listening');
      auddDebug(`✅ Mic open — capturing every ${Math.round(AUDD_INTERVAL_MS / 1000)}s`);
      refreshAudioDevices();

      // Run immediately, then on the capture interval
      captureAndIdentify();
      auddLoopRef.current = setInterval(captureAndIdentify, AUDD_INTERVAL_MS);
    } catch (err) {
      setAuddStatus('error');
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setAuddError('Microphone permission denied. Please allow mic access and refresh.');
      } else if (err.name === 'OverconstrainedError') {
        setAuddError('Selected device not available. Choose a different input and try again.');
      } else {
        setAuddError('Could not access audio input: ' + err.message);
      }
    }
  }, [captureAndIdentify, refreshAudioDevices, selectedDeviceId]);

  // Stop mic stream + polling loop
  const stopAuddListening = useCallback(() => {
    auddActiveRef.current = false;
    auddPausedRef.current = false;
    auddPauseTicksRef.current = 0;
    auddLastMatchRef.current = null;
    if (auddSleepTimerRef.current) { clearTimeout(auddSleepTimerRef.current); auddSleepTimerRef.current = null; }
    if (auddLoopRef.current) { clearInterval(auddLoopRef.current); auddLoopRef.current = null; }
    if (auddStreamRef.current) {
      auddStreamRef.current.getTracks().forEach(t => t.stop());
      auddStreamRef.current = null;
    }
    if (auddAudioCtxRef.current) {
      try { auddAudioCtxRef.current.close(); } catch {}
      auddAudioCtxRef.current = null;
      auddAnalyserRef.current = null;
    }
    setAuddStatus('idle');
  }, []);

  // Keep the stop ref current so the budget-cap handler (inside captureAndIdentify) can stop the loop
  useEffect(() => { stopAuddRef.current = stopAuddListening; }, [stopAuddListening]);

  // Auto-start AudD when game goes to playing phase and this is the host
  useEffect(() => {
    if (!isHost || !isAuddMode) return;
    if (room && room.phase === 'playing' && auddStatus === 'idle') {
      startAuddListening();
    }
    if (room && room.phase === 'ended') {
      stopAuddListening();
    }
  }, [room && room.phase, isHost, isAuddMode]); // eslint-disable-line

  // Cleanup on unmount
  useEffect(() => {
    return () => { stopAuddListening(); };
  }, [stopAuddListening]);

  // Keep the host's screen awake while mic detection is running, so the
  // device isn't the reason it gets backgrounded.
  useWakeLock(isHost && isAuddMode && (auddStatus === 'listening' || auddStatus === 'identifying'));

  // Notification permission for the "return to the app" reminder.
  const { permission: notifPermission, requestPermission: requestNotifPermission } = useNotificationPermission();

  // Remind the host the moment they background the tab while mic detection
  // is active — detection itself pauses as soon as the OS suspends the page.
  useAuddBackgroundReminder({
    enabled: isHost && isAuddMode,
    isActiveRef: auddActiveRef,
  });

  const addToast = (message, color = 'var(--pb-gold)') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, color }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 6000);
  };

  useEffect(() => {
    socket.on('game:wildcards', ({ wildcards }) => {
      wildcards.forEach(({ playerName, wildcard }) => {
        addToast(`🃏 ${playerName} earned a wildcard: ${wildcard.title || wildcard.name}!`, 'var(--pb-gold)');
      });
    });

    socket.on('game:gong_events', ({ events, song }) => {
      const gongFired = events.find(e => e.type === 'gong_fired');
      const cancelled = events.find(e => e.type === 'gong_cancelled');
      const backfires = events.filter(e => e.type === 'backfire');
      const gongedPlayers = events.filter(e => e.type === 'gong');
      const scorers = events.filter(e => e.type === 'point');

      if (cancelled) {
        addToast(`🔔💥 Gong cancelled! ${cancelled.gongerNames.join(' & ')} both gonged "${song}" and each lose a point!`, 'var(--pb-orange)');
      } else if (gongFired) {
        const victims = gongedPlayers.map(e => e.playerName).join(', ');
        const msg = victims
          ? `🔔 ${gongFired.playerName} gonged "${song}"! ${victims} get no point.`
          : `🔔 ${gongFired.playerName} gonged "${song}"!`;
        addToast(msg, 'var(--pb-orange)');
      }
      scorers.forEach(e => {
        if (!gongFired && !cancelled) return; // only toast scores when something interesting happened
        addToast(`✓ ${e.playerName} scores a point!`, 'var(--pb-green)');
      });
    });

    socket.on('game:dj_events', ({ events, song }) => {
      const hostPoint = events.find(e => e.type === 'host_point');
      const hostPenalty = events.find(e => e.type === 'host_penalty');
      const playerPoints = events.filter(e => e.type === 'player_point');
      if (hostPoint) {
        addToast(`🎧 DJ scores! Nobody guessed "${song}"`, 'var(--pb-aqua)');
      } else if (playerPoints.length > 0) {
        const names = playerPoints.map(e => e.playerName).join(', ');
        addToast(`🎯 ${names} score! "${song}" was in the playlist`, 'var(--pb-green)');
        if (hostPenalty) {
          addToast(`⚡ DJ penalty: −${hostPenalty.amount} pt`, 'var(--pb-orange)');
        }
      }
    });

    socket.on('game:party_reveal', ({ artist, scorers }) => {
      if (scorers && scorers.length > 0) {
        const names = scorers.map(e => e.playerName).join(', ');
        addToast(`🎉 ${artist} played — ${names} had it!`, 'var(--pb-aqua)');
      } else {
        addToast(`🎵 ${artist} played — nobody had it`, 'var(--pb-muted)');
      }
    });

    return () => { socket.off('game:wildcards'); socket.off('game:gong_events'); socket.off('game:dj_events'); socket.off('game:party_reveal'); };
  }, []);

  // ─── Sound effects based on room state changes ───────────────────────────
  useEffect(() => {
    if (!room || !playerId) return;
    const me = room.players.find(p => p.id === playerId);
    if (!me) return;

    const isArtistMode = room.pickMode === 'artists';
    const currentPlayedCount = (room.playedSongs || []).length;
    const prevPlayedCount = prevPlayedSongsRef.current.length;

    // Check for new played songs
    if (currentPlayedCount > prevPlayedCount) {
      const newSongs = (room.playedSongs || []).slice(prevPlayedCount);
      newSongs.forEach(song => {
        if (room.gameMode === 'bingo') {
          // Daub sound only when the song is on my card; other songs are silent.
          if (song.bingoId && me.card && me.card.includes(song.bingoId)) playHit();
          return;
        }
        const myPicks = [...(me.picks || []), ...(me.backups || []), ...(me.wildcards || [])];
        const isMyMatch = myPicks.some(pick => {
          if (isArtistMode) {
            if (pick.id && song.artistIds && song.artistIds.length) return song.artistIds.includes(pick.id);
            const pa = (song.artist || '').toLowerCase().split(/\s*[,&]\s*|\s+ft\.?\s+|\s+feat\.?\s+/).map(a => a.trim());
            return pa.some(a => a === (pick.name || '').toLowerCase().trim());
          }
          if (pick.id && song.id) return pick.id === song.id;
          return song.title === pick.title;
        });
        if (isMyMatch) {
          playHit();
        } else {
          // Not my match — check if it might be a gong event
          // (best approximation: song played but not my pick)
          playGong();
        }
      });
    }
    prevPlayedSongsRef.current = room.playedSongs || [];

    // Wildcards
    const currentWildcardsLen = (me.wildcards || []).length;
    if (currentWildcardsLen > prevWildcardsLenRef.current) {
      playWildcard();
    }
    prevWildcardsLenRef.current = currentWildcardsLen;

    // Backup debt (Newlywed mode)
    const currentDebt = me.backupDebt || 0;
    if (currentDebt > prevBackupDebtRef.current) {
      playPenalty();
    }
    prevBackupDebtRef.current = currentDebt;

    // Win
    if (room.phase === 'ended' && prevPhaseRef.current !== 'ended') {
      playWin();
    }
    prevPhaseRef.current = room.phase;
  }, [room, playerId]);

  if (!room) return null;

  const me = room.players.find(p => p.id === playerId);
  const secondsLeft = room.secondsLeft || (room.endsAt ? Math.ceil((room.endsAt - Date.now()) / 1000) : 0);
  const urgent = secondsLeft > 0 && secondsLeft < 60;
  const sorted = [...room.players].sort((a, b) => b.score - a.score);
  const isArtistMode = room.pickMode === 'artists';
  const isSpotifyMode = room.musicSource === 'spotify';
  const isNewlywed = room.gameMode === 'newlywed';
  const isGongShow = room.gameMode === 'gongshow';
  const isDJBattle = room.gameMode === 'djbattle';
  const isParty = room.gameMode === 'party';
  const isBingo = room.gameMode === 'bingo';

  // Every artist any confirmed player predicted — used by the manual
  // click-to-mark-played UI below. Song mode is retired, so room.songPool
  // is always empty; the host needs to mark a played *artist*, not a song.
  const predictedArtists = (() => {
    const seen = new Map();
    room.players.forEach(p => (p.picks || []).forEach(pick => {
      const key = pick.id || pick.name;
      if (!seen.has(key)) seen.set(key, pick.name);
    }));
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  })();

  const s = {
    wrap: { maxWidth:700, margin:'0 auto', padding:16, paddingBottom:'calc(16px + env(safe-area-inset-bottom))' },
    topBar: { display:'flex', alignItems:'center', justifyContent:'space-between', padding:'16px 0', marginBottom:8 },
    timer: {
      fontSize:36, fontWeight:800,
      color: urgent ? GC.red : GC.amber,
      fontFamily:"'Righteous', cursive",
      textShadow: urgent ? '0 0 12px rgba(var(--pb-orange-rgb),0.7)' : '0 0 12px rgba(var(--pb-gold-rgb),0.6)',
    },
    timerLabel: { fontSize:11, color:GC.muted, textTransform:'uppercase', letterSpacing:'0.07em' },
    nowPlaying: {
      background:GC.alt, border:'1px solid #1DB954',
      borderRadius:10, padding:'12px 16px', marginBottom:12,
      display:'flex', alignItems:'center', gap:12,
      boxShadow:'0 0 12px rgba(29,185,84,0.15)',
    },
    nowPlayingLabel: { fontSize:11, color:'#1DB954', textTransform:'uppercase', fontWeight:700, marginBottom:2 },
    nowPlayingTitle: { fontSize:15, fontWeight:700, color:GC.text },
    nowPlayingArtist: { fontSize:13, color:GC.muted },
    albumArt: { width:48, height:48, borderRadius:6, objectFit:'cover', flexShrink:0 },
    badge: (bg, color, border) => ({ display:'inline-block', padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:700, background:bg, color, border:`1px solid ${border}`, marginBottom:8, marginRight:6 }),
    tabs: { display:'flex', flexWrap:'wrap', gap:6, marginBottom:16, borderBottom:`1px solid ${GC.border}`, paddingBottom:8 },
    tab: (active) => ({
      minHeight:44, display:'inline-flex', alignItems:'center',
      padding:'8px 16px', borderRadius:8, border:`1px solid ${active ? GC.cyan : GC.border}`,
      cursor:'pointer', fontSize:14, fontWeight:700,
      background: active ? GC.cyanDim : 'transparent',
      color: active ? GC.cyan : GC.muted,
      boxShadow: active ? '0 0 8px rgba(var(--pb-aqua-rgb),0.2)' : 'none',
    }),
    scoreCard: (winning) => ({
      padding:'12px 14px', borderRadius:8,
      background: winning ? GC.greenDim : GC.alt,
      border: winning ? '1px solid rgba(var(--pb-green-rgb),0.35)' : `1px solid ${GC.border}`,
      boxShadow: winning ? '0 0 12px rgba(var(--pb-green-rgb),0.15)' : 'none',
    }),
    scoreName: (winning) => ({ fontSize:12, color: winning ? GC.green : GC.muted, marginBottom:4 }),
    scoreVal: (winning) => ({ fontSize:22, fontWeight:700, color: winning ? GC.green : GC.text, fontFamily:"'Righteous', cursive" }),
    scoreGrid: { display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(min(100%, 160px), 1fr))', gap:8 },
    hostControls: { display:'flex', gap:8, marginTop:16, flexWrap:'wrap' },
    btnAdd: {
      minHeight:44, padding:'8px 16px', borderRadius:8,
      border:`1px solid ${GC.border}`, background:'transparent',
      color:GC.text, cursor:'pointer', fontSize:14, fontWeight:600,
    },
    btnEnd: {
      padding:'8px 16px', borderRadius:8,
      border:'1px solid rgba(var(--pb-orange-rgb),0.4)', background:GC.redDim,
      color:GC.red, cursor:'pointer', fontSize:13, fontWeight:600,
      boxShadow:'0 0 8px rgba(var(--pb-orange-rgb),0.1)',
    },
    btnBlind: (on) => ({
      padding:'8px 16px', borderRadius:8,
      border:`1px solid ${on ? GC.indigo : GC.border}`,
      background: on ? 'rgba(var(--pb-blue-rgb),0.12)' : 'transparent',
      color: on ? GC.indigo : GC.text, cursor:'pointer', fontSize:13, fontWeight:600,
    }),
    playedList: { display:'flex', flexWrap:'wrap', gap:6, marginTop:12 },
    playedChip: { padding:'4px 10px', borderRadius:20, fontSize:12, background:GC.cyanDim, color:GC.cyan, border:'1px solid rgba(var(--pb-aqua-rgb),0.25)' },
    toastWrap: { position:'fixed', bottom:72, left:'50%', transform:'translateX(-50%)', zIndex:1000, display:'flex', flexDirection:'column', gap:8, alignItems:'center', pointerEvents:'none' },
    toastItem: (color) => ({
      padding:'10px 18px', borderRadius:8, fontSize:13, fontWeight:600,
      color, background:GC.panel, border:`1px solid ${color}`,
      boxShadow:`0 4px 16px rgba(0,0,0,0.6), 0 0 12px ${color}44`,
    }),
  };

  return (
    <div style={s.wrap}>
      {toasts.length > 0 && (
        <div style={s.toastWrap}>
          {toasts.map(t => <div key={t.id} style={s.toastItem(t.color)}>{t.message}</div>)}
        </div>
      )}

      {isBingo && <BingoEvents room={room} playerId={playerId} addToast={addToast} />}
      {isBingo ? (
        <div style={{ paddingTop: 'calc(48px + env(safe-area-inset-top))' }}><BingoHeader room={room} small /></div>
      ) : (
      <div style={s.topBar}>
        <div>
          <div style={s.timerLabel}>Time left</div>
          <div style={s.timer}>{formatTime(secondsLeft)}</div>
        </div>
        <div style={{textAlign:'right'}}>
          <div style={s.timerLabel}>{isGongShow ? 'Points to win' : isDJBattle ? 'Targets' : 'Win at'}</div>
          <div style={{fontSize:18,fontWeight:700,color:GC.text,fontFamily:"'Righteous', cursive"}}>
            {isDJBattle
              ? <span style={{fontSize:13}}><span style={{color:'var(--pb-aqua)'}}>{room.djHostTarget||10}</span> DJ · <span style={{color:'var(--pb-blue)'}}>{room.matchTarget}</span> plyr</span>
              : `${room.matchTarget} ${isGongShow ? 'pts' : 'matches'}`
            }
          </div>
        </div>
      </div>
      )}

      <div>
        {isGongShow && <span style={s.badge(GC.redDim,GC.red,'rgba(var(--pb-orange-rgb),0.3)')}>🔔 Gong Show Bingo</span>}
        {isNewlywed && <span style={s.badge(GC.amberDim,GC.amber,'rgba(var(--pb-gold-rgb),0.3)')}>🎯 Newlywed Bingo</span>}
        {isDJBattle && <span style={s.badge('rgba(var(--pb-aqua-rgb),0.12)','var(--pb-aqua)','rgba(var(--pb-aqua-rgb),0.3)')}>🎧 DJ Battle</span>}
        {!isBingo && <span style={s.badge('rgba(var(--pb-blue-rgb),0.12)',GC.indigo,'rgba(var(--pb-blue-rgb),0.3)')}>{isArtistMode ? 'Artist mode' : 'Song mode'}{room.genre ? ` — ${room.genre}` : ''}</span>}
        {isSpotifyMode && <span style={s.badge('rgba(29,185,84,0.12)','#1DB954','rgba(29,185,84,0.3)')}>Spotify</span>}
        {isAuddMode && <span style={s.badge('rgba(var(--pb-blue-rgb),0.12)',GC.indigo,'rgba(var(--pb-blue-rgb),0.3)')}>🎙 Auto-detect</span>}
        {isGongShow && room.blindMode && <span style={s.badge('rgba(var(--pb-aqua-rgb),0.12)',GC.indigo,'rgba(var(--pb-blue-rgb),0.3)')}>🙈 Blind</span>}
      </div>

      {!isBingo && (
        <div style={{ fontSize:14, color:'var(--pb-muted-lt)', marginBottom:12 }}>
          Predictions only — picks don't control what plays.
        </div>
      )}

      {nowPlaying && (
        <div style={s.nowPlaying}>
          {nowPlaying.albumArt && <img src={nowPlaying.albumArt} style={s.albumArt} alt="album art" />}
          <div>
            <div style={s.nowPlayingLabel}>Now playing</div>
            <div style={s.nowPlayingTitle}>{nowPlaying.title}</div>
            <div style={s.nowPlayingArtist}>{nowPlaying.artist}</div>
          </div>
        </div>
      )}

      {/* ── Spotify Jam join banner (visible to all players when host sets a link) ── */}
      {isSpotifyMode && !isHost && room.spotifyJamLink && (
        <SpotifyJamPlayerBanner link={room.spotifyJamLink} />
      )}

      <div style={s.tabs}>
        {isParty && <button style={s.tab(tab==='board')} onClick={() => setTab('board')}>Board</button>}
        <button style={s.tab(tab==='card')} onClick={() => setTab('card')}>My card</button>
        {isBingo && <button style={s.tab(tab==='board')} onClick={() => setTab('board')}>Caller board</button>}
        {!isBingo && <button style={s.tab(tab==='scores')} onClick={() => setTab('scores')}>Scores</button>}
        {isHost && !isBingo && <button style={s.tab(tab==='summary')} onClick={() => setTab('summary')}>Picks</button>}
        {isHost && <button style={s.tab(tab==='host')} onClick={() => setTab('host')}>{isSpotifyMode ? 'Host (Spotify)' : isAuddMode ? 'Host (Mic)' : isDJBattle ? 'Host (DJ)' : 'Host controls'}</button>}
      </div>

      {tab === 'board' && isParty && (() => {
        // Shared pick board: every picked artist shown as a tile, but WHO picked
        // each one stays secret until it plays. revealedPicks is set server-side
        // on play, so it's the source of truth for "this artist has come up".
        const boardMap = new Map(); // key -> { name, pickers:[], revealed }
        room.players.forEach(p => (p.picks || []).forEach(pick => {
          const key = pick.id || pick.name;
          const e = boardMap.get(key) || { name: pick.name, pickers: [], revealed: false };
          if (!e.pickers.includes(p.name)) e.pickers.push(p.name);
          boardMap.set(key, e);
        }));
        room.players.forEach(p => (p.revealedPicks || []).forEach(r => {
          const e = boardMap.get(r.id || r.name);
          if (e) e.revealed = true;
        }));
        // Stable alphabetical order so the board doesn't reshuffle on every reveal.
        const tiles = [...boardMap.values()].sort((a, b) => a.name.localeCompare(b.name));
        const revealedCount = tiles.filter(t => t.revealed).length;
        return (
          <div>
            <div style={{ fontSize:13, color:GC.muted, marginBottom:12 }}>
              {tiles.length === 0
                ? 'No picks on the board yet.'
                : `${revealedCount} of ${tiles.length} picked artists have played. Who picked each one stays secret until it plays.`}
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(min(100%, 140px), 1fr))', gap:8 }}>
              {tiles.map(t => (
                <div key={t.name} style={{
                  padding:'10px 12px', borderRadius:10,
                  background: t.revealed ? 'rgba(var(--pb-aqua-rgb),0.12)' : GC.alt,
                  border: `1px solid ${t.revealed ? 'rgba(var(--pb-aqua-rgb),0.5)' : GC.border}`,
                  opacity: t.revealed ? 1 : 0.9,
                }}>
                  <div style={{ fontSize:14, fontWeight:700, color: t.revealed ? 'var(--pb-aqua-lt)' : GC.text }}>
                    {t.revealed ? '🎉 ' : ''}{t.name}
                  </div>
                  <div style={{ fontSize:11, color:GC.muted, marginTop:4 }}>
                    {t.revealed
                      ? `Picked by ${t.pickers.join(', ')}`
                      : `${t.pickers.length} player${t.pickers.length === 1 ? '' : 's'} picked this`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {tab === 'board' && isBingo && <BingoCallerBoard room={room} playerId={playerId} />}

      {tab === 'card' && me && (
        isBingo ? <BingoCardPanel room={room} me={me} /> :
        isGongShow ? <GongShowCard me={me} room={room} isArtistMode={isArtistMode} /> :
        isNewlywed ? <NewlywedCard me={me} room={room} playerId={playerId} isArtistMode={isArtistMode} /> :
        isDJBattle ? <DJBattleCard me={me} room={room} playerId={playerId} isHost={isHost} /> :
        <StandardCard me={me} room={room} isArtistMode={isArtistMode} />
      )}

      {tab === 'scores' && (
        <div style={s.scoreGrid}>
          {isDJBattle && (
            <div style={{
              ...s.scoreCard(room.hostScore >= (room.djHostTarget || 10)),
              border: room.hostScore >= (room.djHostTarget || 10) ? '1px solid rgba(var(--pb-aqua-rgb),0.5)' : '1px solid rgba(var(--pb-aqua-rgb),0.25)',
              background: room.hostScore >= (room.djHostTarget || 10) ? 'rgba(var(--pb-aqua-rgb),0.15)' : 'rgba(var(--pb-aqua-rgb),0.06)',
            }}>
              <div style={{ fontSize:12, color:'var(--pb-aqua)', marginBottom:4 }}>🎧 DJ (Host)</div>
              <div style={{ fontSize:22, fontWeight:700, color: room.hostScore >= (room.djHostTarget || 10) ? 'var(--pb-aqua)' : GC.text, fontFamily:"'Righteous', cursive" }}>
                {room.hostScore || 0}<span style={{fontSize:14,opacity:0.6}}> / {room.djHostTarget || 10}</span>
              </div>
              <div style={{fontSize:11,color:GC.muted,marginTop:4}}>
                Unguessed artists{room.djPenaltyEnabled ? ` · −${room.djPenaltyAmount} per match` : ''}
              </div>
            </div>
          )}
          {sorted.filter(p => isDJBattle ? p.id !== room.hostId : true).map(p => {
            const winning = p.score >= room.matchTarget;
            return (
              <div key={p.id} style={s.scoreCard(winning)}>
                <div style={s.scoreName(winning)}>{p.name}{p.id===playerId?' (you)':''}</div>
                <div style={s.scoreVal(winning)}>{p.score}<span style={{fontSize:14,opacity:0.6}}> / {room.matchTarget}</span></div>
                {isNewlywed && (p.backupDebt||0) > 0 && <div style={{fontSize:11,color:'var(--pb-orange-lt)',marginTop:4}}>⚠ {p.backupDebt} backup{p.backupDebt>1?'s':''} owed</div>}
                {isGongShow && p.score < 0 && <div style={{fontSize:11,color:'var(--pb-orange)',marginTop:4}}>🔔 Backfired!</div>}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'summary' && isHost && (() => {
        const pickCounts = new Map();
        room.players.forEach(p => (p.picks || []).forEach(pick => {
          const key = pick.id || pick.name;
          const entry = pickCounts.get(key) || { name: pick.name, count: 0 };
          entry.count += 1;
          pickCounts.set(key, entry);
        }));
        const sortedPicks = [...pickCounts.values()].sort((a, b) => b.count - a.count);
        const confirmedCount = room.players.filter(p => p.confirmed).length;
        const promptText = sortedPicks.length > 0
          ? `Create a playlist featuring: ${sortedPicks.map(p => p.name).join(', ')}, plus similar-sounding artists`
          : '';
        const copyPrompt = async () => {
          try {
            await navigator.clipboard.writeText(promptText);
            addToast('Prompt copied to clipboard!', 'var(--pb-green)');
          } catch {
            addToast('Copy failed — select and copy the text manually.', 'var(--pb-orange)');
          }
        };
        return (
          <div>
            <div style={{ fontSize:13, color:GC.muted, marginBottom:12 }}>
              {sortedPicks.length} artist{sortedPicks.length === 1 ? '' : 's'} picked across {confirmedCount} player{confirmedCount === 1 ? '' : 's'}
            </div>
            {sortedPicks.length === 0 ? (
              <div style={{ fontSize:13, color:GC.muted }}>No picks submitted.</div>
            ) : (
              <>
                <div style={s.playedList}>
                  {sortedPicks.map(({ name, count }) => (
                    <span key={name} style={s.playedChip}>{name} · {count} player{count === 1 ? '' : 's'}</span>
                  ))}
                </div>

                <div style={{ fontSize:11, color:GC.muted, textTransform:'uppercase', letterSpacing:'0.06em', marginTop:20, marginBottom:8 }}>
                  Suggested playlist prompt
                </div>
                <div style={{ fontSize:11, color:GC.muted, marginBottom:8 }}>
                  Paste this into Spotify's or Apple Music's AI playlist tool to build a playlist shaped by what players predicted.
                </div>
                <textarea
                  readOnly
                  value={promptText}
                  onFocus={e => e.target.select()}
                  style={{
                    width:'100%', minHeight:80, padding:'10px 12px', borderRadius:8,
                    background:GC.alt, border:`1px solid ${GC.border}`, color:GC.text,
                    fontSize:13, lineHeight:1.5, resize:'vertical', marginBottom:10,
                  }}
                />
                <button style={s.btnAdd} onClick={copyPrompt}>📋 Copy prompt</button>
              </>
            )}
          </div>
        );
      })()}

      {tab === 'host' && isHost && (
        <div>
          {isSpotifyMode ? (
            <>
              <div style={{fontSize:12,color:'#1DB954',marginBottom:8}}>Spotify is auto-detecting songs.</div>

              {/* ── Spotify Jam (Group Session) ── */}
              <SpotifyJamHostPanel room={room} />

              {nowPlaying && (
                <div style={{...s.nowPlaying,marginBottom:12}}>
                  {nowPlaying.albumArt && <img src={nowPlaying.albumArt} style={s.albumArt} alt="album" />}
                  <div>
                    <div style={s.nowPlayingLabel}>Currently playing</div>
                    <div style={s.nowPlayingTitle}>{nowPlaying.title}</div>
                    <div style={s.nowPlayingArtist}>{nowPlaying.artist}</div>
                  </div>
                </div>
              )}
              {room.playedSongs.length > 0 && (
                <div>
                  <div style={{fontSize:12,color:'var(--pb-muted)',marginBottom:6}}>Auto-detected:</div>
                  <div style={s.playedList}>{room.playedSongs.map((song,i) => <span key={i} style={s.playedChip}>{song.title} — {song.artist}</span>)}</div>
                </div>
              )}
              <details style={{marginTop:12}}>
                <summary style={{fontSize:12,color:'var(--pb-muted)',cursor:'pointer',userSelect:'none',marginBottom:8}}>
                  ⚠️ {isBingo && room.bingoMatchBy !== 'artist' ? 'Song' : 'Artist'} not detected? Tap to mark manually
                </summary>
                <div style={{fontSize:12,color:'var(--pb-edge-soft)',marginBottom:8}}>Use this if Spotify auto-detection misses a song (common on iOS).</div>
                {isBingo ? <BingoHostMarkList room={room} /> : <ManualMarkGrid predictedArtists={predictedArtists} playedSongs={room.playedSongs} compact />}
              </details>
            </>
          ) : isAuddMode ? (
            <>
              {/* ── Audio input device selector ── */}
              {audioDevices.length > 0 && (auddStatus === 'idle' || auddStatus === 'error') && (
                <div style={{marginBottom:10}}>
                  <div style={{fontSize:11,fontWeight:700,color:GC.muted,textTransform:'uppercase',letterSpacing:'0.07em',marginBottom:6}}>
                    Audio input source
                  </div>
                  <select
                    value={selectedDeviceId}
                    onChange={e => selectDevice(e.target.value)}
                    style={{
                      width:'100%', padding:'8px 10px', borderRadius:8,
                      background:GC.alt, color:GC.text,
                      border:`1px solid ${GC.border}`, fontSize:13,
                      cursor:'pointer', outline:'none',
                    }}
                  >
                    <option value="">Default microphone</option>
                    {audioDevices.map(d => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Input device ${d.deviceId.slice(0,8)}`}
                      </option>
                    ))}
                  </select>
                  <div style={{fontSize:11,color:GC.muted,marginTop:4}}>
                    For best results, play music through a speaker near this device. The selected input just needs to hear the room.
                  </div>
                  <div style={{fontSize:11,color:GC.muted,marginTop:4}}>
                    <strong>On a computer?</strong> For the cleanest detection at a loud party, pick a line-in / loopback device — a PulseAudio/PipeWire monitor (Linux), BlackHole (macOS), VB-Cable (Windows), or a USB audio interface — so AudD hears the music directly instead of the room. (Phones can't capture their own audio, so a room mic is your best option there.)
                  </div>
                </div>
              )}
              {/* Show active device when listening */}
              {(auddStatus === 'listening' || auddStatus === 'identifying') && selectedDeviceId && audioDevices.length > 0 && (
                <div style={{fontSize:11,color:GC.muted,marginBottom:8}}>
                  Input: {audioDevices.find(d => d.deviceId === selectedDeviceId)?.label || 'Selected device'}
                </div>
              )}
              {/* ── AudD status banner ── */}
              <div style={{
                display:'flex', alignItems:'center', gap:10,
                padding:'10px 14px', borderRadius:8, marginBottom:12,
                background: auddStatus === 'error' ? 'rgba(var(--pb-orange-rgb),0.1)' : auddStatus === 'listening' || auddStatus === 'identifying' ? 'rgba(var(--pb-blue-rgb),0.1)' : 'rgba(var(--pb-gold-rgb),0.1)',
                border: `1px solid ${auddStatus === 'error' ? 'rgba(var(--pb-orange-rgb),0.3)' : auddStatus === 'listening' || auddStatus === 'identifying' ? 'rgba(var(--pb-blue-rgb),0.3)' : 'rgba(var(--pb-gold-rgb),0.3)'}`,
              }}>
                <span style={{fontSize:20}}>
                  {auddStatus === 'idle' && '🎙'}
                  {auddStatus === 'requesting' && '⏳'}
                  {auddStatus === 'listening' && '🎙'}
                  {auddStatus === 'identifying' && '🔍'}
                  {auddStatus === 'error' && '⚠️'}
                </span>
                <div>
                  <div style={{fontSize:13, fontWeight:600, color:
                    auddStatus === 'error' ? GC.red :
                    auddStatus === 'listening' ? GC.indigo :
                    auddStatus === 'identifying' ? GC.cyan :
                    GC.amber
                  }}>
                    {auddStatus === 'idle' && 'Microphone not started'}
                    {auddStatus === 'requesting' && 'Requesting mic permission…'}
                    {auddStatus === 'listening' && 'Listening — auto-detecting songs'}
                    {auddStatus === 'identifying' && 'Identifying song…'}
                    {auddStatus === 'error' && 'Microphone error'}
                  </div>
                  {auddStatus === 'error' && auddError && (
                    <div style={{fontSize:11,color:'var(--pb-orange)',marginTop:2}}>{auddError}</div>
                  )}
                  {auddLastResult && auddStatus !== 'error' && (
                    <div style={{fontSize:11,color:GC.muted,marginTop:2}}>
                      Last: {auddLastResult.title} — {auddLastResult.artist}
                    </div>
                  )}
                </div>
                {/* Manual start button if auto-start failed or was idle */}
                {(auddStatus === 'idle' || auddStatus === 'error') && (
                  <button
                    onClick={startAuddListening}
                    style={{marginLeft:'auto',padding:'6px 12px',borderRadius:6,border:`1px solid ${GC.indigo}`,background:'rgba(var(--pb-blue-rgb),0.12)',color:GC.indigo,cursor:'pointer',fontSize:12,fontWeight:700,whiteSpace:'nowrap'}}
                  >
                    Start mic
                  </button>
                )}
                {(auddStatus === 'listening' || auddStatus === 'identifying') && (
                  <div style={{marginLeft:'auto',display:'flex',gap:6,flexShrink:0}}>
                    {/* Wake the loop immediately when the host skips a track mid-song */}
                    <button
                      onClick={auddSkipToNext}
                      title="Detect the current song now (use after skipping a track)"
                      style={{padding:'6px 12px',borderRadius:6,border:`1px solid ${GC.indigo}`,background:'rgba(var(--pb-blue-rgb),0.12)',color:GC.indigo,cursor:'pointer',fontSize:12,fontWeight:700,whiteSpace:'nowrap'}}
                    >
                      New song →
                    </button>
                    <button
                      onClick={stopAuddListening}
                      style={{padding:'6px 12px',borderRadius:6,border:`1px solid ${GC.border}`,background:'transparent',color:GC.muted,cursor:'pointer',fontSize:12,fontWeight:700,whiteSpace:'nowrap'}}
                    >
                      Stop mic
                    </button>
                  </div>
                )}
              </div>

              {/* ── Return reminder toggle ── */}
              {notifPermission !== 'unsupported' && (
                <div style={{
                  display:'flex', alignItems:'center', gap:10, marginBottom:12,
                  padding:'8px 12px', borderRadius:8,
                  background:'rgba(var(--pb-gold-rgb),0.08)', border:`1px solid rgba(var(--pb-gold-rgb),0.25)`,
                }}>
                  <span style={{fontSize:16}}>🔔</span>
                  <div style={{flex:1, fontSize:11, color:GC.muted}}>
                    {notifPermission === 'granted'
                      ? "You'll get a notification if you leave the app while listening."
                      : 'Get notified if you switch apps while mic detection is running.'}
                  </div>
                  {notifPermission !== 'granted' && (
                    <button
                      onClick={requestNotifPermission}
                      style={{padding:'6px 10px',borderRadius:6,border:`1px solid ${GC.amber}`,background:'rgba(var(--pb-gold-rgb),0.12)',color:GC.amber,cursor:'pointer',fontSize:11,fontWeight:700,whiteSpace:'nowrap'}}
                    >
                      Enable
                    </button>
                  )}
                </div>
              )}

              {/* ── Debug log ── */}
              <div style={{marginBottom:10}}>
                <button
                  onClick={() => setShowDebug(v => !v)}
                  style={{fontSize:11,color:GC.muted,background:'none',border:'none',cursor:'pointer',padding:0,textDecoration:'underline'}}
                >
                  {showDebug ? 'Hide debug log ▲' : 'Show debug log ▼'}
                </button>
                {showDebug && (
                  <div style={{
                    marginTop:6, padding:'8px 10px', borderRadius:8,
                    background:'var(--pb-panel-alt)', border:`1px solid ${GC.border}`,
                    fontFamily:'monospace', fontSize:11, color:'var(--pb-muted-lt)',
                    maxHeight:180, overflowY:'auto', lineHeight:1.6,
                  }}>
                    {auddDebugLog.length === 0
                      ? <span style={{color:GC.muted}}>No events yet</span>
                      : [...auddDebugLog].reverse().map((line, i) => <div key={i}>{line}</div>)
                    }
                  </div>
                )}
              </div>

              {/* ── AudD stats panel ── */}
              <div style={{marginBottom:10}}>
                <button
                  onClick={() => setShowStats(v => !v)}
                  style={{fontSize:11,color:GC.muted,background:'none',border:'none',cursor:'pointer',padding:0,textDecoration:'underline'}}
                >
                  {showStats ? 'Hide stats ▲' : 'Show stats ▼'}
                </button>
                {showStats && (
                  <div style={{marginTop:6,padding:'10px 12px',borderRadius:8,background:'var(--pb-panel-alt)',border:`1px solid ${GC.border}`}}>
                    {/* Per-game */}
                    <div style={{fontSize:11,fontWeight:700,color:GC.indigo,textTransform:'uppercase',letterSpacing:'0.07em',marginBottom:6}}>This game</div>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'4px 16px',marginBottom:12}}>
                      {[
                        ['API calls', gameStats.calls],
                        ['Matches', gameStats.matches],
                        ['No match', gameStats.nulls],
                        ['Retries', gameStats.retries],
                        ['Skipped (silent)', gameStats.skipped],
                      ].map(([label, val]) => (
                        <div key={label} style={{display:'flex',justifyContent:'space-between',fontSize:12}}>
                          <span style={{color:GC.muted}}>{label}</span>
                          <span style={{color:GC.text,fontWeight:700}}>{val}</span>
                        </div>
                      ))}
                    </div>
                    {/* Cumulative */}
                    <div style={{fontSize:11,fontWeight:700,color:GC.cyan,textTransform:'uppercase',letterSpacing:'0.07em',marginBottom:6}}>All time (this device)</div>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'4px 16px',marginBottom:8}}>
                      {[
                        ['API calls', cumStats.calls],
                        ['Matches', cumStats.matches],
                        ['No match', cumStats.nulls],
                        ['Retries', cumStats.retries],
                        ['Skipped (silent)', cumStats.skipped],
                      ].map(([label, val]) => (
                        <div key={label} style={{display:'flex',justifyContent:'space-between',fontSize:12}}>
                          <span style={{color:GC.muted}}>{label}</span>
                          <span style={{color:GC.text,fontWeight:700}}>{val}</span>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        const reset = { ...STATS_DEFAULT };
                        setCumStats(reset);
                        try { localStorage.setItem(STATS_KEY, JSON.stringify(reset)); } catch {}
                      }}
                      style={{fontSize:11,color:'var(--pb-orange)',background:'none',border:'none',cursor:'pointer',padding:0,textDecoration:'underline'}}
                    >
                      Reset all-time stats
                    </button>
                  </div>
                )}
              </div>
              {auddLog.length > 0 && (
                <div style={{marginBottom:12}}>
                  <div style={{fontSize:12,color:'var(--pb-muted)',marginBottom:6}}>Auto-detected this session:</div>
                  <div style={s.playedList}>
                    {auddLog.map((song,i) => (
                      <span key={i} style={s.playedChip}>{song.title} — {song.artist}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Manual fallback ── */}
              <details style={{marginTop:4}}>
                <summary style={{fontSize:12,color:'var(--pb-muted)',cursor:'pointer',userSelect:'none',marginBottom:8}}>
                  {isBingo && room.bingoMatchBy !== 'artist' ? 'Song' : 'Artist'} not detected? Mark manually
                </summary>
                <div style={{fontSize:12,color:'var(--pb-edge-soft)',marginBottom:8}}>{isBingo ? (room.bingoMatchBy === 'artist' ? 'Tap an artist to mark them called without mic detection.' : 'Tap a song to mark it called without mic detection.') : 'Tap an artist to mark it played without mic detection.'}</div>
                {isBingo ? <BingoHostMarkList room={room} /> : <ManualMarkGrid predictedArtists={predictedArtists} playedSongs={room.playedSongs} compact />}
              </details>
            </>
          ) : (
            <>
              <div style={{fontSize:13,color:'var(--pb-muted)',marginBottom:8}}>{isBingo ? (room.bingoMatchBy === 'artist' ? 'Tap an artist when one of their songs plays. Every card with them daubs itself.' : 'Tap a song when it plays. Every card with that song daubs itself.') : 'Click an artist to mark it as played'}</div>
              {isBingo ? <BingoHostMarkList room={room} /> : <ManualMarkGrid predictedArtists={predictedArtists} playedSongs={room.playedSongs} />}
              {!isBingo && room.playedSongs.length > 0 && (
                <div>
                  <div style={{fontSize:12,color:'var(--pb-muted)',marginTop:12,marginBottom:6}}>Played:</div>
                  <div style={s.playedList}>{room.playedSongs.map((song,i) => <span key={i} style={s.playedChip}>{song.artist}</span>)}</div>
                </div>
              )}
            </>
          )}
          <div style={s.hostControls}>
            {!isBingo && <button style={s.btnAdd} onClick={() => socket.emit('host:add_time')}>+5 min</button>}
            {isGongShow && (
              <button style={s.btnBlind(room.blindMode)} onClick={() => socket.emit('host:toggle_blind')}>
                {room.blindMode ? '🙈 Blind: ON' : '👁 Blind: OFF'}
              </button>
            )}
            <button style={s.btnEnd} onClick={() => socket.emit('host:end_game')}>End game</button>
          </div>
        </div>
      )}
    </div>
  );
}
