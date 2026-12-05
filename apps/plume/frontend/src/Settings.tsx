import { useState, useEffect, useRef, type ComponentType, type ReactNode, type CSSProperties } from 'react'
import {
  Monitor, Sun, Moon, Palette, Info, Keyboard, Zap, Brain, Plus, Trash2, Save, Search,
  User, CreditCard, Bot, Cloud, Cpu, GitBranch, FolderGit2, Globe,
  Sparkles, BookOpen, MemoryStick, RotateCw, ChevronRight, HelpCircle,
  Volume2, Play, ChevronLeft, Square, Check, X,
} from 'lucide-react'
import {
  useTheme, type ThemeSkin, type ThemeMode, type CustomTheme,
  themeSkin, themeMode, makeTheme, customThemeId, derivePalettes,
} from './ThemeContext'
import { VOICE_MODELS, type VoicePreset } from './voicePresets'
import {
  ttsEngine, setTtsEngine, elevenTts, listElevenVoices, elevenStatus,
  elevenVoiceId, setElevenVoiceId, isPermissionError, elevenPermissionHint,
  BUILTIN_ELEVEN_VOICES, type TtsEngine, type ElevenVoice,
} from './elevenLabsTts'
import {
  edgeTts, listEdgeVoices, edgeVoiceId, setEdgeVoiceId, type EdgeVoice,
} from './edgeTts'
import './Settings.css'

import { API_BASE } from './api'

const ACCENT_PRESETS = [
  '#d97757', '#c56345', '#7c8cff', '#0078d4',
  '#0ea5e9', '#10b981', '#22c55e', '#eab308',
  '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6',
]

// Appearance picker — Opera Mini style: theme cards × mode, plus custom themes
const THEME_SKINS: { id: Exclude<ThemeSkin, 'custom'>; name: string; hint: string }[] = [
  { id: 'default', name: 'Agent UI', hint: 'Clean, flat interface' },
  { id: 'glassify', name: 'GlassiFy', hint: 'Soft liquid-glass panels' },
  { id: 'solid', name: 'Solid Glass', hint: 'Colorful frosted canvas' },
  { id: 'aurora', name: 'Aurora', hint: 'Emerald & teal glows' },
  { id: 'sunset', name: 'Sunset', hint: 'Amber & rose warmth' },
  { id: 'midnight', name: 'Midnight', hint: 'Indigo & blue night' },
  { id: 'mono', name: 'Mono', hint: 'Pure grayscale' },
]

const THEME_MODES: { id: ThemeMode; label: string; hint: string }[] = [
  { id: 'light', label: 'Light', hint: 'Light appearance' },
  { id: 'dark', label: 'Dark', hint: 'Dark appearance' },
  { id: 'system', label: 'System', hint: 'Follow your system setting' },
]

type ThemeDraft = { name: string; bg: string; surface: string; text: string; accent: string }

const NEW_THEME_DRAFT: ThemeDraft = {
  name: '',
  bg: '#101826',
  surface: '#18243a',
  text: '#e8eefc',
  accent: '#6ea8ff',
}

const THEME_COLOR_FIELDS: { key: Exclude<keyof ThemeDraft, 'name'>; label: string }[] = [
  { key: 'bg', label: 'Background' },
  { key: 'surface', label: 'Surface' },
  { key: 'text', label: 'Text' },
  { key: 'accent', label: 'Accent' },
]

type VoiceModelPreset = VoicePreset

function VoiceWaveCanvas({ seed = 0, playing = false }: { seed?: number; playing?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const playingRef = useRef(playing)
  playingRef.current = playing

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const size = 144
    canvas.width = size * dpr
    canvas.height = size * dpr
    canvas.style.width = `${size}px`
    canvas.style.height = `${size}px`
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.scale(dpr, dpr)

    let raf = 0
    let t = seed * 1.4
    const cx = size / 2
    const cy = size / 2
    const R = 70

    const draw = () => {
      const playing = playingRef.current
      t += playing ? 0.022 : 0.014
      ctx.clearRect(0, 0, size, size)

      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.clip()

      const base = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R)
      base.addColorStop(0, '#7b8ef5')
      base.addColorStop(0.5, '#8e9ef8')
      base.addColorStop(1, '#a5b4fc')
      ctx.fillStyle = base
      ctx.fillRect(0, 0, size, size)

      for (let i = 0; i < 3; i++) {
        const phase = t * (0.7 + i * 0.25) + i * 2.2 + seed * 0.8
        const y0 = cy - 8 + i * 16 + Math.sin(phase * 0.6) * 5
        const amp = 12 + i * 5
        ctx.beginPath()
        ctx.moveTo(-10, y0)
        for (let x = -10; x <= size + 10; x += 4) {
          const n = (x - cx) / 44
          const y =
            y0 +
            Math.sin(phase + n * 1.6) * amp * 0.55 +
            Math.sin(phase * 1.25 + n * 2.2 + i) * amp * 0.35
          ctx.lineTo(x, y)
        }
        ctx.lineTo(size + 10, size + 10)
        ctx.lineTo(-10, size + 10)
        ctx.closePath()
        ctx.fillStyle = `rgba(235, 242, 255, ${0.45 + i * 0.14})`
        ctx.fill()
      }

      const mistPhase = t * 0.85
      for (let i = 0; i < 2; i++) {
        const y0 = cy + 12 + i * 20 + Math.sin(mistPhase + i * 2) * 4
        ctx.beginPath()
        ctx.moveTo(-10, y0)
        for (let x = -10; x <= size + 10; x += 4) {
          const n = (x - cx) / 50
          const y = y0 + Math.sin(mistPhase * 1.15 + n * 1.3 + i * 1.7) * 8
          ctx.lineTo(x, y)
        }
        ctx.lineTo(size + 10, size + 10)
        ctx.lineTo(-10, size + 10)
        ctx.closePath()
        ctx.fillStyle = 'rgba(255, 255, 255, 0.32)'
        ctx.fill()
      }

      const topGlow = ctx.createRadialGradient(cx, cy - 40, 6, cx, cy - 16, 72)
      topGlow.addColorStop(0, 'rgba(113, 128, 250, 0.5)')
      topGlow.addColorStop(1, 'rgba(113, 128, 250, 0)')
      ctx.fillStyle = topGlow
      ctx.fillRect(0, 0, size, size)

      ctx.restore()
      raf = requestAnimationFrame(draw)
    }

    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [seed])

  return <canvas ref={canvasRef} width={144} height={144} style={{ width: 144, height: 144 }} aria-hidden="true" />
}

interface FetchedModel {
  id: string
  name: string
  provider: string
  context_length?: number
  dailyLimit?: number
}

interface EngineInfo {
  id: string
  name: string
  icon: string
  color: string
  models: number
  available: boolean
  description: string
}

const AI_ENGINES: EngineInfo[] = [
  { id: 'ollama-cloud', name: 'Ollama Cloud', icon: 'ollama-cloud', color: '#ffffff', models: 20, available: true, description: 'Free cloud models - DeepSeek V4, GLM 5.x, Kimi K3, Qwen3.5' },
  { id: 'groq', name: 'Groq', icon: 'groq', color: '#f55036', models: 5, available: true, description: 'Ultra-fast inference - GPT-OSS, Qwen3.8' },
  { id: 'gemini', name: 'Google Gemini', icon: 'gemini', color: '#4285f4', models: 5, available: true, description: 'Vision capable - Gemini 2.0/2.5 Flash, image analysis' },
  { id: 'openrouter', name: 'OpenRouter', icon: 'openrouter', color: '#6366f1', models: 13, available: true, description: 'Multi-provider gateway - Nemotron, Gemma, etc.' },
  { id: 'opencode', name: 'OpenCode Zen', icon: 'opencode', color: '#f59e0b', models: 5, available: true, description: 'Curated free models - Big Pickle, Nemotron 3 Free, Ling, MiMo' },
  { id: 'ollama', name: 'Ollama Local', icon: 'ollama', color: '#ffffff', models: 0, available: false, description: 'Local models - requires Ollama installed' },
]

const PROVIDER_COLORS: Record<string, string> = {
  ollama: '#ffffff',
  'ollama-cloud': '#ffffff',
  groq: '#f55036',
  gemini: '#4285f4',
  openai: '#10a37f',
  openrouter: '#6366f1',
  opencode: '#f59e0b',
  anthropic: '#d4a574',
  google: '#4285f4',
  meta: '#0668E1',
  deepseek: '#4d6bfe',
  mistralai: '#f76e11',
  nvidia: '#76b900',
  qwen: '#615EFC',
  xai: '#1DA1F2',
  cohere: '#39594D',
  microsoft: '#00a4ef',
  bytedance: '#fe2c55',
  alibaba: '#ff6a00',
  baidu: '#2932e1',
  tencent: '#07c160',
  moonshotai: '#1a1a2e',
  fireworks: '#ff4d00',
  together: '#6366f1',
  poolside: '#0ea5e9',
  dots: '#f43f5e',
  dots_studio: '#f43f5e',
  inclusionai: '#8b5cf6',
  'nex-agi': '#00d4aa',
  liquid: '#7c3aed',
  'z-ai': '#e11d48',
  nova: '#ff6b35',
  nan: '#6366f1',
  aihubmix: '#10b981',
  agnes: '#8b5cf6',
}

function EngineIcon({ engine, size = 24 }: { engine: string; size?: number }) {
  const s = size
  switch (engine) {
    case 'ollama-cloud':
    case 'ollama':
      return (
        <img src="/ollama.png" alt="Ollama" className="engine-icon-img" style={{ width: s, height: s }} />
      )
    case 'groq':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M4.072 17.128c.104.032.208.048.312.048.28 0 .528-.08.744-.24.216-.16.376-.368.48-.624l.24-.6h3.84c.176 0 .312-.048.408-.144a.477.477 0 0 0 .144-.384V9.208c0-.144-.048-.264-.144-.36a.493.493 0 0 0-.376-.144H6.6l.36-.888c.104-.28.048-.528-.168-.744a.987.987 0 0 0-.744-.312.877.877 0 0 0-.744.36L1.944 11.08c-.104.28-.16.528-.16.744v5.16c0 .176.048.312.144.408.096.096.232.144.408.144h1.08v-.408zm5.28-5.832h3.36v-.84H9.352v.84zm0 2.76h3.36v-.84H9.352v.84z" fill="currentColor"/>
          <path d="M12 1.92C6.432 1.92 1.92 6.432 1.92 12S6.432 22.08 12 22.08 22.08 17.568 22.08 12 17.568 1.92 12 1.92zm0 18.24c-4.56 0-8.16-3.6-8.16-8.16S7.44 3.84 12 3.84s8.16 3.6 8.16 8.16-3.6 8.16-8.16 8.16z" fill="currentColor"/>
        </svg>
      )
    case 'gemini':
      return (
        <svg width={s} height={s} viewBox="0 0 192 192" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="gGrad" x1="8" y1="8" x2="184" y2="184" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#1a73e8"/>
              <stop offset="0.25" stopColor="#4285f4"/>
              <stop offset="0.5" stopColor="#ea4335"/>
              <stop offset="0.75" stopColor="#fbbc04"/>
              <stop offset="1" stopColor="#34a853"/>
            </linearGradient>
          </defs>
          <path d="M164.93 86.68c-13.56-5.84-25.42-13.84-35.6-24.01-10.17-10.17-18.18-22.04-24.01-35.6-2.23-5.19-4.04-10.54-5.42-16.02C99.45 9.26 97.85 8 96 8s-3.45 1.26-3.9 3.05c-1.38 5.48-3.18 10.81-5.42 16.02-5.84 13.56-13.84 25.43-24.01 35.6-10.17 10.16-22.04 18.17-35.6 24.01-5.19 2.23-10.54 4.04-16.02 5.42C9.26 92.55 8 94.15 8 96s1.26 3.45 3.05 3.9c5.48 1.38 10.81 3.18 16.02 5.42 13.56 5.84 25.42 13.84 35.6 24.01 10.17 10.17 18.18 22.04 24.01 35.6 2.24 5.2 4.04 10.54 5.42 16.02A4.03 4.03 0 0 0 96 184c1.85 0 3.45-1.26 3.9-3.05 1.38-5.48 3.18-10.81 5.42-16.02 5.84-13.56 13.84-25.42 24.01-35.6 10.17-10.17 22.04-18.18 35.6-24.01 5.2-2.24 10.54-4.04 16.02-5.42A4.03 4.03 0 0 0 184 96c0-1.85-1.26-3.45-3.05-3.9-5.48-1.38-10.81-3.18-16.02-5.42" fill="url(#gGrad)"/>
        </svg>
      )
    case 'openrouter':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M16.778 1.844v1.919q-.569-.026-1.138-.032-.708-.008-1.415.037c-1.93.126-4.023.728-6.149 2.237-2.911 2.066-2.731 1.95-4.14 2.75-.396.223-1.342.574-2.185.798-.841.225-1.753.333-1.751.333v4.229s.768.108 1.61.333c.842.224 1.789.575 2.185.799 1.41.798 1.228.683 4.14 2.75 2.126 1.509 4.22 2.11 6.148 2.236.88.058 1.716.041 2.555.005v1.918l7.222-4.168-7.222-4.17v2.176c-.86.038-1.611.065-2.278.021-1.364-.09-2.417-.357-3.979-1.465-2.244-1.593-2.866-2.027-3.68-2.508.889-.518 1.449-.906 3.822-2.59 1.56-1.109 2.614-1.377 3.978-1.466.667-.044 1.418-.017 2.278.02v2.176L24 6.014Z" fill="currentColor"/>
        </svg>
      )
    case 'opencode':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M8.40005 17.4H19.2001V21H4.80005V13.8H8.40005V17.4ZM15.6001 10.2V13.8H8.40005V10.2H15.6001ZM19.2001 10.2H15.6001V6.6H4.80005V3H19.2001V10.2Z" fill="currentColor"/>
        </svg>
      )
    default:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
          <rect x="3" y="3" width="18" height="18" rx="4" stroke="currentColor" strokeWidth="1.5"/>
          <circle cx="12" cy="10" r="3" stroke="currentColor" strokeWidth="1.5"/>
          <path d="M8 17c0-2.2 1.8-4 4-4s4 1.8 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      )
  }
}

function getProviderColor(provider: string): string {
  return PROVIDER_COLORS[provider.toLowerCase()] || '#666'
}

function ProviderIcon({ provider, size = 18 }: { provider: string; size?: number }) {
  const p = provider.toLowerCase()
  const s = size
  switch (p) {
    case 'ollama':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.5"/>
          <path d="M8 12a4 4 0 0 1 8 0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          <circle cx="9" cy="10" r="1" fill="currentColor"/>
          <circle cx="15" cy="10" r="1" fill="currentColor"/>
        </svg>
      )
    case 'groq':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      )
    case 'opencode':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M8.40005 17.4H19.2001V21H4.80005V13.8H8.40005V17.4ZM15.6001 10.2V13.8H8.40005V10.2H15.6001ZM19.2001 10.2H15.6001V6.6H4.80005V3H19.2001V10.2Z" fill="currentColor"/>
        </svg>
      )
    case 'openai':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z"/>
        </svg>
      )
    case 'anthropic':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M13.803 5.093c-1.264-2.168-3.378-3.418-5.68-3.418C4.775 1.675 0 6.11 0 11.712c0 1.722.46 3.378 1.3 4.789a8.47 8.47 0 0 1-.82 2.133c-.265.606-.14.955.355.955h5.452c.86 0 1.39-.656 1.667-1.226a6.228 6.228 0 0 1 3.087-3.307 8.463 8.463 0 0 1 1.79-.744c.262-.073.395-.34.263-.59a6.14 6.14 0 0 0-1.304-1.694 6.178 6.178 0 0 0-1.65-1.155 7.93 7.93 0 0 1 1.598-.588c.636-.156 1.008-.785.904-1.428-.053-.326-.23-.62-.489-.82a5.148 5.148 0 0 0-1.706-.892l-.004-.002zM9.842 13.266a3.73 3.73 0 0 1 .752 2.579c0 .587-.12 1.153-.352 1.673a3.34 3.34 0 0 1-.552.954l.257-1.492a4.52 4.52 0 0 0 .125-1.068 4.597 4.597 0 0 0-.23-1.646zM24 12.334c0-4.97-3.39-9.003-7.57-9.003-4.18 0-7.57 4.034-7.57 9.004 0 4.97 3.39 9.003 7.57 9.003 4.18 0 7.57-4.033 7.57-9.003zm-7.57 7.003c-3.067 0-5.55-2.864-5.55-7.003 0-4.14 2.483-7.004 5.55-7.004s5.55 2.864 5.55 7.004c0 4.139-2.483 7.003-5.55 7.003z"/>
        </svg>
      )
    case 'google':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24">
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
        </svg>
      )
    case 'meta':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2.04c-5.5 0-10 4.49-10 10.02 0 5 3.66 9.15 8.44 9.9v-7H7.9v-2.9h2.54V9.85c0-2.52 1.49-3.93 3.78-3.93 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.45 2.9h-2.33v7a10 10 0 0 0 8.44-9.9c0-5.53-4.5-10.02-10-10.02z"/>
        </svg>
      )
    case 'deepseek':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" fill="currentColor" opacity="0.8"/>
        </svg>
      )
    case 'nvidia':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12.38 3H6.37l-.25.44v12.89l.25.44h1.89c.68 0 1.23-.55 1.23-1.23V9.49c0-.68-.55-1.23-1.23-1.23H8.5V6.93h1.81c.68 0 1.23.55 1.23 1.23v5.05c0 .68-.55 1.23-1.23 1.23H8.51v1.32h2.12c.68 0 1.23-.55 1.23-1.23V6.88c0-.68-.55-1.23-1.23-1.23h1.75zm3.59.01l-.25.44v12.89l.25.44h1.89c.68 0 1.23-.55 1.23-1.23V9.5c0-.68-.55-1.23-1.23-1.23h-1.02V6.94h1.81c.68 0 1.23.55 1.23 1.23v5.05c0 .68-.55 1.23-1.23 1.23h-1.01v1.32h2.12c.68 0 1.23-.55 1.23-1.23V6.89c0-.68-.55-1.23-1.23-1.23h-1.76l-.25-.44H15.97z"/>
        </svg>
      )
    case 'qwen':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.5"/>
          <path d="M7 12h10M12 7v10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      )
    case 'mistralai':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M3 15h18v2H3v-2zm0-4h18v2H3v-2zm0-4h18v2H3V7zm0-4h18v2H3V3z"/>
        </svg>
      )
    case 'cohere':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2"/>
          <path d="M7 12a5 5 0 0 1 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none"/>
        </svg>
      )
    case 'xai':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M13.6 2.4L8.2 12.8l-5.6 6.4h2.6l3.8-4.4 4.6 4.4h5.8L14.2 12.2 19.2 2.4h-3l-2.6 3.6-3-3.6zm1.4 1.2l2.8 4-2.8 4.2V3.6z"/>
        </svg>
      )
    case 'microsoft':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24">
          <rect x="1" y="1" width="10" height="10" fill="#f25022"/>
          <rect x="13" y="1" width="10" height="10" fill="#7fba00"/>
          <rect x="1" y="13" width="10" height="10" fill="#00a4ef"/>
          <rect x="13" y="13" width="10" height="10" fill="#ffb900"/>
        </svg>
      )
    case 'poolside':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M4 8h4v8H4zm6-4h4v16h-4zm6 8h4v4h-4z" opacity="0.8"/>
        </svg>
      )
    case 'dots-studio':
    case 'dots':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <circle cx="6" cy="12" r="3"/><circle cx="18" cy="12" r="3"/>
          <circle cx="12" cy="6" r="2"/><circle cx="12" cy="18" r="2"/>
        </svg>
      )
    case 'nova':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      )
    case 'nan':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M4 4h6v16H4zM14 4h6v16h-6z" opacity="0.8"/>
        </svg>
      )
    case 'aihubmix':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-4-4 1.41-1.41L11 14.17l5.59-5.59L18 10l-7 7z" opacity="0.8"/>
        </svg>
      )
    default:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
          <rect x="3" y="3" width="18" height="18" rx="4" stroke="currentColor" strokeWidth="1.5"/>
          <circle cx="12" cy="10" r="3" stroke="currentColor" strokeWidth="1.5"/>
          <path d="M8 17c0-2.2 1.8-4 4-4s4 1.8 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      )
  }
}

function formatContext(ctx?: number): string {
  if (!ctx) return ''
  if (ctx >= 1000000) return `${(ctx / 1000000).toFixed(1)}M`
  if (ctx >= 1000) return `${Math.round(ctx / 1000)}K`
  return `${ctx}`
}

const PLUME_MODELS: FetchedModel[] = [
  // Verified working with a full-size agent prompt (2026-09-27). Dead/retired
  // slugs (gemini-2.0/2.5-*) are intentionally absent — a saved dead id falls
  // back to "Auto" in App.tsx instead of 404-ing on every message.
  { id: 'ollama-cloud/gpt-oss:120b', name: 'GPT-OSS 120B (Best)', provider: 'ollama-cloud', context_length: 131072 },
  { id: 'ollama-cloud/nemotron-3-nano:30b', name: 'Nemotron 3 Nano 30B', provider: 'ollama-cloud', context_length: 1000000 },
  { id: 'ollama-cloud/gpt-oss:20b', name: 'GPT-OSS 20B', provider: 'ollama-cloud', context_length: 131072 },
  { id: 'gemini/gemini-3.8-flash', name: 'Gemini 3.8 Flash (Vision)', provider: 'gemini', context_length: 1000000 },
  { id: 'nvidia/nemotron-3.5-lightning:free', name: 'Nemotron 3.5 Lightning', provider: 'openrouter', context_length: 1000000 },
  { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', name: 'Nemotron 3 Ultra 550B', provider: 'openrouter', context_length: 1000000 },
  { id: 'google/gemma-4-31b-it:free', name: 'Gemma 4 31B', provider: 'openrouter', context_length: 262144 },
  { id: 'google/gemma-4-26b-a4b-it:free', name: 'Gemma 4 26B', provider: 'openrouter', context_length: 262144 },
  { id: 'nvidia/nemotron-3-super-120b-a12b:free', name: 'Nemotron 3 Super 120B', provider: 'openrouter', context_length: 262144 },
  { id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', name: 'Nemotron 3 Nano Omni', provider: 'openrouter', context_length: 256000 },
  { id: 'stealth/space-bunny-alpha', name: 'Space Bunny Alpha', provider: 'openrouter', context_length: 1000000 },
  { id: 'openrouter/free', name: 'Free Models Router', provider: 'openrouter', context_length: 200000 },
  { id: 'dots-studio/dots-3-note-preview:free', name: 'Dots3 Note Preview', provider: 'openrouter', context_length: 512000 },
  { id: 'liquid/lfm-2.5-2.6b:free', name: 'LFM2.5 2.6B', provider: 'openrouter', context_length: 65536 },
  { id: 'qwen/qwen3.8-27b:free', name: 'Qwen3.8 27B', provider: 'openrouter', context_length: 262144 },
  { id: 'cohere/north-mini-code:free', name: 'North Mini Code', provider: 'openrouter', context_length: 256000 },
  { id: 'inclusionai/ling-3.0-flash-sante:free', name: 'Ling 3.0 Flash Sante', provider: 'openrouter', context_length: 262144 },
  { id: 'poolside/laguna-s-2.1:free', name: 'Laguna S 2.1', provider: 'openrouter', context_length: 262144 },
  { id: 'poolside/laguna-xs-2.1:free', name: 'Laguna XS 2.1', provider: 'openrouter', context_length: 262144 },
  { id: 'groq/openai/gpt-oss-120b', name: 'GPT-OSS 120B (Groq)', provider: 'groq', context_length: 131072 },
  { id: 'groq/openai/gpt-oss-20b', name: 'GPT-OSS 20B (Groq)', provider: 'groq', context_length: 131072 },
  { id: 'ollama-cloud/gemma4:31b', name: 'Gemma 4 31B', provider: 'ollama-cloud', context_length: 262144 },
  { id: 'ollama-cloud/nemotron-3-nano:30b', name: 'Nemotron 3 Nano 30B', provider: 'ollama-cloud', context_length: 1000000 },
  { id: 'ollama-cloud/nemotron-3-super', name: 'Nemotron 3 Super', provider: 'ollama-cloud', context_length: 262144 },
  { id: 'ollama-cloud/nemotron-3-ultra', name: 'Nemotron 3 Ultra', provider: 'ollama-cloud', context_length: 262144 },
  { id: 'opencode/big-pickle', name: 'Big Pickle', provider: 'opencode', context_length: 200000 },
  { id: 'opencode/nemotron-3-ultra-free', name: 'Nemotron 3 Ultra Free', provider: 'opencode', context_length: 1000000 },
  { id: 'opencode/nemotron-3.5-lightning-free', name: 'Nemotron 3.5 Lightning Free', provider: 'opencode', context_length: 1000000 },
  { id: 'opencode/ling-3.0-flash-fin-free', name: 'Ling 3.0 Flash Fin Free', provider: 'opencode', context_length: 262144 },
  { id: 'opencode/mimo-v2.5-free', name: 'MiMo V2.5 Free', provider: 'opencode', context_length: 200000 },
]

const DEFAULT_MODELS = (() => {
  const seen = new Set<string>()
  return PLUME_MODELS.filter(m => {
    if (seen.has(m.id)) return false
    seen.add(m.id)
    return true
  })
})()

export function getAllModels(): FetchedModel[] {
  return DEFAULT_MODELS
}

const ENGINE_LIST_VER = '2'

export function getEnabledEngines(): string[] {
  const defaults = AI_ENGINES.filter(e => e.available).map(e => e.id)
  try {
    const saved = localStorage.getItem('plume-engines')
    const ver = localStorage.getItem('plume-engines-ver')
    if (saved) {
      let list: string[] = JSON.parse(saved).filter((id: string) => id !== 'venice')
      if (ver !== ENGINE_LIST_VER || list.some(id => !defaults.includes(id))) {
        for (const id of defaults) {
          if (!list.includes(id)) list.push(id)
        }
        list = list.filter(id => defaults.includes(id) || id === 'ollama')
        localStorage.setItem('plume-engines', JSON.stringify(list))
        localStorage.setItem('plume-engines-ver', ENGINE_LIST_VER)
      }
      return list
    }
    localStorage.setItem('plume-engines', JSON.stringify(defaults))
    localStorage.setItem('plume-engines-ver', ENGINE_LIST_VER)
    return defaults
  } catch {
    return defaults
  }
}

export type SettingsTab =
  | 'general'
  | 'profile'
  | 'appearance'
  | 'plan'
  | 'agents'
  | 'cloud-agents'
  | 'models'
  | 'git-prs'
  | 'worktrees'
  | 'browser-network'
  | 'code-intelligence'
  | 'docs'
  | 'memory'
  | 'voice'
  | 'shortcuts'
  | 'about'

const NAV_ITEMS: {
  id: SettingsTab
  label: string
  icon: ComponentType<{ size?: number | string; className?: string }>
  badge?: string
}[] = [
  { id: 'general', label: 'General', icon: Monitor },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'plan', label: 'Plan & Usage', icon: CreditCard },
  { id: 'agents', label: 'Agents', icon: Bot },
  { id: 'cloud-agents', label: 'Cloud Agents', icon: Cloud },
  { id: 'models', label: 'Models', icon: Cpu },
  { id: 'git-prs', label: 'Git & PRs', icon: GitBranch },
  { id: 'worktrees', label: 'Worktrees', icon: FolderGit2 },
  { id: 'browser-network', label: 'Browser & Network', icon: Globe },
  { id: 'code-intelligence', label: 'Code Intelligence', icon: Sparkles, badge: 'Beta' },
  { id: 'docs', label: 'Docs', icon: BookOpen },
  { id: 'memory', label: 'Memory', icon: MemoryStick },
  { id: 'voice', label: 'Voice', icon: Volume2 },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard },
  { id: 'about', label: 'About', icon: Info },
]

function Toggle({ on, onChange, disabled }: { on: boolean; onChange: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      className={`set-toggle ${on ? 'on' : ''}`}
      onClick={e => { e.stopPropagation(); if (!disabled) onChange() }}
      disabled={disabled}
      aria-checked={on}
      role="switch"
    >
      <span className="set-toggle-knob" />
    </button>
  )
}

export function SettingsSidebar({
  tab,
  onTabChange,
  search,
  onSearchChange,
  footer,
}: {
  tab: SettingsTab
  onTabChange: (t: SettingsTab) => void
  search: string
  onSearchChange: (s: string) => void
  footer?: ReactNode
}) {
  const enabled = getEnabledEngines()
  const activeCount = enabled.filter(id => AI_ENGINES.find(e => e.id === id)?.available).length
  const activeModels = AI_ENGINES.filter(e => enabled.includes(e.id)).reduce((a, e) => a + e.models, 0)
  const q = search.trim().toLowerCase()
  const filteredNav = q ? NAV_ITEMS.filter(n => n.label.toLowerCase().includes(q)) : NAV_ITEMS

  return (
    <>
      <div className="settings-search-wrap">
        <Search size={13} className="settings-search-icon" />
        <input
          id="settings-search"
          name="settings-search"
          className="settings-search"
          placeholder="Search Settings"
          value={search}
          onChange={e => onSearchChange(e.target.value)}
        />
      </div>
      <nav className="sb-nav settings-nav">
        {filteredNav.map(item => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              className={`sb-item ${tab === item.id ? 'active' : ''}`}
              onClick={() => onTabChange(item.id)}
            >
              <Icon size={15} />
              <span>{item.label}</span>
              {item.id === 'models' && <span className="settings-nav-badge">{activeCount}</span>}
              {item.badge && <span className="settings-nav-badge settings-nav-beta">{item.badge}</span>}
            </button>
          )
        })}
        {filteredNav.length === 0 && <div className="settings-nav-empty">No results</div>}
      </nav>
      <div className="sidebar-bottom settings-sidebar-foot">
        <div className="settings-meta-row">
          <span className="settings-meta-label">{activeCount} engines · {activeModels} models</span>
        </div>
        {footer}
      </div>
    </>
  )
}

interface SettingsContentProps {

  open: boolean;

  tab: SettingsTab;

  onModelChange?: (modelId: string) => void;

  onEngineChange?: (engineId: string, enabled: boolean) => void;

  onLogout?: () => void;

  onProfileChange?: (displayName: string) => void;

}



export default function Settings({ open, tab, onModelChange, onEngineChange, onLogout, onProfileChange }: SettingsContentProps) {
  const { theme, rawTheme, setThemeMode, accent, setAccent, customThemes, saveCustomTheme, removeCustomTheme } = useTheme()
  const skin: ThemeSkin = themeSkin(rawTheme)
  const mode: ThemeMode = themeMode(rawTheme)
  const [themeCreator, setThemeCreator] = useState<ThemeDraft | null>(null)

  const previewPalette = (cfg: CustomTheme, m: ThemeMode) =>
    (m === 'system' ? theme : m) === 'dark' ? cfg.dark : cfg.light

  const createCustomTheme = () => {
    if (!themeCreator) return
    const name = themeCreator.name.trim() || 'My Theme'
    const { light, dark } = derivePalettes({
      bg: themeCreator.bg,
      surface: themeCreator.surface,
      text: themeCreator.text,
      accent: themeCreator.accent,
    })
    const id = 'c' + Date.now().toString(36)
    saveCustomTheme({ id, name, light, dark })
    setThemeMode(makeTheme('custom', mode, id))
    setThemeCreator(null)
  }
  const [model, setModel] = useState(() => {
    const saved = localStorage.getItem('plume-model')
    if (saved && saved !== 'auto' && saved !== 'cursor-default' && !DEFAULT_MODELS.find(m => m.id === saved)) return 'auto'
    return saved || 'auto'
  })
  const [enabledEngines, setEnabledEngines] = useState<string[]>(getEnabledEngines)
  const [modelPickerIds, setModelPickerIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('plume-model-picker')
      if (saved) {
        const list: string[] = JSON.parse(saved).filter((id: string) => !id.startsWith('venice/'))
        localStorage.setItem('plume-model-picker', JSON.stringify(list))
        return list
      }
    } catch {}
    return PLUME_MODELS.map(m => m.id)
  })
  const [modelSearch, setModelSearch] = useState('')
  const [showAllModels, setShowAllModels] = useState(false)
  const [apiKeysOpen, setApiKeysOpen] = useState(false)
  const [openRouterKey, setOpenRouterKey] = useState(() => localStorage.getItem('plume-openrouter-key') || '')
  const [groqKey, setGroqKey] = useState(() => localStorage.getItem('plume-groq-key') || '')
  const [subagentModel, setSubagentModel] = useState(() => localStorage.getItem('plume-subagent-model') || 'default')
  const [toolDensity, setToolDensity] = useState(() => Number(localStorage.getItem('plume-tool-density') || 0))
  const [wordWrap, setWordWrap] = useState(() => localStorage.getItem('plume-word-wrap') === '1')
  const [themedDiff, setThemedDiff] = useState(() => localStorage.getItem('plume-themed-diff') !== '0')
  const [hue, setHue] = useState(() => Number(localStorage.getItem('plume-hue') || 230))
  const [intensity, setIntensity] = useState(() => Number(localStorage.getItem('plume-intensity') || 0))
  const [reduceTransparency, setReduceTransparency] = useState(() => localStorage.getItem('plume-reduce-transparency') === '1')
  const [uiFontSize, setUiFontSize] = useState(() => Number(localStorage.getItem('plume-ui-font-size') || 13))
  const [codeFontSize, setCodeFontSize] = useState(() => Number(localStorage.getItem('plume-code-font-size') || 12))
  const [uiFontFamily, setUiFontFamily] = useState(() => localStorage.getItem('plume-ui-font-family') || 'dm-sans')
  const [codeFontFamily, setCodeFontFamily] = useState(() => localStorage.getItem('plume-code-font-family') || 'system-mono')
  const [followHighContrast, setFollowHighContrast] = useState(() => localStorage.getItem('plume-follow-hc') !== '0')
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem('plume-reduce-motion') || 'system')
  const [confetti, setConfetti] = useState(() => localStorage.getItem('plume-confetti') === '1')
  const [hideEmail, setHideEmail] = useState(() => localStorage.getItem('plume-hide-email') === '1')
  const [showProjectsSection, setShowProjectsSection] = useState(() => localStorage.getItem('plume-show-projects') !== '0')
  const [showReposSection, setShowReposSection] = useState(() => localStorage.getItem('plume-show-repos') !== '0')
  const [tips, setTips] = useState(() => localStorage.getItem('plume-tips') !== '0')
  const [continueAgents, setContinueAgents] = useState(() => localStorage.getItem('plume-continue-agents') !== '0')
  const [sysNotifications, setSysNotifications] = useState(() => localStorage.getItem('plume-sys-notif') !== '0')
  const [cloudBanners, setCloudBanners] = useState(() => localStorage.getItem('plume-cloud-banners') !== '0')
  const [warnNotifications, setWarnNotifications] = useState(() => localStorage.getItem('plume-warn-notif') === '1')
  const [trayIcon, setTrayIcon] = useState(() => localStorage.getItem('plume-tray-icon') !== '0')
  const [completionSound, setCompletionSound] = useState(() => localStorage.getItem('plume-completion-sound') === '1')
  const [dataSharing, setDataSharing] = useState(() => localStorage.getItem('plume-data-sharing') === '1')
  const [adminConfirm, setAdminConfirm] = useState(() => localStorage.getItem('plume-perm-mode') === 'ask')
  const [windowRestore, setWindowRestore] = useState(() => localStorage.getItem('plume-window-restore') || 'default')
  const [uiLanguage, setUiLanguage] = useState(() => localStorage.getItem('plume-ui-lang') || 'en')
  const [privacyConfigureOpen, setPrivacyConfigureOpen] = useState(false)
  const [accountOpenMsg, setAccountOpenMsg] = useState('')
  const [upgradeMsg, setUpgradeMsg] = useState('')
  const [indexRepos, setIndexRepos] = useState(() => localStorage.getItem('plume-index-repos') === '1')
  const [hierarchicalIgnore, setHierarchicalIgnore] = useState(() => localStorage.getItem('plume-hierarchical-ignore') === '1')
  const [ignoreSymlinks, setIgnoreSymlinks] = useState(() => localStorage.getItem('plume-ignore-symlinks') === '1')
  const [enableLsps, setEnableLsps] = useState(() => localStorage.getItem('plume-enable-lsps') !== '0')
  const [lspWorktrees, setLspWorktrees] = useState(() => localStorage.getItem('plume-lsp-worktrees') === '1')
  const [maxLocalLsp, setMaxLocalLsp] = useState(() => localStorage.getItem('plume-max-local-lsp') || '3')
  const [maxRemoteLsp, setMaxRemoteLsp] = useState(() => localStorage.getItem('plume-max-remote-lsp') || '3')
  const [browserEngine, setBrowserEngine] = useState(() => localStorage.getItem('plume-browser-engine') || 'system')
  const [externalLinks, setExternalLinks] = useState(() => localStorage.getItem('plume-external-links') || 'system')
  const [proxyMode, setProxyMode] = useState(() => localStorage.getItem('plume-proxy-mode') || 'none')
  const [localNetwork, setLocalNetwork] = useState(() => localStorage.getItem('plume-local-network') !== '0')
  const [voiceAssistant, setVoiceAssistant] = useState(() => localStorage.getItem('plume-voice-assistant') === '1')
  const [voiceModelId, setVoiceModelId] = useState(() => localStorage.getItem('plume-voice-model') || 'female-v5')
  const [voiceAutoPlay, setVoiceAutoPlay] = useState(() => localStorage.getItem('plume-voice-autoplay') !== '0')
  const [voiceTesting, setVoiceTesting] = useState(false)
  const [voiceTestMsg, setVoiceTestMsg] = useState('')
  const [elVoices, setElVoices] = useState<ElevenVoice[]>([])
  const [elVoiceId, setElVoiceId] = useState(() => elevenVoiceId())
  const [elConfigured, setElConfigured] = useState<boolean | null>(null)
  const [elMsg, setElMsg] = useState('')
  const [elLoading, setElLoading] = useState(false)
  const [ttsEngineId, setTtsEngineId] = useState<TtsEngine>(() => ttsEngine())
  const [edgeVoice, setEdgeVoiceState] = useState(() => edgeVoiceId())
  const [edgeVoices, setEdgeVoices] = useState<EdgeVoice[]>([])
  const [voiceLanguage, setVoiceLanguage] = useState(() => localStorage.getItem('plume-voice-lang') || 'auto')
  const [displayName, setDisplayName] = useState(() => localStorage.getItem('plume-display-name') || localStorage.getItem('plume-user') || 'Developer')
  const [email, setEmail] = useState(() => localStorage.getItem('plume-email') || '')
  const [avatarMsg, setAvatarMsg] = useState('')
  const [planUpgradeMsg, setPlanUpgradeMsg] = useState('')
  const [ctrlEnterSubmit, setCtrlEnterSubmit] = useState(() => localStorage.getItem('plume-ctrl-enter') !== '0')
  const [defaultEnv, setDefaultEnv] = useState(() => localStorage.getItem('plume-default-env') || 'last-used')
  const [queueNew, setQueueNew] = useState(() => localStorage.getItem('plume-queue-new') || 'queue')
  const [queueManual, setQueueManual] = useState(() => localStorage.getItem('plume-queue-manual') || 'interrupt')
  const [agentAutocomplete, setAgentAutocomplete] = useState(() => localStorage.getItem('plume-agent-autocomplete') !== '0')
  const [autoApproveModes, setAutoApproveModes] = useState(() => localStorage.getItem('plume-auto-approve-modes') === '1')
  const [voiceKeywords, setVoiceKeywords] = useState(() => localStorage.getItem('plume-voice-keywords') || 'submit X')
  const [thirdPartyImports, setThirdPartyImports] = useState(() => localStorage.getItem('plume-third-party-imports') !== '0')
  const [cloudAgentsEnabled, setCloudAgentsEnabled] = useState(() => localStorage.getItem('plume-cloud-agents') === '1')
  const [cloudRegion, setCloudRegion] = useState(() => localStorage.getItem('plume-cloud-region') || 'auto')
  const [cloudIdle, setCloudIdle] = useState(() => localStorage.getItem('plume-cloud-idle') || '15')
  const [gitDefaultBranch, setGitDefaultBranch] = useState(() => localStorage.getItem('plume-git-default-branch') || 'main')
  const [gitAutoStage, setGitAutoStage] = useState(() => localStorage.getItem('plume-git-autostage') === '1')
  const [gitSignCommits, setGitSignCommits] = useState(() => localStorage.getItem('plume-git-sign') === '1')
  const [gitAutoDraftPr, setGitAutoDraftPr] = useState(() => localStorage.getItem('plume-git-auto-draft-pr') !== '0')
  const [gitPrTarget, setGitPrTarget] = useState(() => localStorage.getItem('plume-git-pr-target') || 'main')
  const [worktreeRoot, setWorktreeRoot] = useState(() => localStorage.getItem('plume-worktree-root') || '.worktrees')
  const [worktreeAutoCleanup, setWorktreeAutoCleanup] = useState(() => localStorage.getItem('plume-worktree-autocleanup') !== '0')
  const [worktreeIsolateNm, setWorktreeIsolateNm] = useState(() => localStorage.getItem('plume-worktree-isolate-nm') === '1')
  const [docOpenMsg, setDocOpenMsg] = useState('')
  const [avatarUrl, setAvatarUrl] = useState(() => localStorage.getItem('plume-avatar') || '')
  const [plan, setPlan] = useState(() => localStorage.getItem('plume-plan') || 'free')

  const [upgradeOpen, setUpgradeOpen] = useState(false)

  const [docViewer, setDocViewer] = useState<null | 'start' | 'modes' | 'models'>(null)
  const avatarFileRef = useRef<HTMLInputElement | null>(null)
  const voiceIndex = Math.max(0, VOICE_MODELS.findIndex(v => v.id === voiceModelId))
  const activeVoice = VOICE_MODELS[voiceIndex] || VOICE_MODELS[0]
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null)
  const voiceAbortRef = useRef<AbortController | null>(null)
  const voiceModelIdRef = useRef(voiceModelId)

  voiceModelIdRef.current = voiceModelId


  useEffect(() => {
    const root = document.documentElement
    const uiFonts: Record<string, string> = {
      'dm-sans': "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      system: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, Helvetica, Arial, sans-serif",
      inter: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      'system-ui': "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      serif: "Georgia, 'Times New Roman', serif",
    }
    const codeFonts: Record<string, string> = {
      'system-mono': "Consolas, 'Courier New', monospace",
      jetbrains: "'JetBrains Mono', Consolas, monospace",
      fira: "'Fira Code', Consolas, monospace",
      cascadia: "'Cascadia Code', Consolas, monospace",
    }
    const uiScale = uiFontSize / 13
    root.style.setProperty('--font-ui', uiFonts[uiFontFamily] || uiFonts['dm-sans'])
    root.style.setProperty('--font-code', codeFonts[codeFontFamily] || codeFonts['system-mono'])
    root.style.setProperty('--code-font-size', `${codeFontSize}px`)
    root.style.setProperty('--text-xs', `${10.5 * uiScale}px`)
    root.style.setProperty('--text-sm', `${11.5 * uiScale}px`)
    root.style.setProperty('--text-md', `${12.5 * uiScale}px`)
    root.style.setProperty('--text-lg', `${13.5 * uiScale}px`)
    root.style.setProperty('--tool-call-pad-y', `${2 + Math.max(0, Math.min(100, toolDensity)) * 0.03}px`)
    root.style.setProperty('--tool-call-font-size', `${10 + Math.max(0, Math.min(100, toolDensity)) * 0.02}px`)
    root.dataset.followHighContrast = followHighContrast ? 'on' : 'off'
    root.dataset.wordWrap = wordWrap ? 'on' : 'off'
    root.dataset.themedDiff = themedDiff ? 'on' : 'off'
    root.dataset.toolDensity = String(Math.max(0, Math.min(100, toolDensity)))
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const applyMotionPreference = () => {
      root.dataset.reduceMotion = reduceMotion === 'on' || (reduceMotion === 'system' && motionPreference.matches) ? 'on' : 'off'
    }
    applyMotionPreference()
    motionPreference.addEventListener('change', applyMotionPreference)
    return () => motionPreference.removeEventListener('change', applyMotionPreference)
  }, [uiFontSize, codeFontSize, uiFontFamily, codeFontFamily, reduceMotion, followHighContrast, wordWrap, themedDiff, toolDensity])


  const stopVoiceAudio = () => {
    voiceAbortRef.current?.abort()
    voiceAbortRef.current = null
    if (voiceAudioRef.current) {
      try { voiceAudioRef.current.pause() } catch {}
      voiceAudioRef.current = null
    }
    setVoiceTesting(false)
  }

  // Free Edge voices — always available, no API key.
  useEffect(() => {
    let dead = false
    void (async () => {
      const voices = await listEdgeVoices()
      if (!dead) setEdgeVoices(voices)
    })()
    return () => { dead = true }
  }, [])

  // ElevenLabs voices — only needed when that engine is selected.
  useEffect(() => {
    let dead = false
    if (ttsEngineId !== 'elevenlabs') return () => { dead = true }
    void (async () => {
      const status = await elevenStatus()
      if (dead) return
      setElConfigured(status.configured)
      if (!status.configured) {
        setElVoices([])
        return
      }
      setElLoading(true)
      try {
        const voices = await listElevenVoices()
        if (dead) return
        setElVoices(voices)
        if (!elevenVoiceId() && voices.length) {
          setElevenVoiceId(voices[0].voice_id)
          setElVoiceId(voices[0].voice_id)
        }
        setElMsg('')
      } catch (e: any) {
        if (dead) return
        const raw = e?.message || 'Could not load ElevenLabs voices'
        if (isPermissionError(raw)) {
          // restricted key → voice list is blocked, TTS may still work with known IDs
          setElVoices(BUILTIN_ELEVEN_VOICES)
          if (!elevenVoiceId()) {
            setElevenVoiceId(BUILTIN_ELEVEN_VOICES[0].voice_id)
            setElVoiceId(BUILTIN_ELEVEN_VOICES[0].voice_id)
          }
        }
        setElMsg(elevenPermissionHint(raw))
      } finally {
        if (!dead) setElLoading(false)
      }
    })()
    return () => { dead = true }
  }, [ttsEngineId])

  const playVoice = async (voice: VoiceModelPreset) => {
    stopVoiceAudio()
    setVoiceTesting(true)
    setVoiceTestMsg('')

    const ac = new AbortController()
    voiceAbortRef.current = ac
    const sample = 'Hello, this is Plume voice assistant.'
    const isEdge = ttsEngineId === 'edge'
    try {
      const audio = isEdge ? await edgeTts(sample) : await elevenTts(sample, voice)
      if (ac.signal.aborted) {
        setVoiceTesting(false)
        return
      }
      voiceAudioRef.current = audio
      audio.onended = () => {
        if (voiceAudioRef.current === audio) {
          voiceAudioRef.current = null
          setVoiceTesting(false)
        }
      }
      audio.onerror = () => {
        if (voiceAudioRef.current === audio) {
          voiceAudioRef.current = null
          setVoiceTestMsg(isEdge
            ? 'Edge voice failed - check that the backend is running'
            : 'ElevenLabs voice failed - check ELEVEN_LABS_API_KEY in backend/.env')
          setVoiceTesting(false)
        }
      }
      await audio.play()
    } catch (e: any) {
      if (e?.name === 'AbortError' || ac.signal.aborted) {
        setVoiceTesting(false)
        return
      }
      setVoiceTestMsg(isEdge
        ? `Edge voice failed: ${e?.message || 'unavailable'}`
        : `ElevenLabs voice failed: ${elevenPermissionHint(e?.message || 'unavailable')}`)
      setVoiceTesting(false)
    }
  }

  const selectVoice = (idx: number, play = true) => {
    const v = VOICE_MODELS[(idx + VOICE_MODELS.length) % VOICE_MODELS.length]
    setVoiceModelId(v.id)
    localStorage.setItem('plume-voice-model', v.id)
    localStorage.setItem('plume-voice-assistant', '1')
    localStorage.setItem('plume-voice-autoplay', '1')
    setVoiceAssistant(true)
    setVoiceAutoPlay(true)
    window.dispatchEvent(new CustomEvent('plume-voice-changed'))
    if (play) void playVoice(v)
  }

  useEffect(() => () => { stopVoiceAudio() }, [])
  const [memoryEntries, setMemoryEntries] = useState<any[]>([])

  const [memoryEnabled, setMemoryEnabled] = useState(() => localStorage.getItem('plume-memory-enabled') !== '0')

  const [memoryError, setMemoryError] = useState('')
  const [newMemoryType, setNewMemoryType] = useState('fact')
  const [newMemoryContent, setNewMemoryContent] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editContent, setEditContent] = useState('')
  const modelRef = useRef(model)

  const toggleEngine = (id: string) => {
    setEnabledEngines(prev => {
      const next = prev.includes(id) ? prev.filter(e => e !== id) : [...prev, id]
      localStorage.setItem('plume-engines', JSON.stringify(next))
      onEngineChange?.(id, !prev.includes(id))
      return next
    })
  }

  const toggleModelInPicker = (id: string) => {
    setModelPickerIds(prev => {
      const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
      localStorage.setItem('plume-model-picker', JSON.stringify(next))
      return next
    })
  }

  const activeCount = enabledEngines.filter(id => AI_ENGINES.find(e => e.id === id)?.available).length
  const activeModels = AI_ENGINES.filter(e => enabledEngines.includes(e.id)).reduce((a, e) => a + e.models, 0)

  const userId = localStorage.getItem('plume-user') || 'default'

  useEffect(() => {
    localStorage.setItem('plume-model', model)
    if (modelRef.current !== model) {
      modelRef.current = model
      onModelChange?.(model)
    }
  }, [model])

  useEffect(() => {
    if (tab === 'memory' && memoryEnabled) loadMemory()
    else if (tab === 'memory' && !memoryEnabled) setMemoryEntries([])
  }, [tab, memoryEnabled])

  const loadMemory = async () => {

    if (!memoryEnabled) return

    try {

      const res = await fetch(`${API_BASE}/api/memory/${encodeURIComponent(userId)}`)
      if (!res.ok) throw new Error(`Memory request failed (${res.status})`)
      const data = await res.json()

      setMemoryEntries(Array.isArray(data.entries) ? data.entries : [])
      setMemoryError('')

    } catch (error) {
      console.error('Failed to load memories:', error)
      setMemoryError(error instanceof Error ? error.message : 'Failed to load memories')
    }

  }

  const addMemory = async () => {
    if (!memoryEnabled || !newMemoryContent.trim()) return

    try {

      const res = await fetch(`${API_BASE}/api/memory/${encodeURIComponent(userId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: newMemoryType, content: newMemoryContent, importance: 5, source: 'manual' })
      })
      if (!res.ok) throw new Error(`Could not add memory (${res.status})`)

      setNewMemoryContent('')
      await loadMemory()

    } catch (error) {
      console.error('Failed to add memory:', error)
      setMemoryError(error instanceof Error ? error.message : 'Failed to add memory')
    }

  }

  const removeMemory = async (id: string) => {
    try {

      const res = await fetch(`${API_BASE}/api/memory/${encodeURIComponent(userId)}/${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(`Could not delete memory (${res.status})`)
      await loadMemory()

    } catch (error) {
      console.error('Failed to delete memory:', error)
      setMemoryError(error instanceof Error ? error.message : 'Failed to delete memory')
    }

  }

  const clearAllMemory = async () => {
    try {

      const res = await fetch(`${API_BASE}/api/memory/${encodeURIComponent(userId)}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(`Could not clear memories (${res.status})`)
      await loadMemory()

    } catch (error) {
      console.error('Failed to clear memories:', error)
      setMemoryError(error instanceof Error ? error.message : 'Failed to clear memories')
    }
  }

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { setAvatarMsg('Please choose an image file'); setTimeout(() => setAvatarMsg(''), 2500); return }
    if (file.size > 2 * 1024 * 1024) { setAvatarMsg('Image must be under 2 MB'); setTimeout(() => setAvatarMsg(''), 2500); return }
    const reader = new FileReader()
    reader.onload = (ev) => {
      const url = String(ev.target?.result || '')
      setAvatarUrl(url)
      localStorage.setItem('plume-avatar', url)
      setAvatarMsg('Avatar updated')
      window.dispatchEvent(new CustomEvent('plume-avatar-changed'))
      setTimeout(() => setAvatarMsg(''), 2000)
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  const removeAvatar = () => {
    setAvatarUrl('')
    localStorage.removeItem('plume-avatar')
    setAvatarMsg('Avatar removed')
    window.dispatchEvent(new CustomEvent('plume-avatar-changed'))
    setTimeout(() => setAvatarMsg(''), 2000)
  }

  if (!open) return null

  const tabTitle = NAV_ITEMS.find(n => n.id === tab)?.label || 'Settings'

  return (
    <div className="settings-page">
        <section className="settings-content">
          <header className="settings-content-header">
            <div className="settings-content-header-text">
              <h2 className="settings-content-title">{tabTitle}</h2>
              {tab === 'models' && (
                <p className="settings-content-sub">Choose which models appear in the model picker</p>
              )}
            </div>
          </header>

          <div className="settings-content-body">
            {tab === 'general' && (
              <>
                <div className="set-section-label">Account</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Plume Account</div>
                      <div className="set-row-desc">{accountOpenMsg || 'Manage your account and billing'}</div>
                    </div>
                    <button
                      type="button"
                      className="set-btn"
                      onClick={() => {
                        setAccountOpenMsg('Account management is not configured for this local build.')
                        setTimeout(() => setAccountOpenMsg(''), 2500)
                      }}
                    >
                      Open
                    </button>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">{plan === 'pro' ? 'Plume Pro' : 'Upgrade to Pro'}</div>
                      <div className="set-row-desc">{upgradeMsg || (plan === 'pro' ? 'Active — premium models and unlimited Tab completions' : 'Entry-level plan with access to premium models, unlimited Tab completions, and more.')}</div>
                    </div>
                    <button
                      type="button"
                      className="set-btn set-btn-accent"
                      onClick={() => setUpgradeOpen(true)}
                    >
                      {plan === 'pro' ? 'Manage' : 'Upgrade'}
                    </button>
                  </div>
                </div>

                <div className="set-section-label">Language</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Interface Language</div>
                      <div className="set-row-desc">Language for menus and labels</div>
                    </div>
                    <select
                      id="ui-language"
                      name="ui-language"
                      className="set-select"
                      value={uiLanguage}
                      onChange={e => {
                        setUiLanguage(e.target.value)
                        localStorage.setItem('plume-ui-lang', e.target.value)
                      }}
                    >
                      <option value="en">English</option>
                      <option value="hi">हिन्दी</option>
                      <option value="es">Español</option>
                      <option value="fr">Français</option>
                      <option value="de">Deutsch</option>
                      <option value="ja">日本語</option>
                    </select>
                  </div>
                </div>

                <div className="set-section-label">Startup</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Tips</div>
                      <div className="set-row-desc">Show rotating tips on the empty screen</div>
                    </div>
                    <Toggle on={tips} onChange={() => { const n = !tips; setTips(n); localStorage.setItem('plume-tips', n ? '1' : '0') }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Window Restoration</div>
                      <div className="set-row-desc">Controls which windows Plume restores on startup</div>
                    </div>
                    <select
                      id="window-restore"
                      name="window-restore"
                      className="set-select"
                      value={windowRestore}
                      onChange={e => {
                        setWindowRestore(e.target.value)
                        localStorage.setItem('plume-window-restore', e.target.value)
                      }}
                    >
                      <option value="default">Default</option>
                      <option value="all">All windows</option>
                      <option value="none">None</option>
                    </select>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Continue Interrupted Agents</div>
                      <div className="set-row-desc">Automatically resume working on agents and their subagents after a reload or restart</div>
                    </div>
                    <Toggle on={continueAgents} onChange={() => { const n = !continueAgents; setContinueAgents(n); localStorage.setItem('plume-continue-agents', n ? '1' : '0') }} />
                  </div>
                </div>

                <div className="set-section-label">Notifications</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">System Notifications</div>
                      <div className="set-row-desc">Show system notifications when Agent completes or needs attention</div>
                    </div>
                    <Toggle on={sysNotifications} onChange={() => { const n = !sysNotifications; setSysNotifications(n); localStorage.setItem('plume-sys-notif', n ? '1' : '0') }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Cloud Agent Approval Banners While Focused</div>
                      <div className="set-row-desc">Also show the approval banner while Plume is focused; the request card in the agent conversation always shows</div>
                    </div>
                    <Toggle on={cloudBanners} onChange={() => { const n = !cloudBanners; setCloudBanners(n); localStorage.setItem('plume-cloud-banners', n ? '1' : '0') }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Warning Notifications</div>
                      <div className="set-row-desc">Show notifications for less urgent issues</div>
                    </div>
                    <Toggle on={warnNotifications} onChange={() => { const n = !warnNotifications; setWarnNotifications(n); localStorage.setItem('plume-warn-notif', n ? '1' : '0') }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">System Tray Icon</div>
                      <div className="set-row-desc">Show Plume in system tray</div>
                    </div>
                    <Toggle on={trayIcon} onChange={() => { const n = !trayIcon; setTrayIcon(n); localStorage.setItem('plume-tray-icon', n ? '1' : '0') }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Completion Sound</div>
                      <div className="set-row-desc">Play a sound when agents finish or need attention</div>
                    </div>
                    <Toggle on={completionSound} onChange={() => { const n = !completionSound; setCompletionSound(n); localStorage.setItem('plume-completion-sound', n ? '1' : '0') }} />
                  </div>
                </div>

                <div className="set-section-label">Privacy</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">{dataSharing ? 'Data Sharing Enabled' : 'Data Sharing Disabled'}</div>
                      <div className="set-row-desc">Off by default. When off, nothing about your codebase, prompts, edits or usage leaves this device except the providers you explicitly call.</div>
                    </div>
                    <div className="set-row-right">
                      <Toggle on={dataSharing} onChange={() => { const n = !dataSharing; setDataSharing(n); localStorage.setItem('plume-data-sharing', n ? '1' : '0') }} />
                      <button
                        type="button"
                        className="set-btn"
                        onClick={() => setPrivacyConfigureOpen(v => !v)}
                      >
                        {privacyConfigureOpen ? 'Done' : 'Configure'}
                      </button>
                    </div>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Admin confirmation {adminConfirm ? '(on)' : '(off)'}</div>
                      <div className="set-row-desc">Coding, build, and test tasks run automatically when off. Plume still asks before deleting or moving files, overwriting an existing file, running destructive commands, pushing to Git, publishing, or deploying. Turn on to approve every configured side effect (Allow / Always / Deny).</div>
                    </div>
                    <Toggle
                      on={adminConfirm}
                      onChange={() => { const n = !adminConfirm; setAdminConfirm(n); localStorage.setItem('plume-perm-mode', n ? 'ask' : 'auto') }}
                    />
                  </div>
                  {privacyConfigureOpen && (
                    <>
                      <div className="set-row">
                        <div className="set-row-text">
                          <div className="set-row-title">Share usage analytics</div>
                          <div className="set-row-desc">Optional and off by default. Nothing is sent unless you turn this on.</div>
                        </div>
                        <Toggle
                          on={dataSharing}
                          onChange={() => { const n = !dataSharing; setDataSharing(n); localStorage.setItem('plume-data-sharing', n ? '1' : '0') }}
                        />
                      </div>
                      <div className="set-row">
                        <div className="set-row-text">
                          <div className="set-row-title">Index repositories</div>
                          <div className="set-row-desc">Allow local indexing for better code search</div>
                        </div>
                        <Toggle
                          on={indexRepos}
                          onChange={() => { const n = !indexRepos; setIndexRepos(n); localStorage.setItem('plume-index-repos', n ? '1' : '0') }}
                        />
                      </div>
                    </>
                  )}
                </div>

                <div className="set-section-label">Session</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Log Out</div>
                      <div className="set-row-desc">Sign out of Plume on this device</div>
                    </div>
                    <button type="button" className="set-btn" onClick={() => { onLogout?.() }}>Log Out</button>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Reset local settings</div>
                      <div className="set-row-desc">Clear toggles and preferences saved on this device</div>
                    </div>
                    <button
                      type="button"
                      className="set-btn set-btn-danger"
                      onClick={() => {
                        const keepData = new Set([
                          'plume-theme', 'plume-conversations', 'plume-projects', 'plume-active-project',
                          'plume-user', 'plume-onboarded', 'plume-github-token', 'plume-recent-files',
                          'plume-browser-bookmarks',
                        ])
                        const keys = Object.keys(localStorage).filter(k => k.startsWith('plume-') && !keepData.has(k))
                        keys.forEach(k => localStorage.removeItem(k))
                        window.location.reload()
                      }}
                    >
                      Reset
                    </button>
                  </div>
                </div>
              </>
            )}

            {tab === 'appearance' && (
              <>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Appearance</div>
                      <div className="set-row-desc">Agent UI, GlassiFy, Solid Glass, Aurora, Sunset, Midnight, Mono — light, dark, or follow your system</div>
                    </div>
                  </div>

                  <div className="theme-picker" role="radiogroup" aria-label="Theme">
                    {THEME_SKINS.map(s => {
                      const active = themeSkin(rawTheme) === s.id
                      const previewMode: ThemeMode = mode === 'system' ? theme : mode
                      return (
                        <button
                          key={s.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={`${s.name} theme`}
                          title={s.hint}
                          className={`theme-card${active ? ' active' : ''}`}
                          onClick={() => setThemeMode(makeTheme(s.id, mode))}
                        >
                          <span className="theme-thumb" data-skin={s.id} data-mode={previewMode} aria-hidden="true">
                            <span className="tt-side"><i /><i /><i /></span>
                            <span className="tt-body">
                              <span className="tt-head" />
                              <span className="tt-line" />
                              <span className="tt-line tt-short" />
                              <span className="tt-bubble" />
                            </span>
                          </span>
                          <span className="theme-card-name">
                            <span className="theme-card-label">{s.name}</span>
                            <span className={`theme-card-check${active ? ' on' : ''}`} aria-hidden="true">
                              {active && <Check size={11} strokeWidth={3.5} />}
                            </span>
                          </span>
                        </button>
                      )
                    })}

                    {customThemes.map(c => {
                      const active = themeSkin(rawTheme) === 'custom' && customThemeId(rawTheme) === c.id
                      const previewMode: ThemeMode = mode === 'system' ? theme : mode
                      const pal = previewPalette(c, previewMode)
                      const thumbVars = {
                        background: pal.bg,
                        '--tt-panel': pal.surface,
                        '--tt-line': `${pal.text}3d`,
                        '--tt-accent': `${pal.text}66`,
                        '--tt-bubble': pal.accent,
                      } as CSSProperties
                      const select = () => setThemeMode(makeTheme('custom', mode, c.id))
                      return (
                        <div
                          key={c.id}
                          role="radio"
                          aria-checked={active}
                          aria-label={`${c.name} theme`}
                          tabIndex={0}
                          title={`Custom theme — ${c.name}`}
                          className={`theme-card theme-card-custom${active ? ' active' : ''}`}
                          onClick={select}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select() }
                          }}
                        >
                          <span className="theme-thumb" data-skin="custom" data-mode={previewMode} style={thumbVars} aria-hidden="true">
                            <span className="tt-side"><i /><i /><i /></span>
                            <span className="tt-body">
                              <span className="tt-head" />
                              <span className="tt-line" />
                              <span className="tt-line tt-short" />
                              <span className="tt-bubble" />
                            </span>
                          </span>
                          <span className="theme-card-name">
                            <span className="theme-card-label">{c.name}</span>
                            <span className="theme-card-tools">
                              <span className={`theme-card-check${active ? ' on' : ''}`} aria-hidden="true">
                                {active && <Check size={11} strokeWidth={3.5} />}
                              </span>
                              <button
                                type="button"
                                className="theme-card-del"
                                title={`Delete “${c.name}”`}
                                aria-label={`Delete ${c.name} theme`}
                                onClick={e => {
                                  e.stopPropagation()
                                  removeCustomTheme(c.id)
                                }}
                              >
                                <Trash2 size={11} />
                              </button>
                            </span>
                          </span>
                        </div>
                      )
                    })}

                    <button
                      type="button"
                      className={`theme-add${themeCreator ? ' active' : ''}`}
                      title="Create your own theme"
                      aria-label="Create custom theme"
                      onClick={() => setThemeCreator(themeCreator ? null : { ...NEW_THEME_DRAFT })}
                    >
                      <span className="theme-add-icon" aria-hidden="true"><Plus size={17} /></span>
                      <span className="theme-card-name">
                        <span className="theme-card-label">Add theme</span>
                      </span>
                    </button>
                  </div>

                  {themeCreator && (
                    <div className="theme-editor">
                      <div className="theme-editor-head">
                        <span className="theme-editor-title">New custom theme</span>
                        <button
                          type="button"
                          className="theme-editor-close"
                          aria-label="Close"
                          onClick={() => setThemeCreator(null)}
                        >
                          <X size={13} />
                        </button>
                      </div>

                      <div className="theme-editor-body">
                        <span
                          className="theme-thumb theme-thumb-lg"
                          data-skin="custom"
                          aria-hidden="true"
                          style={{
                            background: themeCreator.bg,
                            '--tt-panel': themeCreator.surface,
                            '--tt-line': `${themeCreator.text}3d`,
                            '--tt-accent': `${themeCreator.text}66`,
                            '--tt-bubble': themeCreator.accent,
                          } as CSSProperties}
                        >
                          <span className="tt-side"><i /><i /><i /></span>
                          <span className="tt-body">
                            <span className="tt-head" />
                            <span className="tt-line" />
                            <span className="tt-line tt-short" />
                            <span className="tt-bubble" />
                          </span>
                        </span>

                        <div className="theme-editor-fields">
                          <input
                            className="theme-name-input"
                            type="text"
                            placeholder="Theme name"
                            maxLength={24}
                            value={themeCreator.name}
                            onChange={e => setThemeCreator(v => (v ? { ...v, name: e.target.value } : v))}
                            onKeyDown={e => { if (e.key === 'Enter') createCustomTheme() }}
                          />
                          <div className="theme-colors">
                            {THEME_COLOR_FIELDS.map(f => (
                              <label key={f.key} className="theme-color" title={f.label}>
                                <input
                                  type="color"
                                  value={themeCreator[f.key]}
                                  onChange={e =>
                                    setThemeCreator(v => (v ? { ...v, [f.key]: e.target.value } : v))
                                  }
                                />
                                <span className="theme-color-label">{f.label}</span>
                              </label>
                            ))}
                          </div>
                          <div className="set-row-desc">
                            Paint one palette — the other mode is derived automatically.
                          </div>
                        </div>
                      </div>

                      <div className="theme-editor-actions">
                        <button type="button" className="set-btn" onClick={() => setThemeCreator(null)}>
                          Cancel
                        </button>
                        <button type="button" className="set-btn set-btn-accent" onClick={createCustomTheme}>
                          Create theme
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="set-row theme-mode-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Mode</div>
                      <div className="set-row-desc">Light, dark, or follow your system</div>
                    </div>
                    <div className="seg-control" role="radiogroup" aria-label="Theme mode">
                      {THEME_MODES.map(m => (
                        <button
                          key={m.id}
                          type="button"
                          role="radio"
                          aria-checked={mode === m.id}
                          title={m.hint}
                          className={`seg-btn${mode === m.id ? ' active' : ''}`}
                          onClick={() => setThemeMode(makeTheme(skin, m.id, customThemeId(rawTheme) || undefined))}
                        >
                          {m.id === 'light' && <Sun size={13} aria-hidden="true" />}
                          {m.id === 'dark' && <Moon size={13} aria-hidden="true" />}
                          {m.id === 'system' && <Monitor size={13} aria-hidden="true" />}
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="set-section-label">Agent Conversations</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Tool Call Density</div>
                      <div className="set-row-desc">Adjust how much detail is shown for tool calls</div>
                    </div>
                    <div className="set-slider-row">
                      <span className="set-slider-end-label">Compact</span>
                      <input id="set-slider" name="set-slider"
                        type="range"
                        className="set-slider"
                        min={0}
                        max={100}
                        value={toolDensity}
                        onChange={e => { const n = Number(e.target.value); setToolDensity(n); localStorage.setItem('plume-tool-density', String(n)) }}
                      />
                      <span className="set-slider-end-label">Detailed</span>
                    </div>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Code Block Word Wrap</div>
                      <div className="set-row-desc">Wrap long lines in Agent conversation code blocks</div>
                    </div>
                    <Toggle on={wordWrap} onChange={() => { const n = !wordWrap; setWordWrap(n); localStorage.setItem('plume-word-wrap', n ? '1' : '0') }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Themed Diff Backgrounds</div>
                      <div className="set-row-desc">Use themed background colors for inline code diffs</div>
                    </div>
                    <Toggle on={themedDiff} onChange={() => { const n = !themedDiff; setThemedDiff(n); localStorage.setItem('plume-themed-diff', n ? '1' : '0') }} />
                  </div>
                </div>

                <div className="set-section-label">Colors</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Accent</div>
                      <div className="set-row-desc">Highlight color for buttons, links, and active states</div>
                    </div>
                    <div className="set-accent-row">
                      {ACCENT_PRESETS.map(c => (
                        <button
                          key={c}
                          type="button"
                          className={`set-accent-swatch ${accent.toLowerCase() === c.toLowerCase() ? 'active' : ''}`}
                          style={{ background: c }}
                          onClick={() => setAccent(c)}
                          title={c}
                        />
                      ))}
                      <label className="set-accent-custom" title="Custom accent">
                        <input id="color" name="color"
                          type="color"
                          value={accent || '#d97757'}
                          onChange={e => setAccent(e.target.value)}
                        />
                      </label>
                    </div>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Hue</div>
                      <div className="set-row-desc">Choose a tint color</div>
                    </div>
                    <div className="set-slider-row">
                      <input id="set-slider-1" name="set-slider-1"
                        type="range"
                        className="set-slider"
                        min={0}
                        max={360}
                        value={hue}
                        onChange={e => { const n = Number(e.target.value); setHue(n); localStorage.setItem('plume-hue', String(n)) }}
                        style={{
                          background: `linear-gradient(90deg, hsl(0,70%,55%), hsl(60,70%,55%), hsl(120,70%,55%), hsl(180,70%,55%), hsl(240,70%,55%), hsl(300,70%,55%), hsl(360,70%,55%))`
                        }}
                      />
                      <span className="color-preview" style={{ background: `hsl(${hue}, 70%, 55%)` }} />
                    </div>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Intensity</div>
                      <div className="set-row-desc">Control how strongly the tint is applied</div>
                    </div>
                    <div className="set-slider-row">
                      <input id="set-slider-2" name="set-slider-2"
                        type="range"
                        className="set-slider"
                        min={0}
                        max={100}
                        value={intensity}
                        onChange={e => { const n = Number(e.target.value); setIntensity(n); localStorage.setItem('plume-intensity', String(n)) }}
                      />
                      <span className="set-row-value set-slider-value">{intensity}%</span>
                    </div>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Reduce Transparency</div>
                      <div className="set-row-desc">Replace translucent surfaces with opaque backgrounds</div>
                    </div>
                    <Toggle on={reduceTransparency} onChange={() => { const n = !reduceTransparency; setReduceTransparency(n); localStorage.setItem('plume-reduce-transparency', n ? '1' : '0'); document.documentElement.setAttribute('data-reduce-transparency', n ? 'on' : 'off') }} />
                  </div>
                </div>

                <div className="set-section-label">Typography</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">UI Font Size</div>
                      <div className="set-row-desc">Font size for the Plume user interface</div>
                    </div>
                    <div className="set-stepper">
                      <button type="button" className="set-stepper-btn" onClick={() => setUiFontSize(s => { const n = Math.max(10, s - 1); localStorage.setItem('plume-ui-font-size', String(n)); return n })}>−</button>
                      <span className="set-stepper-val">{uiFontSize}</span>
                      <button type="button" className="set-stepper-btn" onClick={() => setUiFontSize(s => { const n = Math.min(24, s + 1); localStorage.setItem('plume-ui-font-size', String(n)); return n })}>+</button>
                    </div>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Code Font Size</div>
                      <div className="set-row-desc">Font size for code editors and diffs</div>
                    </div>
                    <div className="set-stepper">
                      <button type="button" className="set-stepper-btn" onClick={() => setCodeFontSize(s => { const n = Math.max(8, s - 1); localStorage.setItem('plume-code-font-size', String(n)); return n })}>−</button>
                      <span className="set-stepper-val">{codeFontSize}</span>
                      <button type="button" className="set-stepper-btn" onClick={() => setCodeFontSize(s => { const n = Math.min(24, s + 1); localStorage.setItem('plume-code-font-size', String(n)); return n })}>+</button>
                    </div>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">UI Font Family</div>
                      <div className="set-row-desc">Override the Plume user interface typeface</div>
                    </div>
                    <select id="set-select-1" name="set-select-1" className="set-select" value={uiFontFamily} onChange={e => { setUiFontFamily(e.target.value); localStorage.setItem('plume-ui-font-family', e.target.value) }}>
                      <option value="dm-sans">DM Sans (default)</option>
                      <option value="system">System font</option>
                      <option value="inter">Inter</option>
                      <option value="system-ui">System UI</option>
                      <option value="serif">Serif</option>
                    </select>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Code Font Family</div>
                      <div className="set-row-desc">Override the font for code editors and diffs</div>
                    </div>
                    <select id="set-select-2" name="set-select-2" className="set-select" value={codeFontFamily} onChange={e => { setCodeFontFamily(e.target.value); localStorage.setItem('plume-code-font-family', e.target.value) }}>
                      <option value="system-mono">System monospace</option>
                      <option value="jetbrains">JetBrains Mono</option>
                      <option value="fira">Fira Code</option>
                      <option value="cascadia">Cascadia Code</option>
                    </select>
                  </div>
                  <div className="set-diff-preview">
                    <div className="set-diff-line del"><span className="set-diff-ln">1</span><code>return a + b;</code></div>
                    <div className="set-diff-line add"><span className="set-diff-ln">1</span><code>const result = a + b;</code></div>
                    <div className="set-diff-line add"><span className="set-diff-ln">2</span><code>return result;</code></div>
                  </div>
                </div>

                <div className="set-section-label">High Contrast</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Follow System High Contrast</div>
                      <div className="set-row-desc">Switch to a high contrast theme when your OS is in a high contrast mode</div>
                    </div>
                    <Toggle on={followHighContrast} onChange={() => { const n = !followHighContrast; setFollowHighContrast(n); localStorage.setItem('plume-follow-hc', n ? '1' : '0') }} />
                  </div>
                </div>

                <div className="set-section-label">Motion</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Reduce Motion</div>
                      <div className="set-row-desc">Minimize interface animations. System follows your OS preference.</div>
                    </div>
                    <select id="set-select-3" name="set-select-3" className="set-select" value={reduceMotion} onChange={e => { setReduceMotion(e.target.value); localStorage.setItem('plume-reduce-motion', e.target.value) }}>
                      <option value="system">System</option>
                      <option value="on">On</option>
                      <option value="off">Off</option>
                    </select>
                  </div>
                </div>

                <div className="set-section-label">Fun</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Give the Agent a Confetti Cannon</div>
                      <div className="set-row-desc">Allow the agent to celebrate with a shower of confetti</div>
                    </div>
                    <Toggle on={confetti} onChange={() => { const n = !confetti; setConfetti(n); localStorage.setItem('plume-confetti', n ? '1' : '0') }} />
                  </div>
                </div>

                <div className="set-section-label">Privacy</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Hide Email Address</div>
                      <div className="set-row-desc">Partially mask your email address in the Plume user interface</div>
                    </div>
                    <Toggle on={hideEmail} onChange={() => { const n = !hideEmail; setHideEmail(n); localStorage.setItem('plume-hide-email', n ? '1' : '0') }} />
                  </div>
                </div>
              </>
            )}

            {tab === 'profile' && (
              <>
                <div className="set-section-label">Account</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Display name</div>
                      <div className="set-row-desc">Shown in chats and commit authorship</div>
                    </div>
                    <input id="set-input" name="set-input" className="set-input" value={displayName} onChange={e => {
                      const value = e.target.value
                      setDisplayName(value)
                      localStorage.setItem('plume-display-name', value)
                      if (value.trim()) {
                        localStorage.setItem('plume-user', value.trim())
                        onProfileChange?.(value.trim())
                      }
                    }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Email</div>
                      <div className="set-row-desc">Used for Git commits and notifications</div>
                    </div>
                    <input id="you-example-com" name="you-example-com" className="set-input" type="email" placeholder="you@example.com" value={email} onChange={e => { setEmail(e.target.value); localStorage.setItem('plume-email', e.target.value) }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Avatar</div>
                      <div className="set-row-desc">{avatarMsg || 'Profile image across the workspace'}</div>
                    </div>
                    <div className="set-row-right">
                      {avatarUrl && <img src={avatarUrl} alt="Avatar" className="set-avatar-preview" />}
                      <button className="set-btn" onClick={() => avatarFileRef.current?.click()}>Upload</button>
                      {avatarUrl && <button className="set-btn set-btn-danger" onClick={removeAvatar}>Remove</button>}
                    </div>
                    <input id="set-file-hidden" name="set-file-hidden" ref={avatarFileRef} type="file" accept="image/*" className="set-file-hidden" onChange={handleAvatarFile} />
                  </div>
                </div>
              </>
            )}

            {tab === 'plan' && (
              <>
                <div className="set-section-label">Subscription</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Current plan</div>
                      <div className="set-row-desc">Billing is not connected in this local build.</div>
                    </div>
                    <div className="set-row-right">
                      <span className="set-row-value">{plan === 'pro' ? 'Pro' : 'Free'}</span>
                      <button className="set-btn set-btn-accent" onClick={() => setUpgradeOpen(true)}>{plan === 'pro' ? 'Manage' : 'Upgrade'}</button>
                    </div>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Messages this month</div>
                      <div className="set-row-desc">Resets on the 1st</div>
                    </div>
                    <div className="set-row-right"><span className="set-row-value">Unavailable</span></div>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Token usage</div>
                      <div className="set-row-desc">Input + output across all models</div>
                    </div>
                    <div className="set-row-right"><span className="set-row-value">Unavailable</span></div>
                  </div>
                </div>
                {planUpgradeMsg && <p className="set-hint">{planUpgradeMsg}</p>}
                <div className="set-section-label">Billing</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Payment method</div>
                      <div className="set-row-desc">Payment processing is not configured. Card details are not collected or stored.</div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {tab === 'agents' && (
              <>
                <div className="set-section-label">Conversation</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Submit with Ctrl + Enter</div>
                      <div className="set-row-desc">Ctrl+Enter submits chat, Enter inserts a newline, and primary actions move to Ctrl+Alt+Enter</div>
                    </div>
                    <Toggle on={ctrlEnterSubmit} onChange={() => { const n = !ctrlEnterSubmit; setCtrlEnterSubmit(n); localStorage.setItem('plume-ctrl-enter', n ? '1' : '0') }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Default Environment</div>
                      <div className="set-row-desc">Where new agents start by default</div>
                    </div>
                    <div className="set-row-right">
                      <select id="set-select-4" name="set-select-4" className="set-select" value={defaultEnv} onChange={e => { setDefaultEnv(e.target.value); localStorage.setItem('plume-default-env', e.target.value) }}>
                        <option value="last-used">Last Used</option>
                        <option value="workspace">Workspace</option>
                        <option value="repo">Repository root</option>
                      </select>
                    </div>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Default Model</div>
                      <div className="set-row-desc">What model new agents use by default</div>
                    </div>
                    <div className="set-row-right">
                      <select id="set-select-5" name="set-select-5" className="set-select" value={model} onChange={e => setModel(e.target.value)}>
                        <option value="auto">Auto</option>
                        <option value="cursor-default">Cursor Default</option>
                        {DEFAULT_MODELS.map(m => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="set-section-label">Queue</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">New Messages</div>
                      <div className="set-row-desc">Choose the default behavior of messages sent while Agent is working</div>
                    </div>
                    <select id="set-select-6" name="set-select-6" className="set-select" value={queueNew} onChange={e => { setQueueNew(e.target.value); localStorage.setItem('plume-queue-new', e.target.value) }}>
                      <option value="queue">Queue</option>
                      <option value="interrupt">Interrupt</option>
                      <option value="ignore">Ignore</option>
                    </select>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Manually Sent Messages from Queue</div>
                      <div className="set-row-desc">Choose the default behavior of messages sent from the queue</div>
                    </div>
                    <select id="set-select-7" name="set-select-7" className="set-select" value={queueManual} onChange={e => { setQueueManual(e.target.value); localStorage.setItem('plume-queue-manual', e.target.value) }}>
                      <option value="interrupt">Interrupt</option>
                      <option value="queue">Queue</option>
                    </select>
                  </div>
                </div>

                <div className="set-section-label">Agent Autocomplete</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Agent Autocomplete</div>
                      <div className="set-row-desc">Contextual suggestions while prompting Agent</div>
                    </div>
                    <Toggle on={agentAutocomplete} onChange={() => { const n = !agentAutocomplete; setAgentAutocomplete(n); localStorage.setItem('plume-agent-autocomplete', n ? '1' : '0') }} />
                  </div>
                </div>

                <div className="set-section-label">Transitions</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Auto-Approve Mode Transitions</div>
                      <div className="set-row-desc">Allow agent to switch to modes like Plan or Debug without asking. When off, Cursor asks first, but skips if unanswered within 15 seconds</div>
                    </div>
                    <Toggle on={autoApproveModes} onChange={() => { const n = !autoApproveModes; setAutoApproveModes(n); localStorage.setItem('plume-auto-approve-modes', n ? '1' : '0') }} />
                  </div>
                </div>

                <div className="set-section-label">Voice</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Voice Submit Keywords</div>
                      <div className="set-row-desc">Custom words that submit a voice prompt. Spaces and punctuation are ignored.</div>
                    </div>
                    <input id="set-input-1" name="set-input-1" className="set-input" value={voiceKeywords} onChange={e => { setVoiceKeywords(e.target.value); localStorage.setItem('plume-voice-keywords', e.target.value) }} />
                  </div>
                </div>

                <div className="set-section-label">Third-Party</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Third-Party Imports</div>
                      <div className="set-row-desc">Include Third-Party Plugins, Skills, and Other Configs</div>
                    </div>
                    <Toggle on={thirdPartyImports} onChange={() => { const n = !thirdPartyImports; setThirdPartyImports(n); localStorage.setItem('plume-third-party-imports', n ? '1' : '0') }} />
                  </div>
                </div>
              </>
            )}

            {tab === 'cloud-agents' && (
              <>
                <div className="set-section-label">Cloud runners</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Enable cloud agents</div>
                      <div className="set-row-desc">Run long tasks on remote workers</div>
                    </div>
                    <Toggle on={cloudAgentsEnabled} onChange={() => { const n = !cloudAgentsEnabled; setCloudAgentsEnabled(n); localStorage.setItem('plume-cloud-agents', n ? '1' : '0') }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Region</div>
                      <div className="set-row-desc">Preferred cloud execution region</div>
                    </div>
                    <select id="set-select-8" name="set-select-8" className="set-select" value={cloudRegion} onChange={e => { setCloudRegion(e.target.value); localStorage.setItem('plume-cloud-region', e.target.value) }}>
                      <option value="auto">Auto</option>
                      <option value="us-east">US East</option>
                      <option value="eu-west">EU West</option>
                      <option value="ap-south">AP South</option>
                    </select>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Idle timeout</div>
                      <div className="set-row-desc">Stop cloud sessions after inactivity</div>
                    </div>
                    <select id="set-select-9" name="set-select-9" className="set-select" value={cloudIdle} onChange={e => { setCloudIdle(e.target.value); localStorage.setItem('plume-cloud-idle', e.target.value) }}>
                      <option value="5">5 min</option>
                      <option value="15">15 min</option>
                      <option value="60">1 hour</option>
                    </select>
                  </div>
                </div>

                <div className="set-section-label">AI Providers</div>
                <div className="set-group">
                  {AI_ENGINES.map(engine => {
                    const enabled = enabledEngines.includes(engine.id)
                    return (
                      <div
                        key={engine.id}
                        className={`set-row engine-row ${!engine.available ? 'unavailable' : ''}`}
                        onClick={() => engine.available && toggleEngine(engine.id)}
                        style={{ cursor: engine.available ? 'pointer' : 'default' }}
                      >
                        <div className="engine-icon-wrap">
                          <EngineIcon engine={engine.icon} size={18} />
                        </div>
                        <div className="set-row-text">
                          <div className="set-row-title">{engine.name}</div>
                          <div className="set-row-desc">{engine.description}</div>
                        </div>
                        <div className="set-row-right">
                          <span className="set-row-value">{engine.models} models</span>
                          <Toggle
                            on={enabled}
                            disabled={!engine.available}
                            onChange={() => toggleEngine(engine.id)}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
                <p className="set-hint">{activeCount} engines active — {activeModels} models available</p>
              </>
            )}

            {tab === 'models' && (
              <>
                <div className="set-section-label">Task Models</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Explore Subagent Model</div>
                      <div className="set-row-desc">Choose a model or use the cost- and availability-aware default</div>
                    </div>
                    <div className="set-row-right">
                      <select id="set-select-10" name="set-select-10"
                        className="set-select"
                        value={subagentModel}
                        onChange={e => { setSubagentModel(e.target.value); localStorage.setItem('plume-subagent-model', e.target.value) }}
                      >
                        <option value="default">Default</option>
                        <option value="auto">Auto</option>
                        {DEFAULT_MODELS.map(m => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                      <button type="button" className="set-icon-btn" title="What is this?">
                        <HelpCircle size={14} />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="set-models-panel">
                  <div className="set-models-toolbar">
                    <div className="set-models-search-wrap">
                      <Search size={13} className="set-models-search-icon" />
                      <input id="add-or-search-model" name="add-or-search-model"
                        className="set-models-search"
                        placeholder="Add or search model"
                        value={modelSearch}
                        onChange={e => setModelSearch(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="set-icon-btn"
                      title="Refresh models"
                      onClick={() => setModelSearch('')}
                    >
                      <RotateCw size={14} />
                    </button>
                  </div>

                  <div className="set-models-list">
                    {(() => {
                      const q = modelSearch.trim().toLowerCase()
                      const matched = PLUME_MODELS.filter(m =>
                        !q || m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)
                      )
                      const selected = matched.filter(m => modelPickerIds.includes(m.id))
                      const unselected = matched.filter(m => !modelPickerIds.includes(m.id))
                      const list = q
                        ? matched
                        : showAllModels
                          ? [...selected, ...unselected]
                          : [...selected, ...unselected].slice(0, 12)
                      return list.map(m => {
                        const on = modelPickerIds.includes(m.id)
                        return (
                          <div key={`${m.id}-${m.name}`} className="set-model-row">
                            <span className="set-model-name">
                              {m.name}
                              {m.dailyLimit != null && (
                                <span className="set-model-daily">{m.dailyLimit}/day</span>
                              )}
                            </span>
                            <div className="set-model-actions">
                              {on && (
                                <button
                                  type="button"
                                  className="set-icon-btn set-model-delete"
                                  title="Remove from picker"
                                  onClick={() => toggleModelInPicker(m.id)}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                              <Toggle on={on} onChange={() => toggleModelInPicker(m.id)} />
                            </div>
                          </div>
                        )
                      })
                    })()}
                  </div>

                  {!modelSearch.trim() && PLUME_MODELS.length > 12 && (
                    <button
                      type="button"
                      className="set-models-viewall"
                      onClick={() => setShowAllModels(v => !v)}
                    >
                      {showAllModels ? 'Show Fewer Models' : 'View All Models'}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  className="set-api-keys"
                  onClick={() => setApiKeysOpen(v => !v)}
                >
                  <ChevronRight size={14} className={apiKeysOpen ? 'open' : ''} />
                  <span>API Keys</span>
                </button>
                {apiKeysOpen && (
                  <div className="set-group">
                    <div className="set-row">
                      <div className="set-row-text">
                        <div className="set-row-title">OpenRouter API Key</div>
                        <div className="set-row-desc">Optional — unlocks non-free models</div>
                      </div>
                      <input id="sk-or" name="sk-or" className="set-input" type="password" placeholder="sk-or-…" value={openRouterKey} onChange={e => { setOpenRouterKey(e.target.value); localStorage.setItem('plume-openrouter-key', e.target.value) }} />
                    </div>
                    <div className="set-row">
                      <div className="set-row-text">
                        <div className="set-row-title">Groq API Key</div>
                        <div className="set-row-desc">Optional — higher rate limits</div>
                      </div>
                      <input id="gsk" name="gsk" className="set-input" type="password" placeholder="gsk_…" value={groqKey} onChange={e => { setGroqKey(e.target.value); localStorage.setItem('plume-groq-key', e.target.value) }} />
                    </div>
                  </div>
                )}
              </>
            )}

            {tab === 'git-prs' && (
              <>
                <div className="set-section-label">Git</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Default branch</div>
                      <div className="set-row-desc">Branch for new repositories</div>
                    </div>
                    <input id="set-input-2" name="set-input-2" className="set-input" value={gitDefaultBranch} onChange={e => { setGitDefaultBranch(e.target.value); localStorage.setItem('plume-git-default-branch', e.target.value) }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Auto-stage on save</div>
                      <div className="set-row-desc">Stage modified files when saving in editor</div>
                    </div>
                    <Toggle on={gitAutoStage} onChange={() => { const n = !gitAutoStage; setGitAutoStage(n); localStorage.setItem('plume-git-autostage', n ? '1' : '0') }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Sign commits</div>
                      <div className="set-row-desc">GPG/SSH sign commits when key is configured</div>
                    </div>
                    <Toggle on={gitSignCommits} onChange={() => { const n = !gitSignCommits; setGitSignCommits(n); localStorage.setItem('plume-git-sign', n ? '1' : '0') }} />
                  </div>
                </div>
                <div className="set-section-label">Pull requests</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Auto-draft PR description</div>
                      <div className="set-row-desc">Generate PR body from branch diff</div>
                    </div>
                    <Toggle on={gitAutoDraftPr} onChange={() => { const n = !gitAutoDraftPr; setGitAutoDraftPr(n); localStorage.setItem('plume-git-auto-draft-pr', n ? '1' : '0') }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Default PR target</div>
                      <div className="set-row-desc">Base branch for new pull requests</div>
                    </div>
                    <select id="set-select-11" name="set-select-11" className="set-select" value={gitPrTarget} onChange={e => { setGitPrTarget(e.target.value); localStorage.setItem('plume-git-pr-target', e.target.value) }}>
                      <option value="main">main</option>
                      <option value="develop">develop</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            {tab === 'worktrees' && (
              <>
                <div className="set-section-label">Worktrees</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Worktree root</div>
                      <div className="set-row-desc">Directory where linked worktrees are created</div>
                    </div>
                    <input id="set-input-3" name="set-input-3" className="set-input" value={worktreeRoot} onChange={e => { setWorktreeRoot(e.target.value); localStorage.setItem('plume-worktree-root', e.target.value) }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Auto-cleanup merged</div>
                      <div className="set-row-desc">Remove worktrees after branch merge</div>
                    </div>
                    <Toggle on={worktreeAutoCleanup} onChange={() => { const n = !worktreeAutoCleanup; setWorktreeAutoCleanup(n); localStorage.setItem('plume-worktree-autocleanup', n ? '1' : '0') }} />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Isolate node_modules</div>
                      <div className="set-row-desc">Install deps separately per worktree</div>
                    </div>
                    <Toggle on={worktreeIsolateNm} onChange={() => { const n = !worktreeIsolateNm; setWorktreeIsolateNm(n); localStorage.setItem('plume-worktree-isolate-nm', n ? '1' : '0') }} />
                  </div>
                </div>
              </>
            )}

            {tab === 'browser-network' && (
              <>
                <div className="set-section-label">Browser</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Browser engine</div>
                      <div className="set-row-desc">Used for preview and web automation</div>
                    </div>
                    <select id="set-select-12" name="set-select-12"
                      className="set-select"
                      value={browserEngine}
                      onChange={e => { setBrowserEngine(e.target.value); localStorage.setItem('plume-browser-engine', e.target.value) }}
                    >
                      <option value="system">System default</option>
                      <option value="chrome">Chrome</option>
                      <option value="edge">Edge</option>
                      <option value="firefox">Firefox</option>
                    </select>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Open external links in</div>
                      <div className="set-row-desc">Where target=_blank and docs links open</div>
                    </div>
                    <select id="set-select-13" name="set-select-13"
                      className="set-select"
                      value={externalLinks}
                      onChange={e => { setExternalLinks(e.target.value); localStorage.setItem('plume-external-links', e.target.value) }}
                    >
                      <option value="system">System browser</option>
                      <option value="app">In-app</option>
                    </select>
                  </div>
                </div>
                <div className="set-section-label">Network</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Proxy</div>
                      <div className="set-row-desc">HTTP(S) proxy for API and package traffic</div>
                    </div>
                    <select id="set-select-14" name="set-select-14"
                      className="set-select"
                      value={proxyMode}
                      onChange={e => { setProxyMode(e.target.value); localStorage.setItem('plume-proxy-mode', e.target.value) }}
                    >
                      <option value="none">None</option>
                      <option value="system">System proxy</option>
                      <option value="custom">Custom…</option>
                    </select>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Allow local network</div>
                      <div className="set-row-desc">Permit requests to localhost and LAN</div>
                    </div>
                    <Toggle
                      on={localNetwork}
                      onChange={() => { const n = !localNetwork; setLocalNetwork(n); localStorage.setItem('plume-local-network', n ? '1' : '0') }}
                    />
                  </div>
                </div>
              </>
            )}

            {tab === 'code-intelligence' && (
              <>
                <div className="set-section-label">Code Intelligence</div>

                <div className="set-sub-label">Codebase</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Index Repositories for Instant Grep</div>
                      <div className="set-row-desc">Automatically index repositories to speed up Grep searches. All data is stored locally.</div>
                    </div>
                    <Toggle
                      on={indexRepos}
                      onChange={() => { const n = !indexRepos; setIndexRepos(n); localStorage.setItem('plume-index-repos', n ? '1' : '0') }}
                    />
                  </div>
                </div>

                <div className="set-sub-label">Ignore Files</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Hierarchical Plume Ignore</div>
                      <div className="set-row-desc">Apply .plumeignore files to all subdirectories. Changing this setting requires restarting Plume.</div>
                    </div>
                    <Toggle
                      on={hierarchicalIgnore}
                      onChange={() => { const n = !hierarchicalIgnore; setHierarchicalIgnore(n); localStorage.setItem('plume-hierarchical-ignore', n ? '1' : '0') }}
                    />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Ignore Symlinks in Plume Ignore Search</div>
                      <div className="set-row-desc">Use with caution. Skip symlinks during .plumeignore file discovery. Enable only when all .plumeignore files are reachable without symlinks. Changing this setting requires restarting Plume.</div>
                    </div>
                    <Toggle
                      on={ignoreSymlinks}
                      onChange={() => { const n = !ignoreSymlinks; setIgnoreSymlinks(n); localStorage.setItem('plume-ignore-symlinks', n ? '1' : '0') }}
                    />
                  </div>
                </div>

                <div className="set-sub-label">LSP</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Enable LSPs</div>
                      <div className="set-row-desc">Enable language server by default to provide code intelligence in workspaces</div>
                    </div>
                    <Toggle
                      on={enableLsps}
                      onChange={() => { const n = !enableLsps; setEnableLsps(n); localStorage.setItem('plume-enable-lsps', n ? '1' : '0') }}
                    />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Enable LSPs for Worktrees</div>
                      <div className="set-row-desc">Enable language server by default to provide code intelligence in agent worktree workspaces</div>
                    </div>
                    <Toggle
                      on={lspWorktrees}
                      onChange={() => { const n = !lspWorktrees; setLspWorktrees(n); localStorage.setItem('plume-lsp-worktrees', n ? '1' : '0') }}
                    />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Maximum Local LSP Workspaces</div>
                      <div className="set-row-desc">Maximum local workspaces that can run language servers at the same time</div>
                    </div>
                    <input id="set-input-4" name="set-input-4"
                      className="set-input set-input-num"
                      type="number"
                      min={1}
                      max={16}
                      value={maxLocalLsp}
                      onChange={e => { setMaxLocalLsp(e.target.value); localStorage.setItem('plume-max-local-lsp', e.target.value) }}
                    />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Maximum Remote LSP Workspaces</div>
                      <div className="set-row-desc">Maximum remote workspaces that can run language servers at the same time</div>
                    </div>
                    <input id="set-input-5" name="set-input-5"
                      className="set-input set-input-num"
                      type="number"
                      min={1}
                      max={16}
                      value={maxRemoteLsp}
                      onChange={e => { setMaxRemoteLsp(e.target.value); localStorage.setItem('plume-max-remote-lsp', e.target.value) }}
                    />
                  </div>
                </div>
              </>
            )}

            {tab === 'docs' && (
              <>
                <div className="set-section-label">Documentation</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Getting started</div>
                      <div className="set-row-desc">Setup, first chat, and keyboard basics</div>
                    </div>
                    <button className="set-btn" onClick={() => setDocViewer('start')}>Open</button>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Agent modes</div>
                      <div className="set-row-desc">Chat, Code, Debug, Plan, and tool use</div>
                    </div>
                    <button className="set-btn" onClick={() => setDocViewer('modes')}>Open</button>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Model providers</div>
                      <div className="set-row-desc">Engines, keys, and free model catalog</div>
                    </div>
                    <button className="set-btn" onClick={() => setDocViewer('models')}>Open</button>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Shortcuts reference</div>
                      <div className="set-row-desc">Full keyboard map</div>
                    </div>
                    <button className="set-btn" onClick={() => { setDocOpenMsg('Shortcuts — see the Shortcuts tab'); setTimeout(() => setDocOpenMsg(''), 2500) }}>Open</button>
                  </div>
                </div>
                {docOpenMsg && <p className="set-hint">{docOpenMsg}</p>}
              </>
            )}

            {tab === 'memory' && (
              <>
                <div className="set-section-label">Memory</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Enable Memory</div>
                      <div className="set-row-desc">Store facts and conversation summaries so Plume can remember context</div>
                    </div>
                    <Toggle
                      on={memoryEnabled}
                      onChange={() => {
                        const n = !memoryEnabled
                        setMemoryEnabled(n)
                        localStorage.setItem('plume-memory-enabled', n ? '1' : '0')
                      }}
                    />
                  </div>
                </div>

                {memoryEnabled && (
                  <>
                    <div className="set-section-label">Add Memory</div>
                    <div className="memory-add">
                      <select id="set-select-15" name="set-select-15" className="set-select" value={newMemoryType} onChange={e => setNewMemoryType(e.target.value)}>
                        <option value="fact">Fact</option>
                        <option value="preference">Preference</option>
                        <option value="summary">Summary</option>
                      </select>
                      <input id="what-should-plume-remember" name="what-should-plume-remember"
                        className="set-input"
                        placeholder="What should Plume remember?"
                        value={newMemoryContent}
                        onChange={e => setNewMemoryContent(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') void addMemory() }}
                      />
                      <button type="button" className="memory-add-btn" onClick={() => void addMemory()} disabled={!newMemoryContent.trim()}>
                        <Plus size={13} />
                      </button>
                    </div>
                  </>
                )}

                {memoryEnabled && memoryEntries.length > 0 && (
                  <>
                    <div className="set-section-label">Stored Memories</div>
                    <div className="memory-panel">
                      <button type="button" className="memory-clear-btn" onClick={clearAllMemory}>Clear all memories</button>
                      <div className="memory-list">
                        {memoryEntries.map(entry => (
                          <div key={entry.id} className={`memory-entry memory-${entry.type}`}>
                            <div className="memory-entry-header">
                              <span className="memory-type-badge">{entry.type}</span>
                              <span className="memory-date">{new Date(entry.createdAt).toLocaleDateString()}</span>
                              <button type="button" className="memory-delete-btn" aria-label="Delete memory" onClick={() => removeMemory(entry.id)}><Trash2 size={12} /></button>
                            </div>
                            {editingId === entry.id ? (
                              <div className="memory-edit">
                                <input id="memory-edit-input" name="memory-edit-input" className="memory-edit-input" value={editContent} onChange={e => setEditContent(e.target.value)} />
                                <button className="memory-save-btn" onClick={async () => {
                                  try {
                                    const user = localStorage.getItem('plume-user') || 'default';
                                    const saveRes = await fetch(`${API_BASE}/api/memory/${encodeURIComponent(user)}/${encodeURIComponent(entry.id)}`, {
                                      method: 'PUT',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({ content: editContent })
                                    });
                                    if (!saveRes.ok) throw new Error(`Could not update memory (${saveRes.status})`)
                                    setEditingId(null);
                                    const reloadRes = await fetch(`${API_BASE}/api/memory/${encodeURIComponent(user)}`);
                                    if (!reloadRes.ok) throw new Error(`Could not reload memories (${reloadRes.status})`)
                                    const data = await reloadRes.json();
                                    setMemoryEntries(Array.isArray(data.entries) ? data.entries : []);
                                    setMemoryError('')
                                  } catch (e) {
                                    console.error('Failed to save memory:', e);
                                    setMemoryError(e instanceof Error ? e.message : 'Failed to save memory')
                                  }
                                }}><Save size={12} /></button>
                              </div>
                            ) : (
                              <div className="memory-content" onClick={() => { setEditingId(entry.id); setEditContent(entry.content) }}>
                                {entry.content}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
                {memoryError && <p className="set-hint" role="alert">{memoryError}</p>}

              </>
            )}

            {tab === 'voice' && (
              <>
                <div className="voice-showcase">
                  <div className="voice-orb-wrap">
                    <VoiceWaveCanvas seed={voiceIndex} playing={voiceTesting} />
                  </div>

                  <div className="voice-center-block">
                    <button
                      type="button"
                      className="voice-nav-btn voice-nav-prev"
                      aria-label="Previous voice"
                      onClick={() => selectVoice(voiceIndex - 1)}
                    >
                      <ChevronLeft size={20} />
                    </button>

                    <div className="voice-center-inner">
                      <p className="voice-name">{activeVoice.label}</p>
                      <p className="voice-tagline">{activeVoice.tagline}</p>
                      <div className="voice-dots" role="radiogroup" aria-label="Voice">
                        {VOICE_MODELS.map((v, i) => (
                          <button
                            key={v.id}
                            type="button"
                            role="radio"
                            aria-checked={i === voiceIndex}
                            aria-label={v.label}
                            className={`voice-dot ${i === voiceIndex ? 'active' : ''}`}
                            onClick={() => selectVoice(i)}
                          >
                            <span className="sr-only">{v.tagline}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="voice-nav-btn voice-nav-next"
                      aria-label="Next voice"
                      onClick={() => selectVoice(voiceIndex + 1)}
                    >
                      <ChevronRight size={20} />
                    </button>
                  </div>

                  {voiceTestMsg && <p className="set-hint voice-error">{voiceTestMsg}</p>}
                </div>

                <div className="set-section-label">Voice engine</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Engine</div>
                      <div className="set-row-desc">Edge is free (Microsoft neural voices, no API key). ElevenLabs uses your own API key through the local backend.</div>
                    </div>
                    <select
                      id="voice-engine"
                      name="voice-engine"
                      className="set-select"
                      value={ttsEngineId}
                      onChange={e => {
                        const v = e.target.value as TtsEngine
                        setTtsEngineId(v)
                        setTtsEngine(v)
                      }}
                    >
                      <option value="edge">Edge (free)</option>
                      <option value="elevenlabs">ElevenLabs</option>
                    </select>
                  </div>
                  {ttsEngineId === 'edge' && (
                    <div className="set-row">
                      <div className="set-row-text">
                        <div className="set-row-title">Edge voice</div>
                        <div className="set-row-desc">
                          {edgeVoices.length ? `${edgeVoices.length} free neural voices` : 'Loading voices…'}
                        </div>
                      </div>
                      <select
                        id="voice-edge"
                        name="voice-edge"
                        className="set-select"
                        value={edgeVoice}
                        onChange={e => {
                          setEdgeVoiceState(e.target.value)
                          setEdgeVoiceId(e.target.value)
                        }}
                      >
                        {!edgeVoices.length && <option value={edgeVoice}>{edgeVoice}</option>}
                        {edgeVoices.map(v => (
                          <option key={v.id} value={v.id}>{v.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {ttsEngineId === 'elevenlabs' && (
                      <div className="set-row">
                        <div className="set-row-text">
                          <div className="set-row-title">ElevenLabs voice</div>
                          <div className="set-row-desc">
                            {elConfigured === false
                              ? 'No API key on the server yet'
                              : elLoading
                                ? 'Loading voices…'
                                : elVoices.length
                                  ? `${elVoices.length} voices available`
                                  : 'Default voice'}
                          </div>
                        </div>
                        <select
                          id="voice-eleven"
                          name="voice-eleven"
                          className="set-select"
                          value={elVoiceId}
                          disabled={elLoading || !elVoices.length}
                          onChange={e => {
                            setElVoiceId(e.target.value)
                            setElevenVoiceId(e.target.value)
                          }}
                        >
                          {!elVoices.length && <option value="">{elConfigured === false ? 'Add ELEVEN_LABS_API_KEY' : 'Default voice'}</option>}
                          {elVoices.map(v => (
                            <option key={v.voice_id} value={v.voice_id}>{v.name}</option>
                          ))}
                        </select>
                      </div>
                  )}
                      {ttsEngineId === 'elevenlabs' && elMsg && <p className="set-hint voice-error">{elMsg}</p>}
                      {ttsEngineId === 'elevenlabs' && elConfigured === false && (
                        <p className="set-hint">Add ELEVEN_LABS_API_KEY to backend/.env, restart the backend, then reopen Settings.</p>
                      )}
                </div>

                <div className="set-section-label">Assistant</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Language</div>
                    </div>
                    <select
                      id="voice-language"
                      name="voice-language"
                      className="set-select"
                      value={voiceLanguage}
                      onChange={e => {
                        setVoiceLanguage(e.target.value)
                        localStorage.setItem('plume-voice-lang', e.target.value)
                      }}
                    >
                      <option value="auto">Auto-detect</option>
                      <option value="en">English</option>
                      <option value="hi">Hindi</option>
                      <option value="es">Spanish</option>
                      <option value="fr">French</option>
                      <option value="de">German</option>
                      <option value="ja">Japanese</option>
                    </select>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Enable Voice Assistant</div>
                      <div className="set-row-desc">Speak replies aloud with the selected engine (Edge / ElevenLabs)</div>
                    </div>
                    <Toggle
                      on={voiceAssistant}
                      onChange={() => {
                        const n = !voiceAssistant
                        setVoiceAssistant(n)
                        localStorage.setItem('plume-voice-assistant', n ? '1' : '0')
                      }}
                    />
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Auto-play new replies</div>
                      <div className="set-row-desc">Play TTS as soon as a message finishes</div>
                    </div>
                    <Toggle
                      on={voiceAutoPlay}
                      onChange={() => {
                        const n = !voiceAutoPlay
                        setVoiceAutoPlay(n)
                        localStorage.setItem('plume-voice-autoplay', n ? '1' : '0')
                      }}
                    />
                  </div>
                </div>
                <p className="set-hint">Active voice: {activeVoice.label} · {activeVoice.gender} · Powered by Plume</p>
              </>
            )}

            {tab === 'shortcuts' && (
              <>
                <div className="set-section-label">Keyboard</div>
                <div className="set-group">
                  <div className="set-row"><div className="set-row-text"><div className="set-row-title">New chat</div></div><div className="set-row-right"><kbd>Ctrl</kbd><span className="kbd-sep">+</span><kbd>L</kbd></div></div>
                  <div className="set-row"><div className="set-row-text"><div className="set-row-title">Focus input</div></div><div className="set-row-right"><kbd>Ctrl</kbd><span className="kbd-sep">+</span><kbd>K</kbd></div></div>
                  <div className="set-row"><div className="set-row-text"><div className="set-row-title">Command palette</div></div><div className="set-row-right"><kbd>Ctrl</kbd><span className="kbd-sep">+</span><kbd>P</kbd></div></div>
                  <div className="set-row"><div className="set-row-text"><div className="set-row-title">Settings</div></div><div className="set-row-right"><kbd>Ctrl</kbd><span className="kbd-sep">+</span><kbd>,</kbd></div></div>
                  <div className="set-row"><div className="set-row-text"><div className="set-row-title">Toggle theme</div></div><div className="set-row-right"><kbd>Ctrl</kbd><span className="kbd-sep">+</span><kbd>Shift</kbd><span className="kbd-sep">+</span><kbd>D</kbd></div></div>
                  <div className="set-row"><div className="set-row-text"><div className="set-row-title">Send message</div></div><div className="set-row-right"><kbd>Enter</kbd></div></div>
                  <div className="set-row"><div className="set-row-text"><div className="set-row-title">New line</div></div><div className="set-row-right"><kbd>Shift</kbd><span className="kbd-sep">+</span><kbd>Enter</kbd></div></div>
                </div>
              </>
            )}

            {tab === 'about' && (
              <>
                <div className="set-section-label">Application</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Plume</div>
                      <div className="set-row-desc">AI coding assistant</div>
                    </div>
                    <div className="set-row-right"><span className="set-row-value">v2.0.0</span></div>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Backend</div>
                      <div className="set-row-desc">Local chat & tool server</div>
                    </div>
                    <div className="set-row-right"><span className="set-row-value">localhost:3001</span></div>
                  </div>
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">License</div>
                      <div className="set-row-desc">Free for personal use</div>
                    </div>
                    <div className="set-row-right"><span className="set-row-value">MIT</span></div>
                  </div>
                </div>
                <div className="set-section-label">Credits</div>
                <div className="set-group">
                  <div className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">Built with</div>
                      <div className="set-row-desc">OpenRouter, Groq, Gemini, Ollama</div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {avatarMsg && <div className="set-toast">{avatarMsg}</div>}
        {upgradeOpen && (
          <div className="set-overlay" onClick={() => setUpgradeOpen(false)}>
            <div className="set-modal" onClick={e => e.stopPropagation()}>
              <div className="set-modal-header">
                <div className="set-modal-title">Plume Pro</div>
                <button className="set-icon-btn" onClick={() => setUpgradeOpen(false)} aria-label="Close">×</button>
              </div>
              <div className="set-modal-body">
                <ul className="set-pro-list">
                  <li>Premium models (Gemini, OpenRouter, and more)</li>
                  <li>Unlimited Tab completions</li>
                  <li>Priority responses</li>
                  <li>Cloud agents and worktrees</li>
                </ul>
                <p className="set-modal-price"><strong>$10</strong> / month · billed monthly</p>
                <p className="set-hint">Billing is not configured in this build. No subscription or payment method can be created here.</p>
                {plan === 'pro' ? (
                  <div className="set-modal-actions">
                    <span className="set-row-value">Local plan value: Pro</span>
                    <button className="set-btn" onClick={() => setUpgradeOpen(false)}>Close</button>
                  </div>
                ) : (
                  <div className="set-modal-actions">
                    <button className="set-btn" onClick={() => setUpgradeOpen(false)}>Cancel</button>
                    <button className="set-btn set-btn-accent" disabled>Billing unavailable</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}


        {docViewer && (
          <div className="set-overlay" onClick={() => setDocViewer(null)}>
            <div className="set-modal set-modal-doc" onClick={e => e.stopPropagation()}>
              <div className="set-modal-header">
                <div className="set-modal-title">
                  {docViewer === 'start' ? 'Getting started' : docViewer === 'modes' ? 'Agent modes' : 'Model providers'}
                </div>
                <button className="set-icon-btn" onClick={() => setDocViewer(null)} aria-label="Close">×</button>
              </div>
              <div className="set-modal-body set-doc-body">
                {docViewer === 'start' && (
                  <>
                    <h3>Setup</h3>
                    <ol>
                      <li>Start the backend: <code>cd backend && npm run dev</code></li>
                      <li>Start the frontend: <code>cd frontend && npm run dev</code></li>
                      <li>Open <code>http://localhost:5173</code></li>
                      <li>Set provider keys in <code>backend/.env</code> (GROQ, GEMINI, OPENROUTER…)</li>
                    </ol>
                    <h3>First chat</h3>
                    <p>Type a message and press Enter (or Ctrl+Enter if enabled). Use <code>/help</code> for slash commands, <code>/new</code> for a new chat, <code>/model</code> to switch models.</p>
                    <h3>Keyboard basics</h3>
                    <ul>
                      <li><kbd>Ctrl</kbd>+<kbd>L</kbd> — New chat</li>
                      <li><kbd>Ctrl</kbd>+<kbd>K</kbd> — Focus input</li>
                      <li><kbd>Ctrl</kbd>+<kbd>P</kbd> — Command palette</li>
                      <li><kbd>Ctrl</kbd>+<kbd>,</kbd> — Settings</li>
                      <li><kbd>Tab</kbd> — Accept ghost suggestion</li>
                    </ul>
                  </>
                )}
                {docViewer === 'modes' && (
                  <>
                    <h3>Modes</h3>
                    <ul>
                      <li><strong>Chat</strong> — general Q&amp;A and conversation</li>
                      <li><strong>Code</strong> — write and edit code with tools</li>
                      <li><strong>Debug</strong> — investigate bugs and errors</li>
                      <li><strong>Plan</strong> — architecture and step-by-step plans</li>
                      <li><strong>Build</strong> — compile and run project tasks</li>
                    </ul>
                    <h3>Tool use</h3>
                    <p>Plume can run shell commands, read/write/edit files, list files, and use Git/GitHub when you allow tools in the Agents settings. Auto-approve can be enabled per mode.</p>
                    <h3>Queue behavior</h3>
                    <p>While an agent is working, new messages can queue, interrupt, or be ignored — set under Settings → Agents.</p>
                  </>
                )}
                {docViewer === 'models' && (
                  <>
                    <h3>Providers</h3>
                    <ul>
                      <li><strong>Gemini</strong> — free Google models</li>
                      <li><strong>OpenRouter</strong> — multi-provider catalog</li>
                      <li><strong>Groq</strong> — fast free Llama models</li>
                      <li><strong>Ollama</strong> — local models</li>
                    </ul>
                    <h3>Keys</h3>
                    <p>Add keys in <code>backend/.env</code>, or manage engines under Settings → Models. Auto priority picks gemini/openrouter/ollama first.</p>
                    <h3>Model picker</h3>
                    <p>Toggle which models appear in the picker under Settings → Models. <code>/model</code> switches the active model mid-chat.</p>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
    </div>
  )
}
