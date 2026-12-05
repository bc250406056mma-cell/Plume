import { useEffect, useState } from 'react'
import Editor from '@monaco-editor/react'
import { Play, Loader2, Check, X } from 'lucide-react'
import SetiIcon from './SetiIcon'
import './monaco'

import { API_BASE } from './api'

interface Props {
  filePath?: string
  initialCode?: string
}

export default function CodeEditor({ filePath, initialCode }: Props) {
  const [code, setCode] = useState(initialCode || '')
  const [status, setStatus] = useState<'loading' | 'ready'>(initialCode ? 'ready' : 'loading')
  const [output, setOutput] = useState<{ text: string; ok: boolean } | null>(null)
  const [running, setRunning] = useState(false)
  const fileName = (filePath ? filePath.split('/').pop() : 'program.cpp') || 'program.cpp'
  const codeFontSize = Number(localStorage.getItem('plume-code-font-size') || 13)
  const codeFontFamily = ({
    jetbrains: "'JetBrains Mono', Consolas, monospace",
    fira: "'Fira Code', Consolas, monospace",
    cascadia: "'Cascadia Code', Consolas, monospace",
  } as Record<string, string>)[localStorage.getItem('plume-code-font-family') || ''] || "Consolas, 'Courier New', monospace"

  useEffect(() => {
    if (!filePath) return
    setStatus('loading')
    fetch(`${API_BASE}/api/workspace/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: filePath })
    }).then(r => r.json()).then((j: any) => {
      setCode(j.content || '')
      setStatus('ready')
    }).catch(() => setStatus('ready'))
  }, [filePath])

  const run = async () => {
    if (running) return
    setRunning(true)
    setOutput(null)
    try {
      const r = await fetch(`${API_BASE}/api/run-cpp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, filename: fileName })
      })
      const j: any = await r.json()
      if (j.compiled) {
        setOutput({ text: (j.stdout || '') + (j.stderr ? '\n[stderr]\n' + j.stderr : ''), ok: j.exitCode === 0 })
      } else {
        setOutput({ text: j.compileError || 'Compilation failed', ok: false })
      }
    } catch {
      setOutput({ text: 'Run failed', ok: false })
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="code-studio">
      <div className="code-studio-bar">
        <span className="code-studio-file"><SetiIcon name={fileName} size={13} /> {fileName}</span>
        <span className="code-studio-lang">C++ · g++ C++17</span>
        <button className="code-studio-run" disabled={running || status === 'loading'} onClick={run}>
          {running ? <Loader2 size={13} className="spin" /> : <Play size={13} />} {running ? 'Running…' : 'Run'}
        </button>
      </div>
      {status === 'loading' ? (
        <div className="code-studio-loading">Loading…</div>
      ) : (
        <div className="code-studio-editor">
          <Editor
            height={280}
            defaultLanguage="cpp"
            language="cpp"
            value={code}
            onChange={(v) => setCode(v || '')}
            theme="vs-dark"
            options={{
              minimap: { enabled: false },
              fontSize: codeFontSize,
              fontFamily: codeFontFamily,
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 4,
              renderLineHighlight: 'all'
            }}
          />
        </div>
      )}
      {output && (
        <div className={`code-studio-output ${output.ok ? 'ok' : 'err'}`}>
          <div className="code-studio-output-head">{output.ok ? <Check size={12} /> : <X size={12} />} Output {output.ok ? '' : '· exit != 0'}</div>
          <pre>{output.text}</pre>
        </div>
      )}
    </div>
  )
}