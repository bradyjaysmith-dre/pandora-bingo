// Road Trip art for Bingo Night: a retro gas pump (free square), a desert
// highway at sunset with red-rock mesas and a green mileage sign (decoration
// above the card) and a packed-up car (BINGO celebration). Plain inline SVG.
import React from 'react';

export function GasPump({ size = 48 }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      {/* hose */}
      <path d="M70 34 Q86 36 86 52 L86 74 Q86 80 80 78" fill="none" stroke="#2A1A10" strokeWidth="4" strokeLinecap="round" />
      <rect x="76" y="72" width="8" height="12" rx="2" fill="#2A1A10" />
      {/* body */}
      <rect x="22" y="14" width="48" height="74" rx="8" fill="#D2462B" stroke="#7A2414" strokeWidth="3" />
      <rect x="22" y="14" width="48" height="16" rx="8" fill="#FFD447" stroke="#7A2414" strokeWidth="3" />
      {/* dial window */}
      <rect x="30" y="36" width="32" height="22" rx="4" fill="#FFFBF0" stroke="#7A2414" strokeWidth="2" />
      <rect x="34" y="41" width="10" height="5" fill="#2A1A10" />
      <rect x="48" y="41" width="10" height="5" fill="#2A1A10" />
      <rect x="34" y="49" width="24" height="4" fill="#E0A21B" />
      {/* base */}
      <rect x="16" y="86" width="60" height="8" rx="2" fill="#5A3A28" />
      <circle cx="46" cy="70" r="6" fill="#FFD447" stroke="#7A2414" strokeWidth="2" />
    </svg>
  );
}

export function DesertHighway({ height = 80 }) {
  const w = 390;
  const h = 64;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMax meet" width="100%" aria-hidden="true"
      style={{ display: 'block', height: 'auto', maxHeight: height }}>
      <defs>
        <linearGradient id="pbRtSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3B2A5C" />
          <stop offset="0.55" stopColor="#E0603A" />
          <stop offset="1" stopColor="#FFC05A" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width={w} height="40" fill="url(#pbRtSky)" />
      <circle cx={w * 0.72} cy="38" r="14" fill="#FFE08A" opacity="0.95" />
      {/* red-rock mesas */}
      <path d="M0 40 L0 26 L18 26 L22 20 L58 20 L64 28 L80 28 L84 40 Z" fill="#8E3A22" />
      <path d="M96 40 L104 30 L130 30 L134 24 L150 24 L156 40 Z" fill="#A8432A" />
      <path d="M300 40 L306 22 L330 22 L334 16 L360 16 L366 26 L390 26 L390 40 Z" fill="#8E3A22" />
      {/* ground */}
      <rect x="0" y="40" width={w} height={h - 40} fill="#D9A066" />
      {/* road narrowing to the horizon */}
      <path d={`M${w / 2 - 6} 40 L${w / 2 + 6} 40 L${w / 2 + 70} ${h} L${w / 2 - 70} ${h} Z`} fill="#3A3330" />
      {[[42, 45, 1], [48, 53, 1.6], [56, 63, 2.4]].map(([y1, y2, sw], i) => (
        <line key={i} x1={w / 2} y1={y1} x2={w / 2} y2={y2} stroke="#FFD447" strokeWidth={sw} />
      ))}
      {/* sagebrush */}
      {[30, 70, 250, 280, 345].map((x, i) => (
        <ellipse key={x} cx={x} cy={48 + (i % 2) * 7} rx="6" ry="3" fill="#7C8A4A" />
      ))}
      {/* green mileage sign */}
      <rect x="236" y="31" width="2.5" height="18" fill="#6B6B6B" />
      <rect x="252" y="31" width="2.5" height="18" fill="#6B6B6B" />
      <rect x="226" y="14" width="40" height="19" rx="2.5" fill="#1E6B47" stroke="#FFFFFF" strokeWidth="1.2" />
      <text x="246" y="22.5" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#FFFFFF" fontFamily="Arial, sans-serif">LAS VEGAS</text>
      <text x="246" y="30" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#FFFFFF" fontFamily="Arial, sans-serif">420</text>
    </svg>
  );
}

export function PackedCar({ size = 96 }) {
  return (
    <svg viewBox="0 0 120 100" width={size * 1.2} height={size} aria-hidden="true">
      {/* luggage on the roof */}
      <rect x="34" y="14" width="22" height="14" rx="2" fill="#E0A21B" stroke="#7A4A10" strokeWidth="2" />
      <rect x="56" y="10" width="28" height="18" rx="2" fill="#2F6FD0" stroke="#173D7A" strokeWidth="2" />
      <line x1="30" y1="28" x2="90" y2="28" stroke="#4A4A4A" strokeWidth="3" />
      {/* body */}
      <path d="M12 66 L14 52 Q16 46 24 45 L34 44 L42 30 Q44 28 48 28 L80 28 Q84 28 86 31 L96 44 L104 46 Q110 48 110 56 L110 66 Z"
        fill="#D2462B" stroke="#7A2414" strokeWidth="3" strokeLinejoin="round" />
      {/* windows */}
      <path d="M46 33 L50 33 L50 44 L39 44 Z" fill="#BFE3F2" />
      <rect x="54" y="33" width="14" height="11" rx="1" fill="#BFE3F2" />
      <path d="M72 33 L82 33 L90 44 L72 44 Z" fill="#BFE3F2" />
      <rect x="12" y="56" width="10" height="5" rx="1" fill="#FFD447" />
      <rect x="102" y="56" width="8" height="5" rx="1" fill="#FFFBF0" />
      {/* wheels */}
      <circle cx="34" cy="68" r="11" fill="#2A1A10" />
      <circle cx="34" cy="68" r="4.5" fill="#C9C2B6" />
      <circle cx="90" cy="68" r="11" fill="#2A1A10" />
      <circle cx="90" cy="68" r="4.5" fill="#C9C2B6" />
      {/* dust puffs */}
      <circle cx="8" cy="74" r="4" fill="#D9A066" opacity="0.8" />
      <circle cx="2" cy="70" r="3" fill="#D9A066" opacity="0.6" />
      <line x1="10" y1="86" x2="114" y2="86" stroke="#3A3330" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
