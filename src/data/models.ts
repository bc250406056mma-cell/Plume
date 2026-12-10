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

/** Providers listed first wherever models are shown / queued. */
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

/** Known-good default: FreeModel's free Claude model, verified live. */
export const DEFAULT_FREE_MODEL = 'claude-haiku-5.5';

export const DEFAULT_MODEL_INFO: ModelInfo = {
  id: DEFAULT_FREE_MODEL,
  name: 'Claude Haiku 5.5',
  provider: 'freemodel',
  providerName: 'FreeModel',
  description: 'Free Claude model on the fm_ key — verified working',
};

/** Provider + id Auto sends to first when no model is picked. */
export const DEFAULT_CHAT_TARGET: ChatTarget = {
  provider: 'freemodel',
  id: DEFAULT_FREE_MODEL,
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

// --- OpenCode (own endpoint, key-backed) ---------------------------------

export const OPENCODE_PROVIDER_ID = 'opencode';
export const OPENCODE_PROVIDER_NAME = 'OpenCode';

type RawOpenCodeModel = {
  id: string;
  name?: string;
  description?: string;
  context?: number;
  output?: number;
  reasoning?: boolean;
  toolCall?: boolean;
};

type OpenCodeModelsResponse = {
  ready?: boolean;
  reason?: string;
  models?: RawOpenCodeModel[];
};

let opencodeCache: ModelInfo[] | null = null;
let opencodeInflight: Promise<ModelInfo[]> | null = null;

/**
 * Chat models from OpenCode's own gateway, proxied through /api/opencode-models
 * so OPENCODE_API_KEY never reaches the browser. Empty list when the server
 * has no key — Auto simply skips the group.
 */
export async function loadOpenCodeModels(): Promise<ModelInfo[]> {
  if (opencodeCache) return opencodeCache;
  if (opencodeInflight) return opencodeInflight;

  opencodeInflight = (async () => {
    try {
      const res = await fetch('/api/opencode-models', {
        headers: clientKeyHeader('opencode'),
      });
      if (!res.ok) return [];
      const payload = (await res.json()) as OpenCodeModelsResponse;
      if (!payload.ready || !Array.isArray(payload.models)) return [];
      opencodeCache = payload.models
        .filter((m) => m.id)
        .map((m) => ({
          id: m.id,
          name: m.name || m.id,
          description: m.description,
          provider: OPENCODE_PROVIDER_ID,
          providerName: OPENCODE_PROVIDER_NAME,
          context: m.context,
          output: m.output,
          reasoning: m.reasoning,
          toolCall: m.toolCall,
        }));
      return opencodeCache;
    } catch {
      return [];
    } finally {
      opencodeInflight = null;
    }
  })();

  return opencodeInflight;
}

// --- 9Router (local gateway) ---------------------------------------------

export const NINE_ROUTER_PROVIDER_ID = '9router';
export const NINE_ROUTER_PROVIDER_NAME = '9Router';

type RawNineRouterModel = {
  id: string;
  name?: string;
  description?: string;
  context?: number;
  output?: number;
  reasoning?: boolean;
  toolCall?: boolean;
  attachment?: boolean;
};

type NineRouterModelsResponse = {
  ready?: boolean;
  reason?: string;
  models?: RawNineRouterModel[];
};

let nineRouterCache: ModelInfo[] | null = null;
let nineRouterInflight: Promise<ModelInfo[]> | null = null;

/**
 * Models served by the local 9Router gateway (970+ across every provider it
 * aggregates), proxied through /api/nine-router-models so the gateway URL and
 * key never reach the browser. Empty list when the gateway is off or has no
 * key — Auto simply skips the group.
 */
export async function loadNineRouterModels(): Promise<ModelInfo[]> {
  if (nineRouterCache) return nineRouterCache;
  if (nineRouterInflight) return nineRouterInflight;

  nineRouterInflight = (async () => {
    try {
      const res = await fetch('/api/nine-router-models', {
        headers: clientKeyHeader('nineRouter'),
      });
      if (!res.ok) return [];
      const payload = (await res.json()) as NineRouterModelsResponse;
      if (!payload.ready || !Array.isArray(payload.models)) return [];
      nineRouterCache = payload.models
        .filter((m) => m.id)
        .map((m) => ({
          id: m.id,
          name: m.name || m.id,
          description: m.description,
          provider: NINE_ROUTER_PROVIDER_ID,
          providerName: NINE_ROUTER_PROVIDER_NAME,
          context: m.context,
          output: m.output,
          reasoning: m.reasoning,
          toolCall: m.toolCall,
          attachment: m.attachment,
        }));
      return nineRouterCache;
    } catch {
      return [];
    } finally {
      nineRouterInflight = null;
    }
  })();

  return nineRouterInflight;
}

// --- FreeModel (OpenAI-compatible gateway) --------------------------------

export const FREEMODEL_PROVIDER_ID = 'freemodel';
export const FREEMODEL_PROVIDER_NAME = 'FreeModel';

type RawFreeModelModel = {
  id: string;
  name?: string;
  description?: string;
  context?: number;
  output?: number;
  reasoning?: boolean;
  toolCall?: boolean;
  attachment?: boolean;
};

type FreeModelModelsResponse = {
  ready?: boolean;
  reason?: string;
  models?: RawFreeModelModel[];
};

let freemodelCache: ModelInfo[] | null = null;
let freemodelInflight: Promise<ModelInfo[]> | null = null;

/**
 * Chat models from FreeModel (freemodel.in), proxied through
 * /api/freemodel-models so FREEMODEL_API_KEY never reaches the browser.
 * Empty list when the server has no key — Auto simply skips the group.
 */
export async function loadFreeModelModels(): Promise<ModelInfo[]> {
  if (freemodelCache) return freemodelCache;
  if (freemodelInflight) return freemodelInflight;

  freemodelInflight = (async () => {
    try {
      const res = await fetch('/api/freemodel-models', {
        headers: clientKeyHeader('freemodel'),
      });
      if (!res.ok) return [];
      const payload = (await res.json()) as FreeModelModelsResponse;
      if (!payload.ready || !Array.isArray(payload.models)) return [];
      freemodelCache = payload.models
        .filter((m) => m.id)
        .map((m) => ({
          id: m.id,
          name: m.name || m.id,
          description: m.description,
          provider: FREEMODEL_PROVIDER_ID,
          providerName: FREEMODEL_PROVIDER_NAME,
          context: m.context,
          output: m.output,
          reasoning: m.reasoning,
          toolCall: m.toolCall,
          attachment: m.attachment,
        }));
      return freemodelCache;
    } catch {
      return [];
    } finally {
      freemodelInflight = null;
    }
  })();

  return freemodelInflight;
}

export type ChatTarget = {
  provider: 'openrouter' | 'ollama' | 'opencode' | 'freemodel' | '9router';
  id: string;
};

/**
 * Resolve a picked model to the provider + id the server should call.
 * null (Auto) and unmapped vendors fall back to the free OpenRouter default;
 * Ollama Cloud and OpenCode models go to their own endpoints.
 */
export function resolveModelTarget(
  m: ModelInfo | null,
  all: ModelInfo[],
): ChatTarget {
  if (!m) return DEFAULT_CHAT_TARGET;
  if (m.provider === 'openrouter') return { provider: 'openrouter', id: m.id };
  if (m.provider === 'ollama-cloud')
    return { provider: 'ollama', id: m.id };
  if (m.provider === 'opencode') return { provider: 'opencode', id: m.id };
  if (m.provider === 'freemodel') return { provider: 'freemodel', id: m.id };
  if (m.provider === '9router') return { provider: '9router', id: m.id };
  const exact = `${m.provider}/${m.id}`;
  const hit =
    all.find((x) => x.provider === 'openrouter' && x.id === exact) ??
    all.find(
      (x) => x.provider === 'openrouter' && x.id.endsWith(`/${m.id}`),
    );
  return hit
    ? { provider: 'openrouter', id: hit.id }
    : DEFAULT_CHAT_TARGET;
}

export type ChatCandidate = {
  target: ChatTarget;
  label: string;
  /** Catalog says the model accepts image/file input (models.dev
   *  `attachment`) — undefined when the catalog doesn't say. */
  vision?: boolean;
};

/**
 * Models to try for a single send, best-first: an explicitly picked model
 * first, then Auto's default free model, then the rest of the free list.
 * Deduped by provider/id so a fallback never repeats the model that just
 * failed — the caller walks the queue when a model is rate-limited or down.
 */
/**
 * Free gateway ids verified live by hand. 9Router's `/v1/models` catalog
 * lags its router (these two aren't listed yet, while listed `oc/muse-spark-*`
 * entries answer "Model is unavailable"), so they lead the fallback queue —
 * a dead picked model then lands on a real answer within one or two tries.
 */
const NINE_ROUTER_KNOWN_GOOD = [
  'oc/mimo-v2.6-flash-free',
  'oc/nemotron-3.5-lightning-free',
];

export function buildChatCandidates(
  picked: ModelInfo | null,
  all: ModelInfo[],
  free: FreeModel[],
): ChatCandidate[] {
  const out: ChatCandidate[] = [];
  const seen = new Set<string>();
  // Groups switched off in Settings → Models drop out of the queue — Auto
  // never answers with a provider the user disabled. All are ON by default.
  const hidden = new Set(getHiddenGroups());
  const add = (target: ChatTarget, label: string, force = false, vision?: boolean) => {
    const key = `${target.provider}/${target.id}`;
    if (seen.has(key)) return;
    if (!force && hidden.has(target.provider === 'ollama' ? 'ollama-cloud' : target.provider))
      return;
    seen.add(key);
    out.push({ target, label, vision });
  };

  if (picked) add(resolveModelTarget(picked, all), picked.name, true, picked.attachment);
  // FreeModel's free plan leads the queue: these ids answered live and cost
  // nothing, so a normal send never waits on a provider that is out of
  // credits, has no plan, or is not running.
  add(DEFAULT_CHAT_TARGET, DEFAULT_MODEL_INFO.name);
  for (const m of freemodelCache ?? [])
    add({ provider: 'freemodel', id: m.id }, m.name, false, m.attachment);
  // The local 9Router gateway is next: it costs nothing, and its verified-free
  // ids go first because the gateway's own catalog lags behind what its
  // router actually serves.
  if (nineRouterCache) {
    for (const id of NINE_ROUTER_KNOWN_GOOD)
      add({ provider: '9router', id }, id);
    const nine = [...nineRouterCache].sort((a, b) => {
      const score = (m: ModelInfo) => (m.id.startsWith('oc/') ? 0 : 1);
      return score(a) - score(b);
    });
    for (const m of nine.slice(0, 6))
      add({ provider: '9router', id: m.id }, m.name, false, m.attachment);
  }
  // OpenCode / Ollama next, and only then does the OpenRouter free list show
  // up — so an account-wide daily limit there is the last resort, not a wall.
  for (const m of (opencodeCache ?? []).slice(0, 4))
    add({ provider: 'opencode', id: m.id }, m.name, false, m.attachment);
  for (const m of all)
    if (m.provider === 'ollama-cloud')
      add({ provider: 'ollama', id: m.id }, m.name, false, m.attachment);
  add(DEFAULT_CHAT_TARGET, DEFAULT_MODEL_INFO.name);
  for (const f of free) add({ provider: 'openrouter', id: f.id }, f.name);
  return out;
}

// --- Settings → Models: user-typed keys + visible provider groups ----------

const CLIENT_KEYS_STORE = 'plume-provider-keys';
const HIDDEN_GROUPS_STORE = 'plume-hidden-groups';

export type ClientKeyId = 'openrouter' | 'ollama' | 'opencode' | 'freemodel' | 'nineRouter';

/** The ModelInfo.provider value each client key feeds. */
export const CLIENT_KEY_PROVIDERS: Record<ClientKeyId, string> = {
  openrouter: 'openrouter',
  ollama: 'ollama-cloud',
  opencode: 'opencode',
  freemodel: 'freemodel',
  nineRouter: '9router',
};

/** Groups shown in Settings → Models (all permanently enabled for Auto). */
export const PROVIDER_GROUPS: {
  id: ClientKeyId;
  provider: string;
  label: string;
  desc: string;
  placeholder: string;
}[] = [
  {
    id: 'nineRouter',
    provider: '9router',
    label: '9Router',
    desc: 'Local gateway over tunnel — 970 models, free',
    placeholder: 'sk-… (gateway key)',
  },
  {
    id: 'opencode',
    provider: 'opencode',
    label: 'OpenCode',
    desc: '84 chat models on your key',
    placeholder: 'oc_sk_…',
  },
  {
    id: 'freemodel',
    provider: 'freemodel',
    label: 'FreeModel',
    desc: 'One fm_ key — 5 free models, no card',
    placeholder: 'fm_…',
  },
  {
    id: 'ollama',
    provider: 'ollama-cloud',
    label: 'Ollama Cloud',
    desc: '30 models — needs an Ollama plan',
    placeholder: 'ollama_…',
  },
  {
    id: 'openrouter',
    provider: 'openrouter',
    label: 'OpenRouter',
    desc: 'Free list — 50 requests / day',
    placeholder: 'sk-or-v1-…',
  },
];

/**
 * Keys the user typed in Settings (their own, stored on this device) and sent
 * to our /api proxy over HTTPS — they override the server's env key for that
 * provider. Server-side keys are never exposed to the browser.
 */
export function getClientKeys(): Partial<Record<ClientKeyId, string>> {
  try {
    const raw = localStorage.getItem(CLIENT_KEYS_STORE);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    const out: Partial<Record<ClientKeyId, string>> = {};
    for (const g of PROVIDER_GROUPS) {
      const v = parsed[g.id];
      if (typeof v === 'string' && v.trim()) out[g.id] = v.trim();
    }
    return out;
  } catch {
    return {};
  }
}

export function saveClientKey(id: ClientKeyId, value: string): void {
  try {
    const raw = localStorage.getItem(CLIENT_KEYS_STORE);
    const all = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    const v = value.trim();
    if (v) all[id] = v;
    else delete all[id];
    localStorage.setItem(CLIENT_KEYS_STORE, JSON.stringify(all));
  } catch {
    /* storage unavailable (private mode) — key just won't persist */
  }
}

/** Provider groups the user switched OFF (empty = unleashed, all on). */
export function getHiddenGroups(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_GROUPS_STORE);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(arr)
      ? arr.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

export function setGroupHidden(provider: string, hidden: boolean): void {
  const cur = new Set(getHiddenGroups());
  if (hidden) cur.add(provider);
  else cur.delete(provider);
  try {
    localStorage.setItem(HIDDEN_GROUPS_STORE, JSON.stringify([...cur]));
  } catch {
    /* ignore */
  }
}

/** Per-request header carrying this provider's user-typed key (or '').. */
export function clientKeyHeader(id: ClientKeyId): Record<string, string> {
  const k = getClientKeys()[id];
  return k ? { 'x-plume-key': k } : {};
}

export type ModelGroup = {
  id: string;
  label: string;
  models: ModelInfo[];
};

/**
 * Models the composer's picker lists, cheapest provider first. Every group is
 * loaded through its cached loader, so opening the picker twice costs one
 * round trip per provider at most. Empty groups are dropped.
 */
export async function loadPickerGroups(): Promise<ModelGroup[]> {
  const [fm, oc, nine, all, free] = await Promise.all([
    loadFreeModelModels(),
    loadOpenCodeModels(),
    loadNineRouterModels(),
    loadModels(),
    loadFreeModels(),
  ]);
  const groups: ModelGroup[] = [];
  const add = (id: string, label: string, models: ModelInfo[]) => {
    if (models.length) groups.push({ id, label, models });
  };
  add('freemodel', 'FreeModel', fm);
  add('opencode', 'OpenCode', oc);
  add('9router', '9Router', nine);
  add(
    'ollama-cloud',
    'Ollama Cloud',
    all.filter((m) => m.provider === 'ollama-cloud'),
  );
  add('openrouter', 'OpenRouter free', free.map(freeToModelInfo));
  return groups;
}

export function formatContext(n?: number): string {
  if (!n) return '';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}
