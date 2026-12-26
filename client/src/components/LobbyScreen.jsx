import React from 'react';
import socket from '../socket.js';
import { GAME_MODES } from '../gameModeInfo.js';
import { getBingoTheme } from '../bingo/themes.jsx';
import { BingoPoolEditor } from './BingoNight.jsx';
import { C } from '../theme.js';

export default function LobbyScreen({ room, playerId, isHost }) {
  if (!room) return null;

  const canStart = room.players.length >= 2;
  const canSolo   = room.players.length === 1;

  const s = {
    wrap: { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: 16 },
    card: {
      borderRadius: 16,
      padding: 28,
      width: '100%',
      maxWidth: 500,
      border: `3px solid ${C.gold}`,
      boxShadow: `var(--pb-shadow-card), 0 12px 26px rgba(0,0,0,0.5)`,
    },
    heading: {
      fontFamily: "'Shrikhand', cursive",
      fontSize: 16,
      fontWeight: 800,
      color: C.indigo,
      textTransform: 'uppercase',
      letterSpacing: 3,
      textAlign: 'center',
      marginBottom: 16,
      textShadow: `0 0 8px rgba(var(--pb-blue-rgb),0.4)`,
    },
    // Room code display
    codeBox: {
      background: C.panelAlt,
      borderRadius: 12,
      padding: '20px 24px',
      textAlign: 'center',
      marginBottom: 20,
      border: `1px solid rgba(var(--pb-gold-rgb),0.3)`,
      boxShadow: `0 0 20px rgba(var(--pb-gold-rgb),0.08)`,
    },
    codeSub: { fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 6 },
    code: {
      fontFamily: "'Righteous', cursive",
      fontSize: 44,
      fontWeight: 900,
      letterSpacing: 12,
      color: C.amber,
      textShadow: `0 0 16px rgba(var(--pb-gold-rgb),0.7), 0 0 32px rgba(var(--pb-gold-rgb),0.35)`,
    },
    codeShareHint: { fontSize: 12, color: C.muted, marginTop: 6 },
    modeDescription: { fontSize: 13, color: C.muted, textAlign: 'center', lineHeight: 1.5, marginBottom: 20 },
    // Meta info
    meta: { display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap', justifyContent: 'center' },
    metaBadge: {
      padding: '4px 12px', borderRadius: 20,
      fontSize: 12, fontWeight: 600,
      background: C.cyanDim, color: C.cyan,
      border: `1px solid rgba(var(--pb-aqua-rgb),0.25)`,
    },
    // Players
    sectionLabel: {
      fontSize: 11, fontWeight: 700, color: C.indigo,
      textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 10,
    },
    playerList: { display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
    chip: (isYou) => ({
      padding: '8px 16px',
      borderRadius: 20,
      fontSize: 13,
      fontWeight: 600,
      background: isYou ? C.amberDim : C.cyanDim,
      color: isYou ? C.amber : C.cyan,
      border: `1px solid ${isYou ? 'rgba(var(--pb-gold-rgb),0.3)' : 'rgba(var(--pb-aqua-rgb),0.25)'}`,
      boxShadow: isYou ? `0 0 8px rgba(var(--pb-gold-rgb),0.15)` : 'none',
    }),
    // Buttons
    btn: {
      width: '100%', padding: '14px 20px', borderRadius: 999,
      border: `3px solid ${C.text}`,
      cursor: 'pointer',
      background: C.magenta,
      color: C.text,
      fontWeight: 800, fontSize: 15,
      fontFamily: "'Nunito', sans-serif",
      letterSpacing: 0.5,
      boxShadow: 'var(--pb-shadow-pink)',
    },
    btnDisabled: {
      width: '100%', padding: '13px 20px', borderRadius: 8,
      border: `1px solid ${C.border}`,
      background: C.panelAlt,
      color: C.muted,
      fontWeight: 700, fontSize: 15,
      cursor: 'not-allowed',
    },
    btnSolo: {
      width: '100%', padding: '11px 20px', borderRadius: 8, marginTop: 10,
      border: `1px solid ${C.amber}`,
      cursor: 'pointer',
      background: C.amberDim,
      color: C.amber,
      fontWeight: 800, fontSize: 13,
      fontFamily: "'Nunito', sans-serif",
      letterSpacing: 0.5,
      boxShadow: `0 0 8px rgba(var(--pb-gold-rgb),0.15)`,
    },
    waiting: { textAlign: 'center', color: C.muted, fontSize: 14, marginTop: 8 },
  };

  return (
    <div style={s.wrap}>
      <div className="wood" style={s.card}>
        <div style={s.heading}>Game Lobby</div>

        <div style={s.codeBox}>
          <div style={s.codeSub}>Room Code</div>
          <div style={s.code}>{room.code}</div>
          <div style={s.codeShareHint}>Share this code with friends to join</div>
        </div>

        <div style={s.meta}>
          {room.genre && <span style={s.metaBadge}>{room.genre}</span>}
          {room.gameMode === 'bingo'
            ? <span style={s.metaBadge}>Any line wins · no time limit</span>
            : room.gameMode === 'party'
            ? <span style={s.metaBadge}>Top score wins</span>
            : <span style={s.metaBadge}>{room.matchTarget} {room.gameMode === 'gongshow' ? 'pts' : 'matches'} to win</span>}
          {room.gameMode !== 'bingo' && <span style={s.metaBadge}>{room.timeLimit} min</span>}
          {room.pickMode === 'artists' && room.gameMode !== 'bingo' && <span style={s.metaBadge}>Artist mode</span>}
          {room.gameMode === 'bingo' && <span style={{ ...s.metaBadge, color: 'var(--pb-green-lt)', borderColor: 'rgba(var(--pb-green-rgb),0.4)', background: 'rgba(var(--pb-green-rgb),0.12)' }}>🅱️ Bingo Night · {getBingoTheme(room.bingoTheme).label}{room.bingoCustom ? ' · custom songs' : ''}</span>}
          {room.gameMode === 'newlywed' && <span style={{ ...s.metaBadge, color: C.amber, borderColor: 'rgba(var(--pb-gold-rgb),0.3)', background: C.amberDim }}>🎯 Newlywed</span>}
          {room.gameMode === 'gongshow' && <span style={{ ...s.metaBadge, color: 'var(--pb-orange)', borderColor: 'rgba(var(--pb-orange-rgb),0.3)', background: 'rgba(var(--pb-orange-rgb),0.1)' }}>🔔 Gong Show</span>}
          {room.gameMode === 'djbattle' && <span style={{ ...s.metaBadge, color: 'var(--pb-aqua)', borderColor: 'rgba(var(--pb-aqua-rgb),0.3)', background: 'rgba(var(--pb-aqua-rgb),0.1)' }}>🎧 DJ Battle</span>}
          {room.gameMode === 'party' && <span style={{ ...s.metaBadge, color: 'var(--pb-aqua)', borderColor: 'rgba(var(--pb-aqua-rgb),0.3)', background: 'rgba(var(--pb-aqua-rgb),0.1)' }}>🎉 Party</span>}
        </div>

        {GAME_MODES[room.gameMode] && (
          <div style={s.modeDescription}>{GAME_MODES[room.gameMode].description}</div>
        )}

        <div style={s.sectionLabel}>Players ({room.players.length})</div>
        <div style={s.playerList}>
          {room.players.map(p => (
            <span key={p.id} style={s.chip(p.id === playerId)}>
              {p.name}{p.id === playerId ? ' (you)' : ''}
            </span>
          ))}
        </div>

        {isHost && room.gameMode === 'bingo' && room.bingoCustom && <BingoPoolEditor room={room} />}

        {isHost ? (
          <>
            <button
              style={canStart ? s.btn : s.btnDisabled}
              onClick={() => socket.emit('host:start')}
              disabled={!canStart}
            >
              {canStart ? 'Start Game' : 'Waiting for Players...'}
            </button>
            {canSolo && (
              <button
                style={s.btnSolo}
                onClick={() => socket.emit('host:solo_start')}
              >
                ⚡ Play Solo
              </button>
            )}
          </>
        ) : (
          <div style={s.waiting}>Waiting for host to start the game...</div>
        )}
      </div>
    </div>
  );
}
