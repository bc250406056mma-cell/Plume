import { createContext, useContext, useState, useEffect, ReactNode } from 'react'

export type KnownSkin = 'default' | 'glassify' | 'solid' | 'aurora' | 'sunset' | 'midnight' | 'mono'
export type ThemeSkin = KnownSkin | 'custom'
export type ThemeMode = 'light' | 'dark' | 'system'

export type KnownTheme =
  | 'system'
  | 'dark'
  | 'light'
  | 'glassify-light'
  | 'glassify-dark'
  | 'glassify-system'
  | 'solid-light'
  | 'solid-dark'
  | 'solid-system'
  | 'aurora-light'
  | 'aurora-dark'
  | 'aurora-system'
  | 'sunset-light'
  | 'sunset-dark'
  | 'sunset-system'
  | 'midnight-light'
  | 'midnight-dark'
  | 'midnight-system'
  | 'mono-light'
  | 'mono-dark'
  | 'mono-system'

/** Built-in themes plus user-created ones (`custom-<id>-<mode>`). */
export type Theme = KnownTheme | `custom-${string}`

const THEMES: KnownTheme[] = [
  'system',
  'dark',
  'light',
  'glassify-light',
  'glassify-dark',
  'glassify-system',
  'solid-light',
  'solid-dark',
  'solid-system',
  'aurora-light',
  'aurora-dark',
  'aurora-system',
  'sunset-light',
  'sunset-dark',
  'sunset-system',
  'midnight-light',
  'midnight-dark',
  'midnight-system',
  'mono-light',
  'mono-dark',
  'mono-system',
]

export const SKIN_NAMES: Record<Exclude<ThemeSkin, 'custom'>, string> = {
  default: 'Agent UI',
  glassify: 'GlassiFy',
  solid: 'Solid Glass',
  aurora: 'Aurora',
  sunset: 'Sunset',
  midnight: 'Midnight',
  mono: 'Mono',
}

export const THEME_LABELS: Record<KnownTheme, string> = {
  system: 'Agent UI · Follow system',
  dark: 'Agent UI · Dark',
  light: 'Agent UI · Light',
  'glassify-light': 'GlassiFy · Light',
  'glassify-dark': 'GlassiFy · Dark',
  'glassify-system': 'GlassiFy · Follow system',
  'solid-light': 'Solid Glass · Light',
  'solid-dark': 'Solid Glass · Dark',
  'solid-system': 'Solid Glass · Follow system',
  'aurora-light': 'Aurora · Light',
  'aurora-dark': 'Aurora · Dark',
  'aurora-system': 'Aurora · Follow system',
  'sunset-light': 'Sunset · Light',
  'sunset-dark': 'Sunset · Dark',
  'sunset-system': 'Sunset · Follow system',
  'midnight-light': 'Midnight · Light',
  'midnight-dark': 'Midnight · Dark',
  'midnight-system': 'Midnight · Follow system',
  'mono-light': 'Mono · Light',
  'mono-dark': 'Mono · Dark',
  'mono-system': 'Mono · Follow system',
}

export const isGlassTheme = (t: Theme | string) => t.startsWith('glassify') || t.startsWith('solid')

/** Every built-in theme value — handy for `/theme` help text. */
export const THEME_VALUES: string[] = THEMES

/** A stored/typed value is usable as a theme (built-in or a saved custom one). */
export const isThemeValue = (v: string): v is Theme =>
  (THEMES as string[]).includes(v) || /^custom-[a-z0-9]+-(light|dark|system)$/.test(v)

export const isCustomTheme = (t: Theme | string): t is `custom-${string}` => t.startsWith('custom-')

/** Which skin a theme value belongs to. */
export const themeSkin = (t: Theme | string): ThemeSkin => {
  if (t.startsWith('custom-')) return 'custom'
  if (t.startsWith('solid')) return 'solid'
  if (t.startsWith('glassify')) return 'glassify'
  if (t.startsWith('aurora')) return 'aurora'
  if (t.startsWith('sunset')) return 'sunset'
  if (t.startsWith('midnight')) return 'midnight'
  if (t.startsWith('mono')) return 'mono'
  return 'default'
}

/** Light / dark / follow-system half of a theme value. */
export const themeMode = (t: Theme | string): ThemeMode =>
  t === 'light' || t.endsWith('-light') ? 'light'
    : t === 'dark' || t.endsWith('-dark') ? 'dark'
      : 'system'

/** Build a theme value from a skin + mode pair (pass an id for custom skins). */
export const makeTheme = (skin: ThemeSkin, mode: ThemeMode, customId?: string): Theme =>
  (skin === 'default' ? mode
    : skin === 'custom' ? `custom-${customId || 'x'}-${mode}`
      : `${skin}-${mode}`) as Theme

/** Id of the custom theme a value points at, or null. */
export const customThemeId = (t: Theme | string): string | null => {
  if (!t.startsWith('custom-')) return null
  const cut = t.lastIndexOf('-')
  return cut > 7 ? t.slice(7, cut) : null
}

// ─── Custom themes ────────────────────────────────────────────
export interface ThemePalette {
  bg: string
  surface: string
  text: string
  accent: string
}

export interface CustomTheme {
  id: string
  name: string
  light: ThemePalette
  dark: ThemePalette
}

export const CUSTOM_THEMES_KEY = 'plume-custom-themes'

const clamp255 = (n: number) => Math.max(0, Math.min(255, Math.round(n)))

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '').trim()
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h
  const n = parseInt(full.slice(0, 6) || '000000', 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const rgbToHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map(v => clamp255(v).toString(16).padStart(2, '0')).join('')}`

/** Mix two hex colors; t=0 → a, t=1 → b. */
export function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a)
  const [r2, g2, b2] = hexToRgb(b)
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t)
}

export function hexLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * The user paints one palette; derive the other mode from it so both
 * Light and Dark work for a custom theme.
 */
export function derivePalettes(p: ThemePalette): { light: ThemePalette; dark: ThemePalette } {
  const darkSide: ThemePalette = {
    bg: hexLuminance(p.bg) > 0.5 ? mixHex(p.bg, '#05060a', 0.86) : p.bg,
    surface: hexLuminance(p.surface) > 0.5 ? mixHex(p.surface, '#05060a', 0.8) : p.surface,
    text: hexLuminance(p.text) > 0.5 ? p.text : mixHex(p.text, '#ffffff', 0.86),
    accent: hexLuminance(p.accent) > 0.45 ? mixHex(p.accent, '#ffffff', 0.28) : p.accent,
  }
  const lightSide: ThemePalette = {
    bg: hexLuminance(p.bg) > 0.5 ? p.bg : mixHex(p.bg, '#ffffff', 0.88),
    surface: hexLuminance(p.surface) > 0.5 ? p.surface : mixHex(p.surface, '#ffffff', 0.84),
    text: hexLuminance(p.text) > 0.5 ? mixHex(p.text, '#000000', 0.86) : p.text,
    accent: hexLuminance(p.accent) > 0.5 ? mixHex(p.accent, '#000000', 0.22) : p.accent,
  }
  // The darker of the two backgrounds decides which side the user painted.
  if (hexLuminance(p.bg) > 0.5) return { light: p, dark: darkSide }
  return { light: lightSide, dark: p }
}

/** Turn a palette into the CSS custom properties the app reads. */
export function paletteVars(p: ThemePalette): Record<string, string> {
  const { bg, surface, text, accent } = p
  const border = mixHex(bg, text, 0.14)
  return {
    '--bg-primary': bg,
    '--bg-secondary': surface,
    '--bg-tertiary': mixHex(surface, text, 0.07),
    '--bg-card-hover': mixHex(surface, text, 0.13),
    '--bg-mica': surface,
    '--bg-solid': surface,
    '--bg-input': mixHex(surface, text, 0.05),
    '--bg-canvas': bg,
    '--text': text,
    '--text-secondary': mixHex(text, bg, 0.34),
    '--text-tertiary': mixHex(text, bg, 0.55),
    '--border': border,
    '--border-strong': mixHex(bg, text, 0.24),
    '--border-hover': mixHex(bg, text, 0.46),
    '--accent': accent,
    '--accent-foreground': hexLuminance(accent) > 0.179 ? '#111113' : '#ffffff',
    '--accent-hover': mixHex(accent, hexLuminance(accent) > 0.5 ? '#000000' : '#ffffff', 0.18),
    '--accent-hover-foreground': hexLuminance(accent) > 0.179 ? '#111113' : '#ffffff',
    '--accent-bg': `${accent}1f`,
    '--accent-shadow': `${accent}59`,
    '--accent-shadow-strong': `${accent}73`,
  }
}

export function loadCustomThemes(): CustomTheme[] {
  try {
    const raw = localStorage.getItem(CUSTOM_THEMES_KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? (list as CustomTheme[]) : []
  } catch {
    return []
  }
}

function persistCustomThemes(list: CustomTheme[]) {
  try {
    localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(list))
  } catch { /* storage full / private mode — ignore */ }
}

/** Palette vars cleared/re-applied on <html> when a custom theme is active. */
const CUSTOM_PALETTE_VARS = [
  '--bg-primary', '--bg-secondary', '--bg-tertiary', '--bg-card-hover',
  '--bg-mica', '--bg-solid', '--bg-input', '--bg-canvas',
  '--text', '--text-secondary', '--text-tertiary',
  '--border', '--border-strong', '--border-hover',
]

const ACCENT_VARS = [
  '--accent', '--accent-foreground', '--accent-hover', '--accent-hover-foreground',
  '--accent-bg', '--accent-shadow', '--accent-shadow-strong',
]

interface ThemeContextType {
  theme: 'dark' | 'light'
  rawTheme: Theme
  toggle: () => void
  setThemeMode: (t: Theme) => void
  accent: string
  setAccent: (color: string) => void
  customThemes: CustomTheme[]
  saveCustomTheme: (t: CustomTheme) => void
  removeCustomTheme: (id: string) => void
  /** Human-readable label for any theme value (custom themes included). */
  labelFor: (t: Theme | string) => string
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'dark',
  rawTheme: 'dark',
  toggle: () => {},
  setThemeMode: () => {},
  accent: '',
  setAccent: () => {},
  customThemes: [],
  saveCustomTheme: () => {},
  removeCustomTheme: () => {},
  labelFor: t => THEME_LABELS[t as KnownTheme] || String(t),
})

function hexToHsl(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  let h = 0, s = 0, l = (max + min) / 2
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6
    else if (max === g) h = ((b - r) / d + 2) / 6
    else h = ((r - g) / d + 4) / 6
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)]
}

function hslToHex(h: number, s: number, l: number): string {
  s /= 100; l /= 100
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
    return Math.round(255 * color).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

function accentForeground(hex: string): string {
  const channels = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255)
  const linear = channels.map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2)
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
  return luminance > 0.179 ? '#111113' : '#ffffff'
}

function generateAccentVars(hex: string) {
  const [h, s, l] = hexToHsl(hex)
  const hover = hslToHex(h, Math.min(100, s + 10), Math.max(0, l - 10))
  return {
    '--accent': hex,
    '--accent-foreground': accentForeground(hex),
    '--accent-hover': hover,
    '--accent-hover-foreground': accentForeground(hover),
    '--accent-bg': `hsla(${h}, ${s}%, ${l}%, 0.12)`,
    '--accent-shadow': `hsla(${h}, ${s}%, ${l}%, 0.3)`,
    '--accent-shadow-strong': `hsla(${h}, ${s}%, ${l}%, 0.4)`,
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [rawTheme, setRawTheme] = useState<Theme>(() => {
    const stored = localStorage.getItem('plume-theme')
    // One-time migration to the redesigned default look (Figma "Plume Agent
    // Interface", default skin). Built-in skins are reset to it; user-created
    // custom themes are left untouched and can still be picked in Settings.
    if (localStorage.getItem('plume-theme-v2') !== '1') {
      localStorage.setItem('plume-theme-v2', '1')
      if (!stored || !stored.startsWith('custom-')) {
        localStorage.setItem('plume-theme', 'light')
        return 'light'
      }
      return isThemeValue(stored) ? stored : 'light'
    }
    if (!stored) return 'light'
    if (stored === 'glass') return 'glassify-dark'
    if (isThemeValue(stored)) return stored
    return 'light'
  })

  const [customThemes, setCustomThemes] = useState<CustomTheme[]>(loadCustomThemes)

  const [accent, setAccentState] = useState(() => {
    return localStorage.getItem('plume-accent') || ''
  })

  const [systemTheme, setSystemTheme] = useState<'dark' | 'light'>(() => {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })

  const currentMode: ThemeMode = themeMode(rawTheme)
  const resolvedTheme: 'dark' | 'light' =
    currentMode === 'system' ? systemTheme : currentMode === 'light' ? 'light' : 'dark'

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light')
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    const skin = themeSkin(rawTheme)
    root.setAttribute('data-theme', resolvedTheme)
    root.setAttribute('data-skin', skin)
    root.setAttribute('data-glass', skin === 'solid' ? 'on' : 'off')
    root.setAttribute('data-glassify', skin === 'glassify' ? 'on' : 'off')
    localStorage.setItem('plume-theme', rawTheme)
  }, [resolvedTheme, rawTheme])

  useEffect(() => {
    const applyReduceTransparency = () => {
      document.documentElement.setAttribute(
        'data-reduce-transparency',
        localStorage.getItem('plume-reduce-transparency') === '1' ? 'on' : 'off'
      )
    }
    applyReduceTransparency()
    window.addEventListener('storage', applyReduceTransparency)
    return () => window.removeEventListener('storage', applyReduceTransparency)
  }, [])

  // Custom theme palette + user accent → inline CSS vars on <html>
  const activeCustomId = customThemeId(rawTheme)
  const activeCustom = activeCustomId
    ? customThemes.find(c => c.id === activeCustomId) || null
    : null

  useEffect(() => {
    const root = document.documentElement
    CUSTOM_PALETTE_VARS.forEach(key => root.style.removeProperty(key))
    ACCENT_VARS.forEach(key => root.style.removeProperty(key))

    if (accent) localStorage.setItem('plume-accent', accent)
    else localStorage.removeItem('plume-accent')

    let accentHex = accent
    if (activeCustom) {
      const pal = (currentMode === 'system' ? resolvedTheme : currentMode) === 'dark'
        ? activeCustom.dark
        : activeCustom.light
      Object.entries(paletteVars(pal)).forEach(([key, val]) => {
        root.style.setProperty(key, val)
      })
      accentHex = pal.accent
    }
    if (!accentHex) return
    Object.entries(generateAccentVars(accentHex)).forEach(([key, val]) => {
      root.style.setProperty(key, val)
    })
  }, [accent, activeCustom, currentMode, resolvedTheme])

  // Cycle the mode inside the current skin: dark → light → system → dark
  const toggle = () =>
    setRawTheme(t => {
      const m = themeMode(t)
      const next = m === 'dark' ? 'light' : m === 'light' ? 'system' : 'dark'
      return makeTheme(themeSkin(t), next, customThemeId(t) || undefined)
    })
  const setThemeMode = (t: Theme) => setRawTheme(t)
  const setAccent = (color: string) => setAccentState(color)

  const saveCustomTheme = (t: CustomTheme) =>
    setCustomThemes(list => {
      const next = list.some(x => x.id === t.id)
        ? list.map(x => (x.id === t.id ? t : x))
        : [...list, t]
      persistCustomThemes(next)
      return next
    })

  const removeCustomTheme = (id: string) => {
    setCustomThemes(list => {
      const next = list.filter(x => x.id !== id)
      persistCustomThemes(next)
      return next
    })
    if (customThemeId(rawTheme) === id) setRawTheme('dark')
  }

  const labelFor = (t: Theme | string) => {
    const id = customThemeId(t)
    if (id) {
      const found = customThemes.find(c => c.id === id)
      if (found) {
        const m = themeMode(t)
        return `${found.name}${m === 'system' ? ' · Follow system' : m === 'light' ? ' · Light' : ' · Dark'}`
      }
    }
    return THEME_LABELS[t as KnownTheme] || String(t)
  }

  return (
    <ThemeContext.Provider value={{
      theme: resolvedTheme,
      rawTheme,
      toggle,
      setThemeMode,
      accent,
      setAccent,
      customThemes,
      saveCustomTheme,
      removeCustomTheme,
      labelFor,
    }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
