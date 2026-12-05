import { useState, useEffect, useRef } from 'react'
import { Copy, Check, Download, ChevronRight } from 'lucide-react'
import hljs from 'highlight.js/lib/common'
import MermaidDiagram from './MermaidDiagram'

interface CodeBlockProps {
  language: string
  children: string
  streaming?: boolean
}

const EXT: Record<string, string> = {
  javascript: 'js', js: 'js', typescript: 'ts', ts: 'ts', jsx: 'jsx', tsx: 'tsx',
  python: 'py', py: 'py', rust: 'rs', go: 'go', java: 'java', html: 'html',
  css: 'css', json: 'json', bash: 'sh', shell: 'sh', sql: 'sql', md: 'md',
  markdown: 'md', yaml: 'yml', yml: 'yml', xml: 'xml', c: 'c', cpp: 'cpp',
  csharp: 'cs', php: 'php', rb: 'rb', ruby: 'rb', kt: 'kt', swift: 'swift',
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  setTimeout(() => {
    a.remove()
    URL.revokeObjectURL(url)
  }, 1500)
}

function getSvgSize(svg: SVGSVGElement) {
  const vb = svg.viewBox?.baseVal
  if (vb && vb.width > 0 && vb.height > 0) {
    return { x: vb.x, y: vb.y, w: Math.ceil(vb.width), h: Math.ceil(vb.height) }
  }
  try {
    const b = svg.getBBox()
    if (b.width > 0 && b.height > 0) {
      return { x: b.x, y: b.y, w: Math.ceil(b.width + 16), h: Math.ceil(b.height + 16) }
    }
  } catch {}
  const r = svg.getBoundingClientRect()
  return { x: 0, y: 0, w: Math.ceil(r.width) || 800, h: Math.ceil(r.height) || 600 }
}

function prepareSvgClone(svg: SVGSVGElement): { el: SVGSVGElement; w: number; h: number } {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const { x, y, w, h } = getSvgSize(svg)
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')
  clone.setAttribute('viewBox', `${x} ${y} ${w} ${h}`)
  clone.setAttribute('width', String(w))
  clone.setAttribute('height', String(h))
  clone.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  clone.style.width = `${w}px`
  clone.style.height = `${h}px`
  clone.style.maxWidth = 'none'
  clone.style.background = '#ffffff'
  clone.style.margin = '0'

  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
  bg.setAttribute('x', String(x))
  bg.setAttribute('y', String(y))
  bg.setAttribute('width', String(w))
  bg.setAttribute('height', String(h))
  bg.setAttribute('fill', '#ffffff')
  clone.insertBefore(bg, clone.firstChild)

  return { el: clone, w, h }
}

async function svgToPng(svg: SVGSVGElement, w: number, h: number): Promise<Blob | null> {
  const str = new XMLSerializer().serializeToString(svg)
  const dataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(str)
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      const t = window.setTimeout(() => reject(new Error('timeout')), 10000)
      img.onload = () => { window.clearTimeout(t); resolve() }
      img.onerror = () => { window.clearTimeout(t); reject(new Error('fail')) }
      img.src = dataUrl
    })
    const scale = 2
    const canvas = document.createElement('canvas')
    canvas.width = w * scale
    canvas.height = h * scale
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const png = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/png'))
    return png && png.size > 200 ? png : null
  } catch {
    return null
  }
}

async function downloadDiagramPng(container: HTMLElement | null, code: string) {
  const live = container?.querySelector('svg') as SVGSVGElement | null
  if (!live) {
    downloadBlob(new Blob([code], { type: 'text/plain;charset=utf-8' }), 'flowchart.mmd')
    return
  }

  const { el, w, h } = prepareSvgClone(live)

  const png = await svgToPng(el, w, h)
  if (png) {
    downloadBlob(png, 'flowchart.png')
    return
  }

  downloadBlob(
    new Blob([new XMLSerializer().serializeToString(el)], { type: 'image/svg+xml;charset=utf-8' }),
    'flowchart.svg'
  )
}

function downloadCode(code: string, language: string) {
  const ext = EXT[language.toLowerCase()] || 'txt'
  downloadBlob(new Blob([code], { type: 'text/plain;charset=utf-8' }), `snippet.${ext}`)
}

const KEYWORDS: Record<string, string[]> = {
  javascript: ['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'class', 'import', 'export', 'from', 'async', 'await', 'try', 'catch', 'throw', 'new', 'this', 'true', 'false', 'null', 'undefined', 'typeof', 'instanceof'],
  typescript: ['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'class', 'import', 'export', 'from', 'async', 'await', 'try', 'catch', 'throw', 'new', 'this', 'true', 'false', 'null', 'undefined', 'typeof', 'instanceof', 'interface', 'type', 'enum', 'extends', 'implements'],
  python: ['def', 'class', 'import', 'from', 'return', 'if', 'else', 'elif', 'for', 'while', 'try', 'except', 'raise', 'with', 'as', 'True', 'False', 'None', 'self', 'lambda', 'yield', 'async', 'await'],
  jsx: ['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'class', 'import', 'export', 'from', 'async', 'await', 'try', 'catch', 'throw', 'new', 'this', 'true', 'false', 'null', 'undefined', 'typeof', 'instanceof'],
  tsx: ['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'class', 'import', 'export', 'from', 'async', 'await', 'try', 'catch', 'throw', 'new', 'this', 'true', 'false', 'null', 'undefined', 'typeof', 'instanceof', 'interface', 'type'],
  rust: ['fn', 'let', 'mut', 'const', 'struct', 'enum', 'impl', 'trait', 'pub', 'use', 'mod', 'return', 'if', 'else', 'for', 'while', 'loop', 'match', 'self', 'Self', 'true', 'false', 'Some', 'None', 'Ok', 'Err', 'async', 'await'],
  go: ['func', 'var', 'const', 'type', 'struct', 'interface', 'return', 'if', 'else', 'for', 'range', 'switch', 'case', 'default', 'package', 'import', 'true', 'false', 'nil', 'make', 'new', 'go', 'chan'],
  java: ['public', 'private', 'protected', 'class', 'interface', 'extends', 'implements', 'return', 'if', 'else', 'for', 'while', 'try', 'catch', 'throw', 'new', 'this', 'true', 'false', 'null', 'static', 'void', 'int', 'String', 'boolean'],
  html: ['html', 'head', 'body', 'div', 'span', 'p', 'a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'table', 'tr', 'td', 'th', 'form', 'input', 'button', 'script', 'style', 'link', 'meta', 'title'],
  css: ['color', 'background', 'margin', 'padding', 'border', 'display', 'position', 'width', 'height', 'font', 'text', 'align', 'flex', 'grid', 'transition', 'transform', 'animation'],
  json: [],
  bash: ['if', 'then', 'else', 'fi', 'for', 'do', 'done', 'while', 'case', 'esac', 'function', 'return', 'echo', 'exit', 'export', 'source', 'alias'],
  sql: ['SELECT', 'FROM', 'WHERE', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'DROP', 'ALTER', 'TABLE', 'INDEX', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'ON', 'AND', 'OR', 'NOT', 'NULL', 'IN', 'LIKE', 'ORDER', 'BY', 'GROUP', 'HAVING', 'LIMIT'],
}

const LANG_COLORS: Record<string, string> = {
  javascript: '#f1e05a',
  typescript: '#3178c6',
  python: '#3572A5',
  jsx: '#61dafb',
  tsx: '#3178c6',
  rust: '#dea584',
  go: '#00ADD8',
  java: '#b07219',
  html: '#e34c26',
  css: '#563d7c',
  json: '#292929',
  bash: '#89e051',
  sql: '#e38c00',
}
const LANG_FALLBACK = '#d97757'

// Languages where '#' starts a comment (NOT css/js — '#' there is hex colors/id selectors)
const HASH_COMMENT_LANGS = new Set(['python', 'py', 'bash', 'sh', 'shell', 'ruby', 'rb', 'yaml', 'yml', 'toml', 'conf', 'ini', 'dockerfile', 'makefile', 'ps1', 'powershell', 'perl', 'r'])
// Languages with C-style // and /* */ comments
const C_COMMENT_LANGS = new Set(['javascript', 'js', 'jsx', 'typescript', 'ts', 'tsx', 'json', 'java', 'c', 'cpp', 'cs', 'go', 'rust', 'php', 'swift', 'kt', 'kotlin', 'scala', 'dart', 'scss', 'less'])

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function highlightCode(code: string, language: string): string {
  const lang = (language || '').toLowerCase()
  const keywords = KEYWORDS[lang] || KEYWORDS[lang.split('-')[0]] || KEYWORDS[lang.split('+')[0]] || []
  const kwRe = keywords.length ? new RegExp(`\\b(${keywords.join('|')})\\b`, 'g') : null

  // Single-pass tokenizer: matches are found on PLAIN text only — generated
  // markup is appended to output and never re-scanned (old bug: '#' in hex
  // colors of generated spans was re-matched as a comment, corrupting HTML).
  const pats: string[] = []
  if (C_COMMENT_LANGS.has(lang)) {
    pats.push('(?<cc>\\/\\/.*$)')
    pats.push('(?<cb>/\\*[\\s\\S]*?\\*/)')
  }
  if (HASH_COMMENT_LANGS.has(lang)) pats.push('(?<hc>#.*$)')
  pats.push('(?<str>"(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'|`[^`]*`)')

  const escaped = escapeHtml(code)
  const stylePlain = (seg: string): string => {
    if (!seg) return ''
    let out = seg
    if (kwRe) out = out.replace(kwRe, '<span style="color:#ff7b72">$1</span>')
    out = out.replace(/\b(\d+\.?\d*)\b/g, '<span style="color:#79c0ff">$1</span>')
    out = out.replace(/\b([a-zA-Z_]\w*)\s*\(/g, '<span style="color:#d2a8ff">$1</span>(')
    return out
  }

  const re = new RegExp(pats.join('|'), 'gm')
  let out = ''
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(escaped)) !== null) {
    out += stylePlain(escaped.slice(last, m.index))
    const g = (m.groups || {}) as Record<string, string | undefined>
    if (g.cc || g.cb || g.hc) out += `<span style="color:#6a737d">${m[0]}</span>`
    else out += `<span style="color:#a8b1ff">${m[0]}</span>`
    last = m.index + m[0].length
    if (m[0] === '') re.lastIndex++
  }
  out += stylePlain(escaped.slice(last))
  return out
}

const LANGUAGE_ALIASES: Record<string, string> = {
  csharp: 'csharp', cs: 'csharp', 'c#': 'csharp',
  js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
  py: 'python', rb: 'ruby', sh: 'bash', shell: 'bash', zsh: 'bash',
  yml: 'yaml', html: 'xml', svg: 'xml', md: 'markdown',
  ps1: 'powershell', plaintext: 'plaintext', text: 'plaintext', txt: 'plaintext',
}

function highlightWithHljs(code: string, language: string): string {
  if (code.length > 100_000) return escapeHtml(code)
  const requested = language.trim().toLowerCase()
  const normalized = LANGUAGE_ALIASES[requested] || requested
  try {
    if (normalized && hljs.getLanguage(normalized)) {
      return hljs.highlight(code, { language: normalized, ignoreIllegals: true }).value
    }
    return hljs.highlightAuto(code).value
  } catch {
    return escapeHtml(code)
  }
}


export default function CodeBlock({ language, children, streaming }: CodeBlockProps) {
  const [copied, setCopied] = useState(false)
  const [open, setOpen] = useState(() => children.length <= 500)
  const codeRef = useRef<HTMLElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const lang = language.toLowerCase()

  // keep long code visible while it streams (don't collapse mid-stream)
  useEffect(() => { if (streaming) setOpen(true) }, [streaming])

  const handleCopy = async () => {
    await navigator.clipboard.writeText(children)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleDownload = async () => {
    if (lang === 'mermaid' || lang === 'flowchart' || lang === 'diagram') {
      try {
        await downloadDiagramPng(rootRef.current, children)
      } catch {
        downloadBlob(new Blob([children], { type: 'text/plain;charset=utf-8' }), 'flowchart.mmd')
      }
    } else {
      downloadCode(children, language)
    }
  }

  if (lang === 'mermaid' || lang === 'flowchart' || lang === 'diagram') {
    return (
      <div className="code-block mermaid-block" ref={rootRef}>
        <div className="code-header">
          <span className="code-lang" style={{ borderLeftColor: '#a371f7' }}>mermaid</span>
          <div className="code-header-actions">
            <button className="code-copy" onClick={handleCopy} title="Copy source">
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button className="code-copy" onClick={handleDownload} title="Download original SVG">
              <Download size={13} />
              Download
            </button>
          </div>
        </div>
        <MermaidDiagram code={children} streaming={streaming} />
      </div>
    )
  }

  const highlighted = highlightWithHljs(children, language)

  return (
    <div className={`code-block${open ? ' open' : ''}`} ref={rootRef}>
      <div className="code-header code-header-toggle" onClick={() => setOpen(v => !v)} role="button" aria-expanded={open}>
        <ChevronRight size={12} className={`code-chevron${open ? ' open' : ''}`} />
        <span className="code-lang" style={{ borderLeftColor: LANG_COLORS[language.toLowerCase()] || LANG_FALLBACK }}>{language || 'code'}</span>
        <div className="code-header-actions" onClick={e => e.stopPropagation()}>
          <button className="code-copy" onClick={handleCopy}>
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button className="code-copy" onClick={handleDownload} title="Download file">
            <Download size={13} />
            Download
          </button>
        </div>
      </div>
      {open && (
        <pre className="code-pre"><code ref={codeRef} dangerouslySetInnerHTML={{ __html: highlighted }} /></pre>
      )}
    </div>
  )
}
