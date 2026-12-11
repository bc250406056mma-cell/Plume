import {
  Archive,
  ArrowUpRight,
  Code2,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Settings,
  Sparkles,
  User,
} from 'lucide-react';
import type { Conversation } from '../history';

type Props = {
  open: boolean;
  collapsed: boolean;
  history: Conversation[];
  activeId: string | null;
  onNewChat: () => void;
  onSearch: () => void;
  onOpenChat: (id: string) => void;
  onClose: () => void;
  onSettings: () => void;
  /** Sidebar usage card — opens Settings → Account specifically. */
  onProfile?: () => void;
};

/** "now / 12m / 2h / Yesterday / Mon" — the thread list's right stamp. */
const relTime = (t: number): string => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h`;
  const d = new Date(t);
  const now = new Date();
  const dayStart = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((dayStart(now) - dayStart(d)) / 86_400_000);
  if (days <= 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'short' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export default function Sidebar({
  open,
  collapsed,
  history,
  activeId,
  onNewChat,
  onSearch,
  onOpenChat,
  onClose,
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
        <div className="sidebar-top">
          <button className="new-thread" type="button" onClick={onNewChat}>
            <span>
              <Plus />
              New thread
            </span>
            <kbd>⌘ N</kbd>
          </button>
          <nav className="primary-nav" aria-label="Sections">
            <button className="nav-row active" type="button" aria-current="page">
              <MessageSquare />
              Threads
            </button>
            <button className="nav-row" type="button" title="Coming soon">
              <Code2 />
              Projects
            </button>
            <button className="nav-row" type="button" title="Coming soon">
              <Archive />
              Archive
            </button>
          </nav>
        </div>

        <div className="thread-section">
          <div className="section-heading">
            <span className="section-label">Recent</span>
            <button
              type="button"
              title="Search chats"
              aria-label="Search chats"
              onClick={onSearch}
            >
              <MoreHorizontal />
            </button>
          </div>
          {recents.length > 0 ? (
            <div className="thread-list">
              {recents.map((r) => (
                <button
                  key={r.id}
                  className={`thread-row${activeId === r.id ? ' selected' : ''}`}
                  type="button"
                  title={r.title}
                  onClick={() => onOpenChat(r.id)}
                >
                  <span className="thread-name">
                    <MessageSquare />
                    <span>{r.title}</span>
                  </span>
                  <time>{relTime(r.updatedAt)}</time>
                </button>
              ))}
            </div>
          ) : (
            <div className="recent-empty">Your threads will appear here.</div>
          )}
        </div>

        <div className="sidebar-footer">
          <nav className="primary-nav footer-nav" aria-label="Account">
            <button className="nav-row" type="button" onClick={onProfile}>
              <User />
              Profile
            </button>
            <button className="nav-row" type="button" onClick={onSettings}>
              <Settings />
              Settings
            </button>
          </nav>
          <button
            className="usage-card"
            type="button"
            title="Usage & plan"
            onClick={onProfile ?? onSettings}
          >
            <span className="usage-icon">
              <Sparkles />
            </span>
            <span className="usage-copy">
              <strong>68% remaining</strong>
              <span>Resets in 12 days</span>
            </span>
            <ArrowUpRight />
          </button>
        </div>
      </aside>
    </>
  );
}
