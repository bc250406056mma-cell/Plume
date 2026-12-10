import {
  Clock,
  Feather,
  PanelLeftClose,
  Search,
  Settings,
  SquarePen,
} from 'lucide-react';
import type { Conversation } from '../history';

type Props = {
  open: boolean;
  collapsed: boolean;
  name: string;
  history: Conversation[];
  activeId: string | null;
  onNewChat: () => void;
  onSearch: () => void;
  onOpenChat: (id: string) => void;
  onClose: () => void;
  onCollapse: () => void;
  onSettings: () => void;
  /** Sidebar profile button — opens Settings → Account specifically. */
  onProfile?: () => void;
};

export default function Sidebar({
  open,
  collapsed,
  name,
  history,
  activeId,
  onNewChat,
  onSearch,
  onOpenChat,
  onClose,
  onCollapse,
  onSettings,
  onProfile,
}: Props) {
  const recents = [...history]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 10);

  return (
    <>
      {open && <div className="sidebar-scrim" onClick={onClose} />}
      <aside className={`sidebar${open ? ' open' : ''}${collapsed ? ' collapsed' : ''}`}>
        <div className="sidebar-head">
          <div className="brand">
            <span className="brand-mark">
              <Feather style={{ width: 13, height: 13 }} />
            </span>
            <span className="brand-text">
              <span className="brand-name">Plume</span>
              <span className="brand-edition">Opera Mini Edition</span>
            </span>
          </div>
          <div className="sidebar-head-actions">
            <button
              className="icon-btn sidebar-new-btn"
              type="button"
              title="New chat"
              aria-label="New chat"
              onClick={onNewChat}
            >
              <SquarePen />
            </button>
            <button
              className="icon-btn sidebar-collapse-btn"
              type="button"
              title="Hide sidebar"
              aria-label="Hide sidebar"
              onClick={onCollapse}
            >
              <PanelLeftClose />
            </button>
          </div>
        </div>

        <button className="sidebar-search-btn" type="button" onClick={onSearch}>
          <Search />
          <span>Search chats…</span>
          <span className="nav-badge">⌘K</span>
        </button>

        <div className="sidebar-scroll">
          <div className="section-label">Recent</div>
          {recents.length > 0 ? (
            <>
              {recents.map((r) => (
                <button
                  key={r.id}
                  className={`recent-item${activeId === r.id ? ' active' : ''}`}
                  type="button"
                  title={r.title}
                  onClick={() => onOpenChat(r.id)}
                >
                  {r.title}
                </button>
              ))}
              <button
                className="recent-item recent-all"
                type="button"
                onClick={onSearch}
              >
                <Clock style={{ width: 13, height: 13, flexShrink: 0 }} />
                View all history
              </button>
            </>
          ) : (
            <div className="recent-empty">Your recent chats will appear here.</div>
          )}
        </div>

        {/* Two targets, one row: the profile opens Account, the gear
            opens Settings proper (they used to share one button). */}
        <div className="account-row">
          <button
            className="account"
            type="button"
            title="Account"
            onClick={onProfile ?? onSettings}
          >
            <span className="account-avatar">
              {name.trim().charAt(0).toUpperCase() || 'G'}
            </span>
            <span className="account-meta">
              <span className="account-name">{name || 'Guest'}</span>
              <span className="account-plan">Free plan</span>
            </span>
          </button>
          <button
            className="account-settings"
            type="button"
            title="Settings"
            aria-label="Settings"
            onClick={onSettings}
          >
            <Settings className="account-gear" />
          </button>
        </div>
      </aside>
    </>
  );
}
