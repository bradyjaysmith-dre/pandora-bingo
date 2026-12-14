import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import socket from '../socket.js';
import RoomCodeBadge from './RoomCodeBadge.jsx';

// ─── Search hook ──────────────────────────────────────────────────────────────
// Supports Spotify search (when musicSource === 'spotify') and
// iTunes search (when musicSource === 'audd'). Both return the same shape:
//   tracks:  { id, title, artist, albumArt }
//   artists: { id, name }

function useSearch(roomCode, musicSource) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const debounceRef = useRef(null);

  const isSpotify = musicSource === 'spotify';
  const isAudd    = musicSource === 'audd';
  const isSearchable = isSpotify || isAudd;

  // Always search for artists. iTunes artist search also accepts song names
  // (it finds the artist behind the song), so players can search either way.
  const search = useCallback((q) => {
    if (!q.trim() || !isSearchable) { setResults([]); return; }
    setSearching(true);
    setSearchError(null);

    const url = isSpotify
      ? `/api/spotify/search?q=${encodeURIComponent(q)}&type=artist&room=${roomCode}`
      : `/api/itunes/search?q=${encodeURIComponent(q)}&type=artist`;

    fetch(url)
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) setResults(data);
        else { setResults([]); setSearchError(data.error || 'Search failed'); }
      })
      .catch(() => setSearchError('Search failed'))
      .finally(() => setSearching(false));
  }, [roomCode, musicSource, isSearchable, isSpotify]); // eslint-disable-line

  const handleQueryChange = (q) => {
    setQuery(q);
    clearTimeout(debounceRef.current);
    if (!q.trim()) { setResults([]); setSearching(false); return; }
    setSearching(true);
    debounceRef.current = setTimeout(() => search(q), 300);
  };

  return { query, handleQueryChange, results, searching, searchError, setResults, setQuery, isSearchable };
}

// ─── Toggle switch ────────────────────────────────────────────────────────────

function ToggleSwitch({ checked, onChange, accentColor = 'var(--pb-blue)' }) {
  return (
    <div
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      style={{
        width: 44, height: 24, borderRadius: 12, cursor: 'pointer', flexShrink: 0,
        background: checked ? accentColor : 'var(--pb-panel-edge)',
        border: `1px solid ${checked ? accentColor : 'var(--pb-edge-soft)'}`,
        position: 'relative', transition: 'background 0.15s, border-color 0.15s',
      }}
    >
      <div style={{
        position: 'absolute', top: 2, left: checked ? 22 : 2,
        width: 18, height: 18, borderRadius: '50%', background: 'var(--pb-cream)',
        transition: 'left 0.15s', boxShadow: '0 1px 3px rgba(0,0,0,0.4)',
      }} />
    </div>
  );
}

// ─── Shared search input + results ───────────────────────────────────────────

function SearchPicker({ roomCode, musicSource, pool, selected, onToggle, limit, accentColor = 'var(--pb-blue)', accentBg = 'var(--pb-blue-dk)', disabledKeys = new Set() }) {
  const { query, handleQueryChange, results, searching, searchError, setResults, setQuery, isSearchable } = useSearch(roomCode, musicSource);
  // Default ON so the pick screen is never an empty void on first load — players
  // see tappable suggested artists immediately (they fill the results pane).
  const [showSuggested, setShowSuggested] = useState(true);
  // Always artist mode
  const getKey = (item) => item.id || item.name;
  const getLabel = (item) => item.name;
  const isSelected = (item) => selected.some(s => getKey(s) === getKey(item));
  const showResults = isSearchable && query.trim().length > 0;
  const displayList = showResults ? results : (showSuggested ? pool : []);

  const searchHint = `Search by artist name or song title to find the artist`;
  const searchPlaceholder = 'Search artists or songs…';

  const s = {
    searchWrap: { position: 'relative', marginBottom: 12 },
    // 16px font prevents iOS zoom-on-focus; min-height 48 for a proper tap target.
    searchInput: { width: '100%', minHeight: 48, padding: '12px 40px 12px 40px', borderRadius: 10, background: 'var(--pb-bg)', color: 'var(--pb-cream)', border: `1px solid ${accentColor}77`, fontSize: 16, boxSizing: 'border-box', outline: 'none' },
    searchIcon: { position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', fontSize: 16, color: 'var(--pb-muted)', pointerEvents: 'none' },
    clearBtn: { position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--pb-muted-lt)', cursor: 'pointer', fontSize: 18, width: 36, height: 36, lineHeight: 1 },
    hint: { fontSize: 14, color: 'var(--pb-muted-lt)', marginBottom: 10, textAlign: 'center' },
    toggleRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 2px', marginBottom: 10 },
    toggleLabel: { fontSize: 15, color: 'var(--pb-cream-dim)', fontWeight: 700 },
    searching: { fontSize: 14, color: 'var(--pb-muted-lt)', textAlign: 'center', padding: '12px 0' },
    error: { fontSize: 14, color: 'var(--pb-orange)', textAlign: 'center', padding: '8px 0' },
    scrollPane: { flex: 1, minHeight: 120, overflowY: 'auto', marginBottom: 16, paddingRight: 2 },
    // 2 columns on phones, more on wider screens; min column 150px so names have room to wrap.
    grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 150px), 1fr))', gap: 8 },
    item: (sel, disabled) => ({
      minHeight: 52, padding: '10px 14px', borderRadius: 10, cursor: disabled ? 'not-allowed' : 'pointer',
      background: sel ? accentBg : (disabled ? 'var(--pb-panel-alt)' : 'var(--pb-panel)'),
      border: sel ? `2px solid ${accentColor}` : '1px solid var(--pb-panel-edge)',
      opacity: disabled ? 0.35 : 1,
      display: 'flex', alignItems: 'center', gap: 10,
    }),
    thumb: { width: 36, height: 36, borderRadius: 4, objectFit: 'cover', flexShrink: 0, background: 'var(--pb-panel-edge)' },
    textWrap: { minWidth: 0, flex: 1 },
    itemTitle: (sel) => ({ fontSize: 15, fontWeight: 700, lineHeight: 1.25, color: sel ? accentColor : 'var(--pb-cream)', overflowWrap: 'anywhere' }),
    itemSub: { fontSize: 12, color: 'var(--pb-muted-lt)', overflowWrap: 'anywhere' },
    noResults: { fontSize: 14, color: 'var(--pb-muted-lt)', textAlign: 'center', padding: '20px 0' },
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      {isSearchable && (
        <div style={s.searchWrap}>
          <span style={s.searchIcon}>🔍</span>
          <input
            style={s.searchInput}
            value={query}
            onChange={e => handleQueryChange(e.target.value)}
            placeholder={searchPlaceholder}
            autoComplete="off"
          />
          {query && <button style={s.clearBtn} onClick={() => { setQuery(''); setResults([]); }}>✕</button>}
        </div>
      )}
      {isSearchable && !query && <div style={s.hint}>{searchHint}</div>}

      {!showResults && (
        <div style={s.toggleRow}>
          <span style={s.toggleLabel}>Show suggested artists</span>
          <ToggleSwitch checked={showSuggested} onChange={setShowSuggested} accentColor={accentColor} />
        </div>
      )}

      {searching && <div style={s.searching}>Searching...</div>}
      {searchError && <div style={s.error}>{searchError}</div>}

      {!searching && (showResults || showSuggested) && (
        <div style={s.scrollPane}>
          <div style={s.grid}>
            {displayList.length === 0 && query
              ? <div style={s.noResults}>No results for "{query}"</div>
              : displayList.map((item, i) => {
                  const key = getKey(item);
                  const sel = isSelected(item);
                  const disabled = disabledKeys.has(key) && !sel;
                  const thumb = item.albumArt || item.image || null;
                  return (
                    <div key={item.id || i} style={s.item(sel, disabled)} onClick={() => !disabled && onToggle(item)}>
                      {thumb && <img src={thumb} style={s.thumb} alt="" />}
                      <div style={s.textWrap}>
                        <div style={s.itemTitle(sel)}>{sel ? '✓ ' : ''}{getLabel(item)}</div>
                      </div>
                    </div>
                  );
                })
            }
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Selected chips strip ─────────────────────────────────────────────────────

function SelectedChips({ picks, onRemove, accentColor, limit }) {
  // Nothing to show until there's a pick — the "N of 5 picked" line (ProgressDots)
  // already conveys the empty state, so we render no placeholder (and no gap).
  if (!picks.length) return null;
  const s = {
    wrap: { display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
    chip: { display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px 4px 8px', borderRadius: 16, background: accentColor + '22', border: `1px solid ${accentColor}66`, fontSize: 12, color: accentColor, fontWeight: 600 },
    chipThumb: { width: 18, height: 18, borderRadius: 3, objectFit: 'cover' },
    removeBtn: { background: 'none', border: 'none', color: accentColor, cursor: 'pointer', fontSize: 14, padding: 0, lineHeight: 1, marginLeft: 2 },
    empty: { fontSize: 14, color: 'var(--pb-muted-lt)' },
  };
  return (
    <div style={s.wrap}>
      {picks.length === 0
        ? <span style={s.empty}>None selected yet ({limit} needed)</span>
        : picks.map((pick, i) => {
            const label = pick.name;
            const thumb = pick.albumArt || pick.image || null;
            return (
              <span key={pick.id || i} style={s.chip}>
                {thumb && <img src={thumb} style={s.chipThumb} alt="" />}
                {label}
                <button style={s.removeBtn} onClick={() => onRemove(pick)}>✕</button>
              </span>
            );
          })
      }
    </div>
  );
}
// ─── Progress dots ────────────────────────────────────────────────────────────

function ProgressDots({ count, limit, color }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', gap: 6 }}>
        {Array.from({ length: limit }).map((_, i) => (
          <div key={i} style={{ width: 28, height: 10, borderRadius: 5, background: i < count ? color : 'var(--pb-panel)', border: '1px solid var(--pb-panel-edge)' }} />
        ))}
      </div>
      <span style={{ fontSize: 14, fontWeight: 700, color: count >= limit ? color : 'var(--pb-cream-dim)' }}>
        {count} of {limit} picked
      </span>
    </div>
  );
}

// ─── Pick-screen header (in-flow, no fixed overlay) ───────────────────────────
// Row 1: title (wraps) + mascot/feedback icon. Row 2: ROOM + Leave (≥44px each).
// Then the subtitle lines as children, full width. Replaces the global top-right
// overlay on the pick screen so nothing floats over the header text at 360px.
function PickHeader({ title, roomCode, onLeave, onFeedback, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: 24, fontWeight: 700, color: 'var(--pb-cream)', lineHeight: 1.15, overflowWrap: 'anywhere' }}>{title}</div>
        {onFeedback && (
          <button onClick={onFeedback} aria-label="Report a bug" style={{
            flexShrink: 0, width: 44, height: 44, borderRadius: 22,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '1px solid rgba(var(--pb-gold-rgb),0.3)', background: 'rgba(var(--pb-bg-rgb),0.85)',
            color: 'rgba(var(--pb-gold-rgb),0.9)', fontSize: 18, cursor: 'pointer',
          }}>🐛</button>
        )}
      </div>
      {(roomCode || onLeave) && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
          {roomCode && <RoomCodeBadge code={roomCode} />}
          {onLeave && (
            <button onClick={onLeave} aria-label="Leave room" style={{
              flex: 1, minHeight: 44, borderRadius: 10,
              border: '1px solid rgba(var(--pb-orange-rgb),0.35)', background: 'rgba(var(--pb-bg-rgb),0.85)',
              color: 'rgba(var(--pb-orange-rgb),0.95)', fontSize: 14, fontWeight: 700, cursor: 'pointer',
            }}>✕ Leave</button>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

// ─── Standard ────────────────────────────────────────────────────────────────

function StandardPickScreen({ room, isHost, unconfirmedCount, onLeave, onFeedback }) {
  const [picks, setPicks] = useState([]);
  // Always artist mode — song mode retired
  const pool = room.artistPool || [];
  const getKey = (item) => item.id || item.name;
  const LIMIT = 5;

  const toggle = (item) => {
    const key = getKey(item);
    if (picks.some(p => getKey(p) === key)) {
      setPicks(picks.filter(p => getKey(p) !== key));
    } else {
      if (picks.length >= LIMIT) return;
      setPicks([...picks, item]);
    }
  };

  const confirm = () => {
    if (picks.length < LIMIT) return;
    socket.emit('player:picks', { picks });
  };

  const s = sharedStyles(isHost ? 220 : 100);

  return (
    <div style={s.wrap}>
      <PickHeader title={`Pick your ${LIMIT} artists`} roomCode={room.code} onLeave={onLeave} onFeedback={onFeedback}>
        <div style={s.sub}>{room.playlistName ? `Playlist: ${room.playlistName}` : 'Artist mode'}</div>
        {room.playlistId ? (
          <div style={{ ...s.predictionNote, color: 'var(--pb-aqua-lt)' }}>These artists are all on tonight's playlist — your picks will come up as it plays.</div>
        ) : (
          <div style={s.predictionNote}>Predictions only — your picks don't control what plays.</div>
        )}
      </PickHeader>

      <ProgressDots count={picks.length} limit={LIMIT} color="var(--pb-blue)" />
      <SelectedChips picks={picks} onRemove={(item) => toggle(item)} accentColor="var(--pb-blue)" limit={LIMIT} />

      <SearchPicker
        roomCode={room.code}
        musicSource={room.musicSource}
        pool={pool}
        selected={picks}
        onToggle={toggle}
        limit={LIMIT}
        accentColor="var(--pb-blue)"
        accentBg="var(--pb-blue-dk)"
      />

      <PickFooter isHost={isHost} unconfirmedCount={unconfirmedCount}>
        <button style={s.btn(picks.length === LIMIT, 'var(--pb-blue)')} onClick={confirm} disabled={picks.length < LIMIT}>
          {picks.length === LIMIT ? 'Confirm picks' : `Select ${LIMIT - picks.length} more`}
        </button>
      </PickFooter>
    </div>
  );
}

// ─── Newlywed ─────────────────────────────────────────────────────────────────

function NewlywedPickScreen({ room, isHost, unconfirmedCount, onLeave, onFeedback }) {
  const [phase, setPhase] = useState('mains');
  const [mains, setMains] = useState([]);
  const [backups, setBackups] = useState([]);
  const [guesses, setGuesses] = useState([]);
  // Always artist mode — song mode retired
  const pool = room.artistPool || [];
  const getKey = (item) => item.id || item.name;

  const allCommitted = (currentPhase) => {
    const all = [];
    if (currentPhase !== 'mains') all.push(...mains);
    if (currentPhase !== 'backups') all.push(...backups);
    if (currentPhase !== 'guesses') all.push(...guesses);
    return new Set(all.map(getKey));
  };

  const makePhasePicker = (selected, setSelected, limit) => {
    const committedKeys = allCommitted(phase);
    return {
      toggle: (item) => {
        const key = getKey(item);
        if (committedKeys.has(key)) return;
        if (selected.some(p => getKey(p) === key)) {
          setSelected(selected.filter(p => getKey(p) !== key));
        } else {
          if (selected.length >= limit) return;
          setSelected([...selected, item]);
        }
      },
      disabledKeys: committedKeys,
    };
  };

  const phases = {
    mains:   { label: 'Main picks',      step: 1, limit: 5,  color: 'var(--pb-blue)', bg: 'var(--pb-blue-dk)',  selected: mains,   setSelected: setMains,   nextLabel: 'Next: Backups →',        nextPhase: 'backups'  },
    backups: { label: 'Backup picks',     step: 2, limit: 3,  color: 'var(--pb-gold)', bg: 'var(--pb-gold-dk)',  selected: backups, setSelected: setBackups, nextLabel: 'Next: Secret guesses →', nextPhase: 'guesses' },
    guesses: { label: 'Secret guesses',   step: 3, limit: 3,  color: 'var(--pb-pink)', bg: 'var(--pb-pink-dk)',  selected: guesses, setSelected: setGuesses, nextLabel: 'Confirm all picks',      nextPhase: null      },
  };
  const cfg = phases[phase];
  const { toggle, disabledKeys } = makePhasePicker(cfg.selected, cfg.setSelected, cfg.limit);
  const s = sharedStyles(isHost ? 220 : 100);

  const handleNext = () => {
    if (cfg.nextPhase) {
      setPhase(cfg.nextPhase);
    } else {
      socket.emit('player:newlywed_picks', { mains, backups, guesses });
    }
  };

  const stepColors = ['var(--pb-blue)', 'var(--pb-gold)', 'var(--pb-pink)'];

  return (
    <div style={s.wrap}>
      <PickHeader title="Newlywed Bingo — Artist mode" roomCode={room.code} onLeave={onLeave} onFeedback={onFeedback}>
        <div style={s.sub}>{room.playlistName ? `Playlist: ${room.playlistName}` : 'Artist mode'}</div>
        <div style={s.predictionNote}>Predictions only — your picks don't control what plays.</div>
      </PickHeader>

      {/* Step bar */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
        {[0, 1, 2].map(i => (
          <div key={i} style={{ flex: 1, height: 6, borderRadius: 3, border: '1px solid var(--pb-panel-edge)', background: cfg.step > i + 1 ? 'var(--pb-edge-soft)' : (cfg.step === i + 1 ? stepColors[i] : 'var(--pb-panel)') }} />
        ))}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <span style={{ fontSize: 16, fontWeight: 700, color: cfg.color }}>{cfg.label}</span>
        <span style={{ fontSize: 12, color: 'var(--pb-muted)' }}>Step {cfg.step} of 3</span>
      </div>

      {phase === 'guesses' && (
        <div style={{ display: 'flex', gap: 8, padding: '8px 12px', borderRadius: 8, background: 'var(--pb-pink-dk)', border: '1px solid var(--pb-pink-dk)', marginBottom: 10 }}>
          <span>🔒</span>
          <span style={{ fontSize: 12, color: 'var(--pb-pink-lt)', lineHeight: 1.4 }}>Hidden from all other players until the end. Predict an artist someone else picked.</span>
        </div>
      )}

      {/* Summary of previous phases */}
      {phase !== 'mains' && mains.length > 0 && (
        <div style={s.summaryBox}>
          <div style={s.summaryLabel}>Your mains</div>
          {mains.map((item, i) => <span key={i} style={s.chip('var(--pb-blue)')}>{item.name}</span>)}
        </div>
      )}
      {phase === 'guesses' && backups.length > 0 && (
        <div style={s.summaryBox}>
          <div style={s.summaryLabel}>Your backups</div>
          {backups.map((item, i) => <span key={i} style={s.chip('var(--pb-gold)')}>{item.name}</span>)}
        </div>
      )}

      <ProgressDots count={cfg.selected.length} limit={cfg.limit} color={cfg.color} />
      <SelectedChips picks={cfg.selected} onRemove={toggle} accentColor={cfg.color} limit={cfg.limit} />

      <SearchPicker
        roomCode={room.code}
        musicSource={room.musicSource}
        pool={pool}
        selected={cfg.selected}
        onToggle={toggle}
        limit={cfg.limit}
        accentColor={cfg.color}
        accentBg={cfg.bg}
        disabledKeys={disabledKeys}
      />

      <PickFooter isHost={isHost} unconfirmedCount={unconfirmedCount}>
        <button
          style={s.btn(cfg.selected.length === cfg.limit, cfg.color)}
          onClick={handleNext}
          disabled={cfg.selected.length < cfg.limit}
        >
          {cfg.selected.length === cfg.limit ? cfg.nextLabel : `Select ${cfg.limit - cfg.selected.length} more`}
        </button>
      </PickFooter>
    </div>
  );
}

// ─── Gong Show ────────────────────────────────────────────────────────────────

function GongShowPickScreen({ room, isHost, unconfirmedCount, onLeave, onFeedback }) {
  const [phase, setPhase] = useState('mains');
  const [mains, setMains] = useState([]);
  const [gongs, setGongs] = useState([]);
  // Always artist mode — song mode retired
  const pool = room.artistPool || [];
  const getKey = (item) => item.id || item.name;

  const mainKeys = new Set(mains.map(getKey));
  const gongKeys = new Set(gongs.map(getKey));

  const toggleMain = (item) => {
    const key = getKey(item);
    if (gongKeys.has(key)) return;
    if (mainKeys.has(key)) { setMains(mains.filter(p => getKey(p) !== key)); }
    else { if (mains.length >= 10) return; setMains([...mains, item]); }
  };

  const toggleGong = (item) => {
    const key = getKey(item);
    if (mainKeys.has(key)) return;
    if (gongKeys.has(key)) { setGongs(gongs.filter(p => getKey(p) !== key)); }
    else { if (gongs.length >= 5) return; setGongs([...gongs, item]); }
  };

  const confirm = () => socket.emit('player:gongshow_picks', { mains, gongs });
  const s = sharedStyles(isHost ? 220 : 100);
  const isMains = phase === 'mains';
  const accentColor = isMains ? 'var(--pb-blue)' : 'var(--pb-orange)';
  const accentBg = isMains ? 'var(--pb-blue-dk)' : 'var(--pb-orange-dk)';
  const currentPicks = isMains ? mains : gongs;
  const currentToggle = isMains ? toggleMain : toggleGong;
  const currentLimit = isMains ? 10 : 5;
  const disabledKeys = isMains ? gongKeys : mainKeys;
  const readyToConfirm = mains.length === 10 && gongs.length === 5;

  return (
    <div style={s.wrap}>
      <PickHeader title="Gong Show Bingo — Artist mode" roomCode={room.code} onLeave={onLeave} onFeedback={onFeedback}>
        <div style={s.sub}>{room.playlistName ? `Playlist: ${room.playlistName}` : 'Artist mode'}</div>
        <div style={s.predictionNote}>Predictions only — your picks don't control what plays.</div>
      </PickHeader>

      {/* Phase tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        {[
          { id: 'mains', label: `🎵 Mains (${mains.length}/10)`, color: 'var(--pb-blue)' },
          { id: 'gongs', label: `🔔 Gongs (${gongs.length}/5)`,  color: 'var(--pb-orange)' },
        ].map(tab => (
          <div
            key={tab.id}
            style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: `1px solid ${phase === tab.id ? tab.color : 'var(--pb-panel-edge)'}`, background: phase === tab.id ? tab.color + '22' : 'var(--pb-bg)', color: phase === tab.id ? tab.color : 'var(--pb-muted)', fontWeight: 700, fontSize: 13, cursor: 'pointer', textAlign: 'center' }}
            onClick={() => setPhase(tab.id)}
          >
            {tab.label}
          </div>
        ))}
      </div>

      {phase === 'gongs' && (
        <div style={{ display: 'flex', gap: 8, padding: '10px 12px', borderRadius: 8, background: 'var(--pb-orange-dk)', border: '1px solid var(--pb-orange-dk)', marginBottom: 10 }}>
          <span>⚠️</span>
          <span style={{ fontSize: 12, color: 'var(--pb-orange-lt)', lineHeight: 1.4 }}>You can't gong your own main picks. Two gongers on the same artist cancel each other and both lose a point.</span>
        </div>
      )}

      {phase === 'gongs' && mains.length > 0 && (
        <div style={s.summaryBox}>
          <div style={s.summaryLabel}>Your mains</div>
          {mains.map((item, i) => <span key={i} style={s.chip('var(--pb-blue)')}>{item.name}</span>)}
        </div>
      )}

      <ProgressDots count={currentPicks.length} limit={currentLimit} color={accentColor} />
      <SelectedChips picks={currentPicks} onRemove={currentToggle} accentColor={accentColor} limit={currentLimit} />

      <SearchPicker
        roomCode={room.code}
        musicSource={room.musicSource}
        pool={pool}
        selected={currentPicks}
        onToggle={currentToggle}
        limit={currentLimit}
        accentColor={accentColor}
        accentBg={accentBg}
        disabledKeys={disabledKeys}
      />

      <PickFooter isHost={isHost} unconfirmedCount={unconfirmedCount}>
        {phase === 'mains' && mains.length === 10 && (
          <button style={s.btn(true, 'var(--pb-blue)')} onClick={() => setPhase('gongs')}>
            Next: Pick gong artists →
          </button>
        )}
        {phase === 'gongs' && (
          <button style={s.btn(readyToConfirm, 'var(--pb-orange)')} onClick={confirm} disabled={!readyToConfirm}>
            {readyToConfirm ? 'Confirm all picks' : `Select ${5 - gongs.length} more gong${5 - gongs.length !== 1 ? 's' : ''}`}
          </button>
        )}
      </PickFooter>
    </div>
  );
}

// ─── Shared styles ────────────────────────────────────────────────────────────

function sharedStyles(footerClearance = 100) {
  return {
    // Full-height flex column so the search-results pane fills the viewport down
    // toward the fixed footer instead of leaving a large empty gap on tall phones.
    // 100dvh (dynamic viewport height) is the mobile-correct unit — plain 100vh
    // includes the browser chrome and itself causes an over-tall, voidy layout.
    // Clearance for the fixed footer is provided by an in-flow spacer inside
    // PickFooter (measured to the bar's real height), so the wrap only needs a
    // small base pad. footerClearance kept for call-site compatibility (unused).
    wrap: { maxWidth: 700, margin: '0 auto', padding: 16, paddingTop: 20, paddingBottom: 12, minHeight: '100dvh', display: 'flex', flexDirection: 'column' },
    title: { fontSize: 24, fontWeight: 700, color: 'var(--pb-cream)', marginBottom: 2 },
    sub: { fontSize: 14, color: 'var(--pb-muted-lt)', marginBottom: 2 },
    predictionNote: { fontSize: 14, color: 'var(--pb-muted-lt)', marginBottom: 14 },
    btn: (ready, color) => ({
      width: '100%', minHeight: 50, padding: '13px 20px', borderRadius: 10, border: 'none',
      cursor: ready ? 'pointer' : 'not-allowed',
      background: ready ? color : 'var(--pb-panel-edge)',
      color: ready ? 'var(--pb-cream)' : 'var(--pb-muted)',
      fontWeight: 700, fontSize: 16,
    }),
    summaryBox: { background: 'var(--pb-bg)', borderRadius: 8, padding: '10px 14px', marginBottom: 10, border: '1px solid var(--pb-panel-edge)' },
    summaryLabel: { fontSize: 11, fontWeight: 700, color: 'var(--pb-muted)', textTransform: 'uppercase', marginBottom: 6 },
    chip: (color) => ({ display: 'inline-block', padding: '3px 10px', borderRadius: 12, fontSize: 12, background: color + '22', color, border: `1px solid ${color}66`, margin: '2px 3px' }),
  };
}

// ─── Router ───────────────────────────────────────────────────────────────────

// ─── Fixed bottom footer: primary action button + host force-start banner ────
// Always pinned to the bottom of the viewport. The host's "Start game anyway"
// banner (when present) stacks below the screen's own action button, so the
// two never overlap — see fire-pit playtest bug where the banner covered the
// Confirm picks button.
function PickFooter({ isHost, unconfirmedCount = 0, children }) {
  const showBanner = isHost && unconfirmedCount > 0;
  const hasButton = React.Children.toArray(children).length > 0;
  const barRef = useRef(null);
  const [barH, setBarH] = useState(0);

  // Measure the sticky bar's real height and reserve exactly that much space via
  // an in-flow spacer, so the last artist always scrolls clear of it (host banner
  // makes the bar taller than any fixed guess would reliably cover).
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) { setBarH(0); return; }
    const measure = () => setBarH(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showBanner, hasButton]);

  if (!hasButton && !showBanner) return null;
  return (
    <>
      {/* in-flow spacer equal to the bar height (flex child of the pick wrap) */}
      <div aria-hidden="true" style={{ height: barH, flexShrink: 0 }} />
      <div ref={barRef} style={{
        position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 150,
        background: 'var(--pb-panel-alt)', borderTop: '1px solid var(--pb-panel-edge)',
        boxShadow: '0 -4px 16px rgba(0,0,0,0.35)',
      }}>
        <div style={{
          maxWidth: 700, margin: '0 auto',
          padding: '10px 16px calc(10px + env(safe-area-inset-bottom))',
          display: 'flex', flexDirection: 'column', gap: 8,
        }}>
          {showBanner && (
            <div style={{ fontSize:13, color:'var(--pb-cream-dim)', textAlign:'center' }}>
              {unconfirmedCount} player{unconfirmedCount > 1 ? 's' : ''} still picking
            </div>
          )}
          <div style={{ display:'flex', gap:8 }}>
            {hasButton && <div style={{ flex: showBanner ? 2 : 1, minWidth:0 }}>{children}</div>}
            {showBanner && (
              <button
                onClick={() => socket.emit('host:force_start')}
                style={{ flex:1, minHeight:50, padding:'0 12px', borderRadius:10, border:'1px solid var(--pb-gold)', cursor:'pointer',
                  background:'var(--pb-gold-dk)', color:'var(--pb-gold)', fontWeight:700, fontSize:14,
                  fontFamily:"'Nunito', sans-serif" }}>
                ▶ Start anyway
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Grace period countdown overlay ───────────────────────────────────────────
function GraceOverlay({ seconds }) {
  if (!seconds) return null;
  return (
    <div style={{ position:'fixed', top:0, left:0, right:0, bottom:0, zIndex:300,
      background:'rgba(0,0,0,0.75)', display:'flex', alignItems:'center', justifyContent:'center' }}>
      <div style={{ background:'var(--pb-bg)', border:'2px solid var(--pb-pink)', borderRadius:16,
        padding:'32px 40px', textAlign:'center', boxShadow:'0 0 40px rgba(var(--pb-pink-rgb),0.4)' }}>
        <div style={{ fontSize:14, color:'var(--pb-muted-lt)', marginBottom:8, textTransform:'uppercase', letterSpacing:'0.1em' }}>Host started the game!</div>
        <div style={{ fontFamily:"'Righteous', cursive", fontSize:64, fontWeight:900,
          color: seconds <= 10 ? 'var(--pb-pink)' : 'var(--pb-gold)',
          textShadow:`0 0 20px ${seconds <= 10 ? 'rgba(var(--pb-pink-rgb),0.8)' : 'rgba(var(--pb-gold-rgb),0.8)'}`,
          lineHeight:1 }}>{seconds}</div>
        <div style={{ fontSize:13, color:'var(--pb-muted)', marginTop:8 }}>seconds to finish picking</div>
        <div style={{ fontSize:11, color:'var(--pb-edge-soft)', marginTop:4 }}>Your current picks will be locked in automatically</div>
      </div>
    </div>
  );
}

export default function PickScreen({ room, playerId, isHost, graceSecondsLeft, onLeave, onFeedback }) {
  if (!room) return null;
  const unconfirmedCount = isHost ? (room.players || []).filter(p => !p.confirmed).length : 0;
  const hdr = { onLeave, onFeedback };
  return (
    <>
      {graceSecondsLeft && <GraceOverlay seconds={graceSecondsLeft} />}
      {room.gameMode === 'newlywed' && <NewlywedPickScreen room={room} playerId={playerId} isHost={isHost} unconfirmedCount={unconfirmedCount} {...hdr} />}
      {room.gameMode === 'gongshow' && <GongShowPickScreen room={room} playerId={playerId} isHost={isHost} unconfirmedCount={unconfirmedCount} {...hdr} />}
      {room.gameMode === 'djbattle' && <DJBattlePickScreen room={room} playerId={playerId} isHost={isHost} unconfirmedCount={unconfirmedCount} {...hdr} />}
      {room.gameMode !== 'newlywed' && room.gameMode !== 'gongshow' && room.gameMode !== 'djbattle' && <StandardPickScreen room={room} playerId={playerId} isHost={isHost} unconfirmedCount={unconfirmedCount} {...hdr} />}
    </>
  );
}

// ─── DJ Battle ────────────────────────────────────────────────────────────────

function DJBattlePickScreen({ room, playerId, isHost, unconfirmedCount, onLeave, onFeedback }) {
  const [picks, setPicks] = useState([]);
  // DJ Battle is always artist mode
  const pool = room.artistPool || [];
  const getKey = (item) => item.id || item.name;
  const LIMIT = room.djPickCount || 5;

  const toggle = (item) => {
    const key = getKey(item);
    if (picks.some(p => getKey(p) === key)) {
      setPicks(picks.filter(p => getKey(p) !== key));
    } else {
      if (picks.length >= LIMIT) return;
      setPicks([...picks, item]);
    }
  };

  const confirm = () => {
    if (picks.length < LIMIT) return;
    socket.emit('player:picks', { picks });
  };

  const s = sharedStyles(isHost ? 220 : 100);
  const purple = 'var(--pb-aqua)';
  const purpleBg = 'var(--pb-aqua-dk)';

  // Host sees a "waiting" notice instead of picks — host doesn't pick in DJ Battle
  if (isHost) {
    return (
      <div style={s.wrap}>
        <PickHeader title="🎧 DJ Battle" roomCode={room.code} onLeave={onLeave} onFeedback={onFeedback}>
          <div style={s.sub}>You're the DJ — no picks needed. Players are choosing their artists now.</div>
        </PickHeader>
        {room.playlistName && (
          <div style={{ padding: '14px 16px', borderRadius: 8, background: 'rgba(var(--pb-aqua-rgb),0.08)', border: '1px solid rgba(var(--pb-aqua-rgb),0.3)', marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: purple, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>Your playlist</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--pb-cream)', marginBottom: room.playlistHint ? 4 : 0 }}>{room.playlistName}</div>
            {room.playlistHint && <div style={{ fontSize: 13, color: 'var(--pb-muted-lt)' }}>{room.playlistHint}</div>}
          </div>
        )}
        <div style={{ padding: '12px 14px', borderRadius: 8, background: 'var(--pb-bg)', border: '1px solid var(--pb-panel-edge)', color: 'var(--pb-muted)', fontSize: 13 }}>
          Waiting for players to confirm their picks…
        </div>
        <PickFooter isHost={isHost} unconfirmedCount={unconfirmedCount} />
      </div>
    );
  }

  return (
    <div style={s.wrap}>
      <PickHeader title="🎧 DJ Battle — Artist mode" roomCode={room.code} onLeave={onLeave} onFeedback={onFeedback}>
        <div style={s.sub}>Pick {LIMIT} artists you think the DJ will play.</div>
        <div style={s.predictionNote}>Predictions only — your picks don't control what plays.</div>
      </PickHeader>

      {/* Playlist info */}
      {(room.playlistName || room.playlistHint) && (
        <div style={{ padding: '12px 14px', borderRadius: 8, background: 'rgba(var(--pb-aqua-rgb),0.08)', border: '1px solid rgba(var(--pb-aqua-rgb),0.3)', marginBottom: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: purple, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>The playlist</div>
          {room.playlistName && <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--pb-cream)', marginBottom: room.playlistHint ? 4 : 0 }}>{room.playlistName}</div>}
          {room.playlistHint && <div style={{ fontSize: 13, color: 'var(--pb-muted-lt)' }}>{room.playlistHint}</div>}
        </div>
      )}

      <ProgressDots count={picks.length} limit={LIMIT} color={purple} />
      <SelectedChips picks={picks} onRemove={(item) => toggle(item)} accentColor={purple} limit={LIMIT} />

      <SearchPicker
        roomCode={room.code}
        musicSource={room.musicSource}
        pool={pool}
        selected={picks}
        onToggle={toggle}
        limit={LIMIT}
        accentColor={purple}
        accentBg={purpleBg}
      />

      <PickFooter isHost={isHost} unconfirmedCount={unconfirmedCount}>
        <button style={s.btn(picks.length === LIMIT, purple)} onClick={confirm} disabled={picks.length < LIMIT}>
          {picks.length === LIMIT ? 'Lock in picks' : `Pick ${LIMIT - picks.length} more artist${LIMIT - picks.length !== 1 ? 's' : ''}`}
        </button>
      </PickFooter>
    </div>
  );
}
