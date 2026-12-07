// Model catalog from models.dev (bundled locally in public/models.dev.json)

export type ModelInfo = {
  id: string;
  name: string;
  description?: string;
  provider: string;
  providerName: string;
  context?: number;
  output?: number;
  reasoning?: boolean;
  toolCall?: boolean;
  attachment?: boolean;
};

type RawModel = {
  id: string;
  name: string;
  description?: string;
  reasoning?: boolean;
  tool_call?: boolean;
  attachment?: boolean;
  limit?: { context?: number; output?: number };
};

type RawProvider = {
  name?: string;
  models?: Record<string, RawModel>;
};

type RawCatalog = Record<string, RawProvider>;

let cache: ModelInfo[] | null = null;
let inflight: Promise<ModelInfo[]> | null = null;

/** Providers shown first in the picker (popular / well-known). */
const PRIORITY = [
  'anthropic',
  'openai',
  'google',
  'meta',
  'mistral',
  'deepseek',
  'x-ai',
  'openrouter',
  'groq',
  'ollama',
  'ollama-cloud',
];

export const PROVIDER_FALLBACK_NAMES: Record<string, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  google: 'Google',
  'x-ai': 'xAI',
  deepseek: 'DeepSeek',
  mistral: 'AI',
  meta: 'Meta',
};

export async function loadModels(): Promise<ModelInfo[]> {
  if (cache) return cache;
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const res = await fetch('/models.dev.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = (await res.json()) as RawCatalog;
      const out: ModelInfo[] = [];

      for (const [providerId, provider] of Object.entries(raw)) {
        if (!provider?.models) continue;
        const providerName =
          provider.name || PROVIDER_FALLBACK_NAMES[providerId] || providerId;
        for (const m of Object.values(provider.models)) {
          out.push({
            id: m.id,
            name: m.name || m.id,
            description: m.description,
            provider: providerId,
            providerName,
            context: m.limit?.context,
            output: m.limit?.output,
            reasoning: m.reasoning,
            toolCall: m.tool_call,
            attachment: m.attachment,
          });
        }
      }

      // stable sort: priority providers first, then alphabetical by provider
      out.sort((a, b) => {
        const ai = PRIORITY.indexOf(a.provider);
        const bi = PRIORITY.indexOf(b.provider);
        const ap = ai === -1 ? PRIORITY.length : ai;
        const bp = bi === -1 ? PRIORITY.length : bi;
        if (ap !== bp) return ap - bp;
        if (a.provider !== b.provider)
          return a.providerName.localeCompare(b.providerName);
        return a.name.localeCompare(b.name);
      });

      cache = out;
      return out;
    } catch (err) {
      console.warn('models.dev catalog failed to load:', err);
      cache = [];
      return cache;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

/** Curated quick list for the "Plume Auto" chip label / default suggestions. */
export const SUGGESTED_MODELS = [
  'claude-sonnet-4',
  'gpt-5',
  'gemini-3-pro',
  'llama-4',
  'deepseek-v3',
];

/** Known-good default: free tier, chat-capable, verified working. */
export const DEFAULT_FREE_MODEL = 'nvidia/nemotron-3.5-lightning:free';

export const DEFAULT_MODEL_INFO: ModelInfo = {
  id: DEFAULT_FREE_MODEL,
  name: 'Nemotron 3.5 Lightning (free)',
  provider: 'openrouter',
  providerName: 'OpenRouter',
  description: 'Fast free model — works with the free-tier key',
};

export type FreeModel = {
  id: string;
  name: string;
  description?: string;
  context?: number;
  provider?: string;
};

export function vendorLabel(id: string): string {
  const vendor = id.split('/')[0] ?? 'openrouter';
  return vendor.charAt(0).toUpperCase() + vendor.slice(1);
}

export const freeToModelInfo = (f: FreeModel): ModelInfo => ({
  id: f.id,
  name: f.name,
  description: f.description,
  provider: 'openrouter',
  providerName: vendorLabel(f.id),
  context: f.context,
});

let freeCache: FreeModel[] | null = null;

/** Live free-tier list from public/free-models.json (OpenRouter). */
export async function loadFreeModels(): Promise<FreeModel[]> {
  if (freeCache) return freeCache;
  try {
    const res = await fetch('/free-models.json');
    freeCache = res.ok ? ((await res.json()) as FreeModel[]) : [];
  } catch {
    freeCache = [];
  }
  return freeCache ?? [];
}

export const isFreeModel = (m: { id: string }) => m.id.endsWith(':free');

export type ChatTarget = { provider: 'openrouter' | 'ollama'; id: string };

/**
 * Resolve a picked model to the provider + id the server should call.
 * null (Auto) and unmapped vendors fall back to the free OpenRouter default;
 * Ollama Cloud models go to Ollama's own endpoint.
 */
export function resolveModelTarget(
  m: ModelInfo | null,
  all: ModelInfo[],
): ChatTarget {
  if (!m) return { provider: 'openrouter', id: DEFAULT_FREE_MODEL };
  if (m.provider === 'openrouter') return { provider: 'openrouter', id: m.id };
  if (m.provider === 'ollama-cloud')
    return { provider: 'ollama', id: m.id };
  const exact = `${m.provider}/${m.id}`;
  const hit =
    all.find((x) => x.provider === 'openrouter' && x.id === exact) ??
    all.find(
      (x) => x.provider === 'openrouter' && x.id.endsWith(`/${m.id}`),
    );
  return { provider: 'openrouter', id: hit?.id ?? DEFAULT_FREE_MODEL };
}

export function formatContext(n?: number): string {
  if (!n) return '';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}
