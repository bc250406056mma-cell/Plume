import { useEffect, useRef, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  MessageSquare, Code2, Bug, Bot, BookOpen, Target, Eye, GitBranch,
  FlaskConical, Hammer, RefreshCw, Shield, Zap, ChevronDown, Search, Sparkles,
} from 'lucide-react'

// ─── Mode catalog ─────────────────────────────────────────────────────────────
// Single source of truth for every mode in the app: switcher menu, mode pill,
// command palette, titles. Backend mode prompts live in prompts/<file>.md and
// are mapped server-side (backend/src/core/agent/prompts.ts MODE_FILES).

export interface ModeDef {
  id: string
  name: string
  desc: string
  iconId: string
  Icon: LucideIcon
  color: string
  group: 'General' | 'Build' | 'Analyze' | 'Operate'
  keywords: string
}

export const MODES: ModeDef[] = [
  { id: 'chat', name: 'Chat', iconId: 'message', desc: 'General conversation', Icon: MessageSquare, color: '#8b949e', group: 'General', keywords: 'baat puchho general simple talk' },
  { id: 'code', name: 'Code', iconId: 'code', desc: 'Write & execute code', Icon: Code2, color: '#3fb950', group: 'Build', keywords: 'code likho banao write implement coding function feature' },
  { id: 'debug', name: 'Debug', iconId: 'bug', desc: 'Find & fix bugs', Icon: Bug, color: '#f85149', group: 'Build', keywords: 'bug error fix crash debug exception' },
  { id: 'agent', name: 'Agent', iconId: 'bot', desc: 'Full autonomous mode', Icon: Bot, color: '#f0883e', group: 'General', keywords: 'autonomous sab kuch khud end to end whole task' },
  { id: 'explain', name: 'Explain', iconId: 'book', desc: 'Explain code/logic', Icon: BookOpen, color: '#58a6ff', group: 'Analyze', keywords: 'explain samjhao kaise karta hai walkthrough' },
  { id: 'plan', name: 'Plan', iconId: 'plan', desc: 'Plan architecture', Icon: Target, color: '#bc8cff', group: 'Analyze', keywords: 'plan roadmap architecture design steps strategy' },
  { id: 'review', name: 'Review', iconId: 'review', desc: 'Code review', Icon: Eye, color: '#7ee787', group: 'Analyze', keywords: 'review audit feedback improve comments' },
  { id: 'git', name: 'Git', iconId: 'git', desc: 'Git operations', Icon: GitBranch, color: '#8b949e', group: 'Operate', keywords: 'git commit push pull branch merge status log' },
  { id: 'test', name: 'Test', iconId: 'test', desc: 'Run tests', Icon: FlaskConical, color: '#39c5cf', group: 'Build', keywords: 'test testing jest unit spec coverage' },
  { id: 'build', name: 'Build', iconId: 'build', desc: 'Build/compile project', Icon: Hammer, color: '#d29922', group: 'Build', keywords: 'build compile bundle tsc vite npm' },
  { id: 'refactor', name: 'Refactor', iconId: 'refactor', desc: 'Refactor code', Icon: RefreshCw, color: '#a371f7', group: 'Build', keywords: 'refactor cleanup restructure rename tidy' },
  { id: 'security', name: 'Security', iconId: 'security', desc: 'Security audit', Icon: Shield, color: '#ff7b72', group: 'Analyze', keywords: 'security vulnerability owasp secrets audit xss' },
  { id: 'performance', name: 'Performance', iconId: 'performance', desc: 'Optimize performance', Icon: Zap, color: '#ffa657', group: 'Analyze', keywords: 'performance optimize speed slow fast memory' },
]

export const GROUP_ORDER = ['General', 'Build', 'Analyze', 'Operate'] as const

export function getModeIcon(iconId: string, size = 14) {
  switch (iconId) {
    case 'message': return <MessageSquare size={size} />
    case 'code': return <Code2 size={size} />
    case 'bug': return <Bug size={size} />
    case 'bot': return <Bot size={size} />
    case 'book': return <BookOpen size={size} />
    case 'plan': return <Target size={size} />
    case 'review': return <Eye size={size} />
    case 'git': return <GitBranch size={size} />
    case 'test': return <FlaskConical size={size} />
    case 'build': return <Hammer size={size} />
    case 'refactor': return <RefreshCw size={size} />
    case 'security': return <Shield size={size} />
    case 'performance': return <Zap size={size} />
    default: return <MessageSquare size={size} />
  }
}

export const modeMeta = (id: string): ModeDef => MODES.find(m => m.id === id) || MODES[0]
export const modeName = (id: string): string => modeMeta(id).name
export const modeColor = (id: string): string => modeMeta(id).color

// ─── Fully-featured mode switcher (button + searchable, keyboard-driven menu) ─

export function ModeSwitcher({ mode, onChange, autoMode, open, setOpen }: {
  mode: string
  onChange: (id: string) => void
  autoMode?: boolean
  open: boolean
  setOpen: (v: boolean) => void
}) {
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const wrapRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  // Close when clicking anywhere outside the switcher
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open, setOpen])

  // Fresh filter + focus the search box every time the menu opens
  useEffect(() => {
    if (open) {
      setQ('')
      setHi(0)
      const t = setTimeout(() => searchRef.current?.focus(), 0)
      return () => clearTimeout(t)
    }
  }, [open])

  const active = modeMeta(mode)
  const needle = q.trim().toLowerCase()
  const filtered = needle
    ? MODES.filter(m => (m.name + ' ' + m.desc + ' ' + m.keywords + ' ' + m.group).toLowerCase().includes(needle))
    : MODES
  const groups = GROUP_ORDER
    .map(g => ({ group: g, items: filtered.filter(m => m.group === g) }))
    .filter(g => g.items.length > 0)

  const select = (id: string) => { onChange(id); setOpen(false) }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(h + 1, filtered.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); const m = filtered[hi]; if (m) select(m.id) }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false) }
  }

  return (
    <div className="mode-switcher-wrap" ref={wrapRef} onKeyDown={onKeyDown}>
      <button
        className="mode-switcher-btn"
        onClick={() => setOpen(!open)}
        title={autoMode ? 'Mode: auto-detected from your message' : 'Mode: set manually'}
      >
        <span className="mode-icon" style={{ color: active.color }}><active.Icon size={13} /></span>
        <span className="mode-name">{active.name}</span>
        <ChevronDown size={10} />
      </button>
      {open && (
        <div className="mode-dropdown mode-menu">
          <div className="mode-menu-search">
            <Search size={11} />
            <input
              ref={searchRef}
              value={q}
              onChange={e => { setQ(e.target.value); setHi(0) }}
              placeholder="Filter modes…"
              spellCheck={false}
              autoComplete="off"
            />
          </div>
          <div className="mode-menu-list">
            {groups.length === 0 && <div className="mode-menu-empty">No mode matches “{q}”</div>}
            {groups.map(g => (
              <div key={g.group} className="mode-menu-group">
                <div className="mode-menu-group-label">{g.group}</div>
                {g.items.map(m => {
                  const idx = filtered.indexOf(m)
                  const isActive = m.id === mode
                  return (
                    <div
                      key={m.id}
                      className={`mode-dropdown-item ${isActive ? 'active' : ''} ${idx === hi ? 'mode-hi' : ''}`}
                      onClick={() => select(m.id)}
                      onMouseEnter={() => setHi(idx)}
                    >
                      <span className="mode-item-icon" style={isActive ? { color: m.color } : undefined}>{getModeIcon(m.iconId, 13)}</span>
                      <div className="mode-item-text">
                        <span className="mode-item-name">{m.name}</span>
                        <span className="mode-item-desc">{m.desc}</span>
                      </div>
                      {isActive && <span className="mode-dropdown-check">&#10003;</span>}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
          <div className="mode-menu-foot">
            <span>&uarr;&darr; move</span>
            <span>&crarr; select</span>
            <span>esc close</span>
            {autoMode && <span className="mode-foot-auto"><Sparkles size={9} /> auto-detect on</span>}
          </div>
        </div>
      )}
    </div>
  )
}
