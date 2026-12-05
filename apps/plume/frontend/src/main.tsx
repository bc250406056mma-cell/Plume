import React from 'react'
import ReactDOM from 'react-dom/client'
import { ThemeProvider } from './ThemeContext'
import ErrorBoundary from './ErrorBoundary'
import App from './App.tsx'
import './index.css'

const bootAt = performance.now()

function hideSplash() {
  const splash = document.getElementById('splash')
  if (!splash) return
  const minShow = 700
  const elapsed = performance.now() - bootAt
  const delay = Math.max(0, minShow - elapsed)
  window.setTimeout(() => {
    splash.classList.add('splash-hide')
    window.setTimeout(() => splash.remove(), 500)
  }, delay)
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)

hideSplash()
