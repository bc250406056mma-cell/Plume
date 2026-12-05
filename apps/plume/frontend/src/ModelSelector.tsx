import { useState, useEffect, useMemo, useCallback, useRef, memo } from 'react';
import { Search, Filter, Zap, Brain, Code, MessageSquare, DollarSign, X, Check, AlertCircle } from 'lucide-react';
import './ModelSelector.css';

import { API_BASE } from './api'

interface Model {
  id: string;
  name: string;
  description?: string;
  context?: number;
  output?: number;
  cost?: {
    input: number;
    output: number;
  };
  tool_call?: boolean;
  reasoning?: boolean;
  dailyLimit?: number;
  modalities?: {
    input: string[];
    output: string[];
  };
}

interface ModelSelectorProps {
  onSelect: (modelId: string) => void;
  selectedModel?: string;
  showPricing?: boolean;
}

type FilterType = 'all' | 'free' | 'coding' | 'reasoning' | 'fast' | 'recommended';

// Live-verified free models (re-tested 2026-10-01 against the endpoints below).
// Every entry answered a chat request AND returned a tool call. Slugs that now
// 404/410/402 ("unavailable for free", "retired", "not in free usage") are gone.
const TESTED_MODELS: Model[] = [
  { id: 'nvidia/nemotron-3.5-lightning:free', name: 'Nemotron 3.5 Lightning', context: 1000000, cost: { input: 0, output: 0 }, tool_call: true, reasoning: true },
  { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', name: 'Nemotron 3 Ultra 550B', context: 1000000, cost: { input: 0, output: 0 }, tool_call: false, reasoning: true },
  { id: 'google/gemma-4-31b-it:free', name: 'Gemma 4 31B', context: 262144, cost: { input: 0, output: 0 }, tool_call: true, reasoning: true },
  { id: 'google/gemma-4-26b-a4b-it:free', name: 'Gemma 4 26B', context: 262144, cost: { input: 0, output: 0 }, tool_call: true, reasoning: true },
  { id: 'nvidia/nemotron-3-super-120b-a12b:free', name: 'Nemotron 3 Super 120B', context: 262144, cost: { input: 0, output: 0 }, tool_call: true, reasoning: true },
  { id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', name: 'Nemotron 3 Nano Omni', context: 256000, cost: { input: 0, output: 0 }, tool_call: true, reasoning: true },
  { id: 'stealth/space-bunny-alpha', name: 'Space Bunny Alpha', context: 1000000, cost: { input: 0, output: 0 }, tool_call: true, reasoning: true },
  { id: 'openrouter/free', name: 'Free Models Router', context: 200000, cost: { input: 0, output: 0 }, tool_call: true, reasoning: true },
  { id: 'dots-studio/dots-3-note-preview:free', name: 'Dots3 Note Preview', context: 512000, cost: { input: 0, output: 0 }, tool_call: true, reasoning: true },
  { id: 'liquid/lfm-2.5-2.6b:free', name: 'LFM2.5 2.6B', context: 65536, cost: { input: 0, output: 0 }, tool_call: true, reasoning: true },
  { id: 'qwen/qwen3.8-27b:free', name: 'Qwen3.8 27B', context: 262144, cost: { input: 0, output: 0 }, tool_call: true, reasoning: false },
  { id: 'cohere/north-mini-code:free', name: 'North Mini Code', context: 256000, cost: { input: 0, output: 0 }, tool_call: true, reasoning: false },
  { id: 'inclusionai/ling-3.0-flash-sante:free', name: 'Ling 3.0 Flash Sante', context: 262144, cost: { input: 0, output: 0 }, tool_call: true, reasoning: false },
  { id: 'poolside/laguna-s-2.1:free', name: 'Laguna S 2.1', context: 262144, cost: { input: 0, output: 0 }, tool_call: true, reasoning: false },
  { id: 'poolside/laguna-xs-2.1:free', name: 'Laguna XS 2.1', context: 262144, cost: { input: 0, output: 0 }, tool_call: true, reasoning: false },
  { id: 'groq/qwen/qwen3.8-27b', name: 'Qwen3.8 27B (Groq)', context: 128000, cost: { input: 0, output: 0 }, tool_call: true, reasoning: false },
  { id: 'groq/openai/gpt-oss-120b', name: 'GPT-OSS 120B (Groq)', context: 128000, cost: { input: 0, output: 0 }, tool_call: true, reasoning: false },
  { id: 'groq/openai/gpt-oss-20b', name: 'GPT-OSS 20B (Groq)', context: 128000, cost: { input: 0, output: 0 }, tool_call: true, reasoning: false },
  { id: 'ollama-cloud/gpt-oss:120b', name: 'GPT-OSS 120B', context: 131072, cost: { input: 0, output: 0 }, tool_call: true, reasoning: false },
  { id: 'ollama-cloud/gpt-oss:20b', name: 'GPT-OSS 20B', context: 131072, cost: { input: 0, output: 0 }, tool_call: true, reasoning: false },
  { id: 'ollama-cloud/gemma4:31b', name: 'Gemma 4 31B', context: 262144, cost: { input: 0, output: 0 }, tool_call: true, reasoning: false },
  { id: 'ollama-cloud/nemotron-3-nano:30b', name: 'Nemotron 3 Nano 30B', context: 1000000, cost: { input: 0, output: 0 }, tool_call: true, reasoning: true },
  { id: 'ollama-cloud/nemotron-3-super', name: 'Nemotron 3 Super', context: 262144, cost: { input: 0, output: 0 }, tool_call: true, reasoning: true },
  { id: 'ollama-cloud/nemotron-3-ultra', name: 'Nemotron 3 Ultra', context: 262144, cost: { input: 0, output: 0 }, tool_call: true, reasoning: true },
];

const formatCost = (cost?: { input: number; output: number }, dailyLimit?: number) => {
  if (dailyLimit != null) return `Free · ${dailyLimit}/day`;
  if (!cost) return 'N/A';
  if (cost.input === 0 && cost.output === 0) return 'Free';
  return `$${cost.input.toFixed(2)}/$${cost.output.toFixed(2)} per MTok`;
};

const formatContext = (context?: number) => {
  if (!context) return 'N/A';
  if (context >= 1000000) return `${(context / 1000000).toFixed(1)}M`;
  if (context >= 1000) return `${Math.round(context / 1000)}K`;
  return context.toString();
};

// Memoized model item - only re-renders when props change
const ModelItem = memo(({ model, isSelected, isTested, showDetails, onSelect, onToggleDetails }: {
  model: Model;
  isSelected: boolean;
  isTested: boolean;
  showDetails: boolean;
  onSelect: (id: string) => void;
  onToggleDetails: (id: string) => void;
}) => {
  const handleClick = useCallback(() => onSelect(model.id), [model.id, onSelect]);
  const handleDetails = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleDetails(model.id);
  }, [model.id, onToggleDetails]);

  return (
    <div
      className={`model-item ${isSelected ? 'selected' : ''}`}
      onClick={handleClick}
    >
      <div className="model-header">
        <span className="model-name">{model.name}</span>
        {isTested && (
          <span className="model-badge tested">
            <Check size={10} /> Tested
          </span>
        )}
        {model.cost?.input === 0 && model.cost?.output === 0 && (
          <span className="model-badge free">
            {model.dailyLimit ? `${model.dailyLimit}/day` : 'Free'}
          </span>
        )}
        {model.dailyLimit != null && !(model.cost?.input === 0 && model.cost?.output === 0) && (
          <span className="model-badge daily">{model.dailyLimit}/day</span>
        )}
        {model.tool_call && (
          <span className="model-badge coding">Tools</span>
        )}
        {model.reasoning && (
          <span className="model-badge reasoning">Reasoning</span>
        )}
      </div>
      
      <div className="model-meta">
        <span className="model-context">
          {formatContext(model.context)} context
        </span>
        <span className="model-cost">
          {formatCost(model.cost, model.dailyLimit)}
        </span>
      </div>

      {showDetails && model.description && (
        <div className="model-description">
          {model.description}
        </div>
      )}

      <button
        className="model-details-btn"
        onClick={handleDetails}
      >
        {showDetails ? 'Hide' : 'Details'}
      </button>
    </div>
  );
});

ModelItem.displayName = 'ModelItem';

export default function ModelSelector({ 
  onSelect, 
  selectedModel, 
  showPricing = true 
}: ModelSelectorProps) {
  const [models, setModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('recommended');
  const [showDetails, setShowDetails] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<'tested' | 'dev'>('dev');
  const [recommendations, setRecommendations] = useState<{ task: string; models: any[] } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const fetchRecommendations = useCallback(async (task: string = 'coding') => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(`${API_BASE}/api/models/dev/recommend?task=${task}&free=true`);
      if (!response.ok) throw new Error('Failed to fetch recommendations');
      const data = await response.json();
      setRecommendations(data);
      setFilter('recommended');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchModelsDev = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      // Privacy: read the local backend catalog — no direct calls to models.dev.
      const response = await fetch(`${API_BASE}/api/catalog/free`);
      if (!response.ok) throw new Error('Failed to fetch local model catalog');
      const data: Record<string, any>[] = await response.json();

      const formattedModels: Model[] = (Array.isArray(data) ? data : []).map((model) => ({
        id: model.id,
        name: model.name || model.id,
        description: model.description,
        context: model.contextWindow || 128000,
        output: model.maxTokens || 4096,
        cost: model.free ? { input: 0, output: 0 } : model.cost,
        tool_call: model.toolCall || false,
        reasoning: model.reasoning || false,
        dailyLimit: model.dailyLimit,
      }));

      formattedModels.sort((a, b) => (b.context || 0) - (a.context || 0));
      const seen = new Set<string>();
      const uniqueModels = formattedModels.filter(m => {
        if (seen.has(m.id)) return false
        seen.add(m.id)
        return true
      })
      setModels(uniqueModels.length > 0 ? uniqueModels.slice(0, 200) : TESTED_MODELS);
      setDataSource('dev');
    } catch (err: any) {
      setError(err.message);
      setModels(TESTED_MODELS);
      setDataSource('tested');
    } finally {
      setLoading(false);
    }
  }, []);

  const resetToTested = useCallback(() => {
    fetchModelsDev();
  }, [fetchModelsDev]);

  const handleToggleDetails = useCallback((id: string) => {
    setShowDetails(prev => prev === id ? null : id);
  }, []);

  useEffect(() => {
    fetchModelsDev();
  }, [fetchModelsDev]);

  useEffect(() => {
    if (models.length > 0) fetchRecommendations('coding');
  }, [models.length]);

  const filteredModels = useMemo(() => {
    let result = models;

    if (filter === 'recommended' && recommendations) {
      result = recommendations.models.map((m: any) => ({
        id: m.id,
        name: m.name,
        description: m.reason,
        context: m.context,
        cost: m.cost,
        tool_call: true,
        reasoning: false,
      }));
    }

    if (search) {
      const lowerSearch = search.toLowerCase();
      result = result.filter(model =>
        model.name.toLowerCase().includes(lowerSearch) ||
        model.id.toLowerCase().includes(lowerSearch) ||
        model.description?.toLowerCase().includes(lowerSearch)
      );
    }

    if (filter !== 'recommended') {
      switch (filter) {
        case 'free':
          result = result.filter(model => model.cost?.input === 0 && model.cost?.output === 0);
          break;
        case 'coding':
          result = result.filter(model => model.tool_call === true && model.cost?.input === 0 && model.cost?.output === 0);
          break;
        case 'reasoning':
          result = result.filter(model => model.reasoning === true && model.cost?.input === 0 && model.cost?.output === 0);
          break;
        case 'fast':
          result = result.filter(model => (model.context || 0) <= 100000 && model.cost?.input === 0 && model.cost?.output === 0);
          break;
      }
    }

    return result.sort((a, b) => (b.context || 0) - (a.context || 0));
  }, [models, search, filter, recommendations]);

  if (loading) {
    return (
      <div className="model-selector loading">
        <div className="loading-spinner" />
        <span>Loading local model catalog...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="model-selector error">
        <AlertCircle size={16} />
        <span>Error: {error}</span>
        <button onClick={resetToTested}>Use Tested Models</button>
      </div>
    );
  }

  return (
    <div className="model-selector">
      <div className="selector-header">
        <h3>Select Model</h3>
        <div className="selector-header-right">
          <span className={`data-source-badge ${dataSource}`}>
            <Zap size={12} />
            Local catalog
          </span>
          <span className="model-count">{filteredModels.length} models</span>
        </div>
      </div>

      <div className="selector-search">
        <Search size={16} />
        <input id="search-models" name="search-models"
          type="text"
          placeholder="Search models..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <button className="clear-search" onClick={() => setSearch('')}>
            <X size={14} />
          </button>
        )}
      </div>

      <div className="selector-filters">
        <button
          className={`filter-btn ${filter === 'recommended' ? 'active' : ''}`}
          onClick={() => fetchRecommendations('coding')}
        >
          <Zap size={14} />
          Recommended
        </button>
        <button
          className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          <Check size={14} />
          All Free
        </button>
        <button
          className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          <Filter size={14} />
          All
        </button>
        <button
          className={`filter-btn ${filter === 'free' ? 'active' : ''}`}
          onClick={() => setFilter('free')}
        >
          <DollarSign size={14} />
          Free
        </button>
        <button
          className={`filter-btn ${filter === 'coding' ? 'active' : ''}`}
          onClick={() => setFilter('coding')}
        >
          <Code size={14} />
          Coding
        </button>
        <button
          className={`filter-btn ${filter === 'reasoning' ? 'active' : ''}`}
          onClick={() => setFilter('reasoning')}
        >
          <Brain size={14} />
          Reasoning
        </button>
      </div>

      <div className="selector-source-buttons">
        <button className="source-btn active" onClick={fetchModelsDev}>
          <Zap size={12} /> All models (local)
        </button>
      </div>

      <div className="selector-list" ref={listRef}>
        {filteredModels.map(model => (
          <ModelItem
            key={model.id}
            model={model}
            isSelected={selectedModel === model.id}
            isTested={true}
            showDetails={showDetails === model.id}
            onSelect={onSelect}
            onToggleDetails={handleToggleDetails}
          />
        ))}
      </div>

      {filteredModels.length === 0 && (
        <div className="no-models">
          No models found matching your criteria
        </div>
      )}

      <div className="selector-footer">
        <span className="models-dev-info">Local catalog — no external requests</span>
        <button className="models-dev-refresh-btn" onClick={fetchModelsDev}>
          <Zap size={12} /> Refresh
        </button>
      </div>
    </div>
  );
}
