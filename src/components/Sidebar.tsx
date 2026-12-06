import {
  ChevronDown,
  Clock,
  Code2,
  Feather,
  FileText,
  FolderGit2,
  GitBranch,
  Lightbulb,
  Plus,
  Search,
  Settings,
} from 'lucide-react';
import { CHANGES, PROJECTS, RECENTS } from '../data/mock';

type Props = {
  open: boolean;
  name: string;
  onNewChat: () => void;
  onSearch: () => void;
  onClose: () => void;
  onSettings: () => void;
};

const CHIP_ICONS: Record<string, typeof Code2> = {
  code: Code2,
  bug: GitBranch,
  file: FileText,
  lightbulb: Lightbulb,
};

export const chipIcon = (name: string) => CHIP_ICONS[name] ?? Code2;

export default function Sidebar({
  open,
  name,
  onNewChat,
  onSearch,
  onClose,
  onSettings,
}: Props) {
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
          <div className="section-label">Projects</div>
          {PROJECTS.map((p) => (
            <button key={p} className="nav-item" type="button">
              <FolderGit2 />
              {p}
            </button>
          ))}

          <div className="section-label">Changes</div>
          {CHANGES.map((c) => (
            <button key={c} className="recent-item" type="button">
              {c}
            </button>
          ))}

          <div className="section-label">Recents</div>
          {RECENTS.map((r) => (
            <button key={r} className="recent-item" type="button">
              {r}
            </button>
          ))}
          <div style={{ height: 8 }} />
          <button className="recent-item" type="button" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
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
