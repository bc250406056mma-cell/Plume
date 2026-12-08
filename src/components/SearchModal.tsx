import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Search as SearchIcon } from 'lucide-react';
import type { Conversation } from '../history';

type Props = {
  history: Conversation[];
  onClose: () => void;
  onOpen: (id: string) => void;
};

export default function SearchModal({ history, onClose, onOpen }: Props) {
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

  const query = q.trim().toLowerCase();
  const results = [...history]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .filter((c) =>
      query
        ? c.title.toLowerCase().includes(query) ||
          c.messages.some((m) => m.text.toLowerCase().includes(query))
        : true,
    );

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
          <div className="search-empty">
            {query ? `No results for “${q.trim()}”` : 'No chats yet'}
          </div>
        ) : (
          <div className="search-list">
            {results.map((c) => (
              <button
                key={c.id}
                className="search-item"
                type="button"
                onClick={() => onOpen(c.id)}
              >
                <MessageSquare />
                <span className="search-item-title">{c.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
