export type ResumableMode = 'agent' | 'code' | 'debug' | 'build' | 'test' | 'refactor'

export interface PendingAgentRun {
  conversationId: string
  mode: ResumableMode
  prompt: string
  workspaceRoot?: string
  startedAt: number
  attempts: number
}

export const PENDING_AGENT_RUN_KEY = 'plume-pending-agent-run'
export const MAX_AGENT_RESUME_ATTEMPTS = 3
export const MAX_AGENT_RESUME_AGE_MS = 24 * 60 * 60 * 1000

const RESUMABLE_MODES = new Set<ResumableMode>(['agent', 'code', 'debug', 'build', 'test', 'refactor'])

export function isResumableMode(mode: string): mode is ResumableMode {
  return RESUMABLE_MODES.has(mode as ResumableMode)
}

export function permissionModeFor(mode: string, savedPreference: string | null): 'auto' | 'ask' {
  if (savedPreference === 'ask' || savedPreference === 'auto') return savedPreference
  return isResumableMode(mode) ? 'auto' : 'ask'
}

export function workspaceRootsMatch(expected: string, current: string): boolean {
  const normalize = (root: string) => root.replace(/[\\/]+$/, '').replace(/\\/g, '/').toLowerCase()
  return normalize(expected) === normalize(current)
}

export function parsePendingAgentRun(raw: string | null, now = Date.now()): PendingAgentRun | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<PendingAgentRun>
    if (
      typeof value.conversationId !== 'string' || !value.conversationId
      || typeof value.prompt !== 'string' || !value.prompt.trim()
      || typeof value.mode !== 'string'
      || !isResumableMode(value.mode)
      || (value.workspaceRoot !== undefined && typeof value.workspaceRoot !== 'string')
      || typeof value.startedAt !== 'number' || !Number.isFinite(value.startedAt)
      || value.startedAt > now
      || now - value.startedAt > MAX_AGENT_RESUME_AGE_MS
      || !Number.isInteger(value.attempts) || (value.attempts ?? MAX_AGENT_RESUME_ATTEMPTS) < 0
      || (value.attempts ?? MAX_AGENT_RESUME_ATTEMPTS) >= MAX_AGENT_RESUME_ATTEMPTS
    ) return null
    return value as PendingAgentRun
  } catch {
    return null
  }
}

export function buildResumePrompt(run: PendingAgentRun): string {
  return `Resume the interrupted ${run.mode} task. Re-read relevant files and inspect the current project state before changing anything. Continue the original request and verify the result. Original request: ${run.prompt}`
}
