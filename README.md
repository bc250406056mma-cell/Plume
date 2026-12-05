# Plume

A clean, minimal AI assistant interface — Claude-style design, built from the
Figma "Plume Agent Interface" spec.

## Stack

- **Web**: Vite + React 18 + TypeScript, zero UI frameworks — hand-rolled design system in `src/index.css`
- **Fonts**: DM Sans + Newsreader, bundled locally in `src/assets/fonts/` (no external CDN)

## Develop

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build → dist/
npm run typecheck
```

## Design tokens

Light canvas `#faf9f6`, sidebar `#f0eee7`, text `#292823`, accent terracotta
`#c46645`, dark theme `#232220` / accent `#d4795a`. Full token set lives in
`src/index.css` under `:root` and `[data-theme="dark"]`.

## Features (design shell)

- Sidebar: New chat, Search (⌘K), Projects, Changes, Recents, account
- Home: greeting, quick-start chips, composer
- Chat: mock conversation with typing indicator and tool-status pill
- Light / dark theme toggle, persisted
- Responsive (820px / 560px breakpoints)
