import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import './theme.css';

// Apply the saved skin (default Prime Time '74) before first paint, and expose
// a tiny switcher for dev/host use: setPbTheme('neon') | setPbTheme('prime74').
const THEME_KEY = 'pandora_theme';
const applyTheme = (name) => {
  document.documentElement.dataset.theme = name;
  try { localStorage.setItem(THEME_KEY, name); } catch {}
};
applyTheme((() => { try { return localStorage.getItem(THEME_KEY) || 'prime74'; } catch { return 'prime74'; } })());
window.setPbTheme = applyTheme;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-fatal — app works fine without it, just won't be installable.
    });
  });
}
