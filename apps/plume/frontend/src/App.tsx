import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTheme, THEME_VALUES, isThemeValue, themeMode, type Theme } from './ThemeContext'
import PlumeLogo from './PlumeLogo'
import ErrorBoundary from './ErrorBoundary'
import Settings, { SettingsSidebar, type SettingsTab, getAllModels, getEnabledEngines } from './Settings'
import { getSelectedVoice } from './voicePresets'
import { detectMode, autoModeEnabled, MODE_AUTO_FLAG } from './modeDetect'
import { buildResumePrompt, isResumableMode, parsePendingAgentRun, permissionModeFor, PENDING_AGENT_RUN_KEY, workspaceRootsMatch, type PendingAgentRun, type ResumableMode } from './agentResume'
import { MODES, ModeSwitcher } from './modes'
import { cleanTtsText, ttsEngine, elevenTts, elevenPermissionHint } from './elevenLabsTts'
import { edgeTts } from './edgeTts'
import katex from 'katex'
import Auth from './Auth'
import Onboarding from './Onboarding'
import { type Project } from './ProjectSetup'
import CodeBlock from './CodeBlock'
import MarkdownMessage from './MarkdownMessage'
import CppStudios from './CppStudios'
import DocViewer from './DocViewer'
import { GitPanel } from './GitPanelDir'
import Terminal from './GitPanelDir/Terminal'
import { emitTermRun } from './GitPanelDir/termBus'
import GitHub from './GitHub'
import FileExplorer from './FileExplorer'
import Customize from './Customize'
import Automations, { loadAutomations, type Automation } from './Automations'
import MenuBar, { type MenuDef } from './MenuBar'
import CommandPalette from './CommandPalette'
import InlineDiff from './InlineDiff'
import SetiIcon from './SetiIcon'
import {
  Plus, MessageSquare, Settings as SettingsIcon, Sun, Moon, Monitor,
  Bug, Code2, Search, BookOpen, ArrowUp, LogOut, Trash2,
  Square, Copy, Mic, Cpu, ChevronDown, X, Bot, RotateCcw,
  Image, FileText, Camera, Link, Globe,
  Target, Eye, GitBranch, FlaskConical, Hammer,
  RefreshCw, Shield, Zap, Folder,
  ArrowLeft, ArrowRight, PanelLeft, PanelRight, MoreHorizontal, ExternalLink,
  Sparkles, TerminalSquare, ThumbsUp, ThumbsDown,
  Lightbulb, Layers, SquarePen, Maximize2, Minimize2,
  Star, RotateCw, ChevronRight, Check, Minus, GitCompare,
  FilePlus, List, AlertTriangle, CornerUpLeft, CornerUpRight, FolderTree,
  Clock, FolderOpen, LayoutDashboard, Palette, Keyboard, Info, Save,
  Scissors, ClipboardPaste, ZoomIn, ZoomOut, ArrowDown, Play,
  Volume2, VolumeX, FolderPlus, Loader2, MousePointer2,
} from 'lucide-react'
import './index.css'
import 'katex/dist/katex.min.css'
const FileViewer = lazy(() => import('./FileViewer'))
interface ToolCall { name: string; input: string; result: string; image?: string; command?: string; exitCode?: number; cwd?: string }
interface AgentProblem { id: string; traceId: string; tool: string; input: string; summary: string; details: string }
interface DecisionOption { id: string; label: string; description?: string }
interface DecisionInfo { id: string; question: string; options: DecisionOption[]; answered?: boolean; selected?: string; expired?: boolean }
interface Message { id: string; role: 'user' | 'assistant'; content: string; toolCalls?: ToolCall[]; problems?: AgentProblem[]; attachments?: Attachment[]; model?: string; decision?: DecisionInfo }
interface Attachment { id: string; type: 'image' | 'file' | 'screenshot' | 'link' | 'webpage'; name: string; url?: string; preview?: string; content?: string }
interface GitChange { path: string; status: string; staged: boolean; unstaged: boolean }
interface Conversation { id: string; title: string; messages: Message[]; createdAt: number; projectId?: string }
interface WorkspaceRepo { name: string; path: string; remote: string | null; branch: string | null }
type DevTab = 'elements' | 'console' | 'sources' | 'network' | 'info'
type DevDock = 'bottom' | 'right' | 'float'
type DevDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
interface DevNode { t?: string; a?: Record<string, string>; c?: DevNode[]; x?: string; i?: number }
interface DevInfo { url: string; title: string; ready: string; origin: string; lang: string; charset: string; ua: string; ref: string }
interface DevNetRow { name: string; initiatorType: string; duration: number; size: number; startTime: number }
interface DevLogRow { level: string; text: string; time: number }
import { API_BASE } from './api'
const waitForBackend = async (timeoutMs: number): Promise<boolean> => {
  const t0 = Date.now()
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(`${API_BASE}/api/health`, { method: 'GET' })
      if (r.ok) return true
    } catch {}
    await new Promise(r => setTimeout(r, 300))
  }
  return false
}
const getEnabledModels = () => {
  const enabled = getEnabledEngines()
  return getAllModels().filter(m => enabled.some(e => m.provider === e || m.id.startsWith(e + '/')))
}
const formatModelLabel = (id: string) => {
  if (!id || id === 'flash-local') return ''
  return ''
}
const getFallbackModels = () => {
  const models = getEnabledModels()
  if (models.length === 0) return [
    'gemini/gemini-3.6-flash',
    'openrouter/nvidia/nemotron-3.5-lightning:free',
    'ollama-cloud/gemma4:31b',
    'openrouter/google/gemma-4-31b-it:free',
    'groq/openai/gpt-oss-20b',
  ]
  const priority = ['gemini', 'openrouter', 'ollama-cloud', 'groq', 'ollama', 'opencode']
  const fast = (id: string) => {
    const l = id.toLowerCase()
    if (l.includes('gpt-oss-20b') || l.includes('flash') || l.includes('mini') || l.includes('lite')) return 0
    if (l.includes('120b') || l.includes('70b') || l.includes('ultra') || l.includes('pro')) return 2
    return 1
  }
  return [...models]
    .sort((a, b) => {
      const pa = priority.indexOf(a.provider); const pb = priority.indexOf(b.provider)
      const da = (pa < 0 ? 99 : pa) - (pb < 0 ? 99 : pb)
      if (da !== 0) return da
      return fast(a.id) - fast(b.id)
    })
    .map(m => m.id)
}
const quickActions = [
  { icon: Bug, title: 'Debug Code', desc: 'Find and fix bugs' },
  { icon: Code2, title: 'Write Code', desc: 'Generate new code' },
  { icon: Search, title: 'Explain Code', desc: 'Understand how it works' },
  { icon: Eye, title: 'Code Review', desc: 'Review and improve' },
  { icon: GitBranch, title: 'Git Status', desc: 'Check repository' },
  { icon: FlaskConical, title: 'Run Tests', desc: 'Execute test suite' },
  { icon: Hammer, title: 'Build Project', desc: 'Compile and build' },
  { icon: Target, title: 'Plan Task', desc: 'Plan implementation' },
  { icon: RefreshCw, title: 'Refactor', desc: 'Improve code structure' },
  { icon: Shield, title: 'Security Audit', desc: 'Check for vulnerabilities' },
  { icon: Zap, title: 'Optimize', desc: 'Improve performance' },
]
const timeAgo = (ts: number) => {
  const diff = Date.now() - ts
  const d = Math.floor(diff / 86400000)
  if (d < 1) {
    const h = Math.floor(diff / 3600000)
    if (h < 1) return `${Math.max(1, Math.floor(diff / 60000))}m`
    return `${h}h`
  }
  if (d < 7) return `${d}d`
  if (d < 30) return `${Math.floor(d / 7)}w`
  return `${Math.floor(d / 30)}mo`
}
const MERMAID_TYPES = /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|gantt|pie|journey|mindmap|timeline|gitGraph)\b/i
const MERMAID_EDGE = /-->|<-->|==>|-\.-|-\->|--\s*>\|/
const MERMAID_NODE_DECL = /^[\w-]+(\[[^\]\n]*\]|\{[^}\n]*\}|\([^)\n]*\))$/
function looksLikeMermaid(body: string): boolean {
  const t = body.trim()
  if (MERMAID_TYPES.test(t)) return true
  // Headerless graph (e.g. "A[Code Commit] --> B[...]") — strip %% comments, then every
  // line must be an edge or a pure node declaration (keeps prose from matching)
  const lines = t.split('\n').map(l => l.replace(/%%.*$/, '').trim()).filter(Boolean)
  if (lines.length < 2) return false
  const hasNode = /\[[^\]\n]+\]|\{[^}\n]+\}|\([^)\n]+\)/.test(t)
  return hasNode && lines.every(l => MERMAID_EDGE.test(l) || MERMAID_NODE_DECL.test(l))
}
function isMermaidPart(lang: string, body: string): boolean {
  const l = lang.trim().toLowerCase()
  // Fence lang can carry extra words, e.g. "```flowchart TD"
  const first = l.split(/[\s,;:]+/)[0]
  if (first === 'mermaid' || first === 'flowchart' || first === 'diagram' || first === 'graph') return true
  if (l === '' || l === 'text' || l === 'txt' || l === 'none') return looksLikeMermaid(body)
  return false
}
// ─── Math rendering: $..$ / $$..$$ / \(..\) / \[..\] ────────
function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
}
// Stops "$10 and $20" style money text from being fed to KaTeX.
function looksLikeLatex(s: string): boolean {
  const t = s.trim()
  if (!t) return false
  if (/[\\^_{}]/.test(t)) return true
  if (/^[A-Za-z](\d)?$/.test(t)) return true
  if (/^[A-Za-z](\s*[\d.]+\s*)+$/.test(t)) return true
  return false
}
function katexHtml(tex: string, display: boolean, raw: string): string {
  try {
    return katex.renderToString(tex, {
      displayMode: display,
      throwOnError: true,
      strict: false,
      trust: false,
      macros: { '\\d': '\\mathrm{d}' },
    })
  } catch {
    // Unparseable math → show the original source instead of a red error blob.
    return escapeHtml(raw)
  }
}
function renderMath(tex: string, display: boolean, raw: string, key: string | number): JSX.Element {
  return (
    <span
      key={key}
      className={display ? 'msg-math msg-math-display' : 'msg-math'}
      dangerouslySetInnerHTML={{ __html: katexHtml(tex, display, raw) }}
    />
  )
}
const MATH_TOKEN = (i: number) => `@@PLUMEMATH${i}@@`
// The ```decision fence is a control block for the selector card — never render it as code
const DECISION_FENCE_RE = /```(?:decision|ask|choice)[ \t]*\r?\n[\s\S]*?\r?\n```/g
const stripDecisionBlocks = (s: string) => s.replace(DECISION_FENCE_RE, '')
function permissionSummary(tool: string, input: string): string {
  if (/^file_(?:write|edit|delete)$/i.test(tool)) {
    const path = /(?:^|\s)path\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s]+))/i.exec(input)
    const target = path?.[1] || path?.[2] || path?.[3]
    return target ? `Target file: ${target}` : 'Review the file operation details before allowing it.'
  }
  return 'Review the full request before allowing this operation.'
}
function parseMarkdown(content: string) {
  const parts: Array<{ type: 'text' | 'code'; content: string; lang?: string }> = []
  // Unfenced mermaid (model emitted a bare flowchart) → wrap it as a mermaid block
  if (!content.includes('```') && looksLikeMermaid(content)) {
    return [{ type: 'code', content: content.trim(), lang: 'mermaid' }]
  }
  const regex = /```([^\n`]*)\r?\n([\s\S]*?)```/g
  let lastIndex = 0, match
  while ((match = regex.exec(content)) !== null) {
    const before = content.slice(lastIndex, match.index).replace(/^\n+|\n+$/g, '')
    if (before) parts.push({ type: 'text', content: before })
    const rawLang = (match[1] || '').trim()
    const body = match[2].trimEnd()
    // `tool` fences are model echoes of tool calls already shown in the tool rail → skip
    if (rawLang === 'tool') { /* duplicate */ }
    else if (isMermaidPart(rawLang, body)) parts.push({ type: 'code', content: body, lang: 'mermaid' })
    // A fence whose "language" is actually a URL (model wrapped a link in ```) → keep as text
    else if (rawLang.includes('://')) parts.push({ type: 'text', content: `${rawLang}\n${body}` })
    else parts.push({ type: 'code', content: body, lang: rawLang })
    lastIndex = match.index + match[0].length
  }
  const rest = content.slice(lastIndex)
  if (rest.trim()) {
    const open = rest.match(/^```([^\n`]*)\r?\n([\s\S]*)$/)
    if (open && open[2].trim()) {
      const rawLang = (open[1] || '').trim()
      const body = open[2]
      if (rawLang === 'tool') { /* duplicate */ }
      else if (rawLang.includes('://')) parts.push({ type: 'text', content: `${rawLang}\n${body}` })
      else parts.push({ type: 'code', content: body.trimEnd(), lang: isMermaidPart(rawLang, body) ? 'mermaid' : rawLang })
    } else {
      const t = rest.replace(/^\n+|\n+$/g, '')
      if (t) parts.push({ type: 'text', content: t })
    }
  }
  if (parts.length === 0 && content.trim() && !content.includes('```')) parts.push({ type: 'text', content })
  return parts
}
function renderText(text: string) {
  // Pull display math out first so it is never split across lines or mangled
  // by the bold/italic pass. Handles both $$..$$ and \[..\].
  type MathEntry = { tex: string; raw: string }
  const displayMath: MathEntry[] = []
  const src = text.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g, (m, dollarTex, bracketTex) => {
    const tex = dollarTex !== undefined ? String(dollarTex) : String(bracketTex)
    displayMath.push({ tex: tex.trim(), raw: m })
    return MATH_TOKEN(displayMath.length - 1)
  })
  // Collapse 3+ consecutive newlines → max one blank line (no <br> spam)
  const lines = src.replace(/\n{3,}/g, '\n\n').split('\n')
  const elements: JSX.Element[] = []
  let listItems: string[] = []
  let tableRows: string[][] = []
  let inTable = false
  const flushList = () => {
    if (listItems.length > 0) {
      elements.push(<ul key={`list-${elements.length}`} className="msg-list">{listItems.map((item, i) => <li key={i}>{renderInline(item)}</li>)}</ul>)
      listItems = []
    }
  }
  const flushTable = () => {
    if (tableRows.length > 0) {
      const header = tableRows[0]
      const body = tableRows.slice(1)
      elements.push(
        <table key={`table-${elements.length}`} className="msg-table">
          <thead><tr>{header.map((cell, i) => <th key={i}>{renderInline(cell.trim())}</th>)}</tr></thead>
          <tbody>{body.map((row, ri) => <tr key={ri}>{row.map((cell, ci) => <td key={ci}>{renderInline(cell.trim())}</td>)}</tr>)}</tbody>
        </table>
      )
      tableRows = []
      inTable = false
    }
  }
  const renderFormatted = (text: string, prefix: string): JSX.Element[] => {
    const parts = text.split(/(\*\*.+?\*\*|\*.+?\*|`[^`]+`)/g)
    return parts.map((part, i) => {
      const key = `${prefix}-${i}`
      if (part.startsWith('**') && part.endsWith('**')) return <strong key={key}>{part.slice(2, -2)}</strong>
      if (part.startsWith('*') && part.endsWith('*')) return <em key={key}>{part.slice(1, -1)}</em>
      if (part.startsWith('`') && part.endsWith('`')) return <code key={key} className="msg-inline-code">{part.slice(1, -1)}</code>
      return <span key={key}>{part}</span>
    })
  }
  const renderSegments = (text: string, prefix: string): JSX.Element[] => {
    // Inline math first: `$A/A^*$` must not be touched by the `**`/`*` passes.
    const out: JSX.Element[] = []
    const re = /\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g
    let last = 0
    let m: RegExpExecArray | null
    const flushPlain = (s: string) => {
      if (s) out.push(...renderFormatted(s, `${prefix}#${out.length}`))
    }
    while ((m = re.exec(text)) !== null) {
      const isDollar = m[0].charCodeAt(0) === 36 // '$'
      const tex = (isDollar ? m[1] : m[2]) ?? ''
      // Not LaTeX (e.g. "$10 and $20") → leave the source untouched.
      if (isDollar && !looksLikeLatex(tex)) continue
      if (!tex.trim()) continue
      flushPlain(text.slice(last, m.index))
      out.push(renderMath(tex.trim(), false, m[0], `${prefix}-m${out.length}`))
      last = m.index + m[0].length
    }
    flushPlain(text.slice(last))
    return out
  }
  const renderInline = (text: string): any => {
    if (!text.includes('@@PLUMEMATH')) return renderSegments(text, 'x')
    const out: JSX.Element[] = []
    const tokenRe = /@@PLUMEMATH(\d+)@@/g
    let last = 0
    let m: RegExpExecArray | null
    let n = 0
    while ((m = tokenRe.exec(text)) !== null) {
      if (m.index > last) out.push(...renderSegments(text.slice(last, m.index), `s${n}#${out.length}`))
      const entry = displayMath[Number(m[1])]
      if (entry) out.push(renderMath(entry.tex, true, entry.raw, `s${n}-bm`))
      last = m.index + m[0].length
      n++
    }
    if (last < text.length) out.push(...renderSegments(text.slice(last), `s${n}#${out.length}`))
    return out.length === 1 ? out[0] : out
  }
  lines.forEach((line, i) => {
    const trimmed = line.trim()
    
    // Table detection
    if (trimmed.includes('|') && trimmed.startsWith('|')) {
      if (trimmed.replace(/[|\-\s]/g, '') === '') {
        // Separator row - mark as in table
        inTable = true
        return
      }
      const cells = trimmed.split('|').filter((_, idx, arr) => idx > 0 && idx < arr.length - 1)
      if (cells.length > 0) {
        tableRows.push(cells)
        inTable = true
        return
      }
    }
    
    if (inTable && trimmed === '') {
      flushTable()
    }
    const
 mathTok = trimmed.match(/^@@PLUMEMATH(\d+)@@$/)
    if (mathTok) {      flushList()
      flushTable()
      const entry = displayMath[Number(mathTok[1])]
      if (entry) elements.push(renderMath(entry.tex, true, entry.raw, `bm-${i}`))
      return    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ') || trimmed.startsWith('‣ ')) { listItems.push(trimmed.slice(2)); return }
    if (trimmed.match(/^\d+\.\s/)) { listItems.push(trimmed.replace(/^\d+\.\s/, '')); return }
    flushList()
    const heading = trimmed.match(/^(#{1,6})\s+(.*)$/)
    if (heading) {
      const lvl = Math.min(6, heading[1].length)      
const Tag = ('h' + lvl) as 'h1' | 'h2'
 | 'h3' | 'h4' | 'h5' | 'h6'      
elements
.push
(<Tag key={i} className={`msg-h${lvl}`}>{renderInline(heading[2])}</Tag>)
    }
    else if (trimmed.startsWith('> ')) elements.push(<blockquote key={i} className="msg-blockquote">{renderInline(trimmed.slice(2))}</blockquote>)
    else if (trimmed === '') elements.push(<br key={i} />)
    else {
      elements.push(<span key={i}>{renderInline(trimmed)}<br/></span>)
    }
  })
  flushList()
  flushTable()
  return elements
}
const pathKey = (p?: string) => (p || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
const isRootProject = (p: { id?: string; path?: string }) => p.id === 'default' || pathKey(p.path) === 'd:/plume code'
// Display name = the folder's own name (D:\Worm-GPT → Worm-GPT); stored name is only a fallback.
const projectName = (p?: { name?: string; path?: string } | null): string =>
  (p?.path || '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || p?.name || 'Plume'
function loadProjects(): Project[] {
  try {
    const list: Project[] = JSON.parse(localStorage.getItem('plume-projects') || '[]')
    const clean = list.filter(p => !isRootProject(p))
    if (clean.length !== list.length) localStorage.setItem('plume-projects', JSON.stringify(clean))
    return clean
  } catch { return [] }
}
type ToolCallInfo = { name: string; input: string; result?: string; image?: string; command?: string; exitCode?: number; cwd?: string }
const TOOL_LABELS: Record<string, string> = {
  shell: 'Run', git: 'Git', file_read: 'Read', file_write: 'Save', file_saved: 'Saved',
  file_edit: 'Edit', file_search: 'Search', search: 'Search', file_delete: 'Delete',
  file_move: 'Move', file_copy: 'Copy', file_info: 'Info', file_list: 'List',
  browser_inspect: 'Browser', subagent: 'Sub-agent',
}
function toolFileOf(input: string): string {
  const pm = /(?:path|file|src|dest|from|to)="([^"]+)"/.exec(input)
  if (pm) return pm[1].split(/[\\/]/).pop() || pm[1]
  return ''
}
function toolFilePathOf(input: string): string {
  const attributedPath = /(?:path|file|src|dest|from|to)="([^"]+)"/.exec(input)?.[1]
  if (attributedPath) return attributedPath
  const plainPath = input.trim()
  return /^[A-Za-z]:[\\/]|^\\\\|^\/|^[\w.-]+[\\/]/.test(plainPath) ? plainPath : ''
}
function toolTargetOf(name: string, input: string): string {
  const f = toolFileOf(input)
  if (f) return f
  if (name === 'shell' || name === 'git') {
    const cm = /command="((?:[^"\\]|\\.)*)"/.exec(input)
    if (cm) {
      const cmd = cm[1].replace(/\\"/g, '"').replace(/\\n/g, ' ').replace(/\\\\/g, '\\')
      return (name === 'git' && !/^git\b/.test(cmd) ? 'git ' : '') + (cmd.length > 80 ? cmd.slice(0, 80) + '...' : cmd)
    }
  }
  return input.length > 80 ? input.slice(0, 80) + '...' : input
}
function withTimeout<T>(p: Promise<T>, ms: number, msg: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error(msg)), ms)
    p.then(v => { window.clearTimeout(t); resolve(v) }, e => { window.clearTimeout(t); reject(e) })
  })
}
function ToolCallBlock({ tc, onExpand }: { tc: ToolCallInfo; onExpand?: () => void }) {
  const [expanded, setExpanded] = useState(true)
  const isPending = !tc.result
  const pendingStages = tc.name === 'shell' || tc.name === 'git'
    ? ['Running', 'Executing', 'Collecting output']
    : tc.name === 'file_read'
      ? ['Reading', 'Inspecting', 'Collecting output']
      : tc.name === 'file_search' || tc.name === 'search'
        ? ['Searching', 'Scanning', 'Collecting matches']
        : ['Preparing', 'Running', 'Collecting output']
  const [pendingStage, setPendingStage] = useState(0)
  useEffect(() => {
    if (!isPending) {
      setPendingStage(0)
      return
    }
    const timer = window.setInterval(() => {
      setPendingStage(stage => (stage + 1) % pendingStages.length)
    }, 1100)
    return () => window.clearInterval(timer)
  }, [isPending, tc.name, pendingStages.length])
  const res = tc.result || ''
  // Real exit code wins when the backend sent one (shell/git); otherwise fall
  // back to sniffing the message, since most tools still report via text.
  const isSuccess = typeof tc.exitCode === 'number'
    ? tc.exitCode === 0
    : !!tc.result && !res.startsWith('Error') && !res.includes('Command failed:') && !res.includes('Save failed:') && !/DENIED/i.test(res)
  const target = toolTargetOf(tc.name, tc.input)
  const label = TOOL_LABELS[tc.name] || tc.name
  return (
    <div className={`tool-call-block ${isPending ? 'pending' : isSuccess ? 'success' : 'error'}${expanded ? ' open' : ''}`}>
      <div className="tool-call-header" title={label}>
        <span className={`tool-call-name${isPending ? ' is-pending' : ''}`}>
          {isPending ? pendingStages[pendingStage] : label}
        </span>
        <span className="tool-call-input" title={target.length > 120 ? `${target.slice(0, 117)}…` : target}>{target}</span>
        <span className="tool-call-actions">
          <button
            type="button"
            className="tool-call-action"
            onClick={() => {
              if (!expanded) onExpand?.()
              setExpanded(value => !value)
            }}
            title={expanded ? 'Collapse tool call' : 'Expand tool call'}
            aria-label={expanded ? 'Collapse tool call' : 'Expand tool call'}
            aria-expanded={expanded}
          >
            {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
        </span>
      </div>
      {expanded && (tc.result || tc.image) && (
        <div className="tool-call-result">
          <span className="tool-call-result-label">Output</span>
          {tc.result && <pre>{tc.result}</pre>}
          {tc.image && <img className="tool-call-image" src={tc.image} alt="Live browser screenshot inspected by Plume" />}
        </div>
      )}
    </div>
  )
}

function AgentProblemCard({ problem }: { problem: AgentProblem }) {
  const [expanded, setExpanded] = useState(true)

  return (
    <section className={`agent-problem${expanded ? '' : ' collapsed'}`}>
      <div className="agent-problem-heading">
        <AlertTriangle size={14} />
        <strong>Live issue · {problem.tool}</strong>
        <span>Tracing</span>
        <button
          type="button"
          className="agent-problem-action"
          onClick={() => setExpanded(value => !value)}
          title={expanded ? 'Collapse issue details' : 'Expand issue details'}
          aria-label={expanded ? 'Collapse issue details' : 'Expand issue details'}
          aria-expanded={expanded}
        >
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>
      </div>
      <div className="agent-problem-summary">{problem.summary}</div>
      {expanded && (
        <>
          <pre>{problem.details || problem.input}</pre>
          <code className="agent-problem-trace">Trace {problem.traceId}</code>
        </>
      )}
    </section>
  )
}

// Selectable decision card — the agent paused mid-turn because a choice had
// more than one valid approach. Picking an option POSTs /api/decision and the
// paused turn resumes with that choice. Styled like the mode/model selectors.
function DecisionBlock({ d, onPick }: { d: DecisionInfo; onPick: (optionId: string) => void }) {
  const chosen = d.options.find(o => o.id === d.selected)
  return (
    <div className={`decision-card${d.answered ? ' answered' : ''}${d.expired ? ' expired' : ''}`}>
      <div className="decision-header">
        <span className="decision-icon"><GitCompare size={13} /></span>
        <span className="decision-title">Decision needed</span>
        <span className="decision-status">
          {d.expired ? 'Timed out — the agent continued on its own' : d.answered ? 'Selected' : 'Choose an option to continue…'}
        </span>
      </div>
      <div className="decision-q">{d.question}</div>
      <div className="decision-options">
        {d.options.map(o => (
          <button
            key={o.id}
            type="button"
            className={`decision-option${d.selected === o.id ? ' active' : ''}`}
            disabled={!!d.answered || !!d.expired}
            onClick={() => onPick(o.id)}
            title={o.description || o.label}
          >
            <span className="decision-check">{d.selected === o.id ? <Check size={12} /> : null}</span>
            <span className="decision-option-text">
              <span className="decision-label">{o.label}</span>
              {o.description && <span className="decision-desc">{o.description}</span>}
            </span>
          </button>
        ))}
      </div>
      {d.answered && chosen && <div className="decision-done">Proceeding with “{chosen.label}”…</div>}
    </div>
  )
}
export default function App() {
  const { theme, rawTheme, toggle, setThemeMode, labelFor } = useTheme()
  const [user, setUser] = useState<string | null>(() => localStorage.getItem('plume-user'))
  const [avatarUrl, setAvatarUrl] = useState(() => localStorage.getItem('plume-avatar') || '')
  const [onboardingDone, setOnboardingDone] = useState(() => localStorage.getItem('plume-onboarded') === '1')
  // Clean start: nothing selected — the user creates/opens a project themselves.
  const [activeProject, setActiveProject] = useState<Project | null>(() => {
    try { localStorage.removeItem('plume-active-project') } catch { /* ignore */ }
    return null
  })
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    try { return JSON.parse(localStorage.getItem('plume-conversations') || '[]') } catch { return [] }
  })
  const [activeId, setActiveId] = useState<string | null>(null)
  const resumeScheduledRef = useRef(false)
  const resumeTimerRef = useRef<number | null>(null)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [thinkingStatus, setThinkingStatus] = useState('')
  const [pendingPerm, setPendingPerm] = useState<{ id: string; tool: string; input: string } | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general')
  const [settingsSearch, setSettingsSearch] = useState('')
  const [gitOpen, setGitOpen] = useState(false)
  const [githubOpen, setGithubOpen] = useState(false)
  const [terminalOpen, setTerminalOpen] = useState(false)
  const [projectsOpen, setProjectsOpen] = useState(true)
  const [reposOpen, setReposOpen] = useState(true)
  const [, setProjectsRev] = useState(0)
  const [sidebarPrefs, setSidebarPrefs] = useState(() => ({
    showProjects: localStorage.getItem('plume-show-projects') !== '0',
    showRepos: localStorage.getItem('plume-show-repos') !== '0',
  }))
  useEffect(() => {
    const sync = () => setSidebarPrefs({
      showProjects: localStorage.getItem('plume-show-projects') !== '0',
      showRepos: localStorage.getItem('plume-show-repos') !== '0',
    })
    window.addEventListener('plume-sidebar-prefs', sync)
    return () => window.removeEventListener('plume-sidebar-prefs', sync)
  }, [])
  useEffect(() => {
    const syncAvatar = () => setAvatarUrl(localStorage.getItem('plume-avatar') || '')
    window.addEventListener('plume-avatar-changed', syncAvatar)
    return () => window.removeEventListener('plume-avatar-changed', syncAvatar)
  }, [])
  const [tokens, setTokens] = useState(0)
  const [model, setModel] = useState(() => {
    const saved = localStorage.getItem('plume-model')
    if (saved && saved !== 'auto' && saved !== 'cursor-default' && !getAllModels().find(m => m.id === saved)) return 'auto'
    return saved || 'auto'
  })
  const [mode, setMode] = useState(() => {
    const saved = localStorage.getItem('plume-mode')
    return saved && MODES.some(m => m.id === saved) ? saved : 'chat'
  })
  useEffect(() => { localStorage.setItem('plume-mode', mode) }, [mode])
  const [autoMode, setAutoMode] = useState(() => autoModeEnabled())
  const toggleAutoMode = () => {
    const next = !autoMode
    setAutoMode(next)
    try { localStorage.setItem(MODE_AUTO_FLAG, next ? '1' : '0') } catch {}
  }
  const [showModeSwitcher, setShowModeSwitcher] = useState(false)
  const [showModelSwitcher, setShowModelSwitcher] = useState(false)
  const [showAttachMenu, setShowAttachMenu] = useState(false)
  const [showScratchMenu, setShowScratchMenu] = useState(false)
  const [scratchFlyout, setScratchFlyout] = useState<'pc' | 'remote' | 'folders' | 'runremote' | null>(null)
  const [remoteHosts, setRemoteHosts] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('plume-remote-hosts') || '[]') } catch { return [] }
  })
  const [remoteHostInput, setRemoteHostInput] = useState('')
  const [remoteSearch, setRemoteSearch] = useState('')
  const [multiSelect, setMultiSelect] = useState(false)
  const [scratchSelection, setScratchSelection] = useState('Start from scratch')
  const [newFolderOpen, setNewFolderOpen] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [newFolderParent, setNewFolderParent] = useState<string | null>(null)
  const [newFolderBusy, setNewFolderBusy] = useState(false)
  const [newFolderError, setNewFolderError] = useState('')
  const [showProjectMenu, setShowProjectMenu] = useState(false)
  const [projectSelection, setProjectSelection] = useState('This PC')
  const [msgFeedback, setMsgFeedback] = useState<Record<string, 'up' | 'down' | undefined>>({})
  const [msgMoreId, setMsgMoreId] = useState<string | null>(null)
  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const speakAbortRef = useRef<AbortController | null>(null)
  const speakAudioRef = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    const unlock = () => {
      try {
        const a = new Audio()
        a.muted = true
        void a.play().catch(() => {})
      } catch {}
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])
  const stopSpeaking = () => {
    speakAbortRef.current?.abort()
    speakAbortRef.current = null
    if (speakAudioRef.current) {
      try { speakAudioRef.current.pause() } catch {}
      speakAudioRef.current = null
    }
    setSpeakingId(null)
  }
  const speakMessage = async (msgId: string, text: string, opts?: { quiet?: boolean }) => {
    const quiet = !!opts?.quiet
    const note = (t: string) => { if (quiet) console.warn(t.replace(/\*/g, '')) 
else pushNote(t) }
    if (speakingId === msgId) {
      stopSpeaking()
      return
    }
    stopSpeaking()
    const selected = getSelectedVoice()
    const plain = cleanTtsText(text)
    if (!plain) return
    const ac = new AbortController()
    speakAbortRef.current = ac
    setSpeakingId(msgId)
    const engine = ttsEngine()
    try {
      let audio: HTMLAudioElement | undefined
      let lastErr: any = null
      const run = (which: 'edge' | 'elevenlabs') =>
        which === 'edge'
          ? edgeTts(plain)
          : elevenTts(plain, selected)
      const label = (which: 'edge' | 'elevenlabs') =>
        which === 'edge' ? 'Edge voice did not respond' : 'ElevenLabs voice did not respond'
      // Primary engine first; if it fails, fall back to the other one.
      const order: ('edge' | 'elevenlabs')[] = engine === 'edge' ? ['edge', 'elevenlabs'] : ['elevenlabs', 'edge']
      for (const which of order) {
        if (ac.signal.aborted) return
        try {
          audio = await withTimeout(run(which), 30000, label(which))
          if (audio) break
        } catch (e: any) {
          console.warn(`[tts] ${which} failed:`, e?.message || e)
          lastErr = e
        }
      }
      if (!audio) throw lastErr || new Error('Voice unavailable')
      if (ac.signal.aborted) return
      speakAudioRef.current = audio
      audio.onended = () => {
        setSpeakingId(prev => (prev === msgId ? null : prev))
        speakAudioRef.current = null
      }
      audio.onerror = () => {
        if (speakAudioRef.current !== audio) return
        speakAudioRef.current = null
        setSpeakingId(prev => (prev === msgId ? null : prev))
note('**Voice failed:** TTS audio error. Settings > Voice me engine/voice check karo.')
      }
      try {
        await audio.play()
      } catch {
        await new Promise(r => setTimeout(r, 80))
        try {
          await audio.play()
        } catch {
          if (ac.signal.aborted) return
          speakAudioRef.current = null
          setSpeakingId(prev => (prev === msgId ? null : prev))
note('**Voice failed:** browser ne audio play nahi kiya.')
        }
      }
    } catch (e: any) {
      if (e?.name === 'AbortError' || ac.signal.aborted) return
      setSpeakingId(prev => (prev === msgId ? null : prev))
note(`**Voice failed:** ${elevenPermissionHint(e?.message || 'TTS unavailable')}`)
    }
  }
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [thumbErr, setThumbErr] = useState<Set<string>>(new Set())
  const [linkInput, setLinkInput] = useState('')
  const [showLinkInput, setShowLinkInput] = useState(false)
  const [webpageInput, setWebpageInput] = useState('')
  const [showWebpageInput, setShowWebpageInput] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [homeSearch, setHomeSearch] = useState('')
  const [showTopMore, setShowTopMore] = useState(false)
  const [repoFilterOpen, setRepoFilterOpen] = useState(false)
  const [repoFilterQuery, setRepoFilterQuery] = useState('')
  const [listening, setListening] = useState(false)
  const recogRef = useRef<any>(null)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [slashIdx, setSlashIdx] = useState(0)
  const [slashDismissed, setSlashDismissed] = useState(false)
  const [sugIdx, setSugIdx] = useState(0)
  const [suggestFor, setSuggestFor] = useState('')
  const [aiSuggest, setAiSuggest] = useState<string[]>([])
  const [aiSuggestFor, setAiSuggestFor] = useState('')
  const [autocompleteOn, setAutocompleteOn] = useState(() => localStorage.getItem('plume-agent-autocomplete') !== '0')
  const suggestCacheRef = useRef<Map<string, string[]>>(new Map())
  const [diffView, setDiffView] = useState<{ old: string; new: string } | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 768)
  const [panelOpen, setPanelOpen] = useState<string | false>(false)
const [rightPanelOpen, setRightPanelOpen] = useState(false)
const [rightPanelExpanded, setRightPanelExpanded] = useState(false)
const [tabAddOpen, setTabAddOpen] = useState(false)
const [windowMaximized, setWindowMaximized] = useState(false)
const appWindow = window.__TAURI__?.window?.appWindow
const addMenuRef = useRef<HTMLDivElement | null>(null)
  const minimizeWindow = () => {
    if (!appWindow) return
    void appWindow.minimize().catch(error => console.error('Failed to minimize window:', error))
  }
  const toggleWindowMaximize = () => {
    if (!appWindow) return
    const maximize = !windowMaximized
    void (maximize ? appWindow.maximize() : appWindow.unmaximize())
      .then(() => setWindowMaximized(maximize))
      .catch(error => console.error('Failed to toggle window maximize:', error))
  }
  const closeWindow = () => {
    if (!appWindow) return
    void appWindow.close().catch(error => console.error('Failed to close window:', error))
  }
  // Explorer starts empty every load (clean default) — it follows the project
  // only when the user explicitly picks one (applyProject sets it below).
  const [feFolder, setFeFolder] = useState<string | null>(null)
  const [rightPanelWidth, setRightPanelWidth] = useState(() => {
    const n = Number(localStorage.getItem('plume-right-panel-width'))
    return n >= 320 && n <= 900 ? n : Math.min(380, Math.round(window.innerWidth * 0.43))
  })
  type PanelTabType = 'browser' | 'changes' | 'terminal' | 'file' | 'editor'
  type PanelTab = { id: string; type: PanelTabType; path?: string }
  const [panelTabs, setPanelTabs] = useState<PanelTab[]>([{ id: 'changes', type: 'changes' }])
  const panelTabsRef = useRef(panelTabs)
  const panelTabSequence = useRef(0)
  const [activePanelTab, setActivePanelTab] = useState<string | null>('changes')
  const [browserUrl, setBrowserUrl] = useState('')
  const [browserSrc, setBrowserSrc] = useState('')
  const [browserTarget, setBrowserTarget] = useState('')
  const [browserHistory, setBrowserHistory] = useState<string[]>([])
  const [browserHistIdx, setBrowserHistIdx] = useState(-1)
  const [browserLoading, setBrowserLoading] = useState(false)
  const [browserProgress, setBrowserProgress] = useState(0)
  const [browserBookmarks, setBrowserBookmarks] = useState<{ title: string; url: string }[]>(() => {
    try { return JSON.parse(localStorage.getItem('plume-browser-bookmarks') || '[]') } catch { return [] }
  })
  const [browserShowBookmarks, setBrowserShowBookmarks] = useState(false)
  const loadTimerRef = useRef<number | null>(null)
  // ── DevTools (in-panel Chrome-style inspector) ────────────────────────────
  const [devOpen, setDevOpen] = useState(false)
  const [devTab, setDevTab] = useState<DevTab>('elements')
  const [devDom, setDevDom] = useState<DevNode | null>(null)
  const [devHtml, setDevHtml] = useState('')
  const [devInfo, setDevInfo] = useState<DevInfo | null>(null)
  const [devNet, setDevNet] = useState<DevNetRow[]>([])
  const [devLog, setDevLog] = useState<DevLogRow[]>([])
  const [devInput, setDevInput] = useState('')
  const [devExpanded, setDevExpanded] = useState<Record<string, boolean>>({})
  const [devSel, setDevSel] = useState<string | null>(null)
  const browserFrameRef = useRef<HTMLIFrameElement | null>(null)
  const devIdRef = useRef(0)
  const devPendingRef = useRef(new Map<number, (d: unknown) => void>())
  const devLogEndRef = useRef<HTMLDivElement | null>(null)
  const [devHeight, setDevHeight] = useState(() => {
    const v = Number(localStorage.getItem('plume-devtools-height') || 0)
    return v >= 140 && v <= 4000 ? v : 320
  })
  const [devWidth, setDevWidth] = useState(() => {
    const v = Number(localStorage.getItem('plume-devtools-width') || 0)
    return v >= 280 && v <= 2400 ? v : 560
  })
  const [devDock, setDevDock] = useState<DevDock>(() => {
    const v = localStorage.getItem('plume-devtools-dock')
    return v === 'right' || v === 'float' ? v : 'bottom'
  })
  const [devFloat, setDevFloat] = useState<{ left: number; top: number } | null>(() => {
    try {
      const v = JSON.parse(localStorage.getItem('plume-devtools-pos') || 'null')
      return v && typeof v.left === 'number' && typeof v.top === 'number' ? v : null
    } catch { return null }
  })
  const [devMax, setDevMax] = useState(false)
  const [devMin, setDevMin] = useState(false)
  const [devInspect, setDevInspect] = useState(false)
  const [devDockMenu, setDevDockMenu] = useState(false)
  const devResizeRef = useRef<{ x: number; y: number; h: number; w: number; max: number; left: number; top: number; maxLeft: number; maxTop: number; dir: DevDir } | null>(null)
  const devPrevHeightRef = useRef(320)
  const devPrevRectRef = useRef<{ left: number; top: number; w: number; h: number } | null>(null)
  const devPanelRef = useRef<HTMLDivElement | null>(null)
  const devHeightRef = useRef(devHeight)
  const devWidthRef = useRef(devWidth)
  const devResizeCleanupRef = useRef<(() => void) | null>(null)
  const devDockMenuRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => { devHeightRef.current = devHeight }, [devHeight])
  useEffect(() => { devWidthRef.current = devWidth }, [devWidth])
  useEffect(() => {
    if (devFloat) localStorage.setItem('plume-devtools-pos', JSON.stringify(devFloat))
  }, [devFloat])
  useEffect(() => {
    if (devDock !== 'float') return
    const clamp = () => {
      const box = devBox()
      if (!box) return
      const vpW = box.clientWidth || window.innerWidth
      const vpH = box.clientHeight || window.innerHeight
      const w = Math.min(devWidthRef.current, Math.max(280, vpW - 16))
      const h = Math.min(devHeightRef.current, Math.max(140, vpH - 16))
      if (w !== devWidthRef.current) setDevWidth(Math.round(w))
      if (h !== devHeightRef.current) setDevHeight(Math.round(h))
      setDevFloat(prev => ({
        left: Math.round(Math.min(Math.max(prev?.left ?? vpW - w - 16, -(w - 140)), vpW - 140)),
        top: Math.round(Math.min(Math.max(prev?.top ?? vpH - h - 16, 0), vpH - 40)),
      }))
    }
    clamp()
    window.addEventListener('resize', clamp)
    return () => window.removeEventListener('resize', clamp)
  }, [devDock])
  useEffect(() => () => { devResizeCleanupRef.current?.() }, [])
  const startBrowserLoad = () => {
    setBrowserLoading(true)
    setBrowserProgress(8)
    if (loadTimerRef.current) window.clearInterval(loadTimerRef.current)
    loadTimerRef.current = window.setInterval(() => {
      setBrowserProgress(p => (p >= 88 ? p : p + Math.max(1, Math.round((90 - p) / 8))))
    }, 120)
  }
  const finishBrowserLoad = () => {
    if (loadTimerRef.current) window.clearInterval(loadTimerRef.current)
    loadTimerRef.current = null
    setBrowserProgress(100)
    setDevInspect(false)
    if (devOpen) void refreshDev()
    window.setTimeout(() => {
      setBrowserLoading(false)
      setBrowserProgress(0)
    }, 280)
  }
  const navigateBrowser = (raw: string, push = true) => {
    const t = raw.trim()
    if (!t) return
    let u = ''
    if (/^https?:\/\//i.test(t)) u = t
    else if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(t)) u = `https://${t}`
    else u = `https://www.google.com/search?q=${encodeURIComponent(t)}`
    const browseBase = import.meta.env.DEV && window.location.port === '5173' ? '' : API_BASE
    const embed = `${browseBase}/api/browse?url=${encodeURIComponent(u)}`
    setBrowserUrl(t)
    setBrowserTarget(u)
    startBrowserLoad()
    if (push) {
      setBrowserHistory(prev => {
        const next = prev.slice(0, browserHistIdx + 1)
        next.push(embed)
        return next
      })
      setBrowserHistIdx(i => i + 1)
    }
    setBrowserSrc(embed)
    setBrowserShowBookmarks(false)
  }
  const browserGoHome = () => {
    setBrowserSrc('')
    setBrowserTarget('')
    setBrowserUrl('')
    setBrowserLoading(false)
    setBrowserProgress(0)
    setBrowserShowBookmarks(false)
  }
  const browserBack = () => {
    if (browserHistIdx <= 0) return
    const i = browserHistIdx - 1
    setBrowserHistIdx(i)
    startBrowserLoad()
    setBrowserSrc(browserHistory[i])
  }
  const browserForward = () => {
    if (browserHistIdx >= browserHistory.length - 1) return
    const i = browserHistIdx + 1
    setBrowserHistIdx(i)
    startBrowserLoad()
    setBrowserSrc(browserHistory[i])
  }
  const browserReload = () => {
    if (!browserSrc) return
    startBrowserLoad()
    setBrowserSrc('')
    window.setTimeout(() => setBrowserSrc(browserSrc.includes('_r=') ? browserSrc.replace(/_r=\d+/, `_r=${Date.now()}`) : `${browserSrc}${browserSrc.includes('?') ? '&' : '?'}_r=${Date.now()}`), 30)
  }
  const browserStop = () => {
    if (loadTimerRef.current) window.clearInterval(loadTimerRef.current)
    loadTimerRef.current = null
    setBrowserLoading(false)
    setBrowserProgress(0)
  }
  const browserToggleBookmark = () => {
    if (!browserTarget) return
    const exists = browserBookmarks.some(b => b.url === browserTarget)
    const next = exists
      ? browserBookmarks.filter(b => b.url !== browserTarget)
      : [...browserBookmarks, { title: browserUrl || browserTarget, url: browserTarget }]
    setBrowserBookmarks(next)
    localStorage.setItem('plume-browser-bookmarks', JSON.stringify(next))
  }
  const browserIsBookmarked = browserTarget ? browserBookmarks.some(b => b.url === browserTarget) : false
  useEffect(() => () => {
    if (loadTimerRef.current) window.clearInterval(loadTimerRef.current)
  }, [])
  const devBox = () => devPanelRef.current?.parentElement as HTMLElement | null
  const devMaxHeight = () => {
    const box = devBox()
    if (!box) return 4000
    if (devDock === 'right') return Math.max(240, box.clientWidth - 240)
    return Math.max(140, box.clientHeight - 140)
  }
  const devMaxWidth = () => {
    const box = devBox()
    return box ? Math.max(280, box.clientWidth - 80) : 2400
  }
  const devResizeStart = (e: ReactPointerEvent<HTMLDivElement>, dir: DevDir) => {
    e.preventDefault()
    const box = devBox()
    const panel = devPanelRef.current
    const boxRect = box?.getBoundingClientRect()
    const panelRect = panel?.getBoundingClientRect()
    const left0 = devFloat?.left ?? (boxRect && panelRect ? panelRect.left - boxRect.left : 0)
    const top0 = devFloat?.top ?? (boxRect && panelRect ? panelRect.top - boxRect.top : 0)
    if (devDock === 'float' && !devFloat) setDevFloat({ left: Math.round(left0), top: Math.round(top0) })
    const start = {
      x: e.clientX, y: e.clientY, h: devHeight, w: devWidth, max: devMaxHeight(),
      left: left0, top: top0, dir,
      maxLeft: box ? Math.max(0, box.clientWidth - devWidthRef.current) : 0,
      maxTop: box ? Math.max(0, box.clientHeight - 60) : 0,
    }
    devResizeRef.current = start
    // The preview iframe swallows pointer events that leave the handle, so a
    // full-screen overlay keeps the drag alive over the page.
    const overlay = document.createElement('div')
    overlay.className = 'rp-devtools-drag-overlay'
    document.body.appendChild(overlay)
    const onMove = (ev: PointerEvent) => {
      const s = devResizeRef.current
      if (!s) return
      if (devMax) setDevMax(false)
      const dx = ev.clientX - s.x
      const dy = ev.clientY - s.y
      if (devDock === 'float') {
        let w = s.w
        let h = s.h
        let left = s.left
        let top = s.top
        if (s.dir.includes('e')) w = s.w + dx
        if (s.dir.includes('w')) { w = s.w - dx; left = s.left + dx }
        if (s.dir.includes('s')) h = s.h + dy
        if (s.dir.includes('n')) { h = s.h - dy; top = s.top + dy }
        const vpW = box?.clientWidth || window.innerWidth
        const vpH = box?.clientHeight || window.innerHeight
        w = Math.min(Math.max(280, w), vpW)
        h = Math.min(Math.max(140, h), vpH)
        left = Math.min(Math.max(left, -(w - 140)), vpW - 140)
        top = Math.min(Math.max(top, 0), vpH - 40)
        setDevWidth(Math.round(w))
        setDevHeight(Math.round(h))
        setDevFloat({ left: Math.round(left), top: Math.round(top) })
      } else if (devDock === 'right') {
        setDevHeight(Math.round(Math.min(s.max, Math.max(240, s.w - dx))))
      } else {
        setDevHeight(Math.round(Math.min(s.max, Math.max(140, s.h - dy))))
      }
    }
    const stop = () => {
      devResizeRef.current = null
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      overlay.remove()
      devResizeCleanupRef.current = null
      localStorage.setItem('plume-devtools-height', String(Math.round(devHeightRef.current)))
      localStorage.setItem('plume-devtools-width', String(Math.round(devWidthRef.current)))
    }
    devResizeCleanupRef.current = stop
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }
  const devFloatStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (devDock !== 'float') return
    const target = e.target as HTMLElement | null
    if (target?.closest('button, input, .rp-devtools-resizer, .dt-handle')) return
    const panel = devPanelRef.current
    const box = devBox()
    if (!panel || !box) return
    const p = panel.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    const start = {
      x: e.clientX,
      y: e.clientY,
      left: p.left - b.left,
      top: p.top - b.top,
      minLeft: -(devWidthRef.current - 140),
      maxLeft: b.width - 140,
      minTop: 0,
      maxTop: b.height - 40,
    }
    const overlay = document.createElement('div')
    overlay.className = 'rp-devtools-drag-overlay'
    document.body.appendChild(overlay)
    const onMove = (ev: PointerEvent) => {
      setDevFloat({
        left: Math.round(Math.min(Math.max(start.left + (ev.clientX - start.x), start.minLeft), start.maxLeft)),
        top: Math.round(Math.min(Math.max(start.top + (ev.clientY - start.y), start.minTop), start.maxTop)),
      })
    }
    const stop = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      overlay.remove()
      devResizeCleanupRef.current = null
    }
    devResizeCleanupRef.current = stop
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }
  const devSetDock = (d: DevDock) => {
    setDevDock(d)
    setDevDockMenu(false)
    setDevMax(false)
    setDevMin(false)
    localStorage.setItem('plume-devtools-dock', d)
  }
  const devToggleMax = () => {
    if (devDock === 'float') {
      const box = devBox()
      if (devMax) {
        const r = devPrevRectRef.current
        if (r) { setDevFloat({ left: r.left, top: r.top }); setDevWidth(r.w); setDevHeight(r.h) }
        setDevMax(false)
      } else if (box) {
        devPrevRectRef.current = {
          left: Math.round(devFloat?.left ?? 16),
          top: Math.round(devFloat?.top ?? 16),
          w: devWidth,
          h: devHeight,
        }
        setDevFloat({ left: 0, top: 0 })
        setDevWidth(Math.max(280, box.clientWidth))
        setDevHeight(Math.max(140, box.clientHeight))
        setDevMax(true)
      }
      return
    }
    if (devMax) {
      setDevHeight(devPrevHeightRef.current)
      setDevMax(false)
      localStorage.setItem('plume-devtools-height', String(Math.round(devPrevHeightRef.current)))
    } else {
      devPrevHeightRef.current = devHeight
      setDevHeight(devMaxHeight())
      setDevMax(true)
    }
  }
  const devRequest = (kind: string, payload: Record<string, unknown> = {}, timeout = 5000): Promise<any> =>
    new Promise(resolve => {
      const win = browserFrameRef.current?.contentWindow
      if (!win) { resolve(null); return }
      const id = ++devIdRef.current
      const timer = window.setTimeout(() => { devPendingRef.current.delete(id); resolve(null) }, timeout)
      devPendingRef.current.set(id, (d: unknown) => { window.clearTimeout(timer); resolve(d) })
      try { win.postMessage({ __plumeDT: 'req', id, kind, ...payload }, '*') } catch {
        devPendingRef.current.delete(id)
        window.clearTimeout(timer)
        resolve(null)
      }
    })
  const refreshDev = async () => {
    if (!browserSrc) return
    if (devTab === 'elements') setDevDom(await devRequest('dom', { depth: 14, maxNodes: 4000 }))
    else if (devTab === 'sources') setDevHtml((await devRequest('html', {}, 8000)) || '')
    else if (devTab === 'network') setDevNet((await devRequest('resources')) || [])
    else if (devTab === 'info') setDevInfo(await devRequest('info'))
  }
  useEffect(() => { if (devOpen) void refreshDev() }, [devOpen, devTab])
  const devOnPicked = async (path: string) => {
    setDevInspect(false)
    setDevOpen(true)
    setDevTab('elements')
    const dom = await devRequest('dom', { depth: 14, maxNodes: 4000 })
    setDevDom(dom)
    setDevSel(path)
    const exp: Record<string, boolean> = { '': true }
    let acc = ''
    path.split('.').filter(Boolean).forEach((p, i) => {
      acc = i === 0 ? p : `${acc}.${p}`
      exp[acc] = true
    })
    setDevExpanded(prev => ({ ...prev, ...exp }))
  }
  const devToggleInspect = async () => {
    if (!browserSrc) return
    const next = !devInspect
    setDevInspect(next)
    if (next) {
      setDevOpen(true)
      setDevTab('elements')
    }
    await devRequest('inspect', { on: next })
  }
  const devStopInspect = () => {
    if (!devInspect) return
    setDevInspect(false)
    void devRequest('inspect', { on: false })
  }
  const runDevConsole = async () => {
    const code = devInput.trim()
    if (!code) return
    setDevInput('')
    setDevLog(prev => [...prev.slice(-799), { level: 'in', text: code, time: Date.now() }])
    const r = await devRequest('eval', { code }, 8000)
    if (!r) setDevLog(prev => [...prev.slice(-799), { level: 'error', text: 'No response from the page (navigation in progress?)', time: Date.now() }])
    else setDevLog(prev => [...prev.slice(-799), { level: r.ok ? 'out' : 'error', text: String(r.value ?? ''), time: Date.now() }])
  }
  const buildDevTree = (root: DevNode): JSX.Element[] => {
    let count = 0
    const walk = (n: DevNode, path: string, depth: number): JSX.Element | null => {
      if (!n || count > 1500) return null
      if (n.x !== undefined) {
        const t = n.x.trim()
        if (!t) return null
        count++
        return <div key={`x${path}`} className="dt-line dt-text" style={{ paddingLeft: 8 + depth * 12 }}>{t}</div>
      }
      const kids = n.c || []
      const open = devExpanded[path] !== undefined ? devExpanded[path] : depth < 2
      count++
      return (
        <div key={path || 'root'}>
          <div
            className={`dt-line dt-node ${devSel === path ? 'sel' : ''}`}
            style={{ paddingLeft: 6 + depth * 12 }}
            onClick={() => {
              setDevSel(path)
              if (kids.length) setDevExpanded(prev => ({ ...prev, [path]: !open }))
            }}
          >
            <span className="dt-caret">{kids.length ? (open ? '▾' : '▸') : '·'}</span>
            <span className="dt-tag">&lt;{n.t}</span>
            {n.a?.id && <span className="dt-attr"> id="{n.a.id}"</span>}
            {n.a?.class && <span className="dt-attr"> class="{n.a.class}"</span>}
            <span className="dt-tag">&gt;</span>
          </div>
          {open && kids.map((k, i) => walk(k, path ? `${path}.${k.i ?? i}` : String(k.i ?? i), depth + 1))}
          {open && kids.length > 0 && (
            <div className="dt-line dt-close" style={{ paddingLeft: 8 + depth * 12 }}>&lt;/{n.t}&gt;</div>
          )}
        </div>
      )
    }
    const out = walk(root, '', 0)
    return out ? [out] : []
  }
  const devFindNode = (root: DevNode | null, path: string): DevNode | null => {
    if (!root) return null
    if (!path) return root
    let cur = root
    for (const p of path.split('.')) {
      const idx = parseInt(p, 10)
      const kids = cur.c || []
      let next: DevNode | undefined
      for (let j = 0; j < kids.length; j++) {
        const ki = kids[j].i
        if (ki === undefined ? j === idx : ki === idx) { next = kids[j]; break }
      }
      if (!next) return null
      cur = next
    }
    return cur
  }
  const devDescribe = (n: DevNode | null): string => {
    if (!n) return ''
    if (n.x !== undefined) return `"${n.x.slice(0, 120)}"`
    let s = `<${n.t}`
    if (n.a) for (const [k, v] of Object.entries(n.a)) s += ` ${k}="${v.length > 60 ? `${v.slice(0, 60)}…` : v}"`
    return `${s}>`
  }
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const win = browserFrameRef.current?.contentWindow
      if (!win || e.source !== win) return
      const m = e.data as any
      if (!m || typeof m !== 'object') return
      if (m.__plumeDT === 'console') {
        setDevLog(prev => [...prev.slice(-799), { level: String(m.level || 'log'), text: String(m.text || ''), time: Number(m.time) || Date.now() }])
      } else if (m.__plumeDT === 'res') {
        const id = Number(m.id)
        const cb = devPendingRef.current.get(id)
        if (cb) { devPendingRef.current.delete(id); cb(m.data) }
      } else if (m.__plumeDT === 'picked') {
        void devOnPicked(String(m.path ?? ''))
      } else if (m.__plumeDT === 'inspect') {
        setDevInspect(!!m.on)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])
  useEffect(() => {
    if (!devOpen || devTab !== 'console') return
    devLogEndRef.current?.scrollIntoView({ block: 'end' })
  }, [devLog, devOpen, devTab])
  useEffect(() => {
    const onResize = () => setDevHeight(h => Math.min(h, devMaxHeight()))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  useEffect(() => {
    if (!devDockMenu) return
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (devDockMenuRef.current && !devDockMenuRef.current.contains(t)) setDevDockMenu(false)
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [devDockMenu])
  const [changesFilter, setChangesFilter] = useState('Uncommitted')
  const [changesFilterOpen, setChangesFilterOpen] = useState(false)
  const [changesLoading, setChangesLoading] = useState(false)
  const [changesMoreOpen, setChangesMoreOpen] = useState(false)
  const [changesIgnoreWs, setChangesIgnoreWs] = useState(false)
  const [changesWordWrap, setChangesWordWrap] = useState(false)
  const [changesFiles, setChangesFiles] = useState<GitChange[]>([])
  const [changesError, setChangesError] = useState('')
  const [changesDiffError, setChangesDiffError] = useState('')
  const [selectedChange, setSelectedChange] = useState<GitChange | null>(null)
  const [changesDiff, setChangesDiff] = useState('')
  const [changesDiffLoading, setChangesDiffLoading] = useState(false)
  const [gitBranch, setGitBranch] = useState('')
  const changesFilterRef = useRef<HTMLDivElement | null>(null)
  const changesMoreRef = useRef<HTMLDivElement | null>(null)
  const panelResizeRef = useRef<{ startX: number; startW: number } | null>(null)
  const startPanelResize = (e: React.MouseEvent) => {
    e.preventDefault()
    panelResizeRef.current = { startX: e.clientX, startW: rightPanelWidth }
    const onMove = (ev: MouseEvent) => {
      const s = panelResizeRef.current
      if (!s) return
      const next = s.startW + (s.startX - ev.clientX)
      const clamped = Math.min(900, Math.max(320, next))
      setRightPanelWidth(clamped)
    }
    const onUp = () => {
      panelResizeRef.current = null
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
      document.body.classList.remove('panel-resizing')
    }
    document.body.classList.add('panel-resizing')
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }
  useEffect(() => {
    localStorage.setItem('plume-right-panel-width', String(rightPanelWidth))
  }, [rightPanelWidth])
  const abortRef = useRef<AbortController | null>(null)
  const sendingRef = useRef(false)
  // Watchdog controls for paused turns: while a permission dialog or a decision
  // selector is open the stream is intentionally silent for minutes — the
  // inactivity watchdog must stand down, then re-arm when the turn resumes.
  const armWatchRef = useRef<(() => void) | null>(null)
  const clearWatchRef = useRef<(() => void) | null>(null)
  const newChatRef = useRef<() => void>(() => {})
  const voiceOnNow = () => localStorage.getItem('plume-voice-assistant') === '1'
  const autoPlayNow = () => localStorage.getItem('plume-voice-autoplay') !== '0'
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const chatRef = useRef<HTMLDivElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [repos, setRepos] = useState<WorkspaceRepo[]>([])
  const openPanelTab = (type: PanelTabType, reuse = false) => {
    setRightPanelOpen(true)
    // Terminal is always single-instance: never spawn a second terminal tab
    if (reuse || type === 'terminal') {
      const existing = panelTabsRef.current.find(t => t.type === type)
      if (existing) {
        setActivePanelTab(existing.id)
        setChangesFilterOpen(false)
        setChangesMoreOpen(false)
        return
      }
    }
    const id = `${type}-${Date.now()}-${++panelTabSequence.current}`
    const nextTabs = [...panelTabsRef.current, { id, type }]
    panelTabsRef.current = nextTabs
    setPanelTabs(nextTabs)
    setActivePanelTab(id)
    setChangesFilterOpen(false)
    setChangesMoreOpen(false)
    if (type === 'changes') setChangesLoading(true)
  }
  const closePanelTab = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    const closing = panelTabs.find(t => t.id === id)
    if (closing?.type === 'browser') {
      if (loadTimerRef.current) window.clearInterval(loadTimerRef.current)
      loadTimerRef.current = null
      setBrowserLoading(false)
      setBrowserProgress(0)
      setBrowserSrc('')
      setBrowserTarget('')
      setBrowserUrl('')
      setBrowserHistory([])
      setBrowserHistIdx(-1)
    }
    const nextTabs = panelTabsRef.current.filter(t => t.id !== id)
    panelTabsRef.current = nextTabs
    setPanelTabs(nextTabs)
    setActivePanelTab(cur => {
      if (cur !== id) return cur
      return nextTabs.length ? nextTabs[nextTabs.length - 1].id : null
    })
  }
  const activeTabType = panelTabs.find(t => t.id === activePanelTab)?.type || null
  const activeTabPath = panelTabs.find(t => t.id === activePanelTab)?.path || null
  const refreshChanges = useCallback(async () => {
    if (!activeProject?.path) {
      setChangesFiles([])
      setGitBranch('')
      setChangesError('')
      setChangesLoading(false)
      return
    }
    setChangesLoading(true)
    setChangesError('')
    setSelectedChange(null)
    setChangesDiff('')
    setChangesDiffError('')
    try {
      const response = await fetch(`${API_BASE}/api/git/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoPath: activeProject.path }),
      })
      const result = await response.json() as { error?: string; branch?: string; files?: GitChange[] }
      if (!response.ok) throw new Error(result.error || 'Failed to load Git status')
      setChangesFiles(result.files || [])
      setGitBranch(result.branch || 'Unknown branch')
    } catch (error) {
      setChangesFiles([])
      setGitBranch('')
      setChangesError(error instanceof Error ? error.message : 'Failed to load Git status')
    } finally {
      setChangesLoading(false)
    }
  }, [activeProject?.path])
  const loadChangeDiff = useCallback(async (change: GitChange) => {
    if (!activeProject?.path) return
    setChangesDiff('')
    setChangesDiffError('')
    setChangesDiffLoading(true)
    const staged = changesFilter === 'Staged' || (changesFilter === 'Uncommitted' && change.staged && !change.unstaged)
    try {
      const response = await fetch(`${API_BASE}/api/git/diff`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoPath: activeProject.path,
          file: change.path,
          staged,
          ignoreWhitespace: changesIgnoreWs,
        }),
      })
      const result = await response.json() as { error?: string; diff?: string }
      if (!response.ok) throw new Error(result.error || 'Failed to load file diff')
      setChangesDiff(result.diff || '')
    } catch (error) {
      setChangesDiffError(error instanceof Error ? error.message : 'Failed to load file diff')
    } finally {
      setChangesDiffLoading(false)
    }
  }, [activeProject?.path, changesFilter, changesIgnoreWs])
  useEffect(() => {
    if (activeTabType === 'changes') void refreshChanges()
  }, [activeTabType, refreshChanges])
  useEffect(() => {
    if (activeTabType === 'changes' && selectedChange) void loadChangeDiff(selectedChange)
  }, [activeTabType, selectedChange, loadChangeDiff])
  const visibleChanges = changesFiles.filter(change =>
    changesFilter === 'Staged' ? change.staged :
      changesFilter === 'Unstaged' ? change.unstaged : true
  )
  const openFileInPanel = (path: string) => {
    setRightPanelOpen(true)
    const id = `editor:${path}`
    const existing = panelTabsRef.current.find(t => t.id === id)
    if (existing) { setActivePanelTab(id); return }
    const nextTabs = [...panelTabsRef.current, { id, type: 'editor' as const, path }]
    panelTabsRef.current = nextTabs
    setPanelTabs(nextTabs)
    setActivePanelTab(id)
  }
  useEffect(() => { if (activeTabType !== 'browser') { setBrowserShowBookmarks(false); setDevOpen(false); setDevInspect(false) } }, [activeTabType])
  useEffect(() => {
    if (activeTabType !== 'browser') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F12' || (e.ctrlKey && e.shiftKey && (e.key === 'I' || e.key === 'i'))) {
        e.preventDefault()
        if (devOpen) devStopInspect()
        setDevOpen(v => !v)
      } else if (e.ctrlKey && e.shiftKey && (e.key === 'c' || e.key === 'C') && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault()
        void devToggleInspect()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeTabType, devOpen, devInspect, browserSrc])
  useEffect(() => {
    if (!changesFilterOpen && !changesMoreOpen) return
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (changesFilterRef.current && !changesFilterRef.current.contains(t)) setChangesFilterOpen(false)
      if (changesMoreRef.current && !changesMoreRef.current.contains(t)) setChangesMoreOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [changesFilterOpen, changesMoreOpen])
  const activeConv = conversations.find(c => c.id === activeId)
  const messages = activeConv?.messages || []
  const fileStatuses = useMemo(() => {
    const statuses: Record<string, 'changed' | 'deleted'> = {}
    for (const message of messages) {
      for (const toolCall of message.toolCalls || []) {
        const path = toolFilePathOf(toolCall.input)
        if (!path) continue
        if (toolCall.name === 'file_delete') statuses[path] = 'deleted'
        else if (['file_edit', 'file_write', 'file_saved'].includes(toolCall.name)) statuses[path] = 'changed'
      }
    }
    return statuses
  }, [messages])
  const view: 'chat' | 'automations' | 'customize' | 'settings' | 'rekhta' = settingsOpen ? 'settings' : panelOpen === 'automations' ? 'automations' : panelOpen === 'customize' ? 'customize' : panelOpen === 'rekhta' ? 'rekhta' : 'chat'
    settingsOpen ? 'settings' : panelOpen === 'automations' ? 'automations' : panelOpen === 'customize' ? 'customize' : 'chat'
  const [statusBar, setStatusBar] = useState(() => localStorage.getItem('plume-status-bar') !== '0')
  const openSettingsTab = (tab: SettingsTab) => {
    setSettingsTab(tab)
    setSettingsOpen(true)
  }
  const applyProject = (project: Project) => {
    setActiveProject(project)
    try {
      if (!isRootProject(project)) {
        const list: Project[] = JSON.parse(localStorage.getItem('plume-projects') || '[]')
        const next = list.some(p => p.path === project.path)
          ? list.map(p => (p.path === project.path ? project : p))
          : [...list, project]
        localStorage.setItem('plume-projects', JSON.stringify(next))
      }
      localStorage.setItem('plume-active-project', project.id)
    } catch { /* ignore */ }
    setSettingsOpen(false)
    setPanelOpen(false)
    setScratchSelection(project.id === 'default' ? 'Start from scratch' : `folder:${project.path}`)
    setFeFolder(project.path)
    openPanelTab('file', true)
  }
  const openFolderDialog = async (title = 'Open Folder', initial = ''): Promise<string | null> => {
    try {
      const dialog = window.__TAURI__?.dialog
      if (dialog?.open) {
        const selected = await dialog.open({
          title,
          defaultPath: initial || undefined,
          directory: true,
          multiple: false,
        })
        return Array.isArray(selected) ? selected[0] || null : selected
      }

      const query = new URLSearchParams({ title })
      if (initial) query.set('path', initial)
      const response = await fetch(`${API_BASE}/api/dialog/folder?${query.toString()}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Failed to open folder dialog')
      return data.cancelled || !data.path ? null : String(data.path)
    } catch (error) {
      console.error('Failed to open native folder dialog:', error)
      return null
    }
  }
  const openFolderAsProject = async (title = 'Open Folder', initial = activeProject?.path || '') => {
    const raw = await openFolderDialog(title, initial)
    if (!raw) return
    const name = raw.split(/[\\/]/).pop() || 'Project'
    applyProject({ id: `folder:${raw}`, name, path: raw, template: 'blank', createdAt: Date.now() })
  }
  // Selected folder = working root for the agent (file tools, shell, tree, terminal)
  const defaultRootConfirmed = useRef(false)
  useEffect(() => {
    const root = activeProject?.path
    if (!root) return
    // Built-in default on first load: adopt the backend's persisted root instead
    // of overwriting it. A hardcoded fallback path pointing at a folder that no
    // longer exists used to stomp the real root on every page load — which is why
    // the agent kept coding in the wrong directory after a folder was selected.
    if (activeProject?.id === 'default' && !defaultRootConfirmed.current) {
      fetch(`${API_BASE}/api/workspace`)
        .then(r => r.json())
        .then((d: any) => {
          const persisted = String(d?.root || '').replace(/[\\/]+$/, '')
          defaultRootConfirmed.current = true
          if (!persisted) return
          setActiveProject(prev => {
            if (!prev || prev.id !== 'default') return prev
            if (pathKey(prev.path) === pathKey(persisted)) return prev
            return { ...prev, path: persisted }
          })
        })
        .catch(() => { defaultRootConfirmed.current = true })
      return
    }
    void fetch(`${API_BASE}/api/workspace/root`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ root }),
    }).catch((e) => console.warn('[workspace] root sync failed:', e))
  }, [activeProject?.path])
  const startNewFolder = async () => {
    setShowScratchMenu(false)
    setScratchFlyout(null)
    setNewFolderName('')
    setNewFolderError('')
    setNewFolderParent(null)
    const parent = await openFolderDialog('New Folder — Choose location', activeProject?.path || '')
    if (parent === null) return
    setNewFolderParent(parent)
    setNewFolderOpen(true)
  }
  const createNewFolder = async () => {
    const name = newFolderName.trim()
    if (!name || newFolderBusy) return
    setNewFolderBusy(true)
    setNewFolderError('')
    try {
      const r = await fetch(`${API_BASE}/api/folders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, parent: newFolderParent || undefined }),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) {
        setNewFolderError(String(data.error || 'Could not create folder'))
        return
      }
      const raw = String(data.path || '').replace(/[\\/]+$/, '')
      setNewFolderOpen(false)
      setNewFolderName('')
      if (raw) {
        applyProject({ id: `folder:${raw}`, name: data.name || name, path: raw, template: 'blank', createdAt: Date.now() })
        setScratchSelection(`folder:${raw}`)
      }
    } catch {
      setNewFolderError('Backend not running')
    } finally {
      setNewFolderBusy(false)
    }
  }
  const recentConvs = [...conversations].sort((a, b) => b.createdAt - a.createdAt).slice(0, 10)
  const recentConvItems = recentConvs.length
    ? recentConvs.map(c => ({
        id: `recent-${c.id}`,
        label: c.title || 'Untitled',
        checked: activeId === c.id,
        onClick: () => selectChat(c.id),
      }))
    : [{ id: 'recent-empty', label: 'No recent chats', disabled: true }]
let localProjects: Project[] = 
loadProjects()
  const homeQ = homeSearch.trim().toLowerCase()
  const visibleProjects = homeQ
    ? localProjects.filter(p => `${p.name} ${p.path}`.toLowerCase().includes(homeQ))
    : localProjects
  const projectKeys = new Set<string>()
  const projectMenuItems: { id: string; label: string; icon?: typeof FolderOpen; checked?: boolean; disabled?: boolean; onClick?: () => void }[] = []
  for (const p of localProjects) {
    const key = (p.path || '').replace(/[\\/]+$/, '').toLowerCase()
    if (!key || projectKeys.has(key)) continue
    projectKeys.add(key)
    projectMenuItems.push({
      id: `proj-${p.id}`,
      label: projectName(p),
      icon: FolderOpen,
      checked: (activeProject?.path || '').replace(/[\\/]+$/, '').toLowerCase() === key,
      onClick: () => applyProject(p),
    })
  }
  for (const r of repos) {
    const key = (r.path || '').replace(/[\\/]+$/, '').toLowerCase()
    if (!key || projectKeys.has(key)) continue
    projectKeys.add(key)
    projectMenuItems.push({
      id: `repo-${r.path}`,
      label: r.name,
      icon: FolderOpen,
      checked: (activeProject?.path || '').replace(/[\\/]+$/, '').toLowerCase() === key,
      onClick: () => openRepo(r),
    })
  }
  if (!projectMenuItems.length) projectMenuItems.push({ id: 'repos-empty', label: 'No projects found', disabled: true })
  const appMenus: MenuDef[] = [
    {
      id: 'file',
      label: 'File',
      items: [
        { id: 'new', label: 'New', icon: FilePlus, submenu: [
          { id: 'new-agent', label: 'New Agent Chat', shortcut: 'Ctrl+N', icon: Bot, onClick: () => newChatRef.current() },
          { id: 'new-terminal', label: 'Terminal', shortcut: 'Ctrl+Shift+`', icon: TerminalSquare, onClick: () => openPanelTab('terminal') },
          { id: 'new-browser', label: 'New Browser', icon: Globe, onClick: () => openPanelTab('browser') },
          { id: 'new-files', label: 'New File Explorer', icon: FolderTree, onClick: () => openPanelTab('file') },
          { id: 'new-changes', label: 'New Changes', icon: GitCompare, onClick: () => openPanelTab('changes') },
        ] },
        { id: 'sep-1', separator: true, label: '' },
        { id: 'open-folder', label: 'Open Folder…', shortcut: 'Ctrl+O', icon: FolderOpen, onClick: () => { void openFolderAsProject() } },
        {
          id: 'open-recent',
          label: 'Open Recent',
          icon: Clock,
          submenu: projectMenuItems,
        },
        {
          id: 'projects',
          label: 'Switch Project',
          icon: FolderTree,
          submenu: projectMenuItems,
        },
        { id: 'sep-2', separator: true, label: '' },
        {
          id: 'preferences',
          label: 'Preferences',
          icon: SettingsIcon,
          submenu: [
            { id: 'pref-settings', label: 'Settings…', shortcut: 'Ctrl+,', icon: SettingsIcon, onClick: () => openSettingsTab('general') },
            { id: 'pref-appearance', label: 'Appearance', icon: Palette, onClick: () => openSettingsTab('appearance') },
            { id: 'pref-models', label: 'Models', icon: Cpu, onClick: () => openSettingsTab('models') },
            { id: 'pref-voice', label: 'Voice', icon: Volume2, onClick: () => openSettingsTab('voice') },
            { id: 'pref-shortcuts', label: 'Keyboard Shortcuts', icon: Keyboard, onClick: () => openSettingsTab('shortcuts') },
          ],
        },
        { id: 'sep-4', separator: true, label: '' },
        { id: 'exit', label: 'Sign Out', icon: LogOut, onClick: () => handleLogout() },
      ],
    },
    {
      id: 'edit',
      label: 'Edit',
      items: [
        { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z', icon: RotateCcw, onClick: () => document.execCommand('undo') },
        { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Y', icon: RotateCw, onClick: () => document.execCommand('redo') },
        { id: 'sep-1', separator: true, label: '' },
        { id: 'cut', label: 'Cut', shortcut: 'Ctrl+X', icon: Scissors, onClick: () => document.execCommand('cut') },
        { id: 'copy', label: 'Copy', shortcut: 'Ctrl+C', icon: Copy, onClick: () => document.execCommand('copy') },
        { id: 'paste', label: 'Paste', shortcut: 'Ctrl+V', icon: ClipboardPaste, onClick: () => { void document.execCommand('paste') } },
        { id: 'sep-2', separator: true, label: '' },
        { id: 'find', label: 'Find in Chat', shortcut: 'Ctrl+F', icon: Search, onClick: () => setSearchOpen(true) },
        { id: 'palette', label: 'Command Palette…', shortcut: 'Ctrl+P', icon: List, onClick: () => setCommandPaletteOpen(true) },
        { id: 'sep-3', separator: true, label: '' },
        { id: 'select-all', label: 'Select All', shortcut: 'Ctrl+A', icon: Check, onClick: () => document.execCommand('selectAll') },
      ],
    },
    {
      id: 'view',
      label: 'View',
      items: [
        {
          id: 'appearance',
          label: 'Appearance',
          icon: Palette,
          submenu: [
            {
              id: 'theme-system',
              label: 'System (Default)',
              checked: rawTheme === 'system',
              onClick: () => setThemeMode('system'),
            },
            {
              id: 'theme-dark',
              label: 'Dark',
              checked: rawTheme === 'dark',
              onClick: () => setThemeMode('dark'),
            },
            {
              id: 'theme-light',
              label: 'Light',
              checked: rawTheme === 'light',
              onClick: () => setThemeMode('light'),
            },
            { id: 'theme-sep-1', separator: true, label: '' },
            {
              id: 'theme-glassify-system',
              label: 'GlassiFy System',
              checked: rawTheme === 'glassify-system',
              onClick: () => setThemeMode('glassify-system'),
            },
            {
              id: 'theme-glassify-light',
              label: 'GlassiFy Light',
              checked: rawTheme === 'glassify-light',
              onClick: () => setThemeMode('glassify-light'),
            },
            {
              id: 'theme-glassify-dark',
              label: 'GlassiFy Dark',
              checked: rawTheme === 'glassify-dark',
              onClick: () => setThemeMode('glassify-dark'),
            },
            { id: 'theme-sep-2', separator: true, label: '' },
            {
              id: 'theme-solid-system',
              label: 'Solid Glass System',
              checked: rawTheme === 'solid-system',
              onClick: () => setThemeMode('solid-system'),
            },
            {
              id: 'theme-solid-light',
              label: 'Solid Glass Light',
              checked: rawTheme === 'solid-light',
              onClick: () => setThemeMode('solid-light'),
            },
            {
              id: 'theme-solid-dark',
              label: 'Solid Glass Dark',
              checked: rawTheme === 'solid-dark',
              onClick: () => setThemeMode('solid-dark'),
            },
            { id: 'theme-sep-more', separator: true, label: '' },
            {
              id: 'theme-more',
              label: 'More Themes…',
              icon: Palette,
              onClick: () => openSettingsTab('appearance'),
            },
            { id: 'theme-sep', separator: true, label: '' },
            { id: 'theme-toggle', label: 'Toggle Theme', shortcut: 'Ctrl+Shift+D', icon: theme === 'dark' ? Sun : Moon, onClick: () => toggle() },
          ],
        },
        { id: 'sep-1', separator: true, label: '' },
        {
          id: 'sidebar',
          label: 'Explorer / Sidebar',
          shortcut: 'Ctrl+B',
          checked: sidebarOpen,
          icon: PanelLeft,
          onClick: () => setSidebarOpen(v => !v),
        },
        {
          id: 'panel',
          label: 'Secondary Side Bar',
          shortcut: 'Ctrl+Alt+B',
          checked: rightPanelOpen,
          icon: PanelRight,
          onClick: () => setRightPanelOpen(v => !v),
        },
        {
          id: 'panel-expand',
          label: 'Maximize Secondary Side Bar',
          checked: rightPanelExpanded,
          icon: rightPanelExpanded ? Minimize2 : Maximize2,
          onClick: () => setRightPanelExpanded(v => !v),
        },
        { id: 'sep-2', separator: true, label: '' },
        {
          id: 'open-view',
          label: 'Open View',
          icon: LayoutDashboard,
          submenu: [
            { id: 'view-files', label: 'Files', shortcut: 'Ctrl+G', icon: FileText, onClick: () => openPanelTab('file') },
            { id: 'view-changes', label: 'Changes', shortcut: 'Ctrl+E', icon: GitCompare, onClick: () => openPanelTab('changes') },
            { id: 'view-terminal', label: 'Terminal', shortcut: 'Ctrl+J', icon: TerminalSquare, onClick: () => openPanelTab('terminal') },
            { id: 'view-browser', label: 'Browser', shortcut: 'Ctrl+Shift+B', icon: Globe, onClick: () => openPanelTab('browser') },
          ],
        },
        {
          id: 'pages',
          label: 'Go to Page',
          icon: Layers,
          submenu: [
            { id: 'page-chat', label: 'Chat', checked: view === 'chat', icon: MessageSquare, onClick: () => { setSettingsOpen(false); setPanelOpen(false) } },
            { id: 'page-automations', label: 'Automations', checked: panelOpen === 'automations', icon: Zap, onClick: () => setPanelOpen('automations') },
            { id: 'page-customize', label: 'Customize', checked: panelOpen === 'customize', icon: Palette, onClick: () => setPanelOpen('customize') },
            { id: 'page-settings', label: 'Settings', checked: view === 'settings', icon: SettingsIcon, onClick: () => setSettingsOpen(true) },
          ],
        },
        {
          id: 'status-bar',
          label: 'Status Bar',
          checked: statusBar,
          icon: List,
          onClick: () => {
            setStatusBar(v => {
              const next = !v
              localStorage.setItem('plume-status-bar', next ? '1' : '0')
              return next
            })
          },
        },
        { id: 'sep-3', separator: true, label: '' },
        {
          id: 'zoom',
          label: 'Appearance Zoom',
          icon: ZoomIn,
          submenu: [
            { id: 'zoom-in', label: 'Zoom In', shortcut: 'Ctrl+=', icon: ZoomIn, onClick: () => { document.documentElement.style.zoom = String(Math.min(2, (Number(document.documentElement.style.zoom) || 1) + 0.1)) } },
            { id: 'zoom-out', label: 'Zoom Out', shortcut: 'Ctrl+-', icon: ZoomOut, onClick: () => { document.documentElement.style.zoom = String(Math.max(0.5, (Number(document.documentElement.style.zoom) || 1) - 0.1)) } },
            { id: 'reset-zoom', label: 'Reset Zoom', shortcut: 'Ctrl+0', onClick: () => { document.documentElement.style.zoom = '1' } },
          ],
        },
        { id: 'sep-4', separator: true, label: '' },
        { id: 'palette-view', label: 'Command Palette…', shortcut: 'Ctrl+P', icon: List, onClick: () => setCommandPaletteOpen(true) },
        { id: 'settings-view', label: 'Settings', shortcut: 'Ctrl+,', icon: SettingsIcon, onClick: () => openSettingsTab('general') },
      ],
    },
    {
      id: 'help',
      label: 'Help',
      items: [
        { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: Keyboard, onClick: () => openSettingsTab('shortcuts') },
        { id: 'about', label: 'About Plume', icon: Info, onClick: () => openSettingsTab('about') },
        { id: 'sep-1', separator: true, label: '' },
        {
          id: 'docs',
          label: 'Documentation',
          icon: BookOpen,
          submenu: [
            { id: 'docs-skill', label: 'Skill Guide', icon: BookOpen, onClick: () => openSettingsTab('docs') },
            { id: 'docs-agents', label: 'Agents', icon: Bot, onClick: () => openSettingsTab('agents') },
            { id: 'docs-code-intel', label: 'Code Intelligence', icon: Code2, onClick: () => openSettingsTab('code-intelligence') },
          ],
        },
        {
          id: 'issues',
          label: 'Report Issue',
          icon: AlertTriangle,
          onClick: () => {
            const diag = [
              `App: Plume`,
              `Theme: ${rawTheme}`,
              `Model: ${model}`,
              `Mode: ${mode}`,
              `Project: ${projectName(activeProject)} (${activeProject?.path || '-'})`,
              `User agent: ${navigator.userAgent}`,
              `Time: ${new Date().toISOString()}`,
            ].join('\n')
            navigator.clipboard.writeText(`### Bug report\n\n**Steps to reproduce:**\n1.\n\n**Expected:**\n\n**Actual:**\n\n**Diagnostics:**\n\`\`\`text\n${diag}\n\`\`\`\n`)
              .then(() => pushNote('**Bug report template copied to clipboard.** Paste it into your issue (GitHub/Email) with steps to reproduce.'))
              .catch(() => pushNote('Could not copy diagnostics. Theme: `' + rawTheme + '`, Model: `' + model + '`, Mode: `' + mode + '`.')) 
          },
        },
        { id: 'sep-2', separator: true, label: '' },
        { id: 'whats-new', label: "What's New", icon: Sparkles, onClick: () => openSettingsTab('about') },
      ],
    },
  ]
  useEffect(() => {
    try {
      localStorage.setItem('plume-conversations', JSON.stringify(conversations))
    } catch { /* quota exceeded — skip persist */ }
  }, [conversations])
  useEffect(() => { localStorage.setItem('plume-model', model) }, [model])
  useEffect(() => { if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight }, [messages])
  useEffect(() => {
    if (!input.trim()) { setSuggestFor(''); return }
    const t = setTimeout(() => setSuggestFor(input), 600)
    return () => clearTimeout(t)
  }, [input])
  // Settings toggle changes while Settings is open aren't visible to App yet —
  // refresh the flag as soon as the overlay closes.
  useEffect(() => { if (!settingsOpen) setAutocompleteOn(localStorage.getItem('plume-agent-autocomplete') !== '0') }, [settingsOpen])
  // Live mode auto-switch: flip the mode pill while typing (debounced) so the
  // draft shows where it will land. `mode` is deliberately not a dep — manual
  // selection between keystrokes isn't fought by a re-run; send() still
  // re-detects at send time.
  useEffect(() => {
    if (!autoMode) return
    const t = input.trim()
    if (t.length < 3 || t.startsWith('/')) return
    const id = setTimeout(() => {
      setMode(prev => { const d = detectMode(t, prev); return d !== prev ? d : prev })
    }, 500)
    return () => clearTimeout(id)
  }, [input, autoMode])
  // AI ghost suggestions: fetch when the draft settles (debounced by
  // suggestFor). Cached per draft; aborted when a newer draft arrives.
  useEffect(() => {
    const draft = suggestFor.trim()
    if (!draft || draft.startsWith('/') || loading || !autocompleteOn) { setAiSuggest([]); setAiSuggestFor(''); return }
    const cached = suggestCacheRef.current.get(draft)
    if (cached) { setAiSuggest(cached); setAiSuggestFor(draft); return }
    const ac = new AbortController()
    fetch(`${API_BASE}/api/suggest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draft }),
      signal: ac.signal,
    })
      .then(r => r.json())
      .then((d: any) => {
        const list = Array.isArray(d?.suggestions) ? d.suggestions.slice(0, 3) : []
        const cache = suggestCacheRef.current
        if (cache.size > 80) cache.clear()
        cache.set(draft, list)
        setAiSuggest(list)
        setAiSuggestFor(draft)
      })
      .catch(() => { /* offline or aborted — no ghost */ })
    return () => ac.abort()
  }, [suggestFor, loading, autocompleteOn])
  const loadRepos = async () => {
    try {
      const r = await fetch(`${API_BASE}/api/repos`)
      if (!r.ok) return
      const data = await r.json()
      setRepos(Array.isArray(data.repos) ? data.repos : [])
    } catch { /* backend offline */ }
  }
  useEffect(() => { loadRepos() }, [])
  const runAutomationRef = useRef<(a: Automation) => void>(() => {})
  useEffect(() => {
    const tick = () => {
      try {
        const list = loadAutomations()
        const now = Date.now()
        let changed = false
        for (const a of list) {
          if (!a.enabled || a.schedule === 'manual') continue
          const due = a.schedule === 'hourly' ? 3600_000 : 86_400_000
          if (now - (a.lastRun || a.createdAt) >= due) {
            a.lastRun = now
            changed = true
            runAutomationRef.current(a)
          }
        }
        if (changed) localStorage.setItem('plume-automations', JSON.stringify(list))
      } catch { /* ignore */ }
    }
    const t = window.setInterval(tick, 60_000)
    window.setTimeout(tick, 5_000)
    return () => window.clearInterval(t)
  }, [])
  const openRepo = (repo: WorkspaceRepo) => {
    const project: Project = {
      id: `repo:${repo.path}`,
      name: repo.name || 'Project',
      path: repo.path,
      template: 'blank',
      createdAt: Date.now(),
    }
    applyProject(project)
  }
  const norm = (s: string) => (s || '').replace(/[\\/]+$/, '').toLowerCase()
  const deleteProject = (p: Project) => {
    const name = projectName(p)
    if (!window.confirm(`Remove "${name}" from Projects?\n\nFiles stay on disk — only the sidebar entry is removed.`)) return
    try {
      const list: Project[] = JSON.parse(localStorage.getItem('plume-projects') || '[]')
      localStorage.setItem('plume-projects', JSON.stringify(list.filter(x => x.path !== p.path)))
    } catch { /* ignore */ }
    if (activeProject && activeProject.path === p.path) {
      setActiveProject(null)
      setFeFolder(null)
      setScratchSelection('Start from scratch')
      try { localStorage.removeItem('plume-active-project') } catch { /* ignore */ }
    } else {
      setProjectsRev(v => v + 1)
    }
  }
  const deleteRepo = async (repo: WorkspaceRepo) => {
    const name = repo.name || repo.path
    if (!window.confirm(`Delete repository "${name}"?\n\n${repo.path}\n\nThe folder moves to the Recycle Bin (you can restore it from there).`)) return
    try {
      const r = await fetch(`${API_BASE}/api/repos/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: repo.path }),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) { window.alert(data.error || 'Delete failed'); return }
      try {
        const list: Project[] = JSON.parse(localStorage.getItem('plume-projects') || '[]')
        localStorage.setItem('plume-projects', JSON.stringify(list.filter(p => pathKey(p.path) !== pathKey(repo.path))))
      } catch { /* ignore */ }
      if (activeProject && pathKey(activeProject.path) === pathKey(repo.path)) {
        setActiveProject(null)
        setFeFolder(null)
        setScratchSelection('Start from scratch')
        try { localStorage.removeItem('plume-active-project') } catch { /* ignore */ }
      }
      await loadRepos()
      setProjectsRev(v => v + 1)
    } catch {
      window.alert('Backend not running')
    }
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); newChatRef.current() }
      else if (e.ctrlKey && e.key === 'o') { e.preventDefault(); void openFolderAsProject() }
      else if (e.ctrlKey && e.key === 'l') { e.preventDefault(); newChatRef.current() }
      else if (e.ctrlKey && e.key === 'k') { e.preventDefault(); inputRef.current?.focus() }
      else if (e.ctrlKey && e.key === 'p') { e.preventDefault(); setCommandPaletteOpen(true) }
      else if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key === ',') { e.preventDefault(); setSettingsOpen(true) }
      else if (e.ctrlKey && !e.altKey && e.shiftKey && e.key.toLowerCase() === 'd') { e.preventDefault(); toggle() }
      else if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); setSidebarOpen(v => !v) }
      else if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); setRightPanelOpen(v => !v) }
      else if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') { e.preventDefault(); setSearchOpen(true) }
      else if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'g') { e.preventDefault(); openPanelTab('file') }
      else if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'e') { e.preventDefault(); openPanelTab('changes') }
      else if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'j') { e.preventDefault(); openPanelTab('terminal') }
      else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'b') { e.preventDefault(); openPanelTab('browser') }
      else if (e.ctrlKey && e.shiftKey && e.key === '`') { e.preventDefault(); openPanelTab('terminal') }
      else if (e.ctrlKey && !e.shiftKey && !e.altKey && (e.key === '=' || e.key === '+')) { e.preventDefault(); document.documentElement.style.zoom = String(Math.min(2, (Number(document.documentElement.style.zoom) || 1) + 0.1)) }
      else if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key === '-') { e.preventDefault(); document.documentElement.style.zoom = String(Math.max(0.5, (Number(document.documentElement.style.zoom) || 1) - 0.1)) }
      else if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key === '0') { e.preventDefault(); document.documentElement.style.zoom = '1' }
      else if (e.key === 'Escape') { setCommandPaletteOpen(false); setShowAttachMenu(false); setSlashDismissed(true); setSearchOpen(false); setSearchQuery('') }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
  useEffect(() => {
    if (!showAttachMenu) return
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('.attach-wrap')) setShowAttachMenu(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showAttachMenu])
  useEffect(() => {
    if (!tabAddOpen) return
    const first = document.querySelector<HTMLButtonElement>('.right-panel-tab-add-menu .right-panel-add-item')
    first?.focus()
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('.right-panel-tab-add-wrap')) setTabAddOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setTabAddOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [tabAddOpen])
  useEffect(() => {
    if (!tabAddOpen) return
    const el = addMenuRef.current
    if (!el) return
    el.style.left = '0'
    const header = el.closest('.main-topbar-panel-header')?.getBoundingClientRect()
    if (!header) return
    const over = el.getBoundingClientRect().right - (header.right - 6)
    if (over > 0) el.style.left = `${-over}px`
  }, [tabAddOpen])
  useEffect(() => {
    localStorage.setItem('plume-remote-hosts', JSON.stringify(remoteHosts))
  }, [remoteHosts])
  useEffect(() => {
    if (!showScratchMenu) setScratchFlyout(null)
  }, [showScratchMenu])
  useEffect(() => {
    if (!showScratchMenu) return
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('.home-ctx-wrap')) {
        setShowScratchMenu(false)
        setScratchFlyout(null)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showScratchMenu])
  useEffect(() => {
    if (!showProjectMenu) return
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('.home-ctx-proj-wrap')) setShowProjectMenu(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showProjectMenu])
  useEffect(() => {
    if (!showTopMore) return
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('.topbar-more-wrap')) setShowTopMore(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showTopMore])
  useEffect(() => {
    if (!msgMoreId) return
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('.msg-more-wrap')) setMsgMoreId(null)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [msgMoreId])
  const handleLogin = (name: string) => { localStorage.setItem('plume-user', name); setUser(name); if (localStorage.getItem('plume-onboarded') !== '1') setOnboardingDone(false) }
  const handleLogout = () => { localStorage.removeItem('plume-user'); setUser(null); setConversations([]); setActiveId(null) }
  const handleOnboardingDone = useCallback((displayName: string) => {
    if (displayName && displayName !== localStorage.getItem('plume-user')) {
      localStorage.setItem('plume-user', displayName)
      setUser(displayName)
    }
    localStorage.setItem('plume-onboarded', '1')
    setOnboardingDone(true)
  }, [])
  const userNav = (
    <div className="sb-user">
      <div className="sb-avatar">
        {avatarUrl
          ? <img src={avatarUrl} alt="" className="sb-avatar-img" />
          : (user || 'G').charAt(0).toUpperCase()}
      </div>
      <span className="sb-username">{user || 'Guest'}</span>
      <button className="sb-icon-sm" onClick={() => setSettingsOpen(true)} title="Settings">
        <SettingsIcon size={14} />
      </button>
      <button className="sb-icon-sm" onClick={handleLogout} title="Logout">
        <LogOut size={14} />
      </button>
    </div>
  )
  const newChat = () => { setPanelOpen(false); setSettingsOpen(false); const c: Conversation = { id: Date.now().toString(), title: 'New Chat', messages: [], createdAt: Date.now(), projectId: activeProject?.id }; setConversations(prev => [c, ...prev]); navigateTo(c.id) }
  newChatRef.current = newChat
  const selectChat = (id: string) => { setPanelOpen(false); setSettingsOpen(false); navigateTo(id) }
  const deleteChat = (id: string) => { setConversations(prev => prev.filter(c => c.id !== id)); if (activeId === id) setActiveId(null) }
  // Only render an <img> when the preview is genuinely an image — otherwise a
  // non-image data URL (zip/pdf picked via the image dialog) shows a broken image.
  const isImgPreview = (p?: string) => !!p && (p.startsWith('data:image/') || /^https?:\/\//i.test(p))
  const IMAGE_EXT_MIME: Record<string, string> = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
    bmp: 'image/bmp', svg: 'image/svg+xml', ico: 'image/x-icon', avif: 'image/avif', tiff: 'image/tiff',
  }
  // Windows sometimes reports an empty/wrong file.type — rebuild the data URL with the
  // real image mime so the <img> thumbnail actually decodes instead of showing a black box.
  const readImagePreview = (file: File, onDone: (dataUrl: string) => void) => {
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    const declared = file.type || ''
    const reader = new FileReader()
    reader.onload = (ev) => {
      const raw = ev.target?.result as string
      if (declared.startsWith('image/')) { onDone(raw); return }
      const b64 = raw.slice(raw.indexOf(',') + 1)
      onDone(`data:${IMAGE_EXT_MIME[ext] || 'application/octet-stream'};base64,${b64}`)
    }
    reader.readAsDataURL(file)
  }
  const attachFile = async (file: File) => {
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    const mime = file.type || ''
    const nowId = Date.now().toString()
    // Images → attach as image so the model can actually see it
    if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico', 'avif', 'tiff'].includes(ext)) {
      readImagePreview(file, (dataUrl) => setAttachments(prev => [...prev, { id: nowId, type: 'image', name: file.name, preview: dataUrl }]))
      return
    }
    // Video → grab a poster frame (so vision model sees it) + metadata text
    if (mime.startsWith('video/')) {
      try {
        const url = URL.createObjectURL(file)
        const v = document.createElement('video')
        v.preload = 'metadata'; v.muted = true; v.src = url
        await new Promise<void>((res, rej) => { v.onloadedmetadata = () => res(); v.onerror = () => rej(new Error('video load failed')) })
        const dur = isFinite(v.duration) ? v.duration : 0
        const vw = v.videoWidth, vh = v.videoHeight
        try { v.currentTime = Math.min(dur > 0 ? dur / 2 : 0.1, 3) } catch {}
        await new Promise<void>((res) => { v.onseeked = () => res(); setTimeout(res, 1500) })
        let poster: string | undefined
        if (v.videoWidth > 0) {
          const scale = Math.min(1, 768 / v.videoWidth)
          const c = document.createElement('canvas')
          c.width = Math.round(vw * scale); c.height = Math.round(vh * scale)
          c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
          poster = c.toDataURL('image/jpeg', 0.85)
        }
        URL.revokeObjectURL(url)
        const meta = `Video metadata: ${file.name} — duration ${dur ? dur.toFixed(1) + 's' : 'unknown'}, resolution ${vw && vh ? vw + 'x' + vh : 'unknown'}, size ${(file.size / (1024 * 1024)).toFixed(1)} MB, type ${mime || ext}${poster ? '. A frame from this video is attached as an image.' : ''}`
        setAttachments(prev => [...prev, { id: nowId, type: 'file', name: file.name, preview: poster, content: meta }])
      } catch {
        setAttachments(prev => [...prev, { id: nowId, type: 'file', name: file.name, content: `Video metadata: ${file.name} — ${(file.size / (1024 * 1024)).toFixed(1)} MB, type ${mime || ext} (could not decode a frame)` }])
      }
      return
    }
    // Audio → metadata text
    if (mime.startsWith('audio/')) {
      let durTxt = ''
      try {
        const url = URL.createObjectURL(file)
        const a = new Audio(url)
        await new Promise<void>((res) => { a.onloadedmetadata = () => res(); a.onerror = () => res(); setTimeout(res, 2000) })
        durTxt = isFinite(a.duration) ? `, duration ${a.duration.toFixed(1)}s` : ''
        URL.revokeObjectURL(url)
      } catch {}
      setAttachments(prev => [...prev, { id: nowId, type: 'file', name: file.name, content: `Audio metadata: ${file.name}${durTxt}, size ${(file.size / 1024).toFixed(1)} KB, type ${mime || ext}. (Audio content itself is not transcribed.)` }])
      return
    }
    const MAX_INLINE = 4 * 1024 * 1024
    if (file.size > MAX_INLINE) {
      setAttachments(prev => [...prev, { id: nowId, type: 'file', name: file.name, content: `File: ${file.name} — ${(file.size / (1024 * 1024)).toFixed(1)} MB, type ${mime || ext}. Too large to attach inline (limit 4 MB); open it from the Files panel.` }])
      return
    }
    const asText = ['txt', 'md', 'log', 'json', 'csv', 'xml', 'html', 'css', 'scss', 'js', 'jsx', 'ts', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'yaml', 'yml', 'toml', 'ini', 'sql', 'sh', 'ps1', 'bat'].includes(ext) || mime.startsWith('text/') || mime === 'application/json'
    const reader = new FileReader()
    reader.onload = (ev) => {
      const result = ev.target?.result as string
      if (asText) {
        setAttachments(prev => [...prev, { id: nowId, type: 'file', name: file.name, content: result }])
      } else {
        // binary data URL (pdf/docx/xlsx/…) → backend extracts text/metadata
        setAttachments(prev => [...prev, { id: nowId, type: 'file', name: file.name, preview: result }])
      }
    }
    if (asText) reader.readAsText(file)
    else reader.readAsDataURL(file)
  }
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    e.target.value = ''
    void attachFile(file)
  }
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    e.target.value = ''
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    const isImage = (file.type || '').startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico', 'avif', 'tiff'].includes(ext)
    // accept="image/*" can be bypassed with "All files" → route non-images to the file pipeline
    if (!isImage) { void attachFile(file); return }
    readImagePreview(file, (dataUrl) => setAttachments(prev => [...prev, { id: Date.now().toString(), type: 'image', name: file.name, preview: dataUrl }]))
  }
  const handleScreenshot = async () => {
    setShowAttachMenu(false)
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true })
      const track = stream.getVideoTracks()[0]
      const imageCapture = new (window as any).ImageCapture(track)
      const bitmap = await imageCapture.grabFrame()
      track.stop()
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width; canvas.height = bitmap.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(bitmap, 0, 0)
      const dataUrl = canvas.toDataURL('image/png')
      setAttachments(prev => [...prev, { id: Date.now().toString(), type: 'screenshot', name: 'Screenshot', preview: dataUrl }])
    } catch {}
  }
  const handleAddLink = () => {
    if (!linkInput.trim()) return
    setAttachments(prev => [...prev, { id: Date.now().toString(), type: 'link', name: linkInput, url: linkInput }])
    setLinkInput(''); setShowLinkInput(false)
  }
  const handleAddWebpage = async () => {
    if (!webpageInput.trim()) return
    setAttachments(prev => [...prev, { id: Date.now().toString(), type: 'webpage', name: webpageInput, url: webpageInput }])
    setWebpageInput(''); setShowWebpageInput(false)
  }
  const removeAttachment = (id: string) => setAttachments(prev => prev.filter(a => a.id !== id))
  const toggleVoiceInput = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) {
      pushNote('**Voice input** is not supported in this browser. Use Chrome or Edge for speech-to-text.')
      return
    }
    if (listening) {
      try { recogRef.current?.stop() } catch {}
      recogRef.current = null
      setListening(false)
      return
    }
    const recog = new SR()
    recog.lang = localStorage.getItem('plume-voice-lang') && localStorage.getItem('plume-voice-lang') !== 'auto'
      ? localStorage.getItem('plume-voice-lang')! : 'en-US'
    recog.interimResults = true
    recog.continuous = false
    let base = input
    recog.onresult = (e: any) => {
      let txt = ''
      for (let i = e.resultIndex; i < e.results.length; i++) txt += e.results[i][0].transcript
      const next = (base + ' ' + txt).trim()
      setInput(next)
      inputRef.current?.focus()
    }
    recog.onend = () => { setListening(false); recogRef.current = null }
    recog.onerror = () => { setListening(false); recogRef.current = null }
    recogRef.current = recog
    setListening(true)
    try { recog.start() } catch { setListening(false); recogRef.current = null }
  }
  const [navBack, setNavBack] = useState<string[]>([])
  const [navFwd, setNavFwd] = useState<string[]>([])
  const navigateTo = (id: string | null) => {
    if (activeId) setNavBack(prev => [...prev, activeId])
    setNavFwd([])
    setActiveId(id)
  }
  const goBack = () => {
    if (!navBack.length) return
    const prev = navBack[navBack.length - 1]
    setNavBack(p => p.slice(0, -1))
    if (activeId) setNavFwd(f => [activeId, ...f])
    setActiveId(prev)
  }
  const goFwd = () => {
    if (!navFwd.length) return
    const next = navFwd[0]
    setNavFwd(f => f.slice(1))
    if (activeId) setNavBack(p => [...p, activeId])
    setActiveId(next)
  }
  const pushNote = (text: string) => {
    const msg: Message = { id: Date.now().toString(), role: 'assistant', content: text }
    if (activeId) {
      setConversations(prev => prev.map(c => c.id === activeId ? { ...c, messages: [...c.messages, msg] } : c))
    } else {
      const c: Conversation = { id: Date.now().toString(), title: 'New Chat', messages: [msg], createdAt: Date.now(), projectId: activeProject?.id }
      setConversations(prev => [c, ...prev])
      setActiveId(c.id)
    }
  }
  interface SlashCmd { cmd: string; desc: string; needsArg?: boolean; run: (arg?: string) => void }
  const runShellCmd = async (command: string, cwd?: string): Promise<string> => {
    try {
      const res = await fetch(`${API_BASE}/api/shell`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command, cwd: cwd || activeProject?.path || undefined }),
      })
      const data = await res.json()
      const out = (data.output || data.error || '').trim() || '(no output)'
      // Surface a failed exit so /terminal and /git read honestly (npm test
      // exiting 1 used to look identical to a pass).
      if (typeof data.exitCode === 'number' && data.exitCode !== 0) return `${out}\n[exit ${data.exitCode}]`
      return out
    } catch (e: any) {
      return `Error: ${e.message} — backend chal raha hai? \`cd backend && npm run dev\``
    }
  }
  const SLASH_COMMANDS: SlashCmd[] = [
    { cmd: '/new', desc: 'New chat', run: () => newChat() },
    { cmd: '/clear', desc: 'Is chat ke messages clear karo', run: () => { if (activeId) setConversations(prev => prev.map(c => c.id === activeId ? { ...c, messages: [] } : c)) } },
    { cmd: '/help', desc: 'Saare commands dikhao', run: () => pushNote('### Plume CLI\n\n' + SLASH_COMMANDS.map(c => `- \`${c.cmd}${c.needsArg ? ' <arg>' : ''}\` — ${c.desc}`).join('\n')) },
    {
      cmd: '/settings', desc: 'Settings console me dikhao',
      run: async () => {
        let backend = 'offline'
        try { const r = await fetch(`${API_BASE}/api/health`); if (r.ok) backend = 'online' } catch {}
        const engines = getEnabledEngines()
        const modelName = model === 'auto' ? 'auto' : (getAllModels().find(m => m.id === model)?.name || model)
        pushNote(
          '### Settings (console)\n\n' +
          `- **Model:** \`${modelName}\` — change: \`/model <id>\`\n` +
          `- **Mode:** \`${mode}\`\n` +
          `- **Theme:** \`${rawTheme}\` — change: \`/theme ${THEME_VALUES.join('|')}\`\n` +
          `- **Engines:** ${engines.length ? engines.map(e => `\`${e}\``).join(', ') : 'koi enabled nahi'}\n` +
          `- **Backend:** ${backend}\n` +
          `- **Project:** \`${projectName(activeProject)}\`\n` +
          `- **User:** \`${user || '-'}\`\n`
        )
      },
    },
    {
      cmd: '/git', desc: 'Git console output (status, branch, log)',
      run: async () => {
        const cwd = activeProject?.path
        const cwdLabel = cwd || '~ (PowerShell default)'
        const status = await runShellCmd('git status -sb', cwd)
        if (/not a git repository/i.test(status)) {
          pushNote(
            '### Git (console)\n\n' +
            `**Cwd:** \`${cwdLabel}\`\n\n` +
            'Ye directory abhi **git repo nahi hai**.\n\n' +
            'Init karne ke liye chat me chalao:\n' +
            '```text\n/terminal git init\n```\n\n' +
            'Phir `/git` se status dekho.'
          )
          return
        }
        const branch = await runShellCmd('git rev-parse --abbrev-ref HEAD', cwd)
        const log = await runShellCmd('git log --oneline -5', cwd)
        pushNote(
          '### Git (console)\n\n' +
          `**Cwd:** \`${cwdLabel}\`\n\n` +
          `**Branch:** \`${branch.includes('Error') || branch.includes('fatal') ? 'n/a' : branch.trim()}\`\n\n` +
          '**Status:**\n```text\n' + status + '\n```\n\n' +
          '**Last 5 commits:**\n```text\n' + log + '\n```'
        )
      },
    },
    {
      cmd: '/terminal', desc: 'Shell command chalao — /terminal <cmd>', needsArg: true,
      run: async (arg) => {
        const cmd = (arg || '').trim()
        const cwd = activeProject?.path
        const cwdLabel = cwd || '~ (PowerShell default)'
        if (!cmd) {
          pushNote(
            '### Terminal (console)\n\n' +
            `Usage: \`/terminal <command>\`\n\n` +
            `Cwd: \`${cwdLabel}\`\n\n` +
            'Examples:\n' +
            '- `/terminal dir`\n' +
            '- `/terminal npm run dev`\n' +
            '- `/terminal git log --oneline -10`'
          )
          return
        }
        const out = await runShellCmd(cmd, cwd)
        pushNote(`$ ${cmd}\n\n\`\`\`text\n${out}\n\`\`\``)
      },
    },
    {
      cmd: '/debug', desc: 'Debug mode on karo — hard bugs reproduce & fix karo',
      run: () => {
        setMode('debug')
        pushNote(
          '### Debug mode enabled\n\n' +
          'Paste the error/stack trace and describe how to reproduce it. Plume will:\n' +
          '1. Inspect relevant files\n' +
          '2. Form a root-cause hypothesis\n' +
          '3. Patch and verify\n\n' +
          'Tip: `/terminal <cmd>` se failing command chala ke output le sakte ho.'
        )
      },
    },
    {
      cmd: '/project', desc: 'Current project ki info dekho',
      run: () => {
        const convCount = conversations.filter(c => !c.projectId || c.projectId === activeProject?.id).length
        const repo = repos.find(r => (r.path || '').replace(/[\\/]+$/, '').toLowerCase() === (activeProject?.path || '').replace(/[\\/]+$/, '').toLowerCase())
        pushNote(
          '### Project\n\n' +
          `- **Name:** \`${projectName(activeProject)}\`\n` +
          `- **Path:** \`${activeProject?.path || 'D:/Plume Code'}\`\n` +
          `- **Chats:** ${convCount}\n` +
          (repo ? `- **Git branch:** \`${repo.branch || 'main'}\`\n` + (repo.remote ? `- **Remote:** \`${repo.remote}\`\n` : '') : '- **Git:** not a detected repo\n') +
          '- Change: **File → Open Folder…** (Ctrl+O) ya sidebar **+** button'
        )
      },
    },
    {
      cmd: '/model', desc: 'Model switch karo — /model <id>', needsArg: true,
      run: (arg) => {
        const a = (arg || '').trim()
        if (!a) { pushNote(`Current model: \`${model}\`\n\nUsage: \`/model <id>\` — jaise \`/model auto\``); return }
        if (a === 'auto') { setModel('auto'); pushNote('Model switched to **auto**'); return }
        const m = getAllModels().find(x => x.id === a || x.name.toLowerCase() === a.toLowerCase())
        if (m) { setModel(m.id); pushNote(`Model switched to **${m.name}**`) }
        else pushNote(`Model nahi mila: \`${a}\` — model switcher se id dekho.`)
      },
    },
    {
      cmd: '/theme', desc: `Theme set karo — /theme ${THEME_VALUES.join('|')}|custom-<id>-<mode>`, needsArg: true,
      run: (arg) => {
        const a = (arg || '').trim().toLowerCase()
        if (isThemeValue(a)) { setThemeMode(a as Theme); pushNote(`Theme: **${labelFor(a)}**`) }
        else pushNote(`Current theme: \`${rawTheme}\`\n\nUsage: \`/theme ${THEME_VALUES.join('|')}\`\nCustom themes: \`custom-<id>-light|dark|system\``)
      },
    },
  ]
  const slashList = input.startsWith('/') && !input.includes(' ') && !slashDismissed && !loading
    ? SLASH_COMMANDS.filter(c => c.cmd.startsWith(input.trim()))
    : []
  const slashActive = Math.min(slashIdx, Math.max(slashList.length - 1, 0))
  const getSuggestions = (): string[] => (
    autocompleteOn && !loading && !slashDismissed && suggestFor === input && aiSuggestFor === suggestFor
      ? aiSuggest
      : []
  )
  const getGhost = (raw: string): string => {
    const q = raw.trim()
    if (!autocompleteOn || !q || q.startsWith('/') || q.length < 3 || loading || slashList.length > 0 || slashDismissed) return ''
    if (suggestFor !== input || aiSuggestFor !== suggestFor) return ''
    const first = aiSuggest[0]
    if (!first || first.length <= q.length) return ''
    if (!first.toLowerCase().startsWith(q.toLowerCase())) return ''
    return first.slice(q.length)
  }
  const suggestList = getSuggestions()
  const suggestActive = Math.min(sugIdx, Math.max(suggestList.length - 1, 0))
  const suggestSuffix = (s: string) => {
    const q = input.trim()
    if (!q) return s
    if (s.toLowerCase().startsWith(q.toLowerCase())) return s.slice(q.length).replace(/^\s+/, '')
    const words = q.toLowerCase().split(/\s+/)
    for (let n = words.length; n > 0; n--) {
      const prefix = words.slice(0, n).join(' ')
      if (s.toLowerCase().startsWith(prefix)) return s.slice(prefix.length).replace(/^\s+/, '')
    }
    return s
  }
  const applySuggestion = (s: string) => {
    const q = input.trim()
    const next = q && s.toLowerCase().startsWith(q.toLowerCase()) ? s : (q ? `${q} ${s}` : s)
    setInput(next); setSugIdx(0); setSlashDismissed(true); setSuggestFor(''); inputRef.current?.focus()
  }
  const acceptGhost = () => {
    const g = getGhost(input)
    if (!g) return false
    setInput(input + g); setSlashDismissed(true); setSuggestFor(''); inputRef.current?.focus()
    return true
  }
  const runSlashCmd = (c: SlashCmd) => {
    if (c.needsArg) { setInput(c.cmd + ' '); inputRef.current?.focus(); return }
    c.run(); setInput(''); setSlashIdx(0); setSlashDismissed(false)
  }
  const trySlash = (): boolean => {
    if (loading) return false
    const t = input.trim()
    if (!t.startsWith('/')) return false
    const parts = t.split(/\s+/)
    const c = SLASH_COMMANDS.find(x => x.cmd === parts[0])
    if (!c) return false
    setInput(''); setSlashIdx(0); setSlashDismissed(false)
    c.run(parts.slice(1).join(' '))
    return true
  }
  const persistPendingAgentRun = (run: PendingAgentRun) => {
    try { localStorage.setItem(PENDING_AGENT_RUN_KEY, JSON.stringify(run)) } catch {}
  }
  const clearPendingAgentRun = (conversationId?: string) => {
    try {
      const pending = parsePendingAgentRun(localStorage.getItem(PENDING_AGENT_RUN_KEY))
      if (conversationId && pending && pending.conversationId !== conversationId) return
      localStorage.removeItem(PENDING_AGENT_RUN_KEY)
    } catch {}
    if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current)
    resumeTimerRef.current = null
    resumeScheduledRef.current = false
  }
  const send = async (textOverride?: string, forcedMode?: ResumableMode, resumedRun?: PendingAgentRun) => {
    if (sendingRef.current || loading) return
    const messageText = textOverride !== undefined ? textOverride : input
    if (textOverride === undefined && trySlash()) return
    if ((!messageText.trim() && attachments.length === 0) || loading) return
    let activeMode = forcedMode || mode
    if (!forcedMode && autoMode) {
      const detected = detectMode(messageText, mode)
      if (detected !== mode) { activeMode = detected; setMode(detected) }
    }
    sendingRef.current = true
    const ac = new AbortController()
    abortRef.current = ac
    try {
    let convId = resumedRun?.conversationId || activeId
    if (!convId) { convId = Date.now().toString(); const c: Conversation = { id: convId, title: messageText.slice(0, 50), messages: [], createdAt: Date.now(), projectId: activeProject?.id }; setConversations(prev => [c, ...prev]); setActiveId(convId) }
    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: messageText, attachments: attachments.length > 0 ? [...attachments] : undefined }
    const prevMessages = messages
    setConversations(prev => prev.map(c => c.id === convId ? { ...c, title: c.messages.length === 0 ? messageText.slice(0, 50) : c.title, messages: [...c.messages, userMsg] } : c))
    setInput(''); setAttachments([]); setLoading(true); setThinking(true); setThinkingStatus(''); setTokens(0); setSuggestFor('')
    const assistantId = (Date.now() + 1).toString()
    setConversations(prev => prev.map(c => c.id === convId ? { ...c, messages: [...c.messages, { id: assistantId, role: 'assistant', content: '' }] } : c))
    const pendingRun: PendingAgentRun | null = resumedRun || (
      attachments.length === 0 && isResumableMode(activeMode)
        ? {
            conversationId: convId,
            mode: activeMode,
            prompt: messageText,
            workspaceRoot: activeProject?.path || undefined,
            startedAt: Date.now(),
            attempts: 0,
          }
        : null
    )
    if (pendingRun) persistPendingAgentRun(pendingRun)
    else clearPendingAgentRun()
    const history = prevMessages.map(m => ({ role: m.role, content: m.content }))
    const modelsToTry = model === 'auto' ? [...getFallbackModels()] : [model]
    let lastError = ''
    let autoAborted = false
    const backendReady = await waitForBackend(45000)
    if (!backendReady) {
      setConversations(prev => prev.map(c => c.id === convId ? { ...c, messages: c.messages.map(m => m.id === assistantId ? { ...m, content: `**Error:** Backend auto-start timed out (45s). Vite terminal me \`[backend]\` logs dekho, or manually:\n\`\`\`bash\ncd backend && npm.cmd run dev\n\`\`\`\nPhir page refresh karo.` } : m) } : c))
      return
    }
    for (const tryModel of modelsToTry) {
      if (ac.signal.aborted) break
      try {
        setThinkingStatus('')
        const githubToken = localStorage.getItem('plume-github-token') || ''
        const endpoint = `${API_BASE}/api/chat`
        const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: messageText, model: tryModel, subagentModel: localStorage.getItem('plume-subagent-model') || 'default', history, mode: activeMode, githubToken, userId: user || 'default', workspaceRoot: activeProject?.path || 'D:/Plume Code', permissions: permissionModeFor(activeMode, localStorage.getItem('plume-perm-mode')), attachments: attachments.map(a => ({ type: a.type, name: a.name, url: a.url, preview: a.preview, content: a.content?.slice(0, 30000) })) }), signal: ac.signal })
        if (!res.ok) {
          let msg = `HTTP ${res.status}`
          try {
            const j = await res.json()
            if (j.error) msg = j.error
          } catch { /* non-JSON body */ }
          lastError = msg
          continue
        }
        let watchdog: any = null
        const idleTimeout = activeMode === 'agent' ? 10 * 60_000
          : ['code', 'debug', 'build', 'test', 'refactor'].includes(activeMode) ? 5 * 60_000
          : 70_000
        const armWatch = () => { if (watchdog) clearTimeout(watchdog); watchdog = setTimeout(() => { autoAborted = true; ac.abort() }, idleTimeout) }
        armWatchRef.current = armWatch
        clearWatchRef.current = () => { if (watchdog) { clearTimeout(watchdog); watchdog = null } }
        armWatch()
        const reader = res.body?.getReader(); const decoder = new TextDecoder(); let buffer = '', fullContent = '', gotError = false, agentIncomplete = false
        let uiRaf = 0, lastUi = 0
        const flushUi = () => {
          uiRaf = 0; lastUi = performance.now()
          const snap = fullContent
          setConversations(prev => prev.map(c => c.id === convId ? { ...c, messages: c.messages.map(m => m.id === assistantId ? { ...m, content: snap } : m) } : c))
        }
        const scheduleUi = () => {
          const now = performance.now()
          if (now - lastUi >= 40) flushUi()
          else if (!uiRaf) uiRaf = requestAnimationFrame(flushUi)
        }
        try {
          if (reader) {
            while (true) {
              const { done, value } = await reader.read(); if (done) break
              armWatch()
              buffer += decoder.decode(value, { stream: true }); const lines = buffer.split('\n'); buffer = lines.pop() || ''
              for (const line of lines) {
                if (!line.startsWith('data: ')) continue; const data = line.slice(6).trim(); if (data === '[DONE]') continue
                try {
                  const parsed = JSON.parse(data)
                  if (parsed.error) { lastError = parsed.error; gotError = true; break }
                  else if (parsed.agent_retry) {
                    fullContent = ''
                    setThinking(true)
                    scheduleUi()
                    continue
                  }
                  else if (parsed.trying) {
                    setThinking(true)
                    continue
                  }
                  else if (parsed.agent_progress) {
                    setThinking(true)
                    const p = parsed.agent_progress
                    const roundLabel = p?.maxRounds ? `${p.round}/${p.maxRounds}` : `${p.round}`
                    setThinkingStatus(p?.tools?.length ? `Agent round ${roundLabel} ┬╖ ${p.tools.join(', ')}` : `Agent round ${roundLabel}`)
                    continue
                  }
                  else if (parsed.agent_problem) {
                    const problem = parsed.agent_problem as AgentProblem
                    setConversations(prev => prev.map(c => c.id === convId ? {
                      ...c,
                      messages: c.messages.map(m => m.id === assistantId
                        ? { ...m, problems: [...(m.problems || []), problem] }
                        : m),
                    } : c))
                    setThinking(true)
                    setThinkingStatus(`Tracing live issue: ${problem.summary}`)
                    continue
                  }
                  else if (parsed.agent_incomplete) {
                    agentIncomplete = true
                    fullContent = 'Task incomplete — the latest change or verification is not confirmed. No completion is claimed; continue the task to resolve the blocker.'
                    setThinkingStatus('Task incomplete — Plume will resume verification…')
                    scheduleUi()
                    continue
                  }
                  else if (parsed.permission) { clearWatchRef.current?.(); setPendingPerm(parsed.permission); setThinkingStatus('Permission required — waiting for admin…'); continue }
                  else if (parsed.permission_expired) { setPendingPerm(prev => (prev && prev.id === parsed.permission_expired.id ? null : prev)); setThinkingStatus(''); armWatchRef.current?.(); continue }
                  else if (parsed.decision) {
                    // Agent asked the user to choose — show the selector card and
                    // stand the watchdog down (the turn now waits on the user).
                    clearWatchRef.current?.()
                    const dec = parsed.decision as DecisionInfo
                    setConversations(prev => prev.map(c => c.id === convId ? { ...c, messages: c.messages.map(m => m.id === assistantId ? { ...m, decision: { ...dec, answered: false } } : m) } : c))
                    setThinking(false)
                    setThinkingStatus('Decision needed — pick an option to continue…')
                    continue
                  }
                  else if (parsed.decision_expired) {
                    armWatchRef.current?.()
                    setConversations(prev => prev.map(c => c.id === convId ? { ...c, messages: c.messages.map(m => m.id === assistantId && m.decision && m.decision.id === parsed.decision_expired.id ? { ...m, decision: { ...m.decision, expired: true } } : m) } : c))
                    setThinkingStatus('')
                    continue
                  }
                  else if (parsed.tool_call) {
                    setConversations(prev => prev.map(c => c.id === convId ? { ...c, messages: c.messages.map(m => m.id === assistantId ? { ...m, toolCalls: [...(m.toolCalls || []), parsed.tool_call] } : m) } : c))
                    const tc = parsed.tool_call
                    if (tc.name === 'browser_inspect' && typeof tc.browserUrl === 'string') {
                      openPanelTab('browser', true)
                      navigateBrowser(tc.browserUrl)
                    }
                    if (tc.name === 'shell' || tc.name === 'git') {
                      // Prefer the exact command the backend actually executed. The
                      // regex below is only a fallback and truncates at raw quotes.
                      let cmd = typeof tc.command === 'string' && tc.command ? tc.command : ''
                      if (!cmd) {
                        const cm = /command="((?:[^"\\]|\\.)*)"/.exec(tc.input || '')
                        cmd = cm ? cm[1].replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\') : ''
                      }
                      if (tc.name === 'git') cmd = cmd.startsWith('git ') ? cmd : (cmd ? `git ${cmd}` : 'git status')
                      if (cmd) {
                        const shouldRouteToTerminal = activeTabType === 'terminal' || terminalOpen
                        if (shouldRouteToTerminal) {
                          // Route output only when the user has explicitly opened the terminal.
                          emitTermRun({
                            command: cmd,
                            output: tc.result || '',
                            cwd: typeof tc.cwd === 'string' && tc.cwd ? tc.cwd : activeProject?.path,
                            exitCode: typeof tc.exitCode === 'number' ? tc.exitCode : 0,
                          })
                        }
                      }
                    }
                  }
                  else if (parsed.file_saved) setConversations(prev => prev.map(c => c.id === convId ? { ...c, messages: c.messages.map(m => m.id === assistantId ? { ...m, toolCalls: [...(m.toolCalls || []), { name: 'file_saved', input: parsed.file_saved.path, result: parsed.file_saved.result }] } : m) } : c))
                  else if (parsed.content) {
                    fullContent += parsed.content
                    setThinking(false)
                    setTokens(prev => Math.max(prev, Math.ceil(fullContent.length / 4)))
                    scheduleUi()
                  }
                  else if (parsed.done && parsed.tokens) { setThinking(false); setTokens(parsed.tokens) }
                } catch {}
              }
              if (gotError) break
            }
          }
        } finally {
          if (uiRaf) cancelAnimationFrame(uiRaf)
        }
        if (fullContent) flushUi()
        if (watchdog) clearTimeout(watchdog)
        armWatchRef.current = null
        clearWatchRef.current = null
        setThinking(false)
        const isFallbackMsg = /Providers are rate-limited|local-final-answer|All providers failed/i.test(fullContent)
        if (!gotError && fullContent && !isFallbackMsg) {
          if (agentIncomplete && pendingRun) persistPendingAgentRun(pendingRun)
          else clearPendingAgentRun(convId)
          const aborted = ac.signal.aborted
          if (voiceOnNow() && autoPlayNow() && !aborted) {
            void speakMessage(assistantId, fullContent)
          }
          return
        }
        if (isFallbackMsg) {
          lastError = 'All models rate-limited or failed — trying next model…'
          setConversations(prev => prev.map(c => c.id === convId ? { ...c, messages: c.messages.map(m => m.id === assistantId ? { ...m, content: '' } : m) } : c))
          continue
        }
        if (gotError && lastError) continue
        if (!lastError) lastError = 'Empty response from model'
      } catch (err: any) { if (err.name === 'AbortError') { if (autoAborted) lastError = 'Response lene me bahut samay lag raha hai (timeout) — phr se try karein.'; break } lastError = err.message === 'Failed to fetch' ? 'Backend not running. Start it with: cd backend && npm run dev' : (err.message?.includes('API_KEY') ? `Provider not configured. Set an API key in backend/.env — fastest: get a free Groq key at https://console.groq.com/keys then set GROQ_API_KEY in backend/.env and restart backend.` : (err.message || 'Network error')) }
    }
    if (lastError) setConversations(prev => prev.map(c => c.id === convId ? { ...c, messages: c.messages.map(m => m.id === assistantId ? { ...m, content: `**Error:** ${lastError}` } : m) } : c))
    } finally {
      if (resumedRun) resumeScheduledRef.current = false
      sendingRef.current = false
      if (abortRef.current === ac) abortRef.current = null
      setLoading(false); setThinking(false); setThinkingStatus('')
    }
  }
  useEffect(() => {
    const raw = localStorage.getItem(PENDING_AGENT_RUN_KEY)
    const pending = parsePendingAgentRun(raw)
    if (!pending) {
      if (raw) localStorage.removeItem(PENDING_AGENT_RUN_KEY)
      return
    }
    if (localStorage.getItem('plume-continue-agents') === '0' || loading || sendingRef.current) return
    if (!conversations.some(c => c.id === pending.conversationId)) {
      clearPendingAgentRun()
      return
    }
    if (activeId !== pending.conversationId) {
      setActiveId(pending.conversationId)
      setSettingsOpen(false)
      setPanelOpen(false)
      return
    }
    if (resumeScheduledRef.current) return
    resumeScheduledRef.current = true
    void fetch(`${API_BASE}/api/workspace`)
      .then(r => r.json())
      .then((workspace: any) => {
        if (pending.workspaceRoot && !workspaceRootsMatch(pending.workspaceRoot, String(workspace?.root || ''))) {
          resumeScheduledRef.current = false
          return
        }
        if (localStorage.getItem('plume-continue-agents') === '0' || sendingRef.current) {
          resumeScheduledRef.current = false
          return
        }
        const nextRun = { ...pending, attempts: pending.attempts + 1 }
        persistPendingAgentRun(nextRun)
        const delay = Math.min(10_000, 1000 * (2 ** pending.attempts))
        resumeTimerRef.current = window.setTimeout(() => {
          resumeTimerRef.current = null
          if (sendingRef.current) { resumeScheduledRef.current = false; return }
          void send(buildResumePrompt(pending), pending.mode, nextRun)
        }, delay)
      })
      .catch(() => { resumeScheduledRef.current = false })
  }, [activeId, conversations, loading])
  const stopGeneration = () => { clearPendingAgentRun(); abortRef.current?.abort(); setLoading(false); setThinking(false); setThinkingStatus(''); setPendingPerm(null) }
  // opencode/Copilot-style admin confirmation for side-effecting tools
  const answerPermission = async (action: 'allow' | 'deny' | 'always') => {
    const p = pendingPerm
    if (!p) return
    setPendingPerm(null)
    setThinkingStatus('')
    try {
      await fetch(`${API_BASE}/api/permission`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, action }) })
    } catch {} finally { armWatchRef.current?.() }
  }
  // Decision selector — pick an option to resume the paused agent turn
  const answerDecision = async (dec: DecisionInfo, optionId: string) => {
    if (dec.answered || dec.expired) return
    setConversations(prev => prev.map(c => ({ ...c, messages: c.messages.map(m => m.decision && m.decision.id === dec.id ? { ...m, decision: { ...m.decision, answered: true, selected: optionId } } : m) })))
    setThinkingStatus('')
    armWatchRef.current?.()
    try {
      const r = await fetch(`${API_BASE}/api/decision`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: dec.id, optionId }) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
    } catch {
      // Backend no longer knows this decision (expired / stream died) — reopen the card
      clearWatchRef.current?.()
      setConversations(prev => prev.map(c => ({ ...c, messages: c.messages.map(m => m.decision && m.decision.id === dec.id ? { ...m, decision: { ...m.decision, answered: false, selected: undefined, expired: true } } : m) })))
    }
  }
  runAutomationRef.current = (a: Automation) => { void send(a.prompt) }
  const regenerate = async () => {
    if (loading || !activeId || messages.length < 2) return
    const lastUserMsg = [...messages].reverse().find(m => m.role === 'user')
    if (!lastUserMsg) return
    setConversations(prev => prev.map(c => c.id === activeId ? { ...c, messages: c.messages.slice(0, -1) } : c))
    setLoading(false)
    setThinking(false)
    setThinkingStatus('')
    await send(lastUserMsg.content)
  }
  const handleKey = (e: React.KeyboardEvent) => {
    if (slashList.length > 0) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setSlashIdx(i => (i + 1) % slashList.length); return }
      if (e.key === 'ArrowUp') { e.preventDefault(); setSlashIdx(i => (i - 1 + slashList.length) % slashList.length); return }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); const c = slashList[slashActive]; if (c) runSlashCmd(c); return }
      if (e.key === 'Escape') { e.preventDefault(); setSlashDismissed(true); return }
    }
    if (suggestList.length > 0 && !slashDismissed) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setSugIdx(i => (i + 1) % suggestList.length); return }
      if (e.key === 'ArrowUp') { e.preventDefault(); setSugIdx(i => (i - 1 + suggestList.length) % suggestList.length); return }
      if (e.key === 'Tab') { e.preventDefault(); applySuggestion(suggestList[suggestActive]); return }
      if (e.key === 'Escape') { e.preventDefault(); setSlashDismissed(true); return }
    }
    if (e.key === 'Tab' && !slashDismissed && getGhost(input)) { e.preventDefault(); acceptGhost(); return }
    if (e.key === 'Enter' && !e.shiftKey && !showLinkInput && !showWebpageInput) {
      const ctrlEnterSubmit = localStorage.getItem('plume-ctrl-enter') !== '0'
      const hasSubmitModifier = e.ctrlKey || e.metaKey
      if (ctrlEnterSubmit ? hasSubmitModifier : !hasSubmitModifier) {
        e.preventDefault()
        send()
      }
    }
  }
  const themeIcon = themeMode(rawTheme) === 'system' ? <Monitor size={15} /> : theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />
  const themeTitle = labelFor(rawTheme) || (theme === 'dark' ? 'Dark' : 'Light')
  const commands = [
    { id: 'new-chat', label: 'New Chat', icon: Plus, action: () => newChat(), category: 'Chat' },
    { id: 'search', label: 'Search Chat', icon: Search, action: () => setSearchOpen(true), category: 'Chat' },
    { id: 'regenerate', label: 'Regenerate', icon: RotateCcw, action: () => regenerate(), category: 'Chat' },
    { id: 'settings', label: 'Settings', icon: SettingsIcon, action: () => setSettingsOpen(true), category: 'App' },
    { id: 'switch-project', label: `Project: ${projectName(activeProject)}`, icon: Folder, action: () => setCommandPaletteOpen(false), category: 'App' },
    { id: 'open-folder', label: 'Open Folder…', icon: FolderOpen, action: () => { void openFolderAsProject() }, category: 'App' },
    { id: 'new-folder', label: 'New Folder…', icon: FolderPlus, action: () => { void startNewFolder() }, category: 'App' },
    { id: 'open-automations', label: 'Automations', icon: Zap, action: () => setPanelOpen('automations'), category: 'App' },
    { id: 'open-customize', label: 'Customize', icon: Palette, action: () => setPanelOpen('customize'), category: 'App' },
    { id: 'open-terminal', label: 'Open Terminal', icon: TerminalSquare, action: () => openPanelTab('terminal'), category: 'Panel' },
    { id: 'open-changes', label: 'Open Changes', icon: GitCompare, action: () => openPanelTab('changes'), category: 'Panel' },
    { id: 'open-browser', label: 'Open Browser', icon: Globe, action: () => openPanelTab('browser'), category: 'Panel' },
    { id: 'open-files', label: 'Open File Explorer', icon: FileText, action: () => openPanelTab('file'), category: 'Panel' },
    { id: 'toggle-sidebar', label: 'Toggle Sidebar', icon: PanelLeft, action: () => setSidebarOpen(v => !v), category: 'Panel' },
    { id: 'toggle-panel', label: 'Toggle Secondary Side Bar', icon: PanelRight, action: () => setRightPanelOpen(v => !v), category: 'Panel' },
    { id: 'toggle-theme', label: 'Toggle Theme', icon: theme === 'dark' ? Sun : Moon, action: () => toggle(), category: 'App' },
    { id: 'mode-auto', label: autoMode ? 'Mode: Auto-detect (on)' : 'Mode: Auto-detect (off)', icon: Sparkles, action: () => toggleAutoMode(), category: 'Mode' },
    ...MODES.map(m => ({ id: `mode-${m.id}`, label: `Mode: ${m.name}`, icon: m.Icon, action: () => setMode(m.id), category: 'Mode' })),
  ]
  if (!user) return <Auth onLogin={handleLogin} />
  if (!onboardingDone) return <Onboarding user={user} onDone={handleOnboardingDone} />
  const projectConvs = conversations.filter(c => !c.projectId || c.projectId === activeProject?.id)
  const inputBar = (
    <div className="input-bar">
      <div className="input-wrap">
        {pendingPerm && (
          <div className="perm-strip" role="alertdialog" aria-label="Permission required">
            <div className="perm-strip-head">
              <Shield size={13} />
              <span className="perm-strip-title">Permission required</span>
              <span className="perm-strip-tool">{TOOL_LABELS[pendingPerm.tool] || pendingPerm.tool}<span className="perm-toolname">{pendingPerm.tool}</span></span>
            </div>
            <div className="perm-strip-summary">{permissionSummary(pendingPerm.tool, pendingPerm.input)}</div>
            <details className="perm-strip-details">
              <summary>Review request details</summary>
              <pre className="perm-strip-input">{pendingPerm.input}</pre>
            </details>
            <div className="perm-strip-actions">
              <span className="perm-hint">Agent paused — “Always allow” skips future {pendingPerm.tool} prompts this session.</span>
              <button className="perm-btn perm-deny" onClick={() => void answerPermission('deny')}>Deny</button>
              <button className="perm-btn perm-always" title={`Always allow skips future ${pendingPerm.tool} prompts this session`} onClick={() => void answerPermission('always')}>Always allow</button>
              <button className="perm-btn perm-allow" onClick={() => void answerPermission('allow')}>Allow</button>
            </div>
          </div>
        )}
        <div className="input-top">
          <div className="input-ghost" aria-hidden="true">
            <span className="input-ghost-typed">{input}</span>
            <span className="input-ghost-rest">{getGhost(input)}</span>
          </div>
          <textarea id="chat-input" name="chat-input" ref={inputRef} className="input" placeholder="Ask anything..." value={input} onChange={e => { setInput(e.target.value); setSlashDismissed(false); setSlashIdx(0); setSugIdx(0); e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px'; }} onKeyDown={handleKey} onInput={e => { const t = e.target as HTMLTextAreaElement; t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }} rows={1} />
        </div>
        {slashList.length > 0 && (
          <div className="slash-menu">
            {slashList.map((c, i) => (
              <div
                key={c.cmd}
                className={`slash-item ${i === slashActive ? 'active' : ''}`}
                onMouseEnter={() => setSlashIdx(i)}
                onMouseDown={(ev) => { ev.preventDefault(); runSlashCmd(c) }}
              >
                <span className="slash-cmd">{c.cmd}</span>
                <span className="slash-desc">{c.desc}</span>
              </div>
            ))}
          </div>
        )}
        {slashList.length === 0 && suggestList.length > 0 && (
          <div className="suggest-menu">
            {suggestList.map((s, i) => (
              <div
                key={s}
                className={`suggest-item ${i === suggestActive ? 'active' : ''}`}
                onMouseEnter={() => setSugIdx(i)}
                onMouseDown={(ev) => { ev.preventDefault(); applySuggestion(s) }}
              >
                <span className="suggest-text">{suggestSuffix(s)}</span>
                {i === suggestActive && <kbd className="suggest-tab">Tab</kbd>}
              </div>
            ))}
          </div>
        )}
        {attachments.length > 0 && (
          <div className="attached-items">
            {attachments.map(a => {
              const ext = a.name.split('.').pop()?.toLowerCase() || ''
              const getIconClass = () => {
                if (['xlsx', 'xls'].includes(ext)) return 'excel'
                if (ext === 'csv') return 'csv'
                if (ext === 'json') return 'json'
                if (ext === 'pdf') return 'pdf'
                if (['docx', 'doc'].includes(ext)) return 'word'
                if (['txt', 'md', 'log'].includes(ext)) return 'text'
                return 'default'
              }
              const showThumb = isImgPreview(a.preview) && !thumbErr.has(a.id)
              return (
                <div key={a.id} className={`attached-chip attached-${a.type}`}>
                  {showThumb ? (
                    <img src={a.preview} alt={a.name} className="attached-thumb" onError={() => setThumbErr(prev => new Set(prev).add(a.id))} />
                  ) : a.type === 'link' ? (
                    <Link size={14} />
                  ) : a.type === 'webpage' ? (
                    <Globe size={14} />
                  ) : (
                    <span className={`doc-attach-icon ${getIconClass()}`}>{(ext || 'file').toUpperCase().slice(0, 3)}</span>
                  )}
                  <span className="attached-name">{a.name.length > 20 ? a.name.slice(0, 20) + '...' : a.name}</span>
                  <button className="attached-remove" onClick={() => removeAttachment(a.id)}><X size={12} /></button>
                </div>
              )
            })}
          </div>
        )}
        <div className="input-bottom">
          <div className="input-left">
            <div className="attach-wrap">
              <button className="attach-btn" title="Attach" onClick={() => { setShowAttachMenu(!showAttachMenu); setShowModeSwitcher(false); setShowModelSwitcher(false) }}>
                <Plus size={13} className={`attach-icon ${showAttachMenu ? 'rotated' : ''}`} />
              </button>
              {showAttachMenu && (
                <div className="attach-dropdown">
                  <div className="attach-item" onClick={() => { imageInputRef.current?.click(); setShowAttachMenu(false) }}>
                    <Image size={11} /><span>Image</span>
                  </div>
                  <div className="attach-item" onClick={() => { fileInputRef.current?.click(); setShowAttachMenu(false) }}>
                    <FileText size={11} /><span>File</span>
                  </div>
                  <div className="attach-item" onClick={handleScreenshot}>
                    <Camera size={11} /><span>Screenshot</span>
                  </div>
                  <div className="attach-item" onClick={() => { setShowLinkInput(true); setShowAttachMenu(false) }}>
                    <Link size={11} /><span>Link</span>
                  </div>
                  <div className="attach-item" onClick={() => { setShowWebpageInput(true); setShowAttachMenu(false) }}>
                    <Globe size={11} /><span>Webpage</span>
                  </div>
                </div>
              )}
            </div>
            <input id="file" name="file" ref={imageInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
            <input id="file-1" name="file-1" ref={fileInputRef} type="file" style={{ display: 'none' }} onChange={handleFileUpload} />
            <ModeSwitcher
              mode={mode}
              onChange={setMode}
              autoMode={autoMode}
              open={showModeSwitcher}
              setOpen={v => { setShowModeSwitcher(v); if (v) setShowModelSwitcher(false) }}
            />
          </div>
          <div className="input-right">
            {tokens > 0 && (
              <span className="token-badge" title="Tokens used this turn">
                {tokens >= 1000 ? `${(tokens / 1000).toFixed(1)}k` : tokens} tok
              </span>
            )}
            <div className="model-switcher-wrap">
              <button className="model-switcher-btn" onClick={() => { setShowModelSwitcher(!showModelSwitcher); setShowModeSwitcher(false) }}>
                <Cpu size={12} /><span className="model-switcher-name">{model === 'auto' ? 'Auto' : getAllModels().find(m => m.id === model)?.name || model}</span><ChevronDown size={11} />
              </button>
              {showModelSwitcher && <div className="model-dropdown">
                <div className={`model-dropdown-item ${model === 'auto' ? 'active' : ''}`} onClick={() => { setModel('auto'); localStorage.setItem('plume-model', 'auto'); setShowModelSwitcher(false) }}><span>Auto (Best Model)</span>{model === 'auto' && <span className="model-dropdown-check">&#10003;</span>}</div>
                {getEnabledModels().map(m => (
                  <div key={m.id} className={`model-dropdown-item ${model === m.id ? 'active' : ''}`} onClick={() => { setModel(m.id); localStorage.setItem('plume-model', m.id); setShowModelSwitcher(false) }}><span>{m.name}</span>{model === m.id && <span className="model-dropdown-check">&#10003;</span>}</div>
                ))}</div>}
            </div>
            {loading ? <button className="send stop" onClick={stopGeneration}><Square size={12} /></button> : <>
              <button
                className={`send mic-btn ${listening ? 'listening' : ''}`}
                onClick={toggleVoiceInput}
                disabled={!('SpeechRecognition' in (window as any) || 'webkitSpeechRecognition' in (window as any))}
                title={listening ? 'Stop voice input' : 'Voice input'}
              >
                <Mic size={13} />
              </button>
              <button className="send" onClick={() => { void send() }} disabled={!input.trim() && attachments.length === 0}><ArrowUp size={13} /></button>
            </>}
          </div>
        </div>
        {(showLinkInput || showWebpageInput) && (
          <div className="link-input-popup">
            <Link size={14} />
            <input
              id="link-input"
              name="link-input"
              type="url"
              placeholder={showLinkInput ? 'Paste a link...' : 'Paste a webpage URL...'}
              value={showLinkInput ? linkInput : webpageInput}
              onChange={e => showLinkInput ? setLinkInput(e.target.value) : setWebpageInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); showLinkInput ? handleAddLink() : handleAddWebpage() } if (e.key === 'Escape') { setShowLinkInput(false); setShowWebpageInput(false) } }}
              autoFocus
            />
            <button className="link-input-ok" onClick={showLinkInput ? handleAddLink : handleAddWebpage}>
              <ArrowUp size={14} />
            </button>
            <button className="link-input-cancel" onClick={() => { setShowLinkInput(false); setShowWebpageInput(false) }}>
              <X size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
  const rightPanelHeader = (
    <div
      className={`right-panel-header main-topbar-panel-header ${rightPanelExpanded ? 'expanded' : ''}`}
      style={rightPanelExpanded ? undefined : { width: `min(${rightPanelWidth}px, 50vw)` }}
    >
      <div className={`right-panel-tab-add-wrap ${tabAddOpen ? 'open' : ''}`}>
        <button
          type="button"
          className="right-panel-tab-add-btn"
          aria-haspopup="menu"
          aria-expanded={tabAddOpen}
          aria-label="New tab"
          title="New tab"
          onClick={() => setTabAddOpen(v => !v)}
        >
          +
        </button>
        {tabAddOpen && (
          <div className="right-panel-tab-add-menu" role="menu" ref={addMenuRef}>
            {([
              { id: 'browser' as PanelTabType, label: 'Browser', icon: <Globe size={13} /> },
              { id: 'changes' as PanelTabType, label: 'Changes', icon: <GitBranch size={13} /> },
              { id: 'terminal' as PanelTabType, label: 'powershell', icon: <TerminalSquare size={13} /> },
              { id: 'file' as PanelTabType, label: 'Files', icon: <FileText size={13} /> },
            ]).map(item => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                className="right-panel-add-item"
                onClick={() => { setTabAddOpen(false); openPanelTab(item.id, true) }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {panelTabs.length > 0 ? (
        <div className="right-panel-tabs">
          {panelTabs.map(tab => (
            <div
              key={tab.id}
              className={`right-panel-tab ${activePanelTab === tab.id ? 'active' : ''}`}
              onClick={() => setActivePanelTab(tab.id)}
              onAuxClick={e => { if (e.button === 1) { e.preventDefault(); closePanelTab(tab.id, e) } }}
            >
              {tab.type === 'browser' && (
                browserLoading
                  ? <span className="right-panel-tab-spin" aria-hidden="true" />
                  : <Globe size={13} />
              )}
              {tab.type === 'changes' && <GitBranch size={13} />}
              {tab.type === 'terminal' && <TerminalSquare size={13} />}
              {tab.type === 'file' && <FileText size={13} />}
              {tab.type === 'editor' && <FileText size={13} />}
              <span>
                {tab.type === 'editor'
                  ? (tab.path?.split(/[\\/]/).pop() || 'File')
                  : tab.type === 'browser' ? 'Browser' : tab.type === 'changes' ? 'Changes' : tab.type === 'terminal' ? 'powershell' : 'Files'}
              </span>
              <button
                type="button"
                className="right-panel-tab-close"
                onClick={e => closePanelTab(tab.id, e)}
                title={browserLoading && tab.type === 'browser' ? 'Stop' : 'Close tab'}
              >
                <X size={11} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="right-panel-tabs-empty" />
      )}
      <div className="right-panel-header-actions">
        <button
          type="button"
          className="icon-btn"
          onClick={() => setRightPanelExpanded(v => !v)}
          title={rightPanelExpanded ? 'Restore panel' : 'Expand panel'}
        >
          {rightPanelExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
        </button>
      </div>
    </div>
  )
  return (
    <div className="ide">
      <div className="titlebar" data-tauri-drag-region>
        <div className="titlebar-left">
          <div className="titlebar-logo"><PlumeLogo size={13} /></div>
          <MenuBar menus={appMenus} className="titlebar-menus" />
        </div>
        <div className="titlebar-center">
            <button type="button" className="titlebar-search" onClick={() => setCommandPaletteOpen(true)} title="Search workspace (Ctrl+K)">
              <Search size={13} />
              <span>{activeProject ? projectName(activeProject) : 'Search workspace, files, and commands'}</span>
              <kbd>Ctrl K</kbd>
            </button>
        </div>
        <div className="titlebar-actions">
          <button
            type="button"
            className="titlebar-action"
            title={`Theme: ${themeTitle} (click to cycle)`}
            aria-label={`Theme: ${themeTitle}. Change theme`}
            onClick={toggle}
          >
            {themeIcon}
          </button>
          <button
            type="button"
            className="titlebar-action"
            title="Settings (Ctrl+,)"
            aria-label="Open settings"
            onClick={() => openSettingsTab('general')}
          >
            <SettingsIcon size={13} />
          </button>
          <button
            type="button"
            className="titlebar-window-control"
            title="Minimize"
            aria-label="Minimize window"
            disabled={!appWindow}
            onClick={minimizeWindow}
          >
            <Minus size={14} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className="titlebar-window-control"
            title={windowMaximized ? 'Restore down' : 'Maximize'}
            aria-label={windowMaximized ? 'Restore window' : 'Maximize window'}
            disabled={!appWindow}
            onClick={toggleWindowMaximize}
          >
            {windowMaximized ? <Copy size={12} strokeWidth={1.5} /> : <Square size={12} strokeWidth={1.5} />}
          </button>
          <button
            type="button"
            className="titlebar-window-control titlebar-window-close"
            title="Close"
            aria-label="Close window"
            disabled={!appWindow}
            onClick={closeWindow}
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
      </div>
      <div className="ide-body" data-view={view}>
        <aside className={`sidebar view-${view} ${sidebarOpen ? '' : 'collapsed'}`}>
          <nav className="activity-rail" aria-label="Workspace tools">
            <div className="rail-brand" aria-hidden="true"><PlumeLogo size={17} className="rail-logo" /></div>
            <button className={`rail-btn ${rightPanelOpen && activePanelTab === 'file' ? 'active' : ''}`} aria-label="Explorer" title="Explorer" onClick={() => openPanelTab('file')}>
              <Folder size={18} />
            </button>
            <button className="rail-btn" aria-label="Search" title="Search" onClick={() => setCommandPaletteOpen(true)}>
              <Search size={18} />
            </button>
            <button className={`rail-btn ${rightPanelOpen && activePanelTab === 'changes' ? 'active' : ''}`} aria-label="Source control" title="Source control" onClick={() => openPanelTab('changes')}>
              <GitBranch size={18} />
            </button>
            <button className={`rail-btn ${view === 'chat' ? 'active' : ''}`} aria-label="Agent tasks" title="Agent tasks" onClick={() => { setSettingsOpen(false); setPanelOpen(false); }}>
              <MessageSquare size={18} />
            </button>
            <span className="rail-spacer" />
            <button className="rail-btn" aria-label="Settings" title="Settings" onClick={() => openSettingsTab('general')}>
              <SettingsIcon size={18} />
            </button>
          </nav>
          <div className="sidebar-content">
            <div className={`sidebar-top ${view === 'settings' ? 'settings-sidebar-top' : ''}`}>
              <div className="sb-history">
                {view === 'settings' && (
                  <button className="sb-icon" onClick={() => setSettingsOpen(false)} title="Back">
                    <ArrowLeft size={14} />
                  </button>
                )}
              </div>
              {view === 'settings' && <span className="settings-sidebar-title">Settings</span>}
            </div>
            {view === 'settings' ? (
              <SettingsSidebar
                tab={settingsTab}
                onTabChange={setSettingsTab}
                search={settingsSearch}
                onSearchChange={setSettingsSearch}
                footer={userNav}
              />
            ) : (
              <>
                <nav className="sb-nav">
                  <button className={`sb-item ${view === 'chat' ? 'active' : ''}`} onClick={newChat}>
                    <MessageSquare size={15} /> <span>New Chat</span>
                  </button>
                  <button className="sb-item" onClick={() => setCommandPaletteOpen(true)}>
                    <Search size={15} /> <span>Search</span>
                  </button>
                  <button className={`sb-item ${view === 'automations' ? 'active' : ''}`} onClick={() => setPanelOpen(panelOpen === 'automations' ? false : 'automations')}>
                    <TerminalSquare size={15} /> <span>Automations</span>
                  </button>
                  <button
                    className={`sb-item ${view === 'customize' ? 'active' : ''}`}
                    onClick={() => setPanelOpen(panelOpen === 'customize' ? false : 'customize')}
                  >
                    <LayoutDashboard size={15} /> <span>Customize</span>
                  </button>
                </nav>
                {sidebarPrefs.showProjects && (
                  <div
                    className={`sb-section sb-section-toggle ${projectsOpen ? 'open' : ''}`}
                  >
                    <span
                      className="sb-section-label"
                      title="Open folder as project"
                      onClick={e => { e.stopPropagation(); void openFolderAsProject() }}
                    >
                      Projects
                      <ChevronRight
                        size={12}
                        className="sb-section-chevron"
                        onClick={e => { e.stopPropagation(); setProjectsOpen(v => !v) }}
                      />
                    </span>
                    <button className="sb-section-btn" title="Open folder as project" onClick={e => { e.stopPropagation(); void openFolderAsProject() }}>
                      <Plus size={14} />
                    </button>
                  </div>
                )}
                {sidebarPrefs.showProjects && projectsOpen && (
                  <div className="sb-project-tree">
                    {!localProjects.filter(p => !isRootProject(p)).length && (
                      <div className="sb-empty">No Projects</div>
                    )}
                    {localProjects
                      .filter(p => !isRootProject(p))
                      .map(p => (
                        <div
                          key={p.id}
                          className={`sb-proj-row ${(activeProject?.path || '').replace(/[\\/]+$/, '').toLowerCase() === (p.path || '').replace(/[\\/]+$/, '').toLowerCase() ? 'active' : ''}`}
                          title={p.path}
                        >
                          <button
                            className={`sb-item sb-project sb-project-child ${(activeProject?.path || '').replace(/[\\/]+$/, '').toLowerCase() === (p.path || '').replace(/[\\/]+$/, '').toLowerCase() ? 'active' : ''}`}
                            onClick={() => applyProject(p)}
                          >
                            <Folder size={13} />
                            <span className="sb-project-name">{projectName(p)}</span>
                          </button>
                          <button className="sb-row-del" title="Remove from Projects" onClick={e => { e.stopPropagation(); deleteProject(p) }}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                  </div>
                )}
                {sidebarPrefs.showRepos && (
                  <div
                    className={`sb-section sb-section-toggle ${reposOpen ? 'open' : ''}`}
                    onClick={() => setReposOpen(v => !v)}
                  >
                    <span className="sb-section-label">
                      Repositories
                      <ChevronRight size={12} className="sb-section-chevron" />
                    </span>
                    <div className="sb-section-actions" onClick={e => e.stopPropagation()}>
                      <button className={`sb-icon-sm ${repoFilterOpen ? 'active' : ''}`} title="Filter repos" onClick={() => { setRepoFilterOpen(v => !v); if (repoFilterOpen) setRepoFilterQuery('') }}><MoreHorizontal size={14} /></button>
                      <button className="sb-icon-sm" title="Refresh repos" onClick={loadRepos}><RefreshCw size={14} /></button>
                    </div>
                  </div>
                )}
                {sidebarPrefs.showRepos && reposOpen && repoFilterOpen && (
                  <div className="sb-repo-filter">
                    <input
                      id="repo-filter"
                      name="repo-filter"
                      type="text"
                      placeholder="Filter repositories…"
                      value={repoFilterQuery}
                      onChange={e => setRepoFilterQuery(e.target.value)}
                      autoFocus
                    />
                  </div>
                )}
                {sidebarPrefs.showRepos && reposOpen && (
                  <div className="sb-repo-list">
                    {repos.length === 0 ? (
                      <div className="sb-repo-empty">No cloned repos in workspace</div>
                    ) : (() => {
                      const seen = new Set<string>()
                      const fq = repoFilterQuery.trim().toLowerCase()
                      const unique = repos.filter(repo => {
                        const key = repo.path.replace(/\\/g, '/').toLowerCase().replace(/\/+$/, '')
                        if (seen.has(key)) return false
                        seen.add(key)
                        if (fq && !`${repo.name} ${repo.path} ${repo.remote || ''}`.toLowerCase().includes(fq)) return false
                        return true
                      })
                      if (!unique.length) return <div className="sb-repo-empty">No repos match filter</div>
                      return unique.map(repo => (
                        <div key={repo.path} className={`sb-repo-row ${activeProject?.path === repo.path ? 'active' : ''}`}>
                          <button
                            className={`sb-repo ${activeProject?.path === repo.path ? 'active' : ''}`}
                            onClick={() => openRepo(repo)}
                            title={repo.remote || repo.path}
                          >
                            <Folder size={14} />
                            <span>{repo.name || 'Repository'}</span>
                          </button>
                          <button className="sb-row-del" title="Delete repository" onClick={e => { e.stopPropagation(); void deleteRepo(repo) }}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))
                    })()}
                  </div>
                )}
                <div className="sb-chat-list">
                  {projectConvs.map(c => (
                    <div key={c.id} className={`sb-chat ${c.id === activeId ? 'active' : ''}`} onClick={() => selectChat(c.id)}>
                      <span className="sb-chat-dot" />
                      <span className="sb-chat-title">{c.title}</span>
                      <span className="sb-chat-time">{timeAgo(c.createdAt)}</span>
                      <button className="sb-chat-delete" onClick={e => { e.stopPropagation(); deleteChat(c.id) }} title="Delete">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="sidebar-bottom">
                  {userNav}
                </div>
              </>
            )}
          </div>
        </aside>
        <div className="main-area">
          <div className={`main-topbar view-${view} ${rightPanelOpen ? 'panel-open' : ''}`}>
            <div className="main-topbar-left">
              {(view === 'customize' || view === 'automations') && (
                <button className="icon-btn" onClick={() => setPanelOpen(false)} title="Back to chat">
                  <ArrowLeft size={15} />
                </button>
              )}
              <button
                className="icon-btn topbar-sidebar-toggle"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                title={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
              >
                <PanelLeft size={15} />
              </button>
              {view === 'chat' && <span className="topbar-view-label">Plume Code</span>}
              {view === 'settings' && <span className="topbar-view-label">Settings</span>}
              {view === 'automations' && <span className="topbar-view-label">Automations</span>}
              {view === 'customize' && <span className="topbar-view-label">Customize</span>}
            </div>
            <div className="main-topbar-right">
              {view === 'chat' && (
                <button className="topbar-link" title="Open IDE panel" onClick={() => { openPanelTab('file'); setSidebarOpen(true) }}><ExternalLink size={13} /> IDE</button>
              )}
              <div className="topbar-more-wrap">
                <button className="icon-btn" title="More" onClick={() => setShowTopMore(v => !v)}><MoreHorizontal size={15} /></button>
                {showTopMore && (
                  <div className="topbar-more-menu">
                    <div className="topbar-more-item" onClick={() => { setCommandPaletteOpen(true); setShowTopMore(false) }}><List size={13} /> <span>Command Palette…</span></div>
                    <div className="topbar-more-item" onClick={() => { openPanelTab('terminal'); setShowTopMore(false) }}><TerminalSquare size={13} /> <span>Terminal</span></div>
                    <div className="topbar-more-item" onClick={() => { openPanelTab('changes'); setShowTopMore(false) }}><GitCompare size={13} /> <span>Changes</span></div>
                    <div className="topbar-more-item" onClick={() => { openPanelTab('browser'); setShowTopMore(false) }}><Globe size={13} /> <span>Browser</span></div>
                    <div className="topbar-more-sep" />
                    <div className="topbar-more-item" onClick={() => { setSettingsOpen(true); setShowTopMore(false) }}><SettingsIcon size={13} /> <span>Settings</span></div>
                    <div className="topbar-more-item" onClick={() => { toggle(); setShowTopMore(false) }}>{theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />} <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span></div>
                    <div className="topbar-more-sep" />
                    <div className="topbar-more-item" onClick={() => { void openFolderAsProject(); setShowTopMore(false) }}><FolderOpen size={13} /> <span>Open Folder…</span></div>
                    <div className="topbar-more-item" onClick={() => { void startNewFolder(); setShowTopMore(false) }}><FolderPlus size={13} /> <span>New Folder…</span></div>
                  </div>
                )}
              </div>
              <button className="icon-btn topbar-theme-toggle" onClick={toggle} title={themeTitle}>{themeIcon}</button>
              <button
                className={`icon-btn topbar-panel-toggle ${rightPanelOpen ? 'active' : ''}`}
                onClick={() => setRightPanelOpen(v => !v)}
                title={rightPanelOpen ? 'Close panel' : 'Open panel'}
                aria-label={rightPanelOpen ? 'Close panel' : 'Open panel'}
              >
                <PanelRight size={15} />
              </button>
              {rightPanelOpen && rightPanelHeader}
            </div>
          </div>
          <div className={`main-body ${rightPanelOpen && rightPanelExpanded ? 'panel-expanded' : ''}`}>
            <div className="main-content">
            {view === 'settings' ? (
              <Settings
                open={settingsOpen}
                tab={settingsTab}
                onModelChange={(m) => { setModel(m); localStorage.setItem('plume-model', m) }}
                onProfileChange={name => setUser(name)}
                onLogout={handleLogout}
              />
            ) : view === 'automations' ? (
              <Automations onRun={(prompt) => { setPanelOpen(false); setTimeout(() => void send(prompt), 0) }} />
            ) : view === 'customize' ? (
              <Customize />
            ) : messages.length === 0 ? (
            <div className="home">
              <div className="home-center">
                <div className="home-brand">
                  <span className="home-brand-mark"><PlumeLogo size={16} /></span>
                  <span className="home-brand-text">Plume Code</span>
                </div>
                <div className="home-context">
                  <div className="home-ctx-wrap">
                    <button
                      className={`home-ctx-btn ${showScratchMenu ? 'open' : ''}`}
                      onClick={() => setShowScratchMenu(v => !v)}
                    >
                      <SquarePen size={13} /> {scratchSelection.startsWith('folder:') ? scratchSelection.slice(7).split(/[\\/]/).pop() || scratchSelection.slice(7) : scratchSelection} <ChevronDown size={12} className={showScratchMenu ? 'rotated' : ''} />
                    </button>
                    {showScratchMenu && (
                      <div className="home-ctx-dropdown">
                        <div className="home-ctx-search">
                          <input id="home-ctx-search" name="home-ctx-search" type="text" placeholder="Search repos, cloud environments..." value={homeSearch} onChange={e => setHomeSearch(e.target.value)} />
                        </div>
                        <div className="home-ctx-section">Repos</div>
                        <div
                          className={`home-ctx-item ${scratchFlyout === 'pc' ? 'open' : ''}`}
                          onMouseEnter={() => setScratchFlyout('pc')}
                          onMouseLeave={() => setScratchFlyout(f => (f === 'pc' ? null : f))}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg>
                          <span>On This PC</span>
                          <ChevronRight size={12} />
                          {scratchFlyout === 'pc' && (
                            <div className="home-ctx-flyout" onClick={e => e.stopPropagation()}>
                              <div className="home-ctx-flyout-scroll">
                                {visibleProjects.length > 0 ? visibleProjects.map(p => (
                                  <div
                                    key={p.id}
                                    className="home-ctx-item"
                                    onClick={() => { applyProject(p); setScratchSelection(`folder:${p.path}`); setShowScratchMenu(false); setScratchFlyout(null) }}
                                    title={p.path}
                                  >
                                    <Folder size={14} />
                                    <span>{projectName(p)}</span>
                                  </div>
                                )) : (
                                  <div className="home-ctx-item home-ctx-empty">No projects</div>
                                )}
                              </div>
                              <div className="home-ctx-sep" />
                              <div
                                className="home-ctx-item"
                                onClick={() => { void openFolderAsProject(); setShowScratchMenu(false); setScratchFlyout(null) }}
                              >
                                <FolderOpen size={14} />
                                <span>Open Folder</span>
                              </div>
                            </div>
                          )}
                        </div>
                        <div
                          className={`home-ctx-item ${scratchFlyout === 'remote' ? 'open' : ''}`}
                          onMouseEnter={() => setScratchFlyout('remote')}
                          onMouseLeave={() => setScratchFlyout(f => (f === 'remote' ? null : f))}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>
                          <span>Remote</span>
                          <ChevronRight size={12} />
                          {scratchFlyout === 'remote' && (
                            <div className="home-ctx-flyout home-ctx-flyout-wide" onClick={e => e.stopPropagation()}>
                              <div className="home-ctx-search">
                                <input id="search-remote-repos" name="search-remote-repos"
                                  type="text"
                                  placeholder="Search remote repos..."
                                  value={remoteSearch}
                                  onChange={e => setRemoteSearch(e.target.value)}
                                />
                              </div>
                              <div className="home-ctx-item home-ctx-multi">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 12 2 2 4-4"/></svg>
                                <span>Select Multiple</span>
                                <button
                                  type="button"
                                  className={`home-ctx-toggle ${multiSelect ? 'on' : ''}`}
                                  onClick={() => setMultiSelect(v => !v)}
                                  aria-label="Toggle multi select"
                                >
                                  <span className="home-ctx-toggle-knob" />
                                </button>
                              </div>
                              <div className="home-ctx-flyout-scroll home-ctx-flyout-list">
                                {(() => {
                                  const q = remoteSearch.trim().toLowerCase()
                                  const remoteRepos = repos.filter(r => {
                                    if (!q) return true
                                    const label = (r.remote || r.path || '').toLowerCase()
                                    return label.includes(q) || r.name.toLowerCase().includes(q)
                                  })
                                  if (!remoteRepos.length) return <div className="home-ctx-item home-ctx-empty">No remote repos</div>
                                  return remoteRepos.map(r => {
                                    const label = r.remote
                                      ? r.remote.replace(/^https?:\/\/[^/]+\//, '').replace(/\.git$/, '')
                                      : r.name
                                    return (
                                      <div
                                        key={r.path}
                                        className="home-ctx-item"
                                        onClick={() => { openRepo(r); setScratchSelection(`repo:${r.path}`); setShowScratchMenu(false); setScratchFlyout(null) }}
                                        title={r.remote || r.path}
                                      >
                                        <Folder size={14} />
                                        <span>{label}</span>
                                      </div>
                                    )
                                  })
                                })()}
                              </div>
                            </div>
                          )}
                        </div>
                        <div
                          className={`home-ctx-item ${scratchSelection === 'Start from scratch' ? 'active' : ''}`}
                          onClick={() => { setScratchSelection('Start from scratch'); setShowScratchMenu(false) }}
                        >
                          <Plus size={14} />
                          <span>Start from scratch</span>
                          {scratchSelection === 'Start from scratch'
                            ? <span className="home-ctx-check">&#10003;</span>
                            : null}
                        </div>
                        <div className="home-ctx-sep" />
                        <div
                          className={`home-ctx-item ${scratchFlyout === 'folders' ? 'open' : ''}`}
                          onMouseEnter={() => setScratchFlyout('folders')}
                          onMouseLeave={() => setScratchFlyout(f => (f === 'folders' ? null : f))}
                        >
                          <FolderOpen size={14} />
                          <span>Use Existing...</span>
                          <ChevronRight size={12} />
                          {scratchFlyout === 'folders' && (
                            <div className="home-ctx-flyout" onClick={e => e.stopPropagation()}>
                              <div className="home-ctx-flyout-scroll home-ctx-flyout-list">
                                {visibleProjects.length > 0 ? visibleProjects.map(p => {
                                  const folderKey = `folder:${p.path}`
                                  const isActive = scratchSelection === folderKey
                                  return (
                                    <div
                                      key={p.id}
                                      className={`home-ctx-item home-ctx-folder ${isActive ? 'active' : ''}`}
                                      onClick={() => { applyProject(p); setScratchSelection(folderKey); setShowScratchMenu(false); setScratchFlyout(null) }}
                                      title={p.path}
                                    >
                                      <Folder size={14} />
                                      <div className="home-ctx-folder-info">
                                        <span className="home-ctx-folder-name">{projectName(p)}</span>
                                        <span className="home-ctx-folder-path">{p.path}</span>
                                      </div>
                                      {isActive && <span className="home-ctx-check">&#10003;</span>}
                                    </div>
                                  )
                                }) : (
                                  <div className="home-ctx-item home-ctx-empty">No folders yet</div>
                                )}
                              </div>
                              <div className="home-ctx-sep" />
                              <div
                                className="home-ctx-item"
                                onClick={() => { void openFolderAsProject(); setShowScratchMenu(false); setScratchFlyout(null) }}
                              >
                                <FolderOpen size={14} />
                                <span>Open Folder</span>
                              </div>
                            </div>
                          )}
                        </div>
                        <div
                          className={`home-ctx-item ${scratchSelection === 'New Folder' ? 'active' : ''}`}
                          onClick={() => { setScratchSelection('New Folder'); void startNewFolder() }}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 10v6"/><path d="M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>
                          <span>New Folder</span>
                          {scratchSelection === 'New Folder'
                            ? <span className="home-ctx-check">&#10003;</span>
                            : null}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="home-ctx-proj-wrap">
                    <button
                      className={`home-ctx-btn ${showProjectMenu ? 'open' : ''}`}
                      onClick={() => setShowProjectMenu(v => !v)}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg>
                      {projectSelection} <ChevronDown size={12} />
                    </button>
                    {showProjectMenu && (
                      <div className="home-ctx-dropdown home-ctx-dropdown-proj">
                        <div className="home-ctx-section">Run on</div>
                        <div
                          className={`home-ctx-item ${projectSelection === 'This PC' ? 'active' : ''}`}
                          onClick={() => { setProjectSelection('This PC'); setShowProjectMenu(false) }}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg>
                          <span>This PC</span>
                          {projectSelection === 'This PC' && (
                            <span className="home-ctx-check">&#10003;</span>
                          )}
                        </div>
                        <div
                          className={`home-ctx-item ${projectSelection.startsWith('Remote') ? 'active' : ''} ${scratchFlyout === 'runremote' ? 'open' : ''}`}
                          onMouseEnter={() => setScratchFlyout('runremote')}
                          onMouseLeave={() => setScratchFlyout(f => (f === 'runremote' ? null : f))}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>
                          <span>Remote Machine</span>
                          <ChevronRight size={12} />
                          {scratchFlyout === 'runremote' && (
                            <div className="home-ctx-flyout" onClick={e => e.stopPropagation()}>
                              <div className="home-ctx-search">
                                <input
                                  id="remote-host-input"
                                  name="remote-host-input"
                                  type="text"
                                  placeholder="user@host or SSH alias…"
                                  value={remoteHostInput}
                                  onChange={e => setRemoteHostInput(e.target.value)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter' && remoteHostInput.trim()) {
                                      const h = remoteHostInput.trim()
                                      if (!remoteHosts.includes(h)) setRemoteHosts(prev => [h, ...prev])
                                      setRemoteHostInput('')
                                    }
                                  }}
                                />
                              </div>
                              <div className="home-ctx-flyout-scroll home-ctx-flyout-list">
                                <div
                                  className={`home-ctx-item ${projectSelection === 'This PC' ? 'active' : ''}`}
                                  onClick={() => { setProjectSelection('This PC'); setShowProjectMenu(false); setScratchFlyout(null) }}
                                >
                                  <span>Run on This PC</span>
                                  {projectSelection === 'This PC' && <span className="home-ctx-check">&#10003;</span>}
                                </div>
                                {remoteHosts.length === 0 ? (
                                  <div className="home-ctx-item home-ctx-empty">No saved hosts — add user@host above</div>
                                ) : remoteHosts.map(h => (
                                  <div
                                    key={h}
                                    className={`home-ctx-item ${projectSelection === `Remote: ${h}` ? 'active' : ''}`}
                                    onClick={() => { setProjectSelection(`Remote: ${h}`); localStorage.setItem('plume-remote-host', h); setShowProjectMenu(false); setScratchFlyout(null) }}
                                    title={h}
                                  >
                                    <span>{h}</span>
                                    {projectSelection === `Remote: ${h}` && <span className="home-ctx-check">&#10003;</span>}
                                    <button
                                      type="button"
                                      className="home-ctx-host-del"
                                      onClick={ev => { ev.stopPropagation(); setRemoteHosts(prev => prev.filter(x => x !== h)) }}
                                      aria-label={`Remove ${h}`}
                                    >
                                      <X size={11} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                {inputBar}
                <div className="home-chips">
                  <button className="home-chip" onClick={() => { setInput('Plan a new idea: '); setMode('plan'); inputRef.current?.focus() }}>
                    <Lightbulb size={13} /> Plan New Idea <kbd>Tab</kbd>
                  </button>
                  <button className="home-chip" onClick={() => { setMode('agent'); inputRef.current?.focus() }}>
                    <Layers size={13} /> Multitask
                  </button>
                </div>
              </div>
              <div className="home-hint">
                Use <code>/debug</code> to solve bugs that are hard to reproduce or understand
              </div>
            </div>
          ) : (
            <>
              {searchOpen && (
                <div className="find-bar">
                  <Search size={13} />
                  <input
                    id="find-in-chat"
                    name="find-in-chat"
                    type="text"
                    placeholder="Find in chat…"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Escape') { setSearchOpen(false); setSearchQuery('') } }}
                    autoFocus
                  />
                  <span className="find-count">
                    {searchQuery.trim()
                      ? `${messages.filter(m => m.content.toLowerCase().includes(searchQuery.trim().toLowerCase())).length} matches`
                      : ''}
                  </span>
                  <button className="find-close" onClick={() => { setSearchOpen(false); setSearchQuery('') }} title="Close (Esc)"><X size={12} /></button>
                </div>
              )}
              <div className="chat" ref={chatRef}>
                <div className="date-divider"><span>Today</span></div>
                {messages.filter(m => {
                  if (searchQuery && !m.content.toLowerCase().includes(searchQuery.toLowerCase())) return false
                  if (m.role === 'assistant' && !m.content && !(m.toolCalls && m.toolCalls.length > 0) && !(m.problems && m.problems.length > 0) && !m.decision && !(loading && m.id === messages[messages.length - 1]?.id)) return false
                  return true
                }).map(m => (
                  <div key={m.id} className={`msg ${m.role} ${m.role === 'assistant' && loading && m.id === messages[messages.length - 1]?.id ? 'msg-streaming' : ''}`}>
                    {m.role === 'assistant' && (
                      <div className="msg-avatar assistant plume-avatar" aria-hidden="true">
                        <PlumeLogo size={15} />
                      </div>
                    )}
                    {m.role === 'user' && (
                      <div className="msg-avatar user" aria-hidden="true">
                        {(user || 'U').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="msg-body">                      {m.role === 'assistant' ? (<>                        {m.toolCalls && m.toolCalls.length > 0 && <div className="tool-calls">{m.toolCalls.map((tc, i) => (
                          <ToolCallBlock
                            key={i}
                            tc={tc}
                            onExpand={['file_read', 'file_write', 'file_saved', 'file_edit'].includes(tc.name)
                              ? () => {
                                  const path = toolFilePathOf(tc.input)
                                  if (path) openFileInPanel(path)
                                }
                              : undefined}
                          />
                        ))}
                        </div>}
                        {m.problems && m.problems.length > 0 && <div className="agent-problems" aria-live="polite" aria-label="Live agent problems">
                          {m.problems.map(problem => (
                            <AgentProblemCard key={problem.id} problem={problem} />
                          ))}
                        </div>}
                        {m.decision && (
                          <DecisionBlock d={m.decision} onPick={(optId) => { void answerDecision(m.decision!, optId) }} />
                        )}
                          {m.content && (
                            <MarkdownMessage
                              key={m.id}
                              content={stripDecisionBlocks(m.content)}
                              streaming={loading && m.id === messages[messages.length - 1]?.id}
                            />
                          )}
                          <CppStudios toolCalls={m.toolCalls} content={m.content} />
                          {m.content && (
                            <div className="msg-actions">
                            <button type="button" className="msg-action-btn" title="Copy" aria-label="Copy" onClick={() => navigator.clipboard.writeText(m.content)}>
                              <Copy size={14} />
                            </button>
                            <button
                              type="button"
                              className="msg-action-btn"
                              title="Share link"
                              aria-label="Share link"
                              onClick={() => {
                                const link = `${window.location.origin}/share/${activeId || 'chat'}#${m.id}`
                                navigator.clipboard.writeText(link)
                              }}
                            >
                              <Link size={14} />
                            </button>
                            <button
                              type="button"
                              className={`msg-action-btn ${msgFeedback[m.id] === 'up' ? 'active' : ''}`}
                              title="Good response"
                              aria-label="Good response"
                              onClick={() => setMsgFeedback(prev => ({ ...prev, [m.id]: prev[m.id] === 'up' ? undefined : 'up' }))}
                            >
                              <ThumbsUp size={14} />
                            </button>
                            <button
                              type="button"
                              className={`msg-action-btn ${msgFeedback[m.id] === 'down' ? 'active' : ''}`}
                              title="Bad response"
                              aria-label="Bad response"
                              onClick={() => setMsgFeedback(prev => ({ ...prev, [m.id]: prev[m.id] === 'down' ? undefined : 'down' }))}
                            >
                              <ThumbsDown size={14} />
                            </button>
                            <button type="button" className="msg-action-btn" title="Regenerate" aria-label="Regenerate" onClick={regenerate}>
                              <RotateCcw size={14} />
                            </button>
                            <button
                              type="button"
                              className={`msg-action-btn ${speakingId === m.id ? 'active' : ''}`}
                              title={speakingId === m.id ? 'Stop' : 'Read aloud'}
                              aria-label={speakingId === m.id ? 'Stop speaking' : 'Read aloud'}
                              onClick={() => speakMessage(m.id, m.content)}
                            >
                              {speakingId === m.id ? <Square size={14} /> : <Volume2 size={14} />}
                            </button>
                            <div className="msg-more-wrap">
                              <button
                                type="button"
                                className={`msg-action-btn ${msgMoreId === m.id ? 'active' : ''}`}
                                title="More"
                                aria-label="More actions"
                                onClick={() => setMsgMoreId(msgMoreId === m.id ? null : m.id)}
                              >
                                <MoreHorizontal size={14} />
                              </button>
                              {msgMoreId === m.id && (
                                <div className="msg-more-dropdown">
                                  <div
                                    className="msg-more-item"
                                    onClick={() => {
                                      navigator.clipboard.writeText(m.content)
                                      setMsgMoreId(null)
                                    }}
                                  >
                                    <Copy size={13} /> <span>Copy content</span>
                                  </div>
                                  <div
                                    className="msg-more-item"
                                    onClick={() => {
                                      const blob = new Blob([m.content], { type: 'text/plain' })
                                      const a = document.createElement('a')
                                      a.href = URL.createObjectURL(blob)
                                      a.download = 'message.txt'
                                      a.click()
                                      URL.revokeObjectURL(a.href)
                                      setMsgMoreId(null)
                                    }}
                                  >
                                    <FileText size={13} /> <span>Export as text</span>
                                  </div>
                                  <div
                                    className="msg-more-item"
                                    onClick={() => {
                                      setDiffView({ old: '', new: m.content })
                                      setMsgMoreId(null)
                                    }}
                                  >
                                    <GitCompare size={13} /> <span>View diff</span>
                                  </div>
                                  <div className="msg-more-sep" />
                                  <div
                                    className="msg-more-item danger"
                                    onClick={() => {
                                      setConversations(prev => prev.map(c =>
                                        c.id === activeId
                                          ? { ...c, messages: c.messages.filter(msg => msg.id !== m.id) }
                                          : c
                                      ))
                                      setMsgMoreId(null)
                                    }}
                                  >
                                    <Trash2 size={13} /> <span>Delete message</span>
                                  </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                      </>) : <>
                        {m.attachments && m.attachments.length > 0 && (
                          <div className="msg-attachments">
                            {m.attachments.map(a => {
                              const ext = a.name.split('.').pop()?.toLowerCase() || ''
                              const isSpreadsheet = ['csv', 'xlsx', 'xls'].includes(ext)
                              const isDocument = ['json', 'txt', 'md', 'log', 'xml', 'html'].includes(ext)
                              return (
                                <div key={a.id} className={`msg-att msg-att-${a.type}`}>
                                  {isImgPreview(a.preview) ? (
                                    <img src={a.preview} alt={a.name} className="msg-att-img" />
                                  ) : isSpreadsheet && a.content ? (
                                    <div className="msg-att-doc">
                                      <DocViewer file={new File([a.content], a.name)} />
                                    </div>
                                  ) : isDocument && a.content ? (
                                    <div className="msg-att-doc">
                                      <div className="doc-attach-card">
                                        <span className={`doc-attach-icon ${ext === 'json' ? 'json' : 'text'}`}>{ext.toUpperCase()}</span>
                                        <div className="doc-attach-info">
                                          <div className="doc-attach-name">{a.name}</div>
                                          <div className="doc-attach-meta">{a.content.length} chars</div>
                                        </div>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="msg-att-file">
                                      {a.type === 'link' ? <Link size={13} /> : a.type === 'webpage' ? <Globe size={13} /> : <FileText size={13} />}
                                      <span>{a.name}</span>
                                    </div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                        <MarkdownMessage content={m.content} />
                      </>}
                        {loading && m.id === messages[messages.length - 1]?.id && (
                          <div className="msg-thinking">
                            <span className="dot-typing"><span></span></span>
                          </div>
                        )}
                    </div>
                  </div>
                ))}
              </div>
              {inputBar}
            </>
            )}
            </div>
            {rightPanelOpen && (
              <aside
                className={`right-panel ${rightPanelExpanded ? 'expanded' : ''}`}
                style={rightPanelExpanded ? undefined : { width: `min(${rightPanelWidth}px, 50vw)` }}
              >
                <div
                  className="right-panel-resize"
                  onMouseDown={startPanelResize}
                  title="Drag to resize"
                />
                {panelTabs.length === 0 || !activePanelTab ? (
                  <div className="right-panel-body">
                    <div className="right-panel-tiles">
                      <button className="right-panel-tile" onClick={() => openPanelTab('changes')}>
                        <GitBranch size={16} />
                        <span>Changes</span>
                      </button>
                      <button className="right-panel-tile" onClick={() => openPanelTab('browser')}>
                        <Globe size={16} />
                        <span>Browser</span>
                      </button>
                      <button className="right-panel-tile" onClick={() => openPanelTab('terminal')}>
                        <TerminalSquare size={16} />
                        <span>powershell</span>
                      </button>
                      <button className="right-panel-tile" onClick={() => openPanelTab('file')}>
                        <FileText size={16} />
                        <span>Files</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="right-panel-content">
                    {activeTabType === 'browser' && (
                      <div className={`rp-browser${devDock === 'right' ? ' dev-dock-right' : ''}${devDock === 'float' ? ' dev-dock-float' : ''}`}>
                        <div className="rp-browser-main">
                        <div className="rp-browser-toolbar">
                          <button
                            type="button"
                            className="icon-btn"
                            title="Back"
                            disabled={browserHistIdx <= 0}
                            onClick={browserBack}
                          >
                            <ArrowLeft size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Forward"
                            disabled={browserHistIdx >= browserHistory.length - 1}
                            onClick={browserForward}
                          >
                            <ArrowRight size={14} />
                          </button>
                          {browserLoading ? (
                            <button type="button" className="icon-btn" title="Stop" onClick={browserStop}>
                              <X size={13} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="icon-btn"
                              title="Reload"
                              disabled={!browserSrc}
                              onClick={browserReload}
                            >
                              <RotateCw size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-btn"
                            title="Home"
                            onClick={browserGoHome}
                          >
                            <Globe size={13} />
                          </button>
                          <div className="rp-browser-url-wrap">
                            <input
                              id="browser-url"
                              name="browser-url"
                              className="rp-browser-url"
                              placeholder="Search or enter URL"
                              value={browserUrl}
                              onChange={e => setBrowserUrl(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter' && browserUrl.trim()) navigateBrowser(browserUrl)
                                if (e.key === 'Escape') (e.target as HTMLInputElement).blur()
                              }}
                            />
                          </div>
                          <div className="rp-browser-toolbar-end">
                            <div className="rp-browser-bookmark-wrap">
                              <button
                                type="button"
                                className={`icon-btn ${browserIsBookmarked ? 'active' : ''}`}
                                title={browserIsBookmarked ? 'Remove bookmark' : 'Bookmark'}
                                onClick={browserToggleBookmark}
                              >
                                <Star size={13} fill={browserIsBookmarked ? 'currentColor' : 'none'} />
                              </button>
                              {browserShowBookmarks && (
                                <div className="rp-browser-bookmark-menu">
                                  {browserBookmarks.length === 0 ? (
                                    <div className="rp-browser-bookmark-empty">No bookmarks yet</div>
                                  ) : browserBookmarks.map(b => (
                                    <div
                                      key={b.url}
                                      className="rp-browser-bookmark-item"
                                      onClick={() => navigateBrowser(b.url)}
                                    >
                                      <Star size={12} fill="currentColor" />
                                      <span className="rp-browser-bookmark-title">{b.title}</span>
                                      <span className="rp-browser-bookmark-url">{b.url}</span>
                                      <button
                                        type="button"
                                        className="rp-browser-bookmark-del"
                                        onClick={e => {
                                          e.stopPropagation()
                                          const next = browserBookmarks.filter(x => x.url !== b.url)
                                          setBrowserBookmarks(next)
                                          localStorage.setItem('plume-browser-bookmarks', JSON.stringify(next))
                                        }}
                                      >
                                        <X size={11} />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              className="icon-btn"
                              title="Bookmarks"
                              onClick={() => setBrowserShowBookmarks(v => !v)}
                            >
                              <List size={13} />
                            </button>
                            <button
                              type="button"
                              className={`icon-btn ${devInspect ? 'active' : ''}`}
                              title="Select an element to inspect (Ctrl+Shift+C)"
                              disabled={!browserSrc}
                              onClick={() => void devToggleInspect()}
                            >
                              <MousePointer2 size={13} />
                            </button>
                            <button
                              type="button"
                              className={`icon-btn ${devOpen ? 'active' : ''}`}
                              title="Developer tools (F12)"
                              onClick={() => { if (devOpen) devStopInspect(); setDevOpen(v => !v) }}
                            >
                              <Bug size={13} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              title="Open in system browser"
                              onClick={() => {
                                const u = browserTarget || (browserUrl ? (browserUrl.includes('://') ? browserUrl : `https://${browserUrl}`) : '')
                                if (u) window.open(u, '_blank')
                              }}
                            >
                              <ExternalLink size={13} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              title="Close panel"
                              onClick={() => setRightPanelOpen(false)}
                            >
                              <PanelRight size={14} />
                            </button>
                          </div>
                        </div>
                        <div className="rp-browser-status">
                          <span className="rp-browser-status-text">
                            {browserLoading
                              ? `Loading ${browserTarget || browserUrl}…`
                              : browserTarget
                                ? browserTarget
                                : 'New tab'}
                          </span>
                          {browserLoading && (
                            <span className="rp-browser-status-pct">{Math.round(browserProgress)}%</span>
                          )}
                        </div>
                        {browserSrc ? (
                          <iframe
                            key={browserSrc}
                            ref={browserFrameRef}
                            className="rp-browser-frame"
                            src={browserSrc}
                            title="Browser"
                            onLoad={finishBrowserLoad}
                          />
                        ) : (
                        <div className="rp-browser-home" />
                        )}
                        </div>
                        {devOpen && (() => {
                        const devPanel = (
                          <div
                            className={`rp-devtools${devMin ? ' is-min' : ''}${devDock === 'float' ? ' is-float' : ''}`}
                            ref={devPanelRef}
                            style={devDock === 'float'
                              ? {
                                  height: devMin ? 'auto' : `${devHeight}px`,
                                  width: `${devWidth}px`,
                                  ...(devFloat
                                    ? { left: `${devFloat.left}px`, top: `${devFloat.top}px`, right: 'auto', bottom: 'auto' }
                                    : {}),
                                }
                              : { flex: `0 0 ${devHeight}px` }}
                          >
                            <div
                              className="rp-devtools-resizer"
                              title="Drag to resize (double-click to reset)"
                              onPointerDown={e => devResizeStart(e, devDock === 'right' ? 'w' : 'n')}
                              onDoubleClick={() => { setDevHeight(320); setDevMax(false); localStorage.setItem('plume-devtools-height', '320') }}
                            />
                            {devDock === 'float' && (['s', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as DevDir[]).map(d => (
                              <div
                                key={d}
                                className={`dt-handle dt-handle-${d}`}
                                onPointerDown={e => devResizeStart(e, d)}
                              />
                            ))}
                            <div
                              className="rp-devtools-bar"
                              onPointerDown={devFloatStart}
                              onDoubleClick={e => {
                                if (devDock === 'float' && !(e.target as HTMLElement).closest('button, input')) devToggleMax()
                              }}
                            >
                              <button
                                type="button"
                                className={`icon-btn ${devInspect ? 'active' : ''}`}
                                title="Select an element to inspect (Ctrl+Shift+C)"
                                onClick={() => void devToggleInspect()}
                              >
                                <MousePointer2 size={12} />
                              </button>
                              <div className="rp-devtools-tabs">
                                {(['elements', 'console', 'sources', 'network', 'info'] as DevTab[]).map(t => (
                                  <button
                                    key={t}
                                    type="button"
                                    className={`rp-devtools-tab ${devTab === t ? 'active' : ''}`}
                                    onClick={() => { if (devMin) setDevMin(false); setDevTab(t) }}
                                  >
                                    {t === 'elements' ? 'Elements' : t === 'console' ? 'Console' : t === 'sources' ? 'Sources' : t === 'network' ? 'Network' : 'Info'}
                                  </button>
                                ))}
                              </div>
                              <div className="rp-devtools-actions">
                                <button type="button" className="icon-btn" title="Refresh (re-inspect)" onClick={() => void refreshDev()}>
                                  <RefreshCw size={12} />
                                </button>
                                {devTab === 'console' && (
                                  <button type="button" className="icon-btn" title="Clear console" onClick={() => setDevLog([])}>
                                    <Trash2 size={12} />
                                  </button>
                                )}
                                <div className="rp-devtools-menu-wrap" ref={devDockMenuRef}>
                                  <button
                                    type="button"
                                    className={`icon-btn ${devDockMenu ? 'active' : ''}`}
                                    title="Dock layout"
                                    onClick={() => setDevDockMenu(v => !v)}
                                  >
                                    <LayoutDashboard size={13} />
                                  </button>
                                  {devDockMenu && (
                                    <div className="rp-devtools-menu">
                                      {([['bottom', 'Bottom'], ['right', 'Right'], ['float', 'Separate window']] as [DevDock, string][]).map(([k, label]) => (
                                        <button
                                          key={k}
                                          type="button"
                                          className={`rp-devtools-menu-item ${devDock === k ? 'active' : ''}`}
                                          onClick={() => devSetDock(k)}
                                        >
                                          <span>{label}</span>
                                          {devDock === k && <Check size={12} />}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>                                {devDock === 'float' && (
                                  <button
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
    type="button"
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
    className="icon-btn"
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
    title={devMin ? 'Restore window' : 'Minimize window'}
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
    onClick={() => setDevMin(v => !v)}
                                  >
                                    {devMin ? <Plus size={13} /> : <Minus size={13} />}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title={devMax ? 'Restore panel size' : 'Maximize panel'}
                                  onClick={devToggleMax}
                                >
                                  {devMax ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                                </button>
                                <button type="button" className="icon-btn" title="Close developer tools (F12)" onClick={() => { devStopInspect(); setDevOpen(false) }}>
                                  <X size={13} />
                                </button>
                              </div>
                            </div>
                            {!browserSrc ? (
                              <div className="rp-devtools-empty">
                                <Bug size={16} />
                                <span>Open a page first, then inspect it here</span>
                              </div>
                            ) : devTab === 'elements' ? (
                              <div className="rp-devtools-body">
                                {!devDom ? (
                                  <div className="rp-devtools-empty"><span>No DOM yet — press Refresh</span></div>
                                ) : (
                                  buildDevTree(devDom)
                                )}
                                {devSel !== null && (
                                  <div className="rp-devtools-sel">
                                    <span className="rp-devtools-sel-label">Selected</span>
                                    <code className="rp-devtools-sel-code">{devDescribe(devFindNode(devDom, devSel ?? ''))}</code>
                                    <button type="button" className="icon-btn" title="Scroll into view" onClick={() => void devRequest('highlight', { path: devSel })}>
                                      <Target size={12} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : devTab === 'console' ? (
                              <div className="rp-devtools-body rp-devtools-console">
                                <div className="dt-log-list">
                                  {devLog.length === 0 && (
                                    <div className="rp-devtools-empty"><span>No console output yet</span></div>
                                  )}
                                  {devLog.map((r, i) => (
                                    <div key={`${r.time}-${i}`} className={`dt-log dt-log-${r.level}`}>
                                      <span className="dt-log-time">{new Date(r.time).toLocaleTimeString()}</span>
                                      <span className="dt-log-text">{r.text}</span>
                                    </div>
                                  ))}
                                  <div ref={devLogEndRef} />
                                </div>
                                <div className="dt-console-bar">
                                  <span className="dt-console-prompt">&gt;</span>
                                  <input
                                    className="dt-console-input"
                                    placeholder="Run JavaScript in the page… (Enter)"
                                    value={devInput}
                                    onChange={e => setDevInput(e.target.value)}
                                    onKeyDown={e => {
                                      if (e.key === 'Enter') void runDevConsole()
                                      if (e.key === 'Escape') (e.target as HTMLInputElement).blur()
                                    }}
                                  />
                                </div>
                              </div>
                            ) : devTab === 'sources' ? (
                              <div className="rp-devtools-body">
                                {!devHtml ? (
                                  <div className="rp-devtools-empty"><span>No HTML — press Refresh</span></div>
                                ) : (
                                  <pre className="dt-src">{devHtml.slice(0, 200000)}</pre>
                                )}
                              </div>
                            ) : devTab === 'network' ? (
                              <div className="rp-devtools-body">
                                {devNet.length === 0 ? (
                                  <div className="rp-devtools-empty"><span>No resources recorded</span></div>
                                ) : (
                                  <table className="dt-net">
                                    <thead>
                                      <tr><th>Name</th><th>Type</th><th>Time</th><th>Size</th></tr>
                                    </thead>
                                    <tbody>
                                      {devNet.map((r, i) => (
                                        <tr key={`${r.name}-${i}`}>
                                          <td className="dt-net-name" title={r.name}>{r.name}</td>
                                          <td>{r.initiatorType}</td>
                                          <td>{r.duration}ms</td>
                                          <td>{r.size ? `${r.size}B` : '—'}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                )}
                              </div>
                            ) : (
                              <div className="rp-devtools-body">
                                {!devInfo ? (
                                  <div className="rp-devtools-empty"><span>No page info — press Refresh</span></div>
                                ) : (
                                  <dl className="dt-info">
                                    {([
                                      ['URL', devInfo.url], ['Title', devInfo.title], ['Ready state', devInfo.ready],
                                      ['Origin', devInfo.origin], ['Charset', devInfo.charset], ['Language', devInfo.lang || '—'],
                                      ['Referrer', devInfo.ref || '—'], ['User agent', devInfo.ua],
                                    ] as [string, string][]).map(([k, v]) => (
                                      <div key={k} className="dt-info-row">
                                        <dt>{k}</dt>
                                        <dd>{v}</dd>
                                      </div>
                                    ))}
                                  </dl>
                                )}
                              </div>
                            )}
                          </div>
                        )
                        return devDock === 'float' ? createPortal(devPanel, document.body) : devPanel
                        })()}
                      </div>
                    )}
                    {activeTabType === 'changes' && (
                      <div className="rp-review-workspace">
                        <div className="rp-review-changes">
                      <div className="rp-changes">
                        <div className="rp-changes-toolbar">
                          <div className="rp-changes-toolbar-left">
                            <div className="rp-changes-filter-wrap" ref={changesFilterRef}>
                              <button
                                type="button"
                                className="rp-changes-filter"
                                onClick={() => setChangesFilterOpen(v => !v)}
                              >
                                <GitCompare size={13} />
                                <span>{changesFilter}</span>
                                <ChevronDown size={12} />
                              </button>
                              {changesFilterOpen && (
                                <div className="rp-changes-filter-menu">
                                  {[
                                    { id: 'Uncommitted', icon: <GitCompare size={14} /> },
                                    { id: 'Staged', icon: <Plus size={14} /> },
                                    { id: 'Unstaged', icon: <Minus size={14} /> },
                                  ].map(item => (
                                    <button
                                      key={item.id}
                                      type="button"
                                      className={`rp-changes-filter-item ${changesFilter === item.id ? 'selected' : ''}`}
                                      onClick={() => { setChangesFilter(item.id); setChangesFilterOpen(false) }}
                                    >
                                      <span className="rp-changes-filter-label">
                                        {item.icon}
                                        <span>{item.id}</span>
                                      </span>
                                      {changesFilter === item.id && <Check size={14} />}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                            <div className="rp-changes-branch" title={gitBranch || 'No project selected'}>
                              <GitBranch size={12} />
                              <span>{gitBranch || 'No project'}</span>
                            </div>
                          </div>
                          <div className="rp-changes-toolbar-end" ref={changesMoreRef}>
                            <div className="rp-changes-more-wrap">
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() => setChangesMoreOpen(v => !v)}
                                title="More"
                              >
                                <MoreHorizontal size={14} />
                              </button>
                              {changesMoreOpen && (
                                <div className="rp-changes-more-menu">
                                  <button
                                    type="button"
                                    className="rp-changes-more-item"
                                    onClick={() => setChangesIgnoreWs(v => !v)}
                                  >
                                    <span>Ignore Whitespace</span>
                                    <span className={`rp-changes-toggle ${changesIgnoreWs ? 'on' : ''}`}>
                                      <span className="rp-changes-toggle-knob" />
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    className="rp-changes-more-item"
                                    onClick={() => setChangesWordWrap(v => !v)}
                                  >
                                    <span>Word Wrap</span>
                                    <span className={`rp-changes-toggle ${changesWordWrap ? 'on' : ''}`}>
                                      <span className="rp-changes-toggle-knob" />
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    className="rp-changes-more-item"
                                    onClick={() => { setChangesMoreOpen(false); void refreshChanges() }}
                                  >
                                    <span>Refresh Changes</span>
                                    <RefreshCw size={13} />
                                  </button>
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => setRightPanelOpen(false)}
                              title="Close panel"
                            >
                              <PanelRight size={14} />
                            </button>
                          </div>
                        </div>
                        <div className="rp-changes-body">
                          {changesLoading ? (
                            <div className="rp-changes-loading">
                              <span className="rp-changes-spinner" />
                              <span>Loading changes</span>
                            </div>
                          ) : changesError ? (
                            <div className="rp-changes-empty">
                              <div className="rp-changes-empty-icon"><AlertTriangle size={18} /></div>
                              <div className="rp-changes-empty-title">Unable to Load Git Changes</div>
                              <div className="rp-changes-empty-desc">{changesError}</div>
                              <button type="button" className="rp-changes-retry" onClick={() => void refreshChanges()}>
                                Retry
                              </button>
                            </div>
                          ) : visibleChanges.length === 0 ? (
                            <div className="rp-changes-empty">
                              <div className="rp-changes-empty-icon"><GitCompare size={18} /></div>
                              <div className="rp-changes-empty-title">
                                {!activeProject?.path ? 'No project selected' : changesFiles.length ? `No ${changesFilter.toLowerCase()} changes` : 'No Changes Yet'}
                              </div>
                              <div className="rp-changes-empty-desc">
                                {!activeProject?.path ? 'Open a project to review its working tree.' : changesFiles.length ? 'Choose another filter to view repository changes.' : 'Changes in the selected Git repository will appear here.'}
                              </div>
                              {!activeProject?.path && (
                                <button type="button" className="rp-changes-retry" onClick={() => { void openFolderAsProject() }}>
                                  Open Folder
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="rp-changes-content">
                              <div className="rp-changes-files">
                                {visibleChanges.map(change => (
                                  <button
                                    key={`${change.path}:${change.status}`}
                                    type="button"
                                    className={`rp-changes-file ${selectedChange?.path === change.path ? 'selected' : ''}`}
                                    onClick={() => setSelectedChange(change)}
                                    title={change.path}
                                  >
                                    <span className="rp-changes-file-name">{change.path}</span>
                                    <span className="rp-changes-file-status">{change.status.trim() || '??'}</span>
                                  </button>
                                ))}
                              </div>
                              <div className="rp-changes-diff">
                                {selectedChange ? (
                                  <>
                                    <div className="rp-changes-diff-title" title={selectedChange.path}>{selectedChange.path}</div>
                                    {changesDiffLoading ? (
                                      <div className="rp-changes-diff-message">Loading diff…</div>
                                    ) : changesDiffError ? (
                                      <div className="rp-changes-diff-message error">{changesDiffError}</div>
                                    ) : changesDiff ? (
                                      <pre className={`rp-changes-diff-text ${changesWordWrap ? 'wrap' : ''}`}>{changesDiff}</pre>
                                    ) : (
                                      <div className="rp-changes-diff-message">No text diff is available for this file.</div>
                                    )}
                                  </>
                                ) : (
                                  <div className="rp-changes-diff-message">Select a changed file to view its diff.</div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                        </div>
                        <div className="rp-review-terminal">
                          <Terminal
                            open={false}
                            embedded
                            onClose={() => setRightPanelOpen(false)}
                            cwd={activeProject?.path || undefined}
                            shellName="powershell"
                            onPopOut={() => setTerminalOpen(true)}
                            expanded={rightPanelExpanded}
                            onToggleExpand={() => setRightPanelExpanded(value => !value)}
                          />
                        </div>
                      </div>
                    )}
                    {activeTabType === 'terminal' && (
                      <Terminal
                        open={false}
                        embedded
                        onClose={() => closePanelTab(activePanelTab || '')}
                        cwd={activeProject?.path || undefined}
                        shellName="powershell"
                        onPopOut={() => setTerminalOpen(true)}
                        expanded={rightPanelExpanded}
                        onToggleExpand={() => setRightPanelExpanded(value => !value)}
                      />
                    )}
                    {activeTabType === 'file' && (
                <FileExplorer
                  onClose={() => closePanelTab(activePanelTab || '')}
                  rootPath={feFolder || activeProject?.path || undefined}
                  fileStatuses={fileStatuses}
                  onFileClick={openFileInPanel}
                  onOpenFolder={() => { void openFolderAsProject() }}
                />
                    )}
                    {activeTabType === 'editor' && activeTabPath && (
                      <Suspense fallback={<div className="fv-msg"><Loader2 size={14} className="spin" /> Loading editor…</div>}>
                        <FileViewer path={activeTabPath} key={activeTabPath} />
                      </Suspense>
                    )}
                  </div>
                )}
              </aside>
            )}
          </div>
        </div>
      </div>
      {diffView && <div className="diff-panel"><div className="diff-panel-header"><span>Changes</span><button onClick={() => setDiffView(null)}><X size={14} /></button></div><InlineDiff oldText={diffView.old} newText={diffView.new} /></div>}
      <CommandPalette open={commandPaletteOpen} onClose={() => setCommandPaletteOpen(false)} commands={commands} />
      {statusBar && (
        <div className="status-bar" role="status">
          <div className="status-bar-left">
            <span className="status-bar-item status-bar-mode">
              {MODES.find(m => m.id === mode)?.name || 'Chat'}
            </span>
            <button type="button" className="status-bar-btn" onClick={() => openPanelTab('changes')} title="Changes">
              <GitBranch size={12} />
              <span>{repos[0]?.branch || 'main'}</span>
            </button>
            <span className="status-bar-item" title="Active project">
              <Folder size={12} />
              <span>{activeProject ? projectName(activeProject) : 'Default'}</span>
            </span>
          </div>
          <div className="status-bar-right">
            <span className="status-bar-item" title="Model">
              <Cpu size={12} />
              <span>{model === 'auto' ? 'Auto' : model.split('/').pop() || model}</span>
            </span>
            <button type="button" className="status-bar-btn" onClick={() => setSidebarOpen(v => !v)} title={sidebarOpen ? 'Close sidebar' : 'Open sidebar'} aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}>
              <PanelLeft size={12} />
            </button>
            <button type="button" className="status-bar-btn" onClick={() => setRightPanelOpen(v => !v)} title={rightPanelOpen ? 'Close secondary sidebar' : 'Open secondary sidebar'} aria-label={rightPanelOpen ? 'Close secondary sidebar' : 'Open secondary sidebar'}>
              <PanelRight size={12} />
            </button>
            <button type="button" className="status-bar-btn" onClick={() => openPanelTab('terminal')} title="Terminal">
              <TerminalSquare size={12} />
            </button>
          </div>
        </div>
      )}
      <GitPanel open={gitOpen} onClose={() => setGitOpen(false)} />
      <GitHub open={githubOpen} onClose={() => setGithubOpen(false)} />
      <Terminal open={terminalOpen} onClose={() => setTerminalOpen(false)} cwd={activeProject?.path || undefined} />
      {newFolderOpen && (
        <div className="set-overlay" onClick={() => { if (!newFolderBusy) setNewFolderOpen(false) }}>
          <div className="set-modal nf-modal" onClick={e => e.stopPropagation()}>
            <div className="set-modal-header">
              <div className="set-modal-title"><FolderPlus size={15} /> New Folder</div>
              <button className="set-icon-btn" onClick={() => setNewFolderOpen(false)} aria-label="Close" disabled={newFolderBusy}>×</button>
            </div>
            <div className="set-modal-body">
              <label className="nf-label" htmlFor="nf-name">Folder name</label>
              <input
                id="nf-name"
                name="nf-name"
                className="nf-input"
                type="text"
                placeholder="my-project"
                value={newFolderName}
                onChange={e => { setNewFolderName(e.target.value); setNewFolderError('') }}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void createNewFolder() } if (e.key === 'Escape' && !newFolderBusy) setNewFolderOpen(false) }}
                autoFocus
                disabled={newFolderBusy}
              />
              <div className="nf-parent" title={newFolderParent || undefined}>
                <Folder size={12} />
                <span>{newFolderParent || 'Workspace root'}</span>
              </div>
              {newFolderError && <div className="nf-error">{newFolderError}</div>}
              <div className="set-modal-actions">
                <button className="set-btn" onClick={() => setNewFolderOpen(false)} disabled={newFolderBusy}>Cancel</button>
                <button className="set-btn set-btn-accent" onClick={() => void createNewFolder()} disabled={newFolderBusy || !newFolderName.trim()}>
                  {newFolderBusy ? 'Creating…' : 'Create Folder'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}