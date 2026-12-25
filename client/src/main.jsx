import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import XmasEvent from './xmas/XmasEvent.jsx';
import './index.css';
import './theme.css';
import { getTheme, setTheme } from './theme.js';

// Apply the saved skin (default Prime Time '74) before first paint, and expose
// a dev/console switcher: setPbTheme('neon') | setPbTheme('prime74').
setTheme(getTheme());
window.setPbTheme = setTheme;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* One-off Christmas event lives at /xmas (players) and /xmas/host. */}
    {window.location.pathname.startsWith('/xmas') ? <XmasEvent /> : <App />}
  </React.StrictMode>
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-fatal — app works fine without it, just won't be installable.
    });
  });
}
