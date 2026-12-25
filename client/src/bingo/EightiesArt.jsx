// 80s Night art for Bingo Night: a cassette tape (free square), a synthwave
// sunset over a neon grid (decoration above the card) and a boombox (BINGO
// celebration). Plain inline SVG, no images.
import React from 'react';

export function Cassette({ size = 48 }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <rect x="6" y="20" width="88" height="60" rx="6" fill="#2A2238" stroke="#FF3EA5" strokeWidth="3" />
      <rect x="14" y="27" width="72" height="20" rx="3" fill="#F4EAD0" />
      <rect x="14" y="27" width="72" height="6" fill="#FF3EA5" />
      <rect x="14" y="33" width="72" height="4" fill="#27E1F2" />
      <rect x="22" y="47" width="56" height="20" rx="10" fill="#151020" stroke="#8C7BA8" strokeWidth="2" />
      <circle cx="36" cy="57" r="7" fill="#F4EAD0" />
      <circle cx="64" cy="57" r="7" fill="#F4EAD0" />
      {[0, 60, 120, 180, 240, 300].map(a => (
        <g key={a}>
          <rect x="35" y="51" width="2" height="4" fill="#151020" transform={`rotate(${a} 36 57)`} />
          <rect x="63" y="51" width="2" height="4" fill="#151020" transform={`rotate(${a} 64 57)`} />
        </g>
      ))}
      <rect x="44" y="54" width="12" height="6" rx="1" fill="#5A4A2A" />
      <path d="M26 80 L32 70 L68 70 L74 80 Z" fill="#3A3050" stroke="#8C7BA8" strokeWidth="1.5" />
    </svg>
  );
}

export function NeonSunset({ height = 80 }) {
  const w = 390;
  const h = 60;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMax meet" width="100%" aria-hidden="true"
      style={{ display: 'block', height: 'auto', maxHeight: height }}>
      <defs>
        <linearGradient id="pb80sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE66B" />
          <stop offset="0.55" stopColor="#FF7A3D" />
          <stop offset="1" stopColor="#FF3EA5" />
        </linearGradient>
        <clipPath id="pb80clip"><rect x="0" y="0" width={w} height="36" /></clipPath>
      </defs>
      <g clipPath="url(#pb80clip)">
        <circle cx={w / 2} cy="38" r="30" fill="url(#pb80sun)" />
        {[22, 27, 31, 34].map((y, i) => (
          <rect key={y} x={w / 2 - 32} y={y} width="64" height={1.5 + i * 0.6} fill="#1A0F33" />
        ))}
      </g>
      <rect x="0" y="36" width={w} height={h - 36} fill="#1A0F33" />
      <line x1="0" y1="36" x2={w} y2="36" stroke="#FF3EA5" strokeWidth="2" />
      {[41, 47, 55].map(y => <line key={y} x1="0" y1={y} x2={w} y2={y} stroke="#27E1F2" strokeWidth="1" opacity="0.7" />)}
      {Array.from({ length: 15 }).map((_, i) => {
        const x = (i - 7) * 26;
        return <line key={i} x1={w / 2 + x * 0.25} y1="36" x2={w / 2 + x * 2.2} y2={h} stroke="#27E1F2" strokeWidth="1" opacity="0.7" />;
      })}
    </svg>
  );
}

export function Boombox({ size = 96 }) {
  return (
    <svg viewBox="0 0 120 100" width={size * 1.2} height={size} aria-hidden="true">
      <path d="M30 26 L30 14 Q30 8 36 8 L84 8 Q90 8 90 14 L90 26" fill="none" stroke="#C9C2D6" strokeWidth="5" strokeLinecap="round" />
      <rect x="6" y="24" width="108" height="66" rx="8" fill="#2A2238" stroke="#27E1F2" strokeWidth="3" />
      <circle cx="30" cy="60" r="18" fill="#151020" stroke="#FF3EA5" strokeWidth="3" />
      <circle cx="30" cy="60" r="7" fill="#FF3EA5" />
      <circle cx="90" cy="60" r="18" fill="#151020" stroke="#FF3EA5" strokeWidth="3" />
      <circle cx="90" cy="60" r="7" fill="#FF3EA5" />
      <rect x="51" y="44" width="18" height="26" rx="2" fill="#151020" stroke="#8C7BA8" strokeWidth="1.5" />
      <circle cx="56" cy="57" r="3" fill="#F4EAD0" />
      <circle cx="64" cy="57" r="3" fill="#F4EAD0" />
      <rect x="14" y="30" width="44" height="7" rx="2" fill="#151020" />
      <rect x="17" y="32" width="26" height="3" fill="#FFE66B" />
      {[64, 74, 84, 94, 104].map((x, i) => <rect key={x} x={x} y="31" width="6" height="5" rx="1" fill={['#FF3EA5', '#27E1F2', '#FFE66B', '#7CFF6B', '#FF7A3D'][i]} />)}
      <path d="M108 18 q6 -6 0 -12" fill="none" stroke="#FFE66B" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M12 18 q-6 -6 0 -12" fill="none" stroke="#FFE66B" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
