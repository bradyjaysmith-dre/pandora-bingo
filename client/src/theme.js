// Pandora Bingo — theme tokens for inline style objects.
//
// The components style with inline objects (a `C`/`GC` color constant), so
// CSS variables alone won't reach them. These objects map the old C/GC keys
// onto `var(--pb-*)` strings — which DO resolve inside inline styles — so a
// single source of truth drives every screen and switching data-theme (see
// theme.css / main.jsx) re-colors the app live.
//
// Token definitions + the available skins live in theme.css.

// Superset of every key used by the old per-component C/GC blocks, each
// pointing at a themeable CSS variable. Imported as C or GC per component.
export const C = {
  bg:       'var(--pb-bg)',
  panel:    'var(--pb-panel)',
  panelAlt: 'var(--pb-panel-alt)',
  alt:      'var(--pb-panel-alt)',
  border:   'var(--pb-panel-edge)',
  cyan:     'var(--pb-aqua)',
  cyanDim:  'var(--pb-aqua-dim)',
  amber:    'var(--pb-gold)',
  amberDim: 'var(--pb-gold-dim)',
  magenta:  'var(--pb-pink)',
  gold:     'var(--pb-gold)',
  green:    'var(--pb-green)',
  greenDim: 'var(--pb-green-dim)',
  red:      'var(--pb-orange)',
  redDim:   'var(--pb-orange-dim)',
  text:     'var(--pb-cream)',
  muted:    'var(--pb-muted)',
  indigo:   'var(--pb-blue)',
  curtain:  'var(--pb-curtain)',
};
export const GC = C;

// Semantic tokens for new code (prefer these over the legacy C keys above).
export const T = {
  bg: 'var(--pb-bg)', panel: 'var(--pb-panel)', panelAlt: 'var(--pb-panel-alt)',
  edge: 'var(--pb-panel-edge)', muted: 'var(--pb-muted)',
  cream: 'var(--pb-cream)', creamDim: 'var(--pb-cream-dim)', ink: 'var(--pb-ink)',
  gold: 'var(--pb-gold)', goldBright: 'var(--pb-gold-bright)',
  orange: 'var(--pb-orange)', pink: 'var(--pb-pink)', aqua: 'var(--pb-aqua)',
  blue: 'var(--pb-blue)', green: 'var(--pb-green)',
  fontDisplay: 'var(--pb-font-display)', fontLabel: 'var(--pb-font-label)', fontBody: 'var(--pb-font-body)',
  shadowPink: 'var(--pb-shadow-pink)', shadowGold: 'var(--pb-shadow-gold)',
  shadowOrange: 'var(--pb-shadow-orange)', shadowBlue: 'var(--pb-shadow-blue)',
  shadowCard: 'var(--pb-shadow-card)',
};

// One accent per mode (keys match gameModeInfo.js / server game modes).
// Mapping adopted from the "70s Game Show Look" board + Party=aqua.
export const MODE_THEME = {
  standard: { accent: 'var(--pb-gold)',   shadow: 'var(--pb-shadow-gold)' },
  party:    { accent: 'var(--pb-aqua)',   shadow: '0 5px 0 #1E6B6A' },
  newlywed: { accent: 'var(--pb-pink)',   shadow: 'var(--pb-shadow-pink)' },
  gongshow: { accent: 'var(--pb-orange)', shadow: 'var(--pb-shadow-orange)' },
  djbattle: { accent: 'var(--pb-blue)',   shadow: 'var(--pb-shadow-blue)' },
  bingo:    { accent: 'var(--pb-green-lt)', shadow: '0 5px 0 var(--pb-green-dk)' },
};

// Available skins (drives the host-facing skin dropdown).
export const SKINS = [
  { id: 'prime74', label: "Prime Time '74" },
  { id: 'neon',    label: 'Neon' },
];

// Skin selection: applied via data-theme on <html>, persisted to localStorage.
export const THEME_KEY = 'pandora_theme';
export function getTheme() {
  try { return localStorage.getItem(THEME_KEY) || 'prime74'; } catch { return 'prime74'; }
}
export function setTheme(id) {
  document.documentElement.dataset.theme = id;
  try { localStorage.setItem(THEME_KEY, id); } catch {}
  return id;
}
