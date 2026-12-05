import { useState, useRef, useEffect } from 'react'
import { Terminal as TerminalIcon, Trash2, Copy, Square, ExternalLink, AlertTriangle, Maximize2, Minimize2, X } from 'lucide-react'
import './Terminal.css'
import { API_BASE } from '../api'
import { subscribeTermRun, type TermRunDetail } from './termBus'

interface ShellEntry {
  id: number
  command: string
  output: string
  cwd: string
  exitCode: number
  timestamp: number
}

interface TerminalProps {
  open: boolean
  onClose: () => void
  embedded?: boolean
  cwd?: string
  shellName?: string
  onPopOut?: () => void
  expanded?: boolean
  onToggleExpand?: () => void
}

export default function Terminal({ open, onClose, embedded, cwd: cwdProp, shellName = 'powershell', onPopOut, expanded = false, onToggleExpand }: TerminalProps) {
  const [command, setCommand] = useState('')
  const [history, setHistory] = useState<ShellEntry[]>([])
  const [cwd, setCwd] = useState(() => cwdProp || '')
  const [cmdHistory, setCmdHistory] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('shell-cmd-history') || '[]') } catch { return [] }
  })
  const [historyIdx, setHistoryIdx] = useState(-1)
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const idRef = useRef(0)
  const cwdRef = useRef(cwd)
  const typingRef = useRef(false)
  const queueRef = useRef<TermRunDetail[]>([])
  const defaultCwdRef = useRef('')
  // The in-flight run: id lets the backend kill the process tree on cancel,
  // the controller aborts our fetch so the UI unblocks instantly.
  const runIdRef = useRef<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  cwdRef.current = cwd

  // AI auto-run: agent shell tool_calls are typed into the terminal and
  // replayed with their real output / exit code. Buffered on the bus so a
  // replay fired while this panel was closed still lands on mount.
  useEffect(() => {
    if (!open && !embedded) return
    const process = async (d: TermRunDetail) => {
      if (d.cwd) setCwd(d.cwd)
      const cmd = String(d.command || '').trim()
      if (!cmd) return
      const step = Math.max(1, Math.ceil(cmd.length / 70))
      for (let i = step; i <= cmd.length; i += step) {
        setCommand(cmd.slice(0, Math.min(i, cmd.length)))
        await new Promise(r => setTimeout(r, 16))
      }
      setLoading(true)
      setCommand('')
      await new Promise(r => setTimeout(r, 350))
      setHistory(prev => [...prev, {
        id: ++idRef.current,
        command: cmd,
        output: d.output ?? '',
        cwd: d.cwd || cwdRef.current,
        exitCode: typeof d.exitCode === 'number' ? d.exitCode : 0,
        timestamp: Date.now(),
      }])
      setCmdHistory(prev => {
        const next = [...prev, cmd].slice(-50)
        try { localStorage.setItem('shell-cmd-history', JSON.stringify(next)) } catch { /* ignore */ }
        return next
      })
      setLoading(false)
      setHistoryIdx(-1)
    }
    return subscribeTermRun(async d => {
      if (typingRef.current) { queueRef.current.push(d); return }
      typingRef.current = true
      try {
        await process(d)
        while (queueRef.current.length) {
          const next = queueRef.current.shift()!
          if (next.cwd) setCwd(next.cwd)
          await process(next)
        }
      } finally {
        typingRef.current = false
      }
    })
  }, [open, embedded])

  // Project selected → its folder; nothing selected → PowerShell's own default
  // location (backend /api/shell/default-cwd, cached after first fetch).
  useEffect(() => {
    if (cwdProp) { setCwd(cwdProp); return }
    if (defaultCwdRef.current) { setCwd(defaultCwdRef.current); return }
    setCwd('')
    fetch(`${API_BASE}/api/shell/default-cwd`)
      .then(r => r.json())
      .then((d: { cwd?: string }) => {
        if (d?.cwd) { defaultCwdRef.current = d.cwd; setCwd(d.cwd) }
      })
      .catch(() => { /* backend offline — prompt stays at ~ */ })
  }, [cwdProp])

  useEffect(() => {
    if ((open || embedded) && inputRef.current) inputRef.current.focus()
  }, [open, embedded])

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [history, loading])

  const cancelRun = async () => {
    const runId = runIdRef.current
    abortRef.current?.abort()
    runIdRef.current = null
    if (runId) {
      // Best effort: kill the process tree server-side even if our fetch abort raced us.
      fetch(`${API_BASE}/api/shell/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId }),
      }).catch(() => { /* offline or already gone */ })
    }
  }

  const runCommand = async () => {
    const cmd = command.trim()
    if (!cmd || loading) return

    const newHistory = [...cmdHistory, cmd].slice(-50)
    setCmdHistory(newHistory)
    localStorage.setItem('shell-cmd-history', JSON.stringify(newHistory))
    setHistoryIdx(-1)

    const entry: ShellEntry = {
      id: ++idRef.current,
      command: cmd,
      output: '',
      cwd,
      exitCode: 0,
      timestamp: Date.now(),
    }

    setHistory(prev => [...prev, entry])
    setCommand('')
    setLoading(true)

    const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    const controller = new AbortController()
    runIdRef.current = runId
    abortRef.current = controller

    try {
      const res = await fetch(`${API_BASE}/api/shell`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd, cwd, runId }),
        signal: controller.signal,
      })
      const data = await res.json()
      entry.output = data.output || ''
      entry.exitCode = typeof data.exitCode === 'number' ? data.exitCode : 0
      // Invalid/missing client cwd silently falls back server-side — show where
      // the command really ran instead of pretending it ran in the typed path.
      if (typeof data.cwd === 'string' && data.cwd && data.cwd !== entry.cwd) {
        entry.cwd = data.cwd
        setCwd(data.cwd)
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        entry.output = entry.output ? entry.output + '\n' : ''
        entry.output += '^C'
        entry.exitCode = 130
      } else {
        entry.output = `Failed to connect to backend: ${e.message}`
        entry.exitCode = 1
      }
    } finally {
      runIdRef.current = null
      abortRef.current = null
    }

    setHistory(prev => prev.map(h => h.id === entry.id ? { ...entry } : h))
    setLoading(false)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Ctrl+C / Esc while a command runs: cancel it. Otherwise plain typing.
    if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C') && loading) {
      e.preventDefault()
      void cancelRun()
      return
    }
    if (e.key === 'Escape' && loading) {
      e.preventDefault()
      void cancelRun()
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (loading) return
      runCommand()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (cmdHistory.length > 0) {
        const idx = historyIdx < cmdHistory.length - 1 ? historyIdx + 1 : historyIdx
        setHistoryIdx(idx)
        setCommand(cmdHistory[cmdHistory.length - 1 - idx] || '')
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (historyIdx > 0) {
        const idx = historyIdx - 1
        setHistoryIdx(idx)
        setCommand(cmdHistory[cmdHistory.length - 1 - idx] || '')
      } else {
        setHistoryIdx(-1)
        setCommand('')
      }
    }
  }

  const clearHistory = () => setHistory([])
  const copyOutput = (text: string) => { navigator.clipboard.writeText(text) }

  // Prompt label: PowerShell's own default location stays a full path (plain
  // PS style); a project folder shows just its folder name.
  const promptLabel = (p: string): string => {
    if (!p) return '~'
    if (defaultCwdRef.current && p === defaultCwdRef.current) return p
    const trimmed = p.replace(/[\\/]+$/, '')
    const base = trimmed.split(/[\\/]/).filter(Boolean).pop() || p
    return base
  }

  if (!open && !embedded) return null

  const body = (
    <div
      className="term-body"
      ref={listRef}
      onClick={() => inputRef.current?.focus()}
    >
      {history.map(entry => (
        <div key={entry.id} className={`term-entry${entry.output ? ' has-output' : ''}${entry.output && entry.exitCode !== 0 ? ' error' : ''}`}>
          <div className="term-cmd-line">
            <div className="term-cmd-header">
              <span className="term-prompt">PS {promptLabel(entry.cwd)}&gt;</span>
              <span className="term-cmd-text">{entry.command}</span>
              <span className="term-entry-meta">
                {entry.exitCode !== 0 && (
                  <span className={`term-exit ${entry.exitCode === 130 ? 'term-exit-cancel' : 'term-exit-fail'}`}
                    title={entry.exitCode === 130 ? 'Cancelled (SIGINT)' : `Exit code ${entry.exitCode}`}>
                    {entry.exitCode === 130 ? 'C' : entry.exitCode}
                  </span>
                )}
                <button className="term-copy-btn" onClick={e => { e.stopPropagation(); copyOutput(entry.output) }} title="Copy output">
                  <Copy size={11} />
                </button>
              </span>
            </div>
            {entry.output && (
              <section className="term-output-card" aria-label={entry.exitCode === 0 ? 'PowerShell command output' : 'PowerShell command error'}>
                <div className="term-output-heading">
                  {entry.exitCode !== 0 && <AlertTriangle size={13} />}
                  <strong>{entry.exitCode === 0 ? 'Command output' : 'Command failed'}</strong>
                  <span>{entry.exitCode === 0 ? 'Completed' : `Exit code ${entry.exitCode}`}</span>
                </div>
                <pre className="term-output-text">{entry.output}</pre>
              </section>
            )}
          </div>
        </div>
      ))}
      <div className="term-live-line">
        <span className="term-prompt">PS {promptLabel(cwd)}&gt;</span>
        <span className="term-live-input-wrap">
          <input
            id="term-command"
            name="term-command"
            ref={inputRef}
            type="text"
            className="term-live-input"
            value={command}
            onChange={e => setCommand(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder=""
            autoComplete="off"
            spellCheck={false}
            // Kept enabled while running so the user can Ctrl+C a hung command
            // (Enter is still ignored until the run finishes).
            disabled={false}
          />
          {!command && !loading && <span className="term-block-cursor" aria-hidden />}
        </span>
        {loading && (
          <button className="term-stop-btn" onClick={e => { e.stopPropagation(); void cancelRun() }} title="Stop (Ctrl+C)">
            <Square size={11} />
          </button>
        )}
      </div>
      {loading && <div className="term-running-line">Running… <span className="term-running-hint">Ctrl+C to stop</span></div>}
    </div>
  )

  if (embedded) {
    return (
      <div className="term-embed">
        <div className="term-header term-header-embed">
          <div className="term-embed-title">{shellName}</div>
          <div className="term-header-actions">
            {onToggleExpand && (
              <button
                type="button"
                className="term-icon-btn"
                onClick={onToggleExpand}
                title={expanded ? 'Restore terminal panel' : 'Expand terminal panel'}
                aria-label={expanded ? 'Restore terminal panel' : 'Expand terminal panel'}
              >
                {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              </button>
            )}
            {onPopOut && (
              <button className="term-icon-btn" onClick={onPopOut} title="Pop out terminal">
                <ExternalLink size={13} />
              </button>
            )}
            <button className="term-icon-btn" onClick={clearHistory} title="Clear terminal">
              <Trash2 size={13} />
            </button>
            <button
              type="button"
              className="term-icon-btn"
              onClick={onClose}
              title="Close terminal"
              aria-label="Close terminal"
            >
              <X size={13} />
            </button>
          </div>
        </div>
        <div className="term-embed-main">
          {body}
        </div>
      </div>
    )
  }

  return (
    <div className="term-overlay" onClick={onClose}>
      <div className="term-modal" onClick={e => e.stopPropagation()}>
        <div className="term-header">
          <div className="term-title">
            <TerminalIcon size={16} />
            <span>{shellName}</span>
          </div>
          <div className="term-header-actions">
            <button className="term-clear-btn" onClick={clearHistory} title="Clear">
              <Trash2 size={14} />
            </button>
            <button className="term-close" onClick={onClose}>×</button>
          </div>
        </div>
        {body}
      </div>
    </div>
  )
}
