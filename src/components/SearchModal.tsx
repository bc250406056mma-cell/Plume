import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Search as SearchIcon } from 'lucide-react';
import { RECENTS } from '../data/mock';

type Props = { onClose: () => void };

export default function SearchModal({ onClose }: Props) {
  const [q, setQ] = useState('');
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const results = q.trim()
    ? RECENTS.filter((r) => r.toLowerCase().includes(q.trim().toLowerCase()))
    : RECENTS;

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="search-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="search-row">
          <SearchIcon />
          <input
            ref={ref}
            className="search-input"
            placeholder="Search chats and projects…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <span className="search-hint">ESC</span>
        </div>
        {results.length === 0 ? (
          <div className="search-empty">No results for “{q}”</div>
        ) : (
          <div className="search-list">
            {results.map((r) => (
              <button key={r} className="search-item" type="button" onClick={onClose}>
                <MessageSquare />
                {r}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
