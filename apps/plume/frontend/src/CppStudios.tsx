import { Suspense, lazy } from 'react'

const CodeEditor = lazy(() => import('./CodeEditor'))

const CPP_RE = /\.(cpp|cc|cxx|c\+\+)$/i

interface Props {
  toolCalls?: { name: string; input: string }[]
  content?: string
}

export default function CppStudios({ toolCalls, content }: Props) {
  const saved = (toolCalls || []).filter(tc => tc.name === 'file_saved' && CPP_RE.test(tc.input))
  const fenceBlock = (() => {
    const m = (content || '').match(/```(?:cpp|c\+\+|cc|cxx)\s*\n([\s\S]*?)```/)
    return m ? m[1] : ''
  })()
  const showPlayground = saved.length === 0 && !!fenceBlock
  if (saved.length === 0 && !showPlayground) return null
  return (
    <div className="code-studio-list">
      {saved.map(tc => (
        <Suspense key={tc.input} fallback={<div className="code-studio-loading">Loading editor…</div>}>
          <CodeEditor filePath={tc.input} />
        </Suspense>
      ))}
      {showPlayground && (
        <Suspense fallback={<div className="code-studio-loading">Loading editor…</div>}>
          <CodeEditor initialCode={fenceBlock} />
        </Suspense>
      )}
    </div>
  )
}