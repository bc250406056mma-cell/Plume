// Single source of truth for the backend origin. Override with VITE_API_BASE
// (e.g. VITE_API_BASE=http://192.168.1.5:3001 npm run dev:lan) instead of
// hunting down hardcoded localhost copies across the app.
export const API_BASE: string =
  (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:3001'
