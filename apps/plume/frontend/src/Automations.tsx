import { useEffect, useState } from 'react'
import { Plus, Play, Trash2, Zap, X } from 'lucide-react'
import './index.css'

export interface Automation {
  id: string
  name: string
  prompt: string
  schedule: 'manual' | 'hourly' | 'daily'
  enabled: boolean
  createdAt: number
  lastRun?: number
}

const STORE_KEY = 'plume-automations'

export function loadAutomations(): Automation[] {
  try {
    const list = JSON.parse(localStorage.getItem(STORE_KEY) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function scheduleLabel(s: Automation['schedule']) {
  return s === 'hourly' ? 'Every hour' : s === 'daily' ? 'Every day' : 'Manual'
}

function timeAgo(ts?: number) {
  if (!ts) return 'Never'
  const diff = Date.now() - ts
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'Just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

interface Props {
  onRun: (prompt: string) => void
}

export default function Automations({ onRun }: Props) {
  const [items, setItems] = useState<Automation[]>(loadAutomations)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [prompt, setPrompt] = useState('')
  const [schedule, setSchedule] = useState<Automation['schedule']>('manual')

  useEffect(() => {
    localStorage.setItem(STORE_KEY, JSON.stringify(items))
  }, [items])

  const create = () => {
    if (!name.trim() || !prompt.trim()) return
    setItems(prev => [{
      id: Date.now().toString(),
      name: name.trim(),
      prompt: prompt.trim(),
      schedule,
      enabled: schedule !== 'manual',
      createdAt: Date.now(),
    }, ...prev])
    setName('')
    setPrompt('')
    setSchedule('manual')
    setCreating(false)
  }

  const toggle = (id: string) =>
    setItems(prev => prev.map(a => a.id === id ? { ...a, enabled: !a.enabled } : a))

  const remove = (id: string) => setItems(prev => prev.filter(a => a.id !== id))

  const run = (a: Automation) => {
    setItems(prev => prev.map(x => x.id === a.id ? { ...x, lastRun: Date.now() } : x))
    onRun(a.prompt)
  }

  return (
    <div className="placeholder-page automations-page">
      <div className="auto-header">
        <div>
          <h1>Automations</h1>
          <p>Run recurring prompts automatically — hourly or daily — or trigger them manually.</p>
        </div>
        <button className="set-btn set-btn-accent auto-new" onClick={() => setCreating(v => !v)}>
          {creating ? <X size={13} /> : <Plus size={13} />}
          {creating ? 'Cancel' : 'New Automation'}
        </button>
      </div>

      {creating && (
        <div className="auto-form">
          <label className="auto-label" htmlFor="auto-name">Name</label>
          <input
            id="auto-name"
            name="auto-name"
            className="nf-input"
            type="text"
            placeholder="Daily code review"
            value={name}
            onChange={e => setName(e.target.value)}
            autoFocus
          />
          <label className="auto-label" htmlFor="auto-prompt">Prompt</label>
          <textarea
            id="auto-prompt"
            name="auto-prompt"
            className="nf-input auto-textarea"
            placeholder="Review the latest changes and list issues…"
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            rows={3}
          />
          <label className="auto-label" htmlFor="auto-schedule">Schedule</label>
          <select
            id="auto-schedule"
            name="auto-schedule"
            className="nf-input"
            value={schedule}
            onChange={e => setSchedule(e.target.value as Automation['schedule'])}
          >
            <option value="manual">Manual (run yourself)</option>
            <option value="hourly">Every hour</option>
            <option value="daily">Every day</option>
          </select>
          <div className="auto-form-actions">
            <button className="set-btn" onClick={() => setCreating(false)}>Cancel</button>
            <button
              className="set-btn set-btn-accent"
              onClick={create}
              disabled={!name.trim() || !prompt.trim()}
            >
              Create Automation
            </button>
          </div>
        </div>
      )}

      {items.length === 0 && !creating ? (
        <div className="auto-empty">
          <Zap size={22} />
          <div className="auto-empty-title">No automations yet</div>
          <div className="auto-empty-desc">Create one to run a prompt on a schedule.</div>
        </div>
      ) : (
        <div className="auto-list">
          {items.map(a => (
            <div key={a.id} className={`auto-row ${a.enabled ? 'on' : ''}`}>
              <div className="auto-row-main">
                <div className="auto-row-top">
                  <span className="auto-row-name">{a.name}</span>
                  <span className="auto-row-badge">{scheduleLabel(a.schedule)}</span>
                </div>
                <div className="auto-row-prompt">{a.prompt}</div>
                <div className="auto-row-meta">Last run: {timeAgo(a.lastRun)}</div>
              </div>
              <div className="auto-row-actions">
                <button
                  type="button"
                  className={`auto-toggle ${a.enabled ? 'on' : ''}`}
                  onClick={() => toggle(a.id)}
                  title={a.enabled ? 'Disable' : 'Enable'}
                  aria-label={a.enabled ? 'Disable automation' : 'Enable automation'}
                >
                  <span className="auto-toggle-knob" />
                </button>
                <button type="button" className="icon-btn" title="Run now" onClick={() => run(a)}>
                  <Play size={13} />
                </button>
                <button type="button" className="icon-btn" title="Delete" onClick={() => remove(a.id)}>
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
