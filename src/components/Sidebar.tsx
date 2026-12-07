import {
  ChevronDown,
  Clock,
  Feather,
  Plus,
  Search,
  Settings,
} from 'lucide-react';
import type { Conversation } from '../history';

type Props = {
  open: boolean;
  name: string;
  history: Conversation[];
  onNewChat: () => void;
  onSearch: () => void;
  onOpenChat: (id: string) => void;
  onClose: () => void;
  onSettings: () => void;
};

export default function Sidebar({
  open,
  name,
  history,
  onNewChat,
  onSearch,
  onOpenChat,
  onClose,
  onSettings,
}: Props) {
  const recents = [...history]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 5);

  return (
    <>
      {open && <div className="sidebar-scrim" onClick={onClose} />}
      <aside className={`sidebar${open ? ' open' : ''}`}>
        <div className="brand">
          <span className="brand-mark">
            <Feather style={{ width: 15, height: 15 }} />
          </span>
          <span className="brand-name">Plume</span>
        </div>

        <nav className="nav">
          <button className="nav-item" type="button" onClick={onNewChat}>
            <Plus />
            New chat
          </button>
          <button className="nav-item" type="button" onClick={onSearch}>
            <Search />
            Search
            <span className="nav-badge">⌘K</span>
          </button>
        </nav>

        <div className="sidebar-scroll">
          {recents.length > 0 && (
            <>
              <div className="section-label">Recents</div>
              {recents.map((r) => (
                <button
                  key={r.id}
                  className="recent-item"
                  type="button"
                  title={r.title}
                  onClick={() => onOpenChat(r.id)}
                >
                  {r.title}
                </button>
              ))}
              <div style={{ height: 8 }} />
            </>
          )}
          <button
            className="recent-item"
            type="button"
            onClick={onSearch}
            style={{ display: 'flex', gap: 8, alignItems: 'center' }}
          >
            <Clock style={{ width: 13, height: 13, flexShrink: 0 }} />
            View all history
          </button>
        </div>

        <div className="account">
          <span className="account-avatar">
            {name.trim().charAt(0).toUpperCase() || 'G'}
          </span>
          <span>
            <span className="account-name" style={{ display: 'block' }}>
              {name || 'Guest'}
            </span>
            <span className="account-plan">Free plan</span>
          </span>
          <span className="account-actions">
            <button
              className="account-icon"
              type="button"
              title="Settings"
              onClick={onSettings}
            >
              <Settings />
            </button>
            <ChevronDown className="account-chevron" />
          </span>
        </div>
      </aside>
    </>
  );
}
