import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './refresh.css';
import './tangent.css';
import './minimal.css';

// The Android shell draws under the system bars, and its WebView reports no
// safe-area insets. Mark the page so the CSS can reserve the bars itself.
const cap = (
  window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }
).Capacitor;
if (cap?.isNativePlatform?.()) {
  document.documentElement.classList.add('is-native');
}

// Keep the composer above the on-screen keyboard. The phone shell can pan
// instead of resizing, so the visible height comes from the visual viewport
// and the app box follows it. Without a keyboard this equals the window.
const vv = window.visualViewport;
const syncVisibleHeight = () => {
  if (!vv) return;
  const h = Math.round(vv.height);
  const root = document.documentElement;
  root.style.setProperty('--vvh', `${h}px`);
  root.classList.toggle(
    'kb-open',
    h < window.innerHeight - 80 || vv.offsetTop > 8,
  );
};
if (vv) {
  syncVisibleHeight();
  vv.addEventListener('resize', syncVisibleHeight);
  vv.addEventListener('scroll', syncVisibleHeight);
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
