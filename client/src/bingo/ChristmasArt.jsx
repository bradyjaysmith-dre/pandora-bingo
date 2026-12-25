// Original SVG art for the Christmas theme night (carried over from the
// 2026 /xmas build): a glowing leg lamp, a lever-action BB rifle, a
// half-eaten turkey for the free square, and a string of big C9 bulbs.
// The theme is a nod to a classic holiday movie through generic props only
// (lamp, crate, BB gun, bunny pajamas, soap, decoder pin): no title,
// character names, quotes, stills or brands, since the app is headed for a
// public release. All drawn here, nothing copied from any film.
import React from 'react';

export function LegLamp({ size = 120, glow = true, style }) {
  return (
    <svg viewBox="0 0 120 260" width={size} height={size * 260 / 120} style={style} aria-label="Leg lamp">
      <defs>
        <radialGradient id="ll-glow" cx="50%" cy="22%" r="60%">
          <stop offset="0%" stopColor="#FFE9A8" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#FFC85A" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#FFB13B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ll-shade" x1="0" x2="1">
          <stop offset="0%" stopColor="#E9CF94" />
          <stop offset="50%" stopColor="#FFF4D2" />
          <stop offset="100%" stopColor="#E2C483" />
        </linearGradient>
        <linearGradient id="ll-skin" x1="0" x2="1">
          <stop offset="0%" stopColor="#D9A47E" />
          <stop offset="45%" stopColor="#F6D2B2" />
          <stop offset="100%" stopColor="#CF9670" />
        </linearGradient>
        <pattern id="ll-net" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0 L0 7 M0 0 L7 0" stroke="#1a1010" strokeOpacity="0.55" strokeWidth="1" />
        </pattern>
      </defs>
      {glow && <ellipse cx="60" cy="70" rx="62" ry="80" fill="url(#ll-glow)" />}
      {/* leg */}
      <path d="M44 72 C41 100 47 122 50 142 C53 162 48 184 53 206 L64 206 C67 186 73 164 71 142 C69 120 79 100 76 72 Z" fill="url(#ll-skin)" />
      <path d="M44 72 C41 100 47 122 50 142 C53 162 48 184 53 206 L64 206 C67 186 73 164 71 142 C69 120 79 100 76 72 Z" fill="url(#ll-net)" />
      {/* shoe */}
      <path d="M52 204 L65 204 C71 214 81 225 90 231 C93 235 89 239 82 239 L66 239 C62 232 58 227 56 223 L54.5 241 L50.5 241 L50.5 214 Z" fill="#141010" />
      <path d="M66 210 C72 218 80 226 86 230" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {/* base */}
      <rect x="28" y="240" width="64" height="13" rx="3" fill="#2a1a12" />
      <rect x="28" y="240" width="64" height="4" rx="2" fill="#4a3020" />
      {/* shade */}
      <path d="M37 22 L83 22 L101 70 L19 70 Z" fill="url(#ll-shade)" />
      <path d="M37 22 L83 22" stroke="#C89A3C" strokeWidth="3" />
      <rect x="18" y="67" width="84" height="5" rx="2" fill="#C89A3C" />
      {Array.from({ length: 28 }).map((_, i) => (
        <line key={i} x1={20 + i * 3} y1="72" x2={20 + i * 3 + (i % 2 ? 1 : -1)} y2="84" stroke="#D9B15C" strokeWidth="1.4" strokeLinecap="round" />
      ))}
      <circle cx="60" cy="16" r="5" fill="#C89A3C" />
    </svg>
  );
}

export function BBGun({ width = 260, style }) {
  return (
    <svg viewBox="0 0 300 80" width={width} height={width * 80 / 300} style={style} aria-label="BB rifle">
      <defs>
        <linearGradient id="bb-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#A8642E" />
          <stop offset="100%" stopColor="#6A3A18" />
        </linearGradient>
        <linearGradient id="bb-metal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6d6d6d" />
          <stop offset="100%" stopColor="#2b2b2b" />
        </linearGradient>
      </defs>
      {/* barrel + magazine tube */}
      <rect x="138" y="29" width="152" height="6" rx="2" fill="url(#bb-metal)" />
      <rect x="190" y="36" width="96" height="4" rx="2" fill="#3a3a3a" />
      <rect x="200" y="28" width="5" height="13" rx="1" fill="#B8913A" />
      <rect x="268" y="28" width="5" height="13" rx="1" fill="#B8913A" />
      <rect x="284" y="25" width="3" height="5" fill="#3a3a3a" />
      {/* forestock */}
      <rect x="138" y="33" width="58" height="10" rx="4" fill="url(#bb-wood)" />
      {/* receiver */}
      <path d="M94 26 L140 26 L140 46 L98 48 Z" fill="url(#bb-metal)" />
      <path d="M100 30 L134 30" stroke="#B8913A" strokeWidth="1.5" />
      {/* lever + trigger */}
      <path d="M104 47 C102 66 132 68 134 52 L132 47" stroke="#2b2b2b" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M112 47 C113 53 117 55 119 52" stroke="#2b2b2b" strokeWidth="2.5" fill="none" />
      {/* saddle ring + leather thong */}
      <circle cx="118" cy="38" r="3.4" stroke="#B8913A" strokeWidth="1.6" fill="none" />
      <path d="M118 41 C116 52 122 58 116 70 M118 41 C121 50 126 56 124 68" stroke="#8B5A2B" strokeWidth="2" fill="none" strokeLinecap="round" />
      {/* stock */}
      <path d="M8 40 L18 25 L96 28 L96 47 L60 51 L16 61 Z" fill="url(#bb-wood)" />
      <path d="M20 30 L90 32" stroke="#fff" strokeOpacity="0.12" strokeWidth="3" />
      <rect x="6" y="38" width="5" height="22" rx="2" fill="#2b1a0e" transform="rotate(-8 8 49)" />
      {/* compass set into the stock */}
      <circle cx="46" cy="42" r="7.5" fill="#B8913A" />
      <circle cx="46" cy="42" r="5.6" fill="#FFF6E0" />
      <path d="M46 37.5 L47.4 42 L46 46.5 L44.6 42 Z" fill="#C0272D" />
      <path d="M46 42 L47.4 42 L46 46.5 L44.6 42 Z" fill="#333" />
    </svg>
  );
}

// Free center square: a roast turkey on a platter, plainly gnawed by a dog.
export function Turkey({ size = 64, style }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={style} aria-label="Half-eaten turkey">
      <defs>
        <radialGradient id="tk-roast" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#E3964A" />
          <stop offset="55%" stopColor="#B5612A" />
          <stop offset="100%" stopColor="#7A3A16" />
        </radialGradient>
      </defs>
      {/* platter */}
      <ellipse cx="50" cy="70" rx="47" ry="22" fill="#F7F2E6" stroke="#3F6FAE" strokeWidth="3" />
      <ellipse cx="50" cy="70" rx="38" ry="15" fill="none" stroke="#3F6FAE" strokeOpacity="0.35" strokeWidth="1.2" />
      {/* paw prints on the platter rim */}
      {[[80, 76], [88, 66]].map(([x, y], i) => (
        <g key={i} fill="#6B4A34" fillOpacity="0.75" transform={`rotate(${i ? -30 : -10} ${x} ${y})`}>
          <ellipse cx={x} cy={y} rx="3.2" ry="2.6" />
          <circle cx={x - 3.2} cy={y - 3.4} r="1.2" />
          <circle cx={x - 1} cy={y - 4.6} r="1.2" />
          <circle cx={x + 1.4} cy={y - 4.6} r="1.2" />
          <circle cx={x + 3.4} cy={y - 3.2} r="1.2" />
        </g>
      ))}
      {/* the drumstick that's left */}
      <path d="M22 60 C10 58 8 46 16 42 C22 40 28 46 30 52 Z" fill="url(#tk-roast)" />
      <rect x="9" y="40" width="9" height="4" rx="2" fill="#F4EBD6" transform="rotate(-35 13 42)" />
      <circle cx="9" cy="42" r="2.6" fill="#F4EBD6" /><circle cx="12" cy="38.5" r="2.6" fill="#F4EBD6" />
      {/* the body, with a big chunk bitten out of the top right */}
      <path d="M24 62 C20 44 32 32 46 31 L50 31 L52 36 L56 33 L58 39 L63 36 L64 42 L69 41 L68 47 L74 48 L71 53 L77 56 L74 60 C75 64 71 67 64 67 L34 68 C28 68 25 66 24 62 Z" fill="url(#tk-roast)" />
      {/* exposed meat and rib bones where the dog chewed in, with tooth-mark edges */}
      <path d="M50 31 L52 36 L56 33 L58 39 L63 36 L64 42 L69 41 L68 47 L74 48 L71 53 L77 56 L74 60 C66 61 58 57 54 50 C50 44 48 37 50 31 Z" fill="#E6C596" stroke="#5A2A10" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M54 49 C57 54 63 57 70 58" stroke="#B9874F" strokeWidth="2" fill="none" />
      <path d="M53 38 C57 42 60 47 61 54 M58 37 C62 41 65 46 66 54 M63 41 C66 44 69 48 70 54" stroke="#FFFDF7" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {/* sheen */}
      <path d="M33 42 C37 37 43 35 49 35" stroke="#fff" strokeOpacity="0.45" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      {/* the missing drumstick: just the bone, licked clean */}
      <g transform="rotate(18 84 52)">
        <rect x="76" y="50" width="16" height="3.6" rx="1.8" fill="#F4EBD6" />
        <circle cx="76" cy="49.6" r="2.4" fill="#F4EBD6" /><circle cx="76" cy="54" r="2.4" fill="#F4EBD6" />
        <circle cx="92" cy="49.6" r="2.4" fill="#F4EBD6" /><circle cx="92" cy="54" r="2.4" fill="#F4EBD6" />
      </g>
      {/* crumbs */}
      {[[36, 78], [44, 82], [58, 80], [66, 84], [28, 74]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 ? 1.1 : 1.6} fill="#9A5624" />
      ))}
    </svg>
  );
}

const BULB_COLORS = ['#E5322D', '#2E9E4A', '#2F6FD0', '#F29A1F', '#E9C52B'];

// A sagging string of big C9-style bulbs that twinkle.
export function Garland({ height = 52, count = 9, style }) {
  const w = 400;
  const step = w / count;
  let wire = `M0 8`;
  for (let i = 0; i < count; i++) wire += ` Q${step * i + step / 2} 30 ${step * (i + 1)} 8`;
  return (
    <svg viewBox={`0 0 ${w} 60`} preserveAspectRatio="xMidYMin meet" width="100%"
      style={{ display: 'block', height: 'auto', maxHeight: height, ...style }} aria-hidden="true">
      <path d={wire} stroke="#1E3B22" strokeWidth="2.5" fill="none" />
      {Array.from({ length: count }).map((_, i) => {
        const x = step * i + step / 2;
        const y = 19;
        const c = BULB_COLORS[i % BULB_COLORS.length];
        return (
          <g key={i} className="xm-bulb" style={{ animationDelay: `${(i * 0.37) % 2}s` }}>
            <circle cx={x} cy={y + 18} r="13" fill={c} opacity="0.28" />
            <rect x={x - 4} y={y} width="8" height="7" rx="1.5" fill="#2a2a2a" />
            <path d={`M${x - 6} ${y + 6} C${x - 9} ${y + 16} ${x - 5} ${y + 30} ${x} ${y + 34} C${x + 5} ${y + 30} ${x + 9} ${y + 16} ${x + 6} ${y + 6} Z`} fill={c} />
            <path d={`M${x - 2.5} ${y + 10} C${x - 4} ${y + 16} ${x - 3} ${y + 22} ${x - 1} ${y + 26}`} stroke="#fff" strokeOpacity="0.55" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          </g>
        );
      })}
    </svg>
  );
}

// ── Props from the holiday-movie homage (2026-12-25) ─────────────────────────
// Original drawings of generic objects: no titles, names, quotes or brands.

// A wooden shipping crate stenciled FRAGILE (the leg lamp arrives in it).
export function Crate({ width = 100, style }) {
  return (
    <svg viewBox="0 0 100 70" width={width} height={width * 0.7} style={style} aria-label="Crate marked fragile">
      <rect x="2" y="4" width="96" height="64" rx="2" fill="#C0894C" stroke="#6E4520" strokeWidth="2.5" />
      {[20, 36, 52].map(y => <line key={y} x1="2" y1={y} x2="98" y2={y} stroke="#8E5E2E" strokeWidth="1.5" />)}
      <rect x="2" y="4" width="10" height="64" fill="#A87440" stroke="#6E4520" strokeWidth="1.5" />
      <rect x="88" y="4" width="10" height="64" fill="#A87440" stroke="#6E4520" strokeWidth="1.5" />
      <text x="50" y="44" textAnchor="middle" fontFamily="Impact, 'Arial Black', sans-serif" fontSize="17" fill="#B5222B"
        letterSpacing="1" transform="rotate(-6 50 40)" opacity="0.9">FRAGILE</text>
      <text x="50" y="62" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="6.5" fill="#4A2C12">THIS SIDE UP ↑</text>
    </svg>
  );
}

// Pink bunny pajamas: the hood with floppy-tall ears.
export function BunnySuit({ size = 40, style }) {
  return (
    <svg viewBox="0 0 60 64" width={size} height={size * 64 / 60} style={style} aria-label="Pink bunny pajamas">
      <ellipse cx="20" cy="17" rx="7" ry="16" fill="#F7A8C8" stroke="#C25E8C" strokeWidth="1.5" transform="rotate(-10 20 17)" />
      <ellipse cx="20" cy="18" rx="3.2" ry="11" fill="#FFD9E8" transform="rotate(-10 20 18)" />
      <ellipse cx="41" cy="17" rx="7" ry="16" fill="#F7A8C8" stroke="#C25E8C" strokeWidth="1.5" transform="rotate(14 41 17)" />
      <ellipse cx="41" cy="18" rx="3.2" ry="11" fill="#FFD9E8" transform="rotate(14 41 18)" />
      <circle cx="30" cy="44" r="18" fill="#F7A8C8" stroke="#C25E8C" strokeWidth="1.5" />
      <ellipse cx="30" cy="47" rx="11" ry="11" fill="#F6D3B5" />
      <circle cx="25.5" cy="44" r="1.8" fill="#2B1A10" />
      <circle cx="34.5" cy="44" r="1.8" fill="#2B1A10" />
      <path d="M28 49 Q30 51 32 49" fill="#E06A9A" />
      <path d="M26 53 Q30 56 34 53" stroke="#8A4A2A" strokeWidth="1.3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

// A bar of soap with bubbles.
export function SoapBar({ size = 40, style }) {
  return (
    <svg viewBox="0 0 60 44" width={size} height={size * 44 / 60} style={style} aria-label="Bar of soap">
      <rect x="6" y="20" width="44" height="20" rx="8" fill="#F4E3EC" stroke="#B88AA2" strokeWidth="1.5" />
      <rect x="11" y="24" width="34" height="7" rx="3.5" fill="#FFFFFF" opacity="0.7" />
      {[[44, 13, 5], [52, 6, 3.5], [36, 9, 3], [55, 17, 2.5]].map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} fill="#DDF1FB" stroke="#8BBBD6" strokeWidth="1" opacity="0.9" />
      ))}
    </svg>
  );
}

// A radio-premium style secret decoder pin.
export function DecoderPin({ size = 36, style }) {
  return (
    <svg viewBox="0 0 50 50" width={size} height={size} style={style} aria-label="Secret decoder pin">
      <circle cx="25" cy="25" r="22" fill="#E2B33C" stroke="#8C6A14" strokeWidth="2" />
      <circle cx="25" cy="25" r="16" fill="#B5222B" stroke="#8C6A14" strokeWidth="1.5" />
      {Array.from({ length: 16 }).map((_, i) => (
        <line key={i} x1="25" y1="4.5" x2="25" y2="8" stroke="#6E520E" strokeWidth="1.3" transform={`rotate(${i * 22.5} 25 25)`} />
      ))}
      <circle cx="25" cy="25" r="9" fill="#F6ECD4" stroke="#8C6A14" strokeWidth="1.2" />
      <path d="M25 18 L25 25 L30 28" stroke="#2B1A10" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

// Garland plus a shelf of props, shown above the card.
export function ChristmasDecor() {
  return (
    <div>
      <Garland height={72} />
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 10, marginTop: 2, flexWrap: 'nowrap' }}>
        <Crate width={52} />
        <BBGun width={104} />
        <BunnySuit size={32} />
        <SoapBar size={36} />
        <DecoderPin size={28} />
      </div>
    </div>
  );
}

// BINGO celebration: the leg lamp rising out of its FRAGILE crate.
export function LampInCrate({ size = 96 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <LegLamp size={size * 0.8} />
      <div style={{ marginTop: -size * 0.55, position: 'relative' }}><Crate width={size * 1.35} /></div>
    </div>
  );
}
