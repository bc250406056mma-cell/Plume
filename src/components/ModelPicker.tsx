import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Search, Sparkles, X } from 'lucide-react';
import { formatContext, loadModels, type ModelInfo } from '../data/models';

type Props = {
  open: boolean;
  onClose: () => void;
  selected: string | null;
  onSelect: (m: ModelInfo) => void;
};

export default function ModelPicker({ open, onClose, selected, onSelect }: Props) {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    loadModels().then((all) => {
      if (!alive) return;
      setModels(all);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return models;
    return models.filter(
      (m) =>
        m.name.toLowerCase().includes(term) ||
        m.id.toLowerCase().includes(term) ||
        m.providerName.toLowerCase().includes(term),
    );
  }, [models, q]);

  // group by provider
  const groups = useMemo(() => {
    const map = new Map<string, ModelInfo[]>();
    for (const m of filtered) {
      const list = map.get(m.providerName) ?? [];
      list.push(m);
      map.set(m.providerName, list);
    }
    return [...map.entries()];
  }, [filtered]);

  if (!open) return null;

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="model-picker" onMouseDown={(e) => e.stopPropagation()}>
        <div className="search-row">
          <Search />
          <input
            ref={inputRef}
            className="search-input"
            placeholder="Search 1000+ models…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button className="icon-btn" type="button" title="Close" onClick={onClose}>
            <X />
          </button>
        </div>

        <div className="model-list">
          {loading ? (
            <div className="search-empty">Loading catalog…</div>
          ) : filtered.length === 0 ? (
            <div className="search-empty">No models match “{q}”</div>
          ) : (
            groups.map(([provider, list]) => (
              <div key={provider}>
                <div className="model-group-label">{provider}</div>
                {list.slice(0, 40).map((m) => (
                  <button
                    key={`${m.provider}/${m.id}`}
                    className={`model-item${selected === `${m.provider}/${m.id}` ? ' selected' : ''}`}
                    type="button"
                    onClick={() => {
                      onSelect(m);
                      onClose();
                    }}
                  >
                    <div className="model-item-main">
                      <span className="model-item-name">{m.name}</span>
                      {m.context && (
                        <span className="model-item-ctx">{formatContext(m.context)}</span>
                      )}
                    </div>
                    {m.description && (
                      <span className="model-item-desc">{m.description}</span>
                    )}
                    {selected === `${m.provider}/${m.id}` && (
                      <Check className="model-item-check" />
                    )}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>

        <div className="model-footer">
          <Sparkles />
          Catalog by models.dev — {models.length} models
        </div>
      </div>
    </div>
  );
}
