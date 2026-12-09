import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './refresh.css';

// The Android shell draws under the system bars, and its WebView reports no
// safe-area insets. Mark the page so the CSS can reserve the bars itself.
const cap = (
  window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }
).Capacitor;
if (cap?.isNativePlatform?.()) {
  document.documentElement.classList.add('is-native');
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
