# Plume

A clean, minimal AI assistant interface — Opera Mini edition styling: flat zinc
surfaces, hairline borders and a solid Opera-red accent.

**Live:** https://plume-xi-sable.vercel.app/
**Android APK:** https://github.com/bc250406056mma-cell/Plume/releases/download/android-latest/Plume.apk

## Stack

- **Web**: Vite + React 18 + TypeScript, zero UI frameworks — hand-rolled design system in `src/index.css`
- **API**: `/api/*` handlers in `server/handlers.ts`, served by the Vite dev middleware locally and by Vercel functions (`api/*.ts`) in production — keys stay server-side
- **Android**: Capacitor shell (`android/`) loads the live site; `.github/workflows/android.yml` builds the signed APK on every push
- **Fonts**: DM Sans for all text, bundled locally in `src/assets/fonts/` (no external CDN) — the refreshed skin in `src/refresh.css` loads after `src/index.css`

## Develop

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build → dist/
npm run typecheck
```

## Design tokens

Opera Mini edition: white canvas `#ffffff`, text `#18181b`, accent Opera red
`#cc0f16` (hover `#b20b12`), hairline borders `#e4e4e7`; dark theme `#0f1013`
with chrome `#141519` and accent tint `#ff7b7b`. Full token set lives in
`src/index.css` and the refreshed palette in `src/refresh.css` under `:root`
and `[data-theme="dark"]`.

## Features (design shell)

- Sidebar: New chat, Search (⌘K), Projects, Changes, Recents, account
- Home: greeting, quick-start chips, composer
- Chat: mock conversation with typing indicator and tool-status pill
- Light / dark theme toggle, persisted
- Responsive (820px / 560px breakpoints)
