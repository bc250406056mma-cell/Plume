import { useEffect, useMemo, useRef, useState } from 'react'
import Editor from '@monaco-editor/react'
import { Loader2, Save, Download, AlertTriangle, FileText } from 'lucide-react'
import SetiIcon from './SetiIcon'
import DocViewer from './DocViewer'
import { useTheme } from './ThemeContext'
import './monaco'

import { API_BASE } from './api'
const MAX_TEXT = 3 * 1024 * 1024
const MAX_BINARY = 10 * 1024 * 1024
const HEX_BYTES = 8192

type Kind = 'text' | 'image' | 'video' | 'audio' | 'pdf' | 'office' | 'binary' | 'huge' | 'loading' | 'error'

const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico', 'avif', 'tif', 'tiff'])
const VIDEO_EXT = new Set(['mp4', 'webm', 'mov', 'mkv', 'avi', 'ogv'])
const AUDIO_EXT = new Set(['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'opus', 'wma'])
const OFFICE_EXT = new Set(['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'csv'])
const TEXT_EXT = new Set([
  'txt', 'md', 'markdown', 'log', 'json', 'jsonc', 'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx',
  'css', 'scss', 'less', 'html', 'htm', 'xml', 'yml', 'yaml', 'toml', 'ini', 'env', 'sh', 'bash',
  'zsh', 'ps1', 'bat', 'cmd', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'c', 'h', 'cpp', 'hpp', 'cc',
  'cs', 'php', 'swift', 'scala', 'sql', 'graphql', 'gql', 'vue', 'svelte', 'astro', 'dart', 'lua',
  'r', 'pl', 'ex', 'exs', 'erl', 'hs', 'ml', 'fs', 'fsx', 'clj', 'cljs', 'tex', 'rst', 'adoc',
  'gitignore', 'gitattributes', 'npmrc', 'editorconfig', 'prettierrc', 'eslintrc', 'babelrc',
  'dockerfile', 'makefile', 'cmake', 'gradle', 'properties', 'cfg', 'conf', 'lock', 'patch', 'diff',
  'svgz', 'csv',
])

const LANG_MAP: Record<string, string> = {
  js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  ts: 'typescript', tsx: 'typescript', py: 'python', rb: 'ruby', go: 'go', rs: 'rust',
  java: 'java', kt: 'kotlin', c: 'c', h: 'c', cpp: 'cpp', hpp: 'cpp', cc: 'cpp', cs: 'csharp',
  php: 'php', swift: 'swift', scala: 'scala', sql: 'sql', html: 'html', htm: 'html', css: 'css',
  scss: 'scss', less: 'less', json: 'json', jsonc: 'json', xml: 'xml', yml: 'yaml', yaml: 'yaml',
  md: 'markdown', markdown: 'markdown', sh: 'shell', bash: 'shell', zsh: 'shell', ps1: 'powershell',
  bat: 'bat', cmd: 'bat', vue: 'html', svelte: 'html', astro: 'html', graphql: 'graphql',
  gql: 'graphql', dockerfile: 'dockerfile', makefile: 'makefile', tex: 'latex', dart: 'dart',
  lua: 'lua', r: 'r', pl: 'perl', ex: 'elixir', exs: 'elixir', erl: 'erlang', hs: 'haskell',
  clj: 'clojure', toml: 'ini', ini: 'ini', properties: 'ini', conf: 'ini', cfg: 'ini', lock: 'plaintext',
  patch: 'diff', diff: 'diff', gitignore: 'ignore', log: 'plaintext', txt: 'plaintext', rst: 'plaintext',
}

function extOf(name: string): string {
  const base = name.split(/[\\/]/).pop() || ''
  const i = base.lastIndexOf('.')
  if (i <= 0) return base.toLowerCase()
  return base.slice(i + 1).toLowerCase()
}

function kindOf(name: string): Kind {
  const ext = extOf(name)
  if (IMAGE_EXT.has(ext)) return 'image'
  if (VIDEO_EXT.has(ext)) return 'video'
  if (AUDIO_EXT.has(ext)) return 'audio'
  if (ext === 'pdf') return 'pdf'
  if (OFFICE_EXT.has(ext)) return 'office'
  if (TEXT_EXT.has(ext)) return 'text'
  return 'loading' // sniff
}

function looksBinary(text: string): boolean {
  const sample = text.slice(0, 4000)
  if (sample.includes('\u0000')) return true
  let bad = 0
  for (let i = 0; i < sample.length; i++) {
    const c = sample.charCodeAt(i)
    if (c === 0xfffd) bad++
    else if (c < 9 || (c > 13 && c < 32)) bad++
  }
  return sample.length > 0 && bad / sample.length > 0.05
}

function hexDump(buf: Uint8Array): string {
  const lines: string[] = []
  const n = Math.min(buf.length, HEX_BYTES)
  for (let i = 0; i < n; i += 16) {
    const chunk = buf.subarray(i, i + 16)
    const hex = Array.from(chunk).map(b => b.toString(16).padStart(2, '0')).join(' ').padEnd(47)
    const ascii = Array.from(chunk).map(b => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('')
    lines.push(`${i.toString(16).padStart(8, '0')}  ${hex}  ${ascii}`)
  }
  if (buf.length > n) lines.push(`... (${buf.length - n} more bytes)`)
  return lines.join('\n')
}

function fmtSize(bytes: number): string {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function FileViewer({ path }: { path: string }) {
  const { theme } = useTheme()
  const name = path.split(/[\\/]/).pop() || path
  const codeFontSize = Number(localStorage.getItem('plume-code-font-size') || 13)
  const codeFontFamily = ({
    jetbrains: "'JetBrains Mono', Consolas, monospace",
    fira: "'Fira Code', Consolas, monospace",
    cascadia: "'Cascadia Code', Consolas, monospace",
  } as Record<string, string>)[localStorage.getItem('plume-code-font-family') || ''] || "Consolas, 'Courier New', monospace"
  const wordWrap = localStorage.getItem('plume-word-wrap') === '1'
  const [kind, setKind] = useState<Kind>(() => kindOf(name))
  const [text, setText] = useState('')
  const [size, setSize] = useState(0)
  const [hex, setHex] = useState('')
  const [docFile, setDocFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const dirtyRef = useRef(false)
  const rawUrl = `${API_BASE}/api/workspace/raw?path=${encodeURIComponent(path)}`

  const setDirtySafe = (v: boolean) => { dirtyRef.current = v; setDirty(v) }

  // warn before closing tab/page with unsaved edits
  useEffect(() => {
    if (!dirty) return
    const onBefore = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', onBefore)
    return () => window.removeEventListener('beforeunload', onBefore)
  }, [dirty])

  useEffect(() => {
    let cancelled = false
    const initial = kindOf(name)
    const load = async () => {
      try {
        if (initial === 'image' || initial === 'video' || initial === 'audio' || initial === 'pdf') {
          const head = await fetch(rawUrl, { method: 'HEAD' })
          const len = Number(head.headers.get('content-length') || 0)
          if (!cancelled) { setSize(len); setKind(initial) }
          return
        }
        if (initial === 'office') {
          const head = await fetch(rawUrl, { method: 'HEAD' })
          const len = Number(head.headers.get('content-length') || 0)
          if (len > MAX_BINARY) {
            if (!cancelled) { setSize(len); setKind('huge') }
            return
          }
          const blob = await (await fetch(rawUrl)).blob()
          if (cancelled) return
          setDocFile(new File([blob], name))
          setSize(blob.size)
          setKind('office')
          return
        }
        // text or unknown -> read as text first
        const head = await fetch(rawUrl, { method: 'HEAD' })
        const len = Number(head.headers.get('content-length') || 0)
        if (len > MAX_BINARY) {
          if (!cancelled) { setSize(len); setKind('huge') }
          return
        }
        const res = await fetch(`${API_BASE}/api/workspace/read`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path }),
        })
        const j = await res.json()
        if (cancelled) return
        if (!res.ok || j.error) { setError(j.error || 'Cannot read file'); setKind('error'); return }
        const content: string = j.content || ''
        if (initial === 'loading' && looksBinary(content)) {
          const buf = new Uint8Array(await (await fetch(rawUrl)).arrayBuffer())
          if (cancelled) return
          setHex(hexDump(buf))
          setSize(buf.length || len)
          setKind('binary')
          return
        }
        setText(content)
        setSize(j.size || len)
        setKind('text')
      } catch (e: any) {
        if (!cancelled) { setError(e?.message || 'Failed to load file'); setKind('error') }
      }
    }
    void load()
    return () => { cancelled = true }
  }, [path, name, rawUrl])

  const lang = useMemo(() => LANG_MAP[extOf(name)] || 'plaintext', [name])

  const save = async () => {
    if (saving || kind !== 'text') return
    setSaving(true)
    try {
      const r = await fetch(`${API_BASE}/api/workspace/write`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path, content: text }),
      })
      const j = await r.json()
      if (!r.ok || j.error) throw new Error(j.error || 'Save failed')
      setDirtySafe(false)
      setSaved(true)
      window.setTimeout(() => setSaved(false), 1500)
    } catch (e: any) {
      setError(e?.message || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const onKeyDownCapture = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault()
      e.stopPropagation()
      void save()
    }
  }

  return (
    <div className="fv" onKeyDownCapture={onKeyDownCapture}>
      <div className="fv-bar">
        <SetiIcon name={name} size={13} />
        <span className="fv-name" title={path}>{name}</span>
        {dirty && <span className="fv-dot" title="Unsaved changes" />}
        {saved && <span className="fv-saved">Saved</span>}
        <span className="fv-size">{fmtSize(size)}</span>
        <span className="fv-bar-spacer" />
        {kind === 'text' && (
          <button type="button" className="fv-btn" onClick={() => void save()} disabled={saving || !dirty} title="Save (Ctrl+S)">
            {saving ? <Loader2 size={12} className="spin" /> : <Save size={12} />}
            <span>Save</span>
          </button>
        )}
        <a className="fv-btn" href={`${rawUrl}&dl=1`} title="Download file">
          <Download size={12} />
        </a>
      </div>

      <div className="fv-body">
        {kind === 'loading' && (
          <div className="fv-msg"><Loader2 size={14} className="spin" /> Opening…</div>
        )}

        {kind === 'error' && (
          <div className="fv-msg fv-msg-error"><AlertTriangle size={14} /> {error}</div>
        )}

        {kind === 'huge' && (
          <div className="fv-msg fv-msg-warn">
            <AlertTriangle size={14} />
            <span>File is {fmtSize(size)} — too large to open in the editor.</span>
            <a className="fv-btn" href={`${rawUrl}&dl=1`}><Download size={12} /> Download</a>
          </div>
        )}

        {kind === 'image' && (
          <div className="fv-center">
            <img className="fv-img" src={rawUrl} alt={name} />
          </div>
        )}

        {kind === 'video' && (
          <div className="fv-center">
            <video className="fv-video" src={rawUrl} controls />
          </div>
        )}

        {kind === 'audio' && (
          <div className="fv-center">
            <audio className="fv-audio" src={rawUrl} controls />
          </div>
        )}

        {kind === 'pdf' && (
          <iframe className="fv-frame" title={name} src={rawUrl} />
        )}

        {kind === 'office' && docFile && (
          <div className="fv-doc"><DocViewer file={docFile} /></div>
        )}

        {kind === 'binary' && (
          <div className="fv-hex">
            <div className="fv-hex-note">Binary file — hex preview of first {HEX_BYTES} bytes</div>
            <pre>{hex}</pre>
          </div>
        )}

        {kind === 'text' && (
          <Editor
            height="100%"
            language={lang}
            value={text}
            theme={theme === 'light' ? 'light' : 'vs-dark'}
            onChange={v => { setText(v ?? ''); setDirtySafe(true) }}
            options={{
              minimap: { enabled: size > 200000 },
              fontSize: codeFontSize,
              fontFamily: codeFontFamily,
              scrollBeyondLastLine: false,
              automaticLayout: true,
              wordWrap: wordWrap ? 'on' : 'off',
              renderWhitespace: 'selection',
              smoothScrolling: true,
            }}
          />
        )}
      </div>

      {kind === 'text' && size > MAX_TEXT && (
        <div className="fv-foot"><FileText size={11} /> Large file ({fmtSize(size)}) — editing may be slow</div>
      )}
    </div>
  )
}
