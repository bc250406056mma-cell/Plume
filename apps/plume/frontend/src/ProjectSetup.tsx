import { useEffect, useMemo, useState } from 'react'
import { FolderPlus, Search, SquarePen, Settings, HelpCircle, MessageSquare, X, Trash2 } from 'lucide-react'
import './Auth.css'
import './ProjectSetup.css'

import { API_BASE } from './api'

export interface Project {
  id: string
  name: string
  path: string
  template: string
  createdAt: number
}

export interface ProjectSession {
  id: string
  title: string
  createdAt: number
  projectId?: string
}

const COLORS = ['#6366f1', '#f59e0b', '#22c55e', '#ec4899', '#0ea5e9', '#8b5cf6', '#f43f5e', '#14b8a6']

const colorFor = (s: string) => {
  let h = 0
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}

const loadProjects = (): Project[] => {
  try { return JSON.parse(localStorage.getItem('plume-projects') || '[]') } catch { return [] }
}

const cleanStr = (s: string | undefined) =>
  (s || '')
    .split('')
    .filter(ch => {
      const c = ch.charCodeAt(0)
      return c > 31 && c !== 127 && c !== 65279
    })
    .join('')
    .trim()

const folderName = (p: Project) => {
  const fromPath = cleanStr((p.path || '').replace(/[\\/]+$/, '').split(/[\\/]/).pop())
  return fromPath || cleanStr(p.name) || 'Untitled'
}

interface ProjectSetupProps {
  user: string
  conversations: ProjectSession[]
  onOpenSession: (project: Project, convId: string) => void
  onNewSession: (project: Project) => void
  onSettings: () => void
  onDeleteProject?: (projectId: string) => void
}

export default function ProjectSetup({ user, conversations, onOpenSession, onNewSession, onSettings, onDeleteProject }: ProjectSetupProps) {
  const [projects, setProjects] = useState<Project[]>(loadProjects)
  const [selectedId, setSelectedId] = useState(() => {
    const saved = localStorage.getItem('plume-active-project')
    const list = loadProjects()
    if (saved && list.some(p => p.id === saved)) return saved
    return list[0]?.id || ''
  })
  const [search, setSearch] = useState('')
  const [picking, setPicking] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)

  const selected = projects.find(p => p.id === selectedId) || projects[0] || null

  const sessions = useMemo(() => {
    const q = search.trim().toLowerCase()
    return conversations
      .filter(c => (selected ? !c.projectId || c.projectId === selected.id : false))
      .filter(c => !q || c.title.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt - a.createdAt)
  }, [conversations, selected, search])

  const dayKey = (ts: number) => new Date(ts).toDateString()
  const todayKey = dayKey(Date.now())
  const yesterdayKey = dayKey(Date.now() - 86400000)
  const todayList = sessions.filter(s => dayKey(s.createdAt) === todayKey)
  const yesterdayList = sessions.filter(s => dayKey(s.createdAt) === yesterdayKey)
  const olderList = sessions.filter(s => dayKey(s.createdAt) !== todayKey && dayKey(s.createdAt) !== yesterdayKey)

  const persist = (list: Project[]) => {
    setProjects(list)
    localStorage.setItem('plume-projects', JSON.stringify(list))
  }

  const pickProject = (p: Project) => {
    const synced = { ...p, name: folderName(p) }
    if (synced.name !== p.name) persist(projects.map(x => x.id === p.id ? synced : x))
    setSelectedId(synced.id)
    localStorage.setItem('plume-active-project', synced.id)
  }

  const addProject = async (rawName: string): Promise<Project | null> => {
    const clean = rawName.trim()
    if (!clean) return null
    let dataPath = `D:/Plume Code/${clean}`
    try {
      const res = await fetch(`${API_BASE}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: clean }),
      })
      const data = await res.json()
      if (!res.ok) return null
      dataPath = data.path
    } catch { /* backend down — local entry only, folder later save pe ban jayega */ }
    const existing = projects.find(p => p.path === dataPath)
    const project: Project = existing
      ? { ...existing, name: clean, createdAt: Date.now() }
      : { id: Date.now().toString(), name: clean, path: dataPath, template: 'blank', createdAt: Date.now() }
    persist(existing ? projects.map(p => p.id === existing.id ? project : p) : [...projects, project])
    return project
  }

  const pickFolder = async () => {
    if (picking) return
    setPicking(true)
    try {
      const r = await fetch(`${API_BASE}/api/dialog/folder`)
      if (!r.ok) throw new Error('dialog failed')
      const data = await r.json()
      const rawPath = cleanStr(String(data.path || ''))
      if (data.cancelled || !rawPath) return
      const norm = (s: string) => s.replace(/[\\/]+$/, '').toLowerCase()
      const existing = projects.find(p => norm(p.path) === norm(rawPath))
      if (existing) { pickProject(existing); return }
      const base = cleanStr(rawPath.replace(/[\\/]+$/, '').split(/[\\/]/).pop()) || 'project'
      const project: Project = { id: Date.now().toString(), name: base, path: rawPath, template: 'blank', createdAt: Date.now() }
      persist([...projects, project])
      pickProject(project)
    } catch { /* dialog failed — ignore */ } finally {
      setPicking(false)
    }
  }

  const deleteProject = (e: React.MouseEvent, p: Project) => {
    e.stopPropagation()
    const next = projects.filter(x => x.id !== p.id)
    persist(next)
    onDeleteProject?.(p.id)
    if (selected?.id === p.id) {
      if (next.length > 0) pickProject(next[0])
      else {
        setSelectedId('')
        void addProject('Plume').then(np => { if (np) pickProject(np) })
      }
    }
  }

  useEffect(() => {
    if (loadProjects().length === 0) {
      void addProject('Plume').then(p => { if (p) pickProject(p) })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const list = loadProjects()
    if (list.length === 0) return
    let changed = false
    const usable = list.filter(p => cleanStr(p.path))
    if (usable.length !== list.length) changed = true
    const norm = usable.map(p => {
      const bn = folderName(p)
      if (bn !== p.name) { changed = true; return { ...p, name: bn } }
      return p
    })
    if (changed) {
      persist(norm)
      if (norm.length > 0 && !norm.some(p => p.id === selectedId)) setSelectedId(norm[0].id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const enterSession = (p: Project, convId: string) => {
    const synced = { ...p, name: folderName(p) }
    localStorage.setItem('plume-active-project', synced.id)
    onOpenSession(synced, convId)
  }

  const enterNew = (p: Project) => {
    const synced = { ...p, name: folderName(p) }
    localStorage.setItem('plume-active-project', synced.id)
    onNewSession(synced)
  }

  const renderSession = (s: ProjectSession) => (
    <button key={s.id} className="hub-session" onClick={() => selected && enterSession(selected, s.id)}>
      <span className="hub-session-icon"><MessageSquare size={12} /></span>
      <span className="hub-session-title">{s.title}</span>
    </button>
  )

  return (
    <div className="project-hub">
      <aside className="hub-side">
        <div className="hub-side-header">
          <span className="hub-side-title">Projects</span>
          <button
            className={`hub-icon-btn ${picking ? 'picking' : ''}`}
            title={picking ? 'Opening folder dialog…' : 'Open folder'}
            onClick={() => void pickFolder()}
            disabled={picking}
          >
            <FolderPlus size={16} />
          </button>
        </div>

        <div className="hub-project-list">
          {projects.map(p => (
            <div
              key={p.id}
              className={`hub-project ${selected?.id === p.id ? 'active' : ''}`}
              onClick={() => pickProject(p)}
            >
              <span className="hub-avatar" style={{ background: colorFor(folderName(p)) }}>{folderName(p).charAt(0).toUpperCase()}</span>
              <span className="hub-project-name">{folderName(p)}</span>
              <button className="hub-project-delete" title="Delete project" onClick={(e) => deleteProject(e, p)}>
                <Trash2 size={13} />
              </button>
            </div>
          ))}
          {projects.length === 0 && (
            <div className="hub-projects-empty">Project load ho raha hai…</div>
          )}
        </div>

        <div className="hub-side-bottom">
          <button className="hub-side-link" onClick={onSettings}>
            <Settings size={15} /> Settings
          </button>
          <button className="hub-side-link" onClick={() => setHelpOpen(v => !v)}>
            <HelpCircle size={15} /> Help
          </button>
          {helpOpen && (
            <div className="hub-help-pop">
              <div className="hub-help-title">Shortcuts</div>
              <div className="hub-help-row"><span>New chat</span><kbd>Ctrl+L</kbd></div>
              <div className="hub-help-row"><span>Focus input</span><kbd>Ctrl+K</kbd></div>
              <div className="hub-help-row"><span>Command palette</span><kbd>Ctrl+P</kbd></div>
              <div className="hub-help-row"><span>Settings</span><kbd>Ctrl+,</kbd></div>
              <div className="hub-help-row"><span>Toggle theme</span><kbd>Ctrl+Shift+D</kbd></div>
              <div className="hub-help-user">Signed in as {user}</div>
            </div>
          )}
        </div>
      </aside>

      <main className="hub-main">
        {!selected ? (
          <div className="hub-create">
            <div className="hub-sessions-empty">Project load ho raha hai…</div>
          </div>
        ) : (
          <>
            <div className="hub-top">
              <div className="hub-search">
                <Search size={15} />
                <input id="input" name="input"
                  placeholder={`Search sessions in ${folderName(selected)}`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && <button className="hub-search-clear" onClick={() => setSearch('')}><X size={14} /></button>}
              </div>
            </div>

            <div className="hub-content">
              <div className="hub-group-header">
                <span>Today</span>
                <button className="hub-new" onClick={() => enterNew(selected)}>
                  <SquarePen size={14} /> New session
                </button>
              </div>
              {todayList.map(renderSession)}

              {yesterdayList.length > 0 && <div className="hub-group-header"><span>Yesterday</span></div>}
              {yesterdayList.map(renderSession)}

              {olderList.length > 0 && <div className="hub-group-header"><span>Older</span></div>}
              {olderList.map(renderSession)}

              {sessions.length === 0 && (
                <div className="hub-sessions-empty">
                  <MessageSquare size={24} />
                  <p>{search ? 'Koi session nahi mila' : 'Abhi koi session nahi'}</p>
                  {!search && <span>“New session” se pehla chat shuru karo</span>}
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  )
}
