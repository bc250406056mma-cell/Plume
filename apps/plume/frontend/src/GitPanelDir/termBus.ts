// Buffered event bus for AI shell tool_calls.
//
// App.tsx used to window.dispatchEvent('plume-term-run') 200ms after a replay —
// but the Terminal's listener only exists while it is mounted, so the event was
// silently dropped whenever the panel was closed or still opening. Emitting
// through this bus instead queues the event until a Terminal subscribes, and
// delivers it to every mounted instance (embedded panel + pop-out modal).

export interface TermRunDetail {
  command: string
  output?: string
  cwd?: string
  exitCode?: number
}

type Listener = (d: TermRunDetail) => void

const listeners = new Set<Listener>()
const pending: TermRunDetail[] = []

export function emitTermRun(detail: TermRunDetail): void {
  if (!detail?.command) return
  if (listeners.size === 0) {
    pending.push(detail)
    return
  }
  listeners.forEach(l => l(detail))
}

export function subscribeTermRun(listener: Listener): () => void {
  listeners.add(listener)
  // Flush anything that fired before the first Terminal mounted.
  if (pending.length) {
    const backlog = pending.splice(0, pending.length)
    backlog.forEach(d => listener(d))
  }
  return () => {
    listeners.delete(listener)
  }
}
