import { useEffect, useRef, useState, type ComponentType } from 'react'
import { ChevronRight, Check } from 'lucide-react'
import './MenuBar.css'

export interface MenuAction {
  id: string
  label?: string
  shortcut?: string
  disabled?: boolean
  checked?: boolean
  separator?: boolean
  icon?: ComponentType<{ size?: number | string; className?: string }>
  submenu?: MenuAction[]
  onClick?: () => void
}

export interface MenuDef {
  id: string
  label: string
  items: MenuAction[]
}

interface MenuBarProps {
  menus: MenuDef[]
  className?: string
}

function isSeparator(item: MenuAction) {
  return item.separator || (!item.label && !item.submenu)
}

function focusableItems(items: MenuAction[]) {
  return items.filter(i => !isSeparator(i) && !i.disabled)
}

function MenuList({
  items,
  onClose,
  level = 0,
}: {
  items: MenuAction[]
  onClose: () => void
  level?: number
}) {
  const [openSub, setOpenSub] = useState<string | null>(null)
  const [cursor, setCursor] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)
  const focusables = focusableItems(items)

  useEffect(() => {
    const el = listRef.current?.querySelectorAll<HTMLElement>('.menu-item')
    if (el && el[cursor]) el[cursor].focus({ preventScroll: true })
  }, [cursor])

  const move = (dir: 1 | -1) => {
    if (!focusables.length) return
    setCursor(c => {
      let next = c
      for (let i = 0; i < focusables.length; i++) {
        next = (next + dir + focusables.length) % focusables.length
        const rawIdx = items.findIndex(it => it.id === focusables[next]?.id)
        if (rawIdx >= 0) break
      }
      return next
    })
  }

  const run = (item: MenuAction) => {
    if (item.disabled) return
    if (item.submenu?.length) return
    item.onClick?.()
    onClose()
  }

  const openSubFor = (item: MenuAction) => {
    if (item.submenu?.length) setOpenSub(item.id)
    else setOpenSub(null)
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); move(1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); move(-1) }
    else if (e.key === 'ArrowRight') {
      e.preventDefault(); e.stopPropagation()
      const item = focusables[cursor]
      if (item?.submenu?.length) setOpenSub(item.id)
    } else if (e.key === 'ArrowLeft' || e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation()
      if (openSub) setOpenSub(null)
      else onClose()
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); e.stopPropagation()
      const item = focusables[cursor]
      if (!item) return
      if (item.submenu?.length) setOpenSub(item.id)
      else run(item)
    } else if (e.key === 'Home') { e.preventDefault(); setCursor(0) }
    else if (e.key === 'End') { e.preventDefault(); setCursor(Math.max(0, focusables.length - 1)) }
  }

  return (
    <ul
      ref={listRef}
      className={`menu-list menu-l${level}`}
      role="menu"
      onKeyDown={onKey}
    >
      {items.map((item, idx) => {
        if (isSeparator(item)) {
          return <li key={`sep-${item.id || idx}`} className="menu-sep" role="separator" />
        }
        const hasSub = !!item.submenu?.length
        const open = openSub === item.id
        const Icon = item.icon
        const focusIdx = focusables.findIndex(f => f.id === item.id)
        return (
          <li
            key={item.id}
            className={`menu-item ${item.disabled ? 'disabled' : ''} ${open ? 'open' : ''} ${focusIdx === cursor ? 'cursor' : ''}`}
            role="menuitem"
            tabIndex={focusIdx === cursor ? 0 : -1}
            aria-haspopup={hasSub || undefined}
            aria-expanded={hasSub ? open : undefined}
            onMouseEnter={() => {
              const fIdx = focusables.findIndex(f => f.id === item.id)
              if (fIdx >= 0) setCursor(fIdx)
              openSubFor(item)
            }}
            onClick={e => {
              e.stopPropagation()
              if (hasSub) setOpenSub(open ? null : item.id)
              else run(item)
            }}
          >
            <span className="menu-check" aria-hidden>
              {item.checked ? <Check size={12} /> : Icon ? <Icon size={12} /> : null}
            </span>
            <span className="menu-label">{item.label}</span>
            {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
            {hasSub && <ChevronRight size={12} className="menu-sub-arrow" />}
            {hasSub && open && item.submenu && (
              <div className={`menu-submenu menu-sub-${level}`}>
                <MenuList items={item.submenu} onClose={onClose} level={level + 1} />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export default function MenuBar({ menus, className = '' }: MenuBarProps) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [rootCursor, setRootCursor] = useState(0)
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!openId) return
    const onDoc = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setOpenId(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenId(null)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [openId])

  const onBarKey = (e: React.KeyboardEvent) => {
    if (!openId) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault()
        const m = menus[Math.max(0, rootCursor)]
        if (m) { setRootCursor(menus.indexOf(m)); setOpenId(m.id) }
      }
      return
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      const next = (menus.findIndex(m => m.id === openId) + 1) % menus.length
      setRootCursor(next)
      setOpenId(menus[next].id)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      const prev = (menus.findIndex(m => m.id === openId) - 1 + menus.length) % menus.length
      setRootCursor(prev)
      setOpenId(menus[prev].id)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpenId(null)
    }
  }

  return (
    <div
      className={`menu-bar ${className}`.trim()}
      ref={barRef}
      role="menubar"
      onKeyDown={onBarKey}
    >
      {menus.map((menu, idx) => {
        const open = openId === menu.id
        return (
          <div key={menu.id} className="menu-bar-root">
            <button
              type="button"
              className={`menu-bar-btn ${open ? 'open' : ''}`}
              onClick={() => { setRootCursor(idx); setOpenId(open ? null : menu.id) }}
              onMouseEnter={() => {
                setRootCursor(idx)
                if (openId) setOpenId(menu.id)
              }}
              aria-haspopup="true"
              aria-expanded={open}
            >
              {menu.label}
            </button>
            {open && (
              <div className="menu-dropdown" role="presentation">
                <MenuList
                  items={menu.items}
                  onClose={() => setOpenId(null)}
                  level={0}
                />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
