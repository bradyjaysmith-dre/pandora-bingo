import React from 'react';
import socket from '../socket.js';
import { GAME_MODES } from '../gameModeInfo.js';

// ─── Retro TV colour tokens ──────────────────────────────────────────────────
const C = {
  bg:       '#24160F',
  panel:    '#3A2418',
  panelAlt: '#1C1009',
  border:   '#5A3A28',
  cyan:     '#2BB3B1',
  cyanDim:  'rgba(43,179,177,0.12)',
  amber:    '#F2B632',
  amberDim: 'rgba(242,182,50,0.12)',
  gold:     '#F2B632',
  magenta:  '#E83F7A',
  text:     '#FFF1D6',
  muted:    '#B89B6E',
  indigo:   '#4F86D9',
};

export default function LobbyScreen({ room, playerId, isHost }) {
  if (!room) return null;

  const canStart = room.players.length >= 2;
  const canSolo   = room.players.length === 1;

  const s = {
    wrap: { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: 16 },
    card: {
      borderRadius: 14,
      padding: 28,
      width: '100%',
      maxWidth: 500,
      border: `1px solid ${C.border}`,
      boxShadow: `0 0 32px rgba(43,179,177,0.06), 0 8px 32px rgba(0,0,0,0.6)`,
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
      textShadow: `0 0 8px rgba(79,134,217,0.4)`,
    },
    // Room code display
    codeBox: {
      background: C.panelAlt,
      borderRadius: 12,
      padding: '20px 24px',
      textAlign: 'center',
      marginBottom: 20,
      border: `1px solid rgba(242,182,50,0.3)`,
      boxShadow: `0 0 20px rgba(242,182,50,0.08)`,
    },
    codeSub: { fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 6 },
    code: {
      fontFamily: "'Righteous', cursive",
      fontSize: 44,
      fontWeight: 900,
      letterSpacing: 12,
      color: C.amber,
      textShadow: `0 0 16px rgba(242,182,50,0.7), 0 0 32px rgba(242,182,50,0.35)`,
    },
    codeShareHint: { fontSize: 12, color: C.muted, marginTop: 6 },
    modeDescription: { fontSize: 13, color: C.muted, textAlign: 'center', lineHeight: 1.5, marginBottom: 20 },
    // Meta info
    meta: { display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap', justifyContent: 'center' },
    metaBadge: {
      padding: '4px 12px', borderRadius: 20,
      fontSize: 12, fontWeight: 600,
      background: C.cyanDim, color: C.cyan,
      border: `1px solid rgba(43,179,177,0.25)`,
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
      border: `1px solid ${isYou ? 'rgba(242,182,50,0.3)' : 'rgba(43,179,177,0.25)'}`,
      boxShadow: isYou ? `0 0 8px rgba(242,182,50,0.15)` : 'none',
    }),
    // Buttons
    btn: {
      width: '100%', padding: '14px 20px', borderRadius: 999,
      border: `2px solid ${C.text}`,
      cursor: 'pointer',
      background: C.magenta,
      color: C.text,
      fontWeight: 800, fontSize: 15,
      fontFamily: "'Nunito', sans-serif",
      letterSpacing: 0.5,
      boxShadow: '4px 4px 0 0 #1C1009',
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
      boxShadow: `0 0 8px rgba(242,182,50,0.15)`,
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
          <span style={s.metaBadge}>{room.genre}</span>
          {room.gameMode === 'party'
            ? <span style={s.metaBadge}>Top score wins</span>
            : <span style={s.metaBadge}>{room.matchTarget} {room.gameMode === 'gongshow' ? 'pts' : 'matches'} to win</span>}
          <span style={s.metaBadge}>{room.timeLimit} min</span>
          {room.pickMode === 'artists' && <span style={s.metaBadge}>Artist mode</span>}
          {room.gameMode === 'newlywed' && <span style={{ ...s.metaBadge, color: C.amber, borderColor: 'rgba(242,182,50,0.3)', background: C.amberDim }}>🎯 Newlywed</span>}
          {room.gameMode === 'gongshow' && <span style={{ ...s.metaBadge, color: '#F26B1D', borderColor: 'rgba(242,107,29,0.3)', background: 'rgba(242,107,29,0.1)' }}>🔔 Gong Show</span>}
          {room.gameMode === 'djbattle' && <span style={{ ...s.metaBadge, color: '#2BB3B1', borderColor: 'rgba(43,179,177,0.3)', background: 'rgba(43,179,177,0.1)' }}>🎧 DJ Battle</span>}
          {room.gameMode === 'party' && <span style={{ ...s.metaBadge, color: '#2BB3B1', borderColor: 'rgba(43,179,177,0.3)', background: 'rgba(43,179,177,0.1)' }}>🎉 Party</span>}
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
