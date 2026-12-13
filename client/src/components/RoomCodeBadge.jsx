import React, { useState } from 'react';

export default function RoomCodeBadge({ code }) {
  const [expanded, setExpanded] = useState(false);
  if (!code) return null;

  // Positioned by the parent cluster (App.jsx), so no fixed positioning here.
  const base = {
    background: 'rgba(var(--pb-bg-rgb),0.85)',
    border: '1px solid rgba(var(--pb-aqua-rgb),0.35)',
    borderRadius: 10,
    backdropFilter: 'blur(4px)',
    cursor: 'pointer',
    minHeight: 44,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
  };

  if (!expanded) {
    return (
      <div
        role="button"
        aria-label="Show room code"
        onClick={() => setExpanded(true)}
        style={{
          ...base,
          padding: '0 14px',
          fontSize: 13,
          fontWeight: 700,
          letterSpacing: '0.06em',
          color: 'var(--pb-aqua-lt)',
        }}
      >
        🔑 ROOM
      </div>
    );
  }

  return (
    <div
      role="button"
      aria-label="Hide room code"
      onClick={() => setExpanded(false)}
      style={{ ...base, padding: '6px 14px' }}
    >
      <div style={{ fontSize: 11, color: 'var(--pb-aqua-lt)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 2 }}>Room</div>
      <div style={{
        fontSize: 18,
        fontWeight: 700,
        fontFamily: 'monospace',
        color: 'var(--pb-gold)',
        letterSpacing: 3,
      }}>{code}</div>
    </div>
  );
}
