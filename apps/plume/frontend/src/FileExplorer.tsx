import { useState, useEffect, useMemo, useRef } from 'react'
import { ChevronRight, ChevronDown, File, Folder, FolderOpen, RefreshCw, Search, FilePlus, ArrowLeft, ArrowRight, MoreHorizontal, AlertTriangle, List, X, Check } from 'lucide-react'
import SetiIcon from './SetiIcon'

interface FileNode {
  name: string
  path: string
  type: 'file' | 'directory'
  children?: FileNode[]
}

import { API_BASE } from './api'

interface TreeEntry {
  path: string
  name: string
  type: 'dir' | 'file'
  size?: number
}

function normPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/\/+$/, '')
}

function parentOf(p: string): string {
  const n = normPath(p)
  const i = n.lastIndexOf('/')
  return i > 0 ? n.slice(0, i) : ''
}

function buildTreeFromEntries(entries: TreeEntry[]): FileNode[] {
  const map = new Map<string, FileNode>()
  const roots: FileNode[] = []
  const sorted = [...entries].sort((a, b) => a.path.localeCompare(b.path))

  for (const e of sorted) {
    const type = e.type === 'dir' ? ('directory' as const) : ('file' as const)
    const node: FileNode = { name: e.name, path: e.path, type, children: type === 'directory' ? [] : undefined }
    map.set(normPath(e.path), node)
  }

  for (const e of sorted) {
    const node = map.get(normPath(e.path))
    if (!node) continue
    const parentPath = parentOf(e.path)
    const parent = parentPath ? map.get(parentPath) : undefined
    if (parent && parent.children) parent.children.push(node)
    else roots.push(node)
  }

  const sortNodes = (nodes: FileNode[]) => {
    nodes.sort((a, b) => {
      if (a.type === b.type) return a.name.localeCompare(b.name)
      return a.type === 'directory' ? -1 : 1
    })
    nodes.forEach(n => { if (n.children) sortNodes(n.children) })
  }
  sortNodes(roots)
  return roots
}

export default function FileExplorer({
  onFileClick,
  onClose,
  rootPath,
  onOpenFolder,
  fileStatuses = {},
}: {
  onFileClick?: (path: string) => void
  onClose?: () => void
  rootPath?: string
  onOpenFolder?: () => void
  fileStatuses?: Record<string, 'changed' | 'deleted'>
}) {
  const [tree, setTree] = useState<FileNode[]>([])
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [selectedFiles, setSelectedFiles] = useState<Map<string, string>>(new Map())
  const [loading, setLoading] = useState(false)
  const [cwd, setCwd] = useState(rootPath || '')
  const [search, setSearch] = useState('')
  const [history, setHistory] = useState<string[]>(rootPath ? [rootPath] : [])
  const [histIdx, setHistIdx] = useState(0)
  const [recentFiles, setRecentFiles] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('plume-recent-files') || '[]') } catch { return [] }
  })
  const [showMore, setShowMore] = useState(false)
  const [creating, setCreating] = useState(false)
  const [newFileName, setNewFileName] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const moreRef = useRef<HTMLDivElement>(null)
  const root = rootPath || cwd || ''
  const statusByPath = useMemo(
    () => new Map(Object.entries(fileStatuses).map(([path, status]) => [normPath(path).toLowerCase(), status])),
    [fileStatuses],
  )

  useEffect(() => {
    // Follow the project root exactly: a cleared root must empty the explorer
    // (stale cwd here is what made "folder change" appear to not take effect).
    setCwd(rootPath || '')
    setHistory(rootPath ? [rootPath] : [])
    setHistIdx(0)
    setSelectedFiles(new Map())
  }, [rootPath])

  const fetchTree = async (dir: string = root) => {
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/workspace/tree`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ root: dir, depth: 8 }),
      })
      const data = await res.json()
      const entries: TreeEntry[] = Array.isArray(data.entries) ? data.entries : []
      setTree(buildTreeFromEntries(entries))
      setExpanded(new Set())
    } catch {
      setTree([])
    }
    setLoading(false)
  }

  useEffect(() => { if (root) fetchTree(root); else setTree([]) }, [root])

  useEffect(() => {
    if (!showMore) return
    const onDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setShowMore(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [showMore])

  const navigateTo = (dir: string) => {
    setCwd(dir)
    setHistory(prev => {
      const next = prev.slice(0, histIdx + 1)
      next.push(dir)
      return next
    })
    setHistIdx(i => i + 1)
    fetchTree(dir)
  }

  const goBack = () => {
    if (histIdx <= 0) return
    const i = histIdx - 1
    setHistIdx(i)
    setCwd(history[i])
    fetchTree(history[i])
  }

  const goForward = () => {
    if (histIdx >= history.length - 1) return
    const i = histIdx + 1
    setHistIdx(i)
    setCwd(history[i])
    fetchTree(history[i])
  }

  const toggleDir = (path: string) => {
    setExpanded(prev => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  const openFile = (path: string) => {
    const next = [path, ...recentFiles.filter(p => p !== path)].slice(0, 12)
    setRecentFiles(next)
    localStorage.setItem('plume-recent-files', JSON.stringify(next))
    onFileClick?.(path)
  }

  const openSelectedFiles = () => {
    for (const path of selectedFiles.values()) openFile(path)
    setSelectedFiles(new Map())
  }

  const matchesSearch = (node: FileNode): boolean => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    if (node.name.toLowerCase().includes(q)) return true
    if (node.children) return node.children.some(matchesSearch)
    return false
  }

  const existingPaths = useMemo(() => {
    const paths = new Set<string>()
    const visit = (nodes: FileNode[]) => nodes.forEach(node => {
      paths.add(normPath(node.path).toLowerCase())
      if (node.children) visit(node.children)
    })
    visit(tree)
    return paths
  }, [tree])
  const deletedPaths = useMemo(() => {
    const rootNorm = normPath(root).toLowerCase()
    if (!rootNorm) return []
    return [...statusByPath.entries()]
      .filter(([path, status]) => status === 'deleted' && path.startsWith(`${rootNorm}/`) && !existingPaths.has(path))
      .map(([path]) => path)
      .sort((a, b) => a.localeCompare(b))
  }, [existingPaths, root, statusByPath])

  const relativeToRoot = (path: string) => {
    const normalizedRoot = normPath(root)
    const normalizedPath = normPath(path)
    return normalizedPath.toLowerCase().startsWith(`${normalizedRoot.toLowerCase()}/`)
      ? normalizedPath.slice(normalizedRoot.length + 1)
      : normalizedPath
  }

  const createFile = async () => {
    const name = newFileName.trim()
    if (!name) return
    const sep = root.includes('\\') ? '\\' : '/'
    const full = `${root.replace(/[\\/]+$/, '')}${sep}${name}`
    try {
      await fetch(`${API_BASE}/api/workspace/write`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: full, content: '' }),
      })
      setNewFileName('')
      setCreating(false)
      fetchTree(root)
    } catch { /* ignore */ }
  }

  const renderNode = (node: FileNode, depth: number = 0) => {
    if (!matchesSearch(node)) return null
    const isExpanded = expanded.has(node.path) || !!search.trim()
    const isDir = node.type === 'directory'
    const nodeStatus = !isDir ? statusByPath.get(normPath(node.path).toLowerCase()) : undefined
    const isSelected = selectedFiles.has(normPath(node.path).toLowerCase())
    return (
      <div key={node.path}>
        <div
          className={`fe-item ${recentFiles.includes(node.path) ? 'fe-item-recent' : ''}${nodeStatus === 'changed' ? ' fe-item-status-changed' : ''}${nodeStatus === 'deleted' ? ' fe-item-status-deleted' : ''}${isSelected ? ' fe-item-selected' : ''}`}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          aria-selected={isSelected}
          onClick={event => {
            if (isDir) toggleDir(node.path)
            else if (event.ctrlKey || event.metaKey) {
              const key = normPath(node.path).toLowerCase()
              setSelectedFiles(current => {
                const next = new Map(current)
                if (next.has(key)) next.delete(key)
                else next.set(key, node.path)
                return next
              })
            } else {
              setSelectedFiles(new Map())
              openFile(node.path)
            }
          }}
          title={!isDir ? `${node.name} — Ctrl/Cmd-click to select multiple files` : node.name}
        >
          <span className="fe-chevron">
            {isDir ? (
              isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />
            ) : null}
          </span>
          <span className="fe-icon">
            {isDir ? (
              isExpanded ? <FolderOpen size={14} /> : <Folder size={14} />
            ) : (
              <SetiIcon name={node.name} size={14} />
            )}
          </span>
          <span className="fe-name">{node.name}</span>
          {isDir && node.children && node.children.length > 0 && (
            <span className="fe-count">{node.children.length}</span>
          )}
        </div>
        {isDir && isExpanded && node.children && (
          <div className="fe-children">
            {node.children.length === 0
              ? <div className="fe-empty-nested">Empty</div>
              : node.children.map(child => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  const rootLabel = useMemo(() => {
    const base = normPath(cwd || root).split('/').pop()
    return base || 'Workspace'
  }, [cwd, root])

  return (
    <div className="file-explorer">
      <div className="fe-toolbar">
        <div className="fe-toolbar-nav">
          <button className="fe-icon-btn" title="Back" disabled={histIdx <= 0} onClick={goBack}>
            <ArrowLeft size={14} />
          </button>
          <button className="fe-icon-btn" title="Forward" disabled={histIdx >= history.length - 1} onClick={goForward}>
            <ArrowRight size={14} />
          </button>
        </div>
        <div className="fe-toolbar-end">
          {onOpenFolder && (
            <button className="fe-icon-btn" title="Open folder" onClick={onOpenFolder}>
              <FolderOpen size={13} />
            </button>
          )}
          <button className="fe-icon-btn" disabled={!root} onClick={() => root && fetchTree(root)} title="Refresh">
            <RefreshCw size={13} className={loading ? 'fe-spin' : ''} />
          </button>
          <div className="fe-more-wrap" ref={moreRef}>
            <button className="fe-icon-btn" title="More" onClick={() => setShowMore(v => !v)}>
              <MoreHorizontal size={14} />
            </button>
            {showMore && (
              <div className="fe-more-menu">
                {onOpenFolder && (
                  <div className="fe-more-item" onClick={() => { onOpenFolder(); setShowMore(false) }}>
                    <FolderOpen size={13} /> <span>Open Folder</span>
                  </div>
                )}
                <div className="fe-more-item" onClick={() => { if (root) { setCreating(true); setShowMore(false) } }}>
                  <FilePlus size={13} /> <span>New File</span>
                </div>
                <div className="fe-more-item" onClick={() => { if (root) fetchTree(root); setShowMore(false) }}>
                  <RefreshCw size={13} /> <span>Refresh</span>
                </div>
                <div className="fe-more-item" onClick={() => { setSearchOpen(v => !v); setShowMore(false) }}>
                  <Search size={13} /> <span>Search</span>
                </div>
              </div>
            )}
          </div>
          <span className="fe-warn-badge" title="1 issue"><AlertTriangle size={13} /><span>1</span></span>
          <button
            className={`fe-icon-btn ${searchOpen ? 'active' : ''}`}
            title="Search files"
            onClick={() => { setSearchOpen(v => !v); if (!searchOpen) window.setTimeout(() => searchRef.current?.focus(), 50) }}
          >
            <Search size={14} />
          </button>
          <button className="fe-icon-btn" title="List view"><List size={14} /></button>
          {onClose && (
            <button className="fe-icon-btn" title="Close" onClick={onClose}>
              <X size={14} />
            </button>
          )}
        </div>
      </div>
      <div className="fe-split">
        <div className="fe-sidebar">
          <div className="fe-search-wrap">
            <Search size={13} className="fe-search-icon" />
            <input id="files-folders" name="files-folders"
              ref={searchRef}
              className="fe-search-input"
              placeholder="Files, Folders..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            {search && (
              <button className="fe-search-clear" onClick={() => setSearch('')}>
                <X size={12} />
              </button>
            )}
          </div>
          {selectedFiles.size > 0 && (
            <button type="button" className="fe-open-selected" onClick={openSelectedFiles}>
              <FilePlus size={13} />
              <span>Open {selectedFiles.size} selected {selectedFiles.size === 1 ? 'file' : 'files'}</span>
            </button>
          )}
          {creating ? (
            <div className="fe-new-file-row">
              <input id="filename-ts" name="filename-ts"
                autoFocus
                className="fe-new-file-input"
                placeholder="filename.ts"
                value={newFileName}
                onChange={e => setNewFileName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') createFile()
                  if (e.key === 'Escape') { setCreating(false); setNewFileName('') }
                }}
              />
              <button className="fe-icon-btn" title="Create" onClick={createFile}><Check size={14} /></button>
              <button className="fe-icon-btn" title="Cancel" onClick={() => { setCreating(false); setNewFileName('') }}><X size={14} /></button>
            </div>
          ) : root ? (
            <button className="fe-new-file" onClick={() => setCreating(true)}>
              <FilePlus size={14} />
              <span>New File</span>
            </button>
          ) : null}
          <div className="fe-recents-label">Recents</div>
          {recentFiles.length === 0 ? (
            <div className="fe-recents-empty">No recent files yet</div>
          ) : (
            <div className="fe-recents-list">
              {recentFiles.map(p => (
                <button key={p} className="fe-recent-item" onClick={() => openFile(p)} title={p}>
                  <SetiIcon name={p.split(/[/\\]/).pop() || p} size={12} />
                  <span>{p.split(/[/\\]/).pop()}</span>
                </button>
              ))}
            </div>
          )}
        </div>
          <div className="fe-tree-pane">
            {root ? (
              <div className="fe-tree">
                <div
                  className="fe-root-label"
                  onClick={() => navigateTo(root)}
                  title="Open root"
                >
                  <Folder size={13} />
                  <span>{rootLabel}</span>
                </div>
                {loading ? (
                  <div className="fe-loading"><span className="fe-tab-spin" /></div>
                ) : tree.length === 0 && deletedPaths.length === 0 ? (
                  <div className="fe-empty">No files found</div>
                ) : (
                  <>
                    {tree.map(node => renderNode(node))}
                    {deletedPaths.length > 0 && (
                      <div className="fe-deleted-files" aria-label="Deleted files">
                        <div className="fe-status-group-label">Deleted</div>
                        {deletedPaths.map(path => {
                          const name = relativeToRoot(path)
                          return (
                            <div key={path} className="fe-item fe-item-status-deleted" title={`${name} — deleted`}>
                              <span className="fe-chevron" />
                              <span className="fe-icon"><SetiIcon name={name} size={14} /></span>
                              <span className="fe-name">{name}</span>
                              <span className="fe-status-label">Deleted</span>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="fe-open-folder">
                <span className="fe-open-icon"><Folder size={22} /></span>
                <div className="fe-open-title">No folder open</div>
                <div className="fe-open-desc">Open a folder to browse its files</div>
                {onOpenFolder && (
                  <button className="set-btn set-btn-accent" onClick={onOpenFolder}>
                    <FolderOpen size={13} /> <span>Open Folder</span>
                  </button>
                )}
              </div>
            )}
          </div>
      </div>
    </div>
  )
}
