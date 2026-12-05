import { Children, isValidElement, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import CodeBlock from './CodeBlock'

const MERMAID_HEADER = /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|journey|mindmap|timeline|gitGraph)\b/i
const MERMAID_EDGE = /-->|<-->|==>|-\.-|-\->|--\s*>\|/
const MERMAID_NODE = /^[\w-]+(?:\[[^\]\n]*\]|\{[^}\n]*\}|\([^)\n]*\))$/

function isBareMermaid(source: string): boolean {
  const text = source.trim()
  if (MERMAID_HEADER.test(text)) return true
  const lines = text.split('\n').map(line => line.replace(/%%.*$/, '').trim()).filter(Boolean)
  return lines.length > 1
    && /\[[^\]\n]+\]|\{[^}\n]+\}|\([^)\n]+\)/.test(text)
    && lines.every(line => MERMAID_EDGE.test(line) || MERMAID_NODE.test(line))
}

function mermaidLanguage(language: string): boolean {
  return /^(mermaid|flowchart|diagram|graph)$/i.test(language.trim().split(/[\s,;:]+/)[0] || '')
}

interface MarkdownMessageProps {
  content: string
  streaming?: boolean
}

export default function MarkdownMessage({ content, streaming = false }: MarkdownMessageProps) {
  if (!content.includes('```') && isBareMermaid(content)) {
    return <CodeBlock language="mermaid" streaming={streaming}>{content.trim()}</CodeBlock>
  }

  const components: Components = {
    p: ({ children }) => <p className="msg-text">{children}</p>,
    h1: ({ children }) => <h1 className="msg-h1">{children}</h1>,
    h2: ({ children }) => <h2 className="msg-h2">{children}</h2>,
    h3: ({ children }) => <h3 className="msg-h3">{children}</h3>,
    h4: ({ children }) => <h4 className="msg-h4">{children}</h4>,
    h5: ({ children }) => <h5 className="msg-h5">{children}</h5>,
    h6: ({ children }) => <h6 className="msg-h6">{children}</h6>,
    ul: ({ children }) => <ul className="msg-list">{children}</ul>,
    ol: ({ children }) => <ol className="msg-list">{children}</ol>,
    blockquote: ({ children }) => <blockquote className="msg-blockquote">{children}</blockquote>,
    table: ({ children }) => (
      <div className="msg-table-wrap">
        <table className="msg-table">{children}</table>
      </div>
    ),
    a: ({ href, children }) => (
      <a href={href} target={href?.startsWith('#') ? undefined : '_blank'} rel="noreferrer noopener">
        {children}
      </a>
    ),
    pre: ({ children }) => {
      const codeNode = Children.toArray(children).find(
        child => isValidElement<{ className?: string; children?: ReactNode }>(child),
      )
      if (!codeNode) return <pre>{children}</pre>
      const { className, children: codeChildren } = codeNode.props
      const language = /language-([\w-]+)/.exec(className || '')?.[1] || ''
      const code = String(codeChildren ?? '').replace(/\n$/, '')
      if (language === 'tool') return null
      const resolvedLanguage = mermaidLanguage(language) || (!language && isBareMermaid(code)) ? 'mermaid' : language
      return <CodeBlock language={resolvedLanguage} streaming={streaming}>{code}</CodeBlock>
    },
    code: ({ className, children }) => (
      <code className={className || 'msg-inline-code'}>{children}</code>
    ),
  }

  return (
    <div className="msg-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, trust: false, macros: { '\\d': '\\mathrm{d}' } }]]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
