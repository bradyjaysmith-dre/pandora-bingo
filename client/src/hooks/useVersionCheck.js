// Notices when the server is running a newer build than this page.
//
// Phones often resume the app from the background without reloading, so after
// a deploy they keep running old code (the 2026-12-26 "no search on phones"
// report). The server reports its build id on every socket connection
// ('server:version') and in /api/config; we also re-check when the app comes
// back to the foreground.
//
// On the home screen or in the lobby we reload straight away (the saved
// session rejoins the room). Anywhere else, reloading could interrupt a game
// (e.g. the host's mic), so we return stale = true and the app shows a
// "New version" banner instead. A reload already attempted for a build is
// never repeated automatically, so a stubborn cache can't cause a loop.
import { useEffect, useRef, useState } from 'react';
import socket from '../socket.js';

/* global __BUILD_ID__ */
const MY_BUILD = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev';
const TRIED_KEY = 'pandora_reloaded_for_build';

// Reload at most once per server build: a reload that didn't help (stale
// cache) must not turn into a reload loop.
function reloadOnceFor(build) {
  let tried = null;
  try { tried = sessionStorage.getItem(TRIED_KEY); } catch {}
  if (tried === build) return false;
  try { sessionStorage.setItem(TRIED_KEY, build); } catch {}
  window.location.reload();
  return true;
}

export default function useVersionCheck(screen) {
  const [stale, setStale] = useState(null); // the newer server build, or null
  const screenRef = useRef(screen);
  screenRef.current = screen;

  useEffect(() => {
    if (MY_BUILD === 'dev') return undefined;

    const handle = (build) => {
      if (!build || build === MY_BUILD) return;
      const safe = screenRef.current === 'home' || screenRef.current === 'lobby';
      if (safe && reloadOnceFor(build)) return;
      setStale(build);
    };

    const onVersion = ({ build } = {}) => handle(build);
    const check = () => {
      fetch('/api/config', { cache: 'no-store' })
        .then(r => r.json())
        .then(cfg => handle(cfg && cfg.build))
        .catch(() => {});
    };
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };

    socket.on('server:version', onVersion);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      socket.off('server:version', onVersion);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // A stale banner shown mid-game turns into an automatic reload once the
  // player is back on a safe screen.
  useEffect(() => {
    if (stale && (screen === 'home' || screen === 'lobby')) reloadOnceFor(stale);
  }, [stale, screen]);

  return !!stale;
}
