import { useEffect, useRef, useState, useCallback } from 'react'
import { useTheme } from './ThemeContext'

interface MermaidDiagramProps {
  code: string
  streaming?: boolean
}

function stripFences(src: string): string {
  return src.trim().replace(/^```[^\n`]*\r?\n?/, '').replace(/\r?\n?```\s*$/, '')
}

function quoteLabels(src: string): string {
  const quote = (m: string, open: string, inner: string, close: string) => {
    const trimmed = inner.trim()
    if (!trimmed) return m
    if (trimmed.startsWith('"') || trimmed.startsWith("'")) return m
    const safe = trimmed.replace(/"/g, "'")
    if (/^[A-Za-z0-9_ -]+$/.test(safe)) return m
    return `${open}"${safe}"${close}`
  }
  return src
    .replace(/\[([\s\S]*?)\]/g, (m, inner) => quote(m, '[', inner, ']'))
    .replace(/\{([\s\S]*?)\}/g, (m, inner) => quote(m, '{', inner, '}'))
    .replace(/\|([^|\n]+)\|/g, (m, inner) => {
      const safe = String(inner).trim()
      if (!safe) return m
      if (/[()[\]{}]/.test(safe)) return `|"${safe.replace(/"/g, "'")}"|`
      return m
    })
}

function repairMermaid(src: string): string {
  let s = stripFences(src)
  s = s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
  s = s.replace(/\u00a0/g, ' ')
  const hasHeader = /^\s*(flowchart\b|graph\b|sequenceDiagram\b|classDiagram\b|stateDiagram|erDiagram\b|gantt\b|pie\b|journey\b|mindmap\b|timeline\b|gitGraph\b)/im.test(s)
  if (!hasHeader && /-->|---|->>|-->>|==>/m.test(s)) s = `flowchart TD\n${s}`
  s = s.replace(/^sequenceDiagram\s*$/im, 'sequenceDiagram')
  return s
}

function maybeLinearLR(code: string): string {
  if (!/\bflowchart\s+TD\b/i.test(code)) return code
  const body = code.replace(/```/g, '')
  const nodeIds = new Set<string>()
  const nodeRe = /(?:^|\s)([A-Za-z][A-Za-z0-9_]*)\s*[\[\{]/gm
  let n: RegExpExecArray | null
  while ((n = nodeRe.exec(body)) !== null) nodeIds.add(n[1])
  const edges = (body.match(/-->/g) || []).length
  if (nodeIds.size >= 6 && edges === nodeIds.size - 1) {
    return code.replace(/(\bflowchart\s+)TD\b/i, '$1LR')
  }
  return code
}

function sanitizeMermaid(src: string): string {
  return quoteLabels(maybeLinearLR(stripFences(src)))
}

function repairSanitize(src: string): string {
  return quoteLabels(maybeLinearLR(repairMermaid(src)))
}

export default function MermaidDiagram({ code, streaming }: MermaidDiagramProps) {
  const { theme } = useTheme()
  const ref = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [copied, setCopied] = useState(false)
  const [scale, setScale] = useState(1)
  const baseRef = useRef({ w: 0, h: 0 })
  const attempts = useRef(0)
  const sanitized = repairSanitize(code)
  const repaired = sanitizeMermaid(code)

  const applyScale = useCallback(() => {
    const el = svgRef.current
    if (!el || !baseRef.current.w) return
    const w = Math.round(baseRef.current.w * scale)
    const h = Math.round(baseRef.current.h * scale)
    el.style.width = `${w}px`
    el.style.height = `${h}px`
    el.setAttribute('width', String(w))
    el.setAttribute('height', String(h))
  }, [scale])

  useEffect(() => { applyScale() }, [scale, applyScale])

  const runRender = useCallback(async (source: string) => {
    setPending(true)
    setError(null)
    if (ref.current) ref.current.innerHTML = ''
    svgRef.current = null
    try {
      const mermaid = (await import('mermaid')).default
      if (!ref.current) return
      const isDark = theme === 'dark'
      mermaid.initialize({
        startOnLoad: false,
        theme: isDark ? 'dark' : 'neutral',
        // 'loose' + htmlLabels lets diagram text reach innerHTML unsanitized —
        // diagram sources are model output / file contents, so keep them strict.
        securityLevel: 'strict',
        fontFamily: 'Inter, system-ui, sans-serif',
        flowchart: {
          htmlLabels: false,
          curve: 'basis',
          useMaxWidth: false,
          nodeSpacing: 32,
          rankSpacing: 32,
          diagramPadding: 8,
          wrappingWidth: 130,
        },
        sequence: {
          useMaxWidth: false,
          diagramMarginX: 16,
          diagramMarginY: 8,
          actorMargin: 40,
          mirrorActors: false,
        },
        themeVariables: {
          fontSize: '14px',
          fontFamily: 'Inter, system-ui, sans-serif',
          textColor: isDark ? '#e3e3e5' : '#111113',
          primaryTextColor: isDark ? '#e3e3e5' : '#111113',
          secondaryTextColor: isDark ? '#e3e3e5' : '#111113',
          tertiaryTextColor: isDark ? '#e3e3e5' : '#111113',
          lineColor: isDark ? '#acadb4' : '#55555c',
          primaryColor: isDark ? '#252629' : '#f7f7f8',
          primaryBorderColor: isDark ? '#686a72' : '#a0a0a8',
          secondaryColor: isDark ? '#1d1e21' : '#eeeeef',
          tertiaryColor: isDark ? '#191a1c' : '#ffffff',
          clusterBkg: isDark ? '#191a1c' : '#f7f7f8',
          clusterBorder: isDark ? '#414247' : '#d5d5da',
          edgeLabelBackground: isDark ? '#151618' : '#ffffff',
          background: isDark ? '#151618' : '#ffffff',
        },
      })
      const id = `plume-mermaid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const { svg } = await mermaid.render(id, source)
      if (!ref.current) return
      const holder = document.createElement('div')
      holder.innerHTML = svg
      const el = holder.querySelector('svg') as SVGSVGElement | null
      if (el) {
        const vb = el.viewBox?.baseVal
        const naturalW = vb && vb.width > 0 ? vb.width : 320
        const naturalH = vb && vb.height > 0 ? vb.height : 240
        // Auto-fit: fit into container, but NEVER below natural size (100% zoom =
        // full-size diagram, horizontal scroll if wider) + height cap for tall charts
        const boxW = ref.current?.clientWidth || 900
        const maxW = Math.min(boxW, 1200)
        let fit = Math.min(maxW / naturalW, 560 / naturalH, 3)
        fit = Math.min(Math.max(fit, 1), 560 / naturalH, 3)
        const w = Math.round(naturalW * fit)
        const h = Math.round(naturalH * fit)
        baseRef.current = { w, h }
        setScale(1)
        el.setAttribute('width', String(w))
        el.setAttribute('height', String(h))
        el.style.width = `${w}px`
        el.style.height = `${h}px`
        el.style.maxWidth = 'none'
        svgRef.current = el
      }
      ref.current.innerHTML = holder.innerHTML
      svgRef.current = ref.current.querySelector('svg')
      attempts.current = 0
      setPending(false)
    } catch (e: any) {
      document.querySelectorAll('[id^="mermaid"], [id^="plume-mermaid"]').forEach(node => {
        if (node.tagName === 'svg' || (typeof node.id === 'string' && node.id.includes('error'))) node.remove()
      })
      if (source !== repaired && attempts.current < 2) {
        attempts.current += 1
        void runRender(repaired)
        return
      }
      attempts.current = 0
      if (streaming) {
        setPending(true)
        setError(null)
        return
      }
      setPending(false)
      setError(e?.message || 'Failed to render diagram')
    }
  }, [repaired, streaming, theme])

  useEffect(() => {
    attempts.current = 0
    void runRender(sanitized)
  }, [sanitized, runRender, streaming])

  const copySource = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {}
  }

  const zoomIn = () => setScale(s => Math.min(5, Math.round((s + 0.25) * 100) / 100))
  const zoomOut = () => setScale(s => Math.max(0.4, Math.round((s - 0.25) * 100) / 100))
  const zoomReset = () => setScale(1)

  if (error && !streaming) {
    return (
      <div className="mermaid-wrap mermaid-error">
        <div className="mermaid-err-title">Diagram error</div>
        <pre className="mermaid-err-msg">{error}</pre>
        <div className="mermaid-err-actions">
          <button className="code-copy" onClick={copySource}>{copied ? 'Copied' : 'Copy source'}</button>
        </div>
        <pre className="mermaid-src">{code}</pre>
      </div>
    )
  }

  if (pending || (streaming && !svgRef.current)) {
    return (
      <div className="mermaid-wrap">
        <div className="mermaid-header"><span className="mermaid-label">Drawing diagram…</span></div>
        <div ref={ref} className="mermaid-diagram" />
      </div>
    )
  }

  return (
    <div className="mermaid-wrap">
      <div className="mermaid-header">
        <span className="mermaid-label">Flowchart</span>
        <div className="mermaid-zoom" role="group" aria-label="Zoom">
          <button type="button" className="mermaid-zoom-btn" onClick={zoomOut} title="Zoom out">−</button>
          <button type="button" className="mermaid-zoom-btn" onClick={zoomReset} title="Reset zoom">{Math.round(scale * 100)}%</button>
          <button type="button" className="mermaid-zoom-btn" onClick={zoomIn} title="Zoom in">+</button>
        </div>
      </div>
      <div ref={ref} className="mermaid-diagram" />
    </div>
  )
}
