import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Search, Sparkles, X } from 'lucide-react';
import {
  formatContext,
  freeToModelInfo,
  getHiddenGroups,
  isFreeModel,
  loadFreeModels,
  loadModels,
  loadNineRouterModels,
  loadOpenCodeModels,
  NINE_ROUTER_PROVIDER_NAME,
  OPENCODE_PROVIDER_NAME,
  type FreeModel,
  type ModelInfo,
} from '../data/models';

type Props = {
  open: boolean;
  onClose: () => void;
  selected: string | null;
  /** null selects Auto (the default free model at send time). */
  onSelect: (m: ModelInfo | null) => void;
};

export default function ModelPicker({ open, onClose, selected, onSelect }: Props) {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [freeModels, setFreeModels] = useState<FreeModel[]>([]);
  const [opencodeModels, setOpencodeModels] = useState<ModelInfo[]>([]);
  const [nineModels, setNineModels] = useState<ModelInfo[]>([]);
  const [freeOnly, setFreeOnly] = useState(true);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    Promise.all([
      loadModels(),
      loadFreeModels(),
      loadOpenCodeModels(),
      loadNineRouterModels(),
    ]).then(([all, free, oc, nine]) => {
      if (!alive) return;
      setModels(all);
      setFreeModels(free);
      setOpencodeModels(oc);
      setNineModels(nine);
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

  const source = useMemo(() => {
    // Groups the user switched off in Settings → Models disappear from the
    // list entirely (Auto skips them too, via buildChatCandidates).
    const hidden = new Set(getHiddenGroups());
    const nine = hidden.has('9router') ? [] : nineModels;
    const oc = hidden.has('opencode') ? [] : opencodeModels;
    const ollama = models.filter(
      (m) => m.provider === 'ollama-cloud' && !hidden.has('ollama-cloud'),
    );
    // 9Router + OpenCode + Ollama Cloud ride along with the free list (all
    // key-backed); the gateway leads because it has the widest range.
    if (freeOnly) {
      const free = hidden.has('openrouter') ? [] : freeModels;
      if (free.length > 0)
        return [...nine, ...oc, ...ollama, ...free.map(freeToModelInfo)];
      return [
        ...nine,
        ...oc,
        ...ollama,
        ...models.filter(
          (m) => isFreeModel(m) && !hidden.has('openrouter'),
        ),
      ]; // fallback if free-list fetch failed
    }
    return [...nine, ...oc, ...models];
  }, [freeOnly, freeModels, models, opencodeModels, nineModels]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return source;
    return source.filter(
      (m) =>
        m.name.toLowerCase().includes(term) ||
        m.id.toLowerCase().includes(term) ||
        m.providerName.toLowerCase().includes(term),
    );
  }, [source, q]);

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
            placeholder={freeOnly ? 'Search free models…' : 'Search 9000+ models…'}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button
            className={`filter-pill${freeOnly ? ' on' : ''}`}
            type="button"
            title="Show only free models"
            onClick={() => setFreeOnly((v) => !v)}
          >
            Free {freeModels.length > 0 ? `(${freeModels.length})` : ''}
          </button>
          <button className="icon-btn" type="button" title="Close" onClick={onClose}>
            <X />
          </button>
        </div>

        <div className="model-list">
          {loading ? (
            <div className="search-empty">Loading catalog…</div>
          ) : (
            <>
              {!q.trim() && (
                <>
                  <div className="model-group-label">Plume</div>
                  <button
                    className={`model-item${selected === null ? ' selected' : ''}`}
                    type="button"
                    onClick={() => {
                      onSelect(null);
                      onClose();
                    }}
                  >
                    <div className="model-item-main">
                      <Sparkles className="model-auto-icon" />
                      <span className="model-item-name">Auto</span>
                      <span className="model-auto-tag">AUTO</span>
                    </div>
                    <span className="model-item-desc">
                      Picks the best free model for you
                    </span>
                    {selected === null && (
                      <Check className="model-item-check" />
                    )}
                  </button>
                </>
              )}
              {filtered.length === 0 ? (
                <div className="search-empty">No models match “{q}”</div>
              ) : (
                groups.map(([provider, list]) => (
              <div key={provider}>
                <div className="model-group-label">{provider}</div>
                {(q.trim()
                  ? list
                  : list.slice(
                      0,
                      provider === OPENCODE_PROVIDER_NAME ||
                        provider === NINE_ROUTER_PROVIDER_NAME
                        ? 120
                        : 60,
                    )
                ).map((m) => (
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
                      {isFreeModel(m) && <span className="model-free">FREE</span>}
                      {(m.provider === 'ollama-cloud' ||
                        m.provider === 'opencode' ||
                        m.provider === '9router') && (
                        <span className="model-key">KEY</span>
                      )}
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
            </>
          )}
        </div>

        <div className="model-footer">
          <Sparkles />
          {freeOnly
            ? `${filtered.length} models — ${
                nineModels.length > 0 ? '9Router, ' : ''
              }${opencodeModels.length > 0 ? 'OpenCode, ' : ''}free list + Ollama on your keys`
            : `Catalog by models.dev${
                nineModels.length > 0 ? ' + 9Router' : ''
              }${opencodeModels.length > 0 ? ' + OpenCode' : ''} — ${filtered.length} models`}
        </div>
      </div>
    </div>
  );
}
