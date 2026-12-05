export interface ModelConfig {
  id: string;
  name: string;
  provider: string;
  contextWindow?: number;
  maxTokens?: number;
  free?: boolean;
  vision?: boolean;
  dailyLimit?: number;
}

export interface StreamResult {
  content: string;
  error?: string;
  tokens?: number;
}

const modelFailures = new Map<string, number>(); // key → expiry timestamp
const FAILURE_TTL = 20 * 1000; // short ban — recover fast for flash UX
const RETIRED_TTL = 10 * 60 * 1000; // retired/unknown model ids: stop burning every request on a 404

export function markModelFailure(key: string, ttlMs: number = FAILURE_TTL) { modelFailures.set(key, Date.now() + ttlMs); }
export function clearModelFailures() { modelFailures.clear(); }
export function modelRecentlyFailed(key: string): boolean {
  const exp = modelFailures.get(key);
  return !!exp && Date.now() < exp;
}
/** Ban only on hard failures (404/5xx) — 429 rate limits and refusals recover fast */
export function markModelFailureIfHard(key: string, error?: string) {
  if (!error) return;
  if (/HTTP 429|rate limit|too many requests|refusal|Pure refusal/i.test(error)) return;
  // "no longer available" / "retired" / unknown ids never recover within a session
  const retired = /HTTP (404|410)|no longer available|retired|does not exist|model_not_found|unavailable for free/i.test(error);
  markModelFailure(key, retired ? RETIRED_TTL : FAILURE_TTL);
}
/** True when a nudge retry is unlikely to help (bad model id / quota) */
export function shouldSkipNudge(error?: string): boolean {
  if (!error) return false;
  return /HTTP 4\d\d|model_not_found|does not exist|quota|429/i.test(error);
}
export function healthyModels(models: ModelConfig[]): ModelConfig[] {
  const isBad = (m: ModelConfig) => {
    if (modelRecentlyFailed(m.id)) return true;
    if (m.provider && modelRecentlyFailed(`${m.provider}/${m.id}`)) return true;
    return false;
  };
  const good = models.filter(m => !isBad(m));
  const bad = models.filter(isBad);
  return [...good, ...bad];
}

// ─── Known-good models ────────────────────────────────────────────────────────
// Static catalogs go stale (retired slugs, free-tier paywalls) and the speed
// heuristic buried the working ones outside the top-6 candidates — which is why
// every chat ended in "first-attempt fail / spm fail / fallback fail". Re-probed
// end-to-end (chat + tool_calls) on 2026-10-01: ling-3.0-flash-fin:free is now
// 404 "unavailable for free", so it was dropped and the survivors re-ordered so
// the providers that still answer first sit on top.
export const KNOWN_GOOD_MODELS: string[] = [
  'ollama-cloud/gpt-oss:120b',
  'ollama-cloud/gpt-oss:20b',
  'ollama-cloud/nemotron-3-nano:30b',
  'ollama-cloud/gemma4:31b',
  'ollama-cloud/nemotron-3-super',
  'groq/openai/gpt-oss-120b',
  'groq/openai/gpt-oss-20b',
  'groq/qwen/qwen3.8-27b',
  'gemini/gemini-3.8-flash',
  'gemini/gemini-3.6-flash',
  'openrouter/nvidia/nemotron-3.5-lightning:free',
  'openrouter/inclusionai/ling-3.0-flash-sante:free',
  'openrouter/cohere/north-mini-code:free',
  'openrouter/qwen/qwen3.8-27b:free',
  'openrouter/poolside/laguna-s-2.1:free',
  'openrouter/google/gemma-4-31b-it:free',
  'venice/olafangensan-glm-4.7-flash-heretic',
];
const KNOWN_GOOD_SET = new Set(KNOWN_GOOD_MODELS);

/** Known-good models of `providerId` first, remaining models by `score` ascending. */
export function preferKnownGood<T extends { id: string }>(providerId: string, models: T[], score: (id: string) => number): T[] {
  const good: T[] = [];
  const rest: T[] = [];
  for (const m of models) (KNOWN_GOOD_SET.has(`${providerId}/${m.id}`) ? good : rest).push(m);
  rest.sort((a, b) => score(a.id) - score(b.id));
  return [...good, ...rest];
}

export type WriteFn = (chunk: string) => void;

export interface ProviderAdapter {
  readonly id: string;
  readonly name: string;
  checkAvailability(): Promise<boolean>;
  stream(modelId: string, messages: any[], systemPrompt: string, write: WriteFn): Promise<StreamResult>;
  getModels(): ModelConfig[];
}

const HEADERS_JSON = { 'Content-Type': 'application/json' } as const;

function openSSEStream(
  url: string,
  init: RequestInit,
  extract: (data: any) => string | null,
  write: WriteFn
): Promise<StreamResult> {
  return (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      clearTimeout(timeout);
      
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return { content: '', error: `HTTP ${res.status}: ${body.slice(0, 200)}` };
      }
      const reader = res.body?.getReader();
      if (!reader) return { content: '', error: 'No response body' };

      const dec = new TextDecoder();
      let buf = '', full = '', tokens = 0;
      let chunks = 0, reasoningChunks = 0, finish = '';
      // Native OpenAI-style tool calls (models emit these even without a tools param
      // when the prompt describes tools) — recovered into ```tool blocks below.
      const nativeToolCalls = new Map<number, { name?: string; args: string }>();
      let idleTimer: any = null;
      const armIdle = () => {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => controller.abort(), 25000);
      };
      armIdle();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          armIdle();
          buf += dec.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data: ') || trimmed === 'data: [DONE]') continue;
            try {
              const parsed = JSON.parse(trimmed.slice(6));
              chunks++;
              const delta = parsed.choices?.[0]?.delta;
              if (delta?.reasoning) reasoningChunks++;
              if (parsed.choices?.[0]?.finish_reason) finish = parsed.choices[0].finish_reason;
              const tcs = delta?.tool_calls || parsed.choices?.[0]?.message?.tool_calls;
              if (Array.isArray(tcs)) {
                for (const tc of tcs) {
                  const idx = typeof tc.index === 'number' ? tc.index : 0;
                  const entry = nativeToolCalls.get(idx) || { args: '' };
                  const fn = tc.function || {};
                  if (fn.name) entry.name = fn.name;
                  if (typeof fn.arguments === 'string') entry.args += fn.arguments;
                  else if (fn.arguments && typeof fn.arguments === 'object') entry.args = JSON.stringify(fn.arguments);
                  nativeToolCalls.set(idx, entry);
                }
              }
              const text = extract(parsed);
              if (text) { full += text; write(`data: ${JSON.stringify({ content: text })}\n\n`); }
              const usage = parsed.usage;
              if (usage) tokens = (usage.prompt_tokens || 0) + (usage.completion_tokens || 0);
            } catch {}
          }
        }
      } catch (e: any) {
        return { content: full, error: 'Timed out (no data for 25s): ' + e.message };
      }
      // Recover native tool calls into the text ```tool protocol the server executes.
      const GENERIC_TOOL = /^(tool|call|function|invoke)$/i;
      const inferToolName = (obj: Record<string, any>): string | null => {
        if ('old' in obj || 'new' in obj) return 'file_edit';
        if ('command' in obj) return 'shell';
        if ('content' in obj) return 'file_write';
        if ('url' in obj || 'href' in obj || 'link' in obj) return 'web_fetch';
        if ('query' in obj && !('path' in obj)) return 'web_search';
        if ('pattern' in obj && 'path' in obj) return 'file_search';
        if ((('src' in obj) || ('from' in obj)) && (('dest' in obj) || ('to' in obj))) return 'file_move';
        if ('path' in obj) return 'file_read';
        return null;
      };
      const recovered = [...nativeToolCalls.entries()].sort((a, b) => a[0] - b[0]).map(([, tc]) => tc)
        .filter(tc => tc.name)
        // Models invent prefixed names (tool_file_write, tool.file_read) — normalize.
        .map(tc => ({ ...tc, name: (tc.name || '').replace(/^tool[_.-]/i, '') }))
        .filter(tc => tc.name);
      if (recovered.length) {
        const esc = (v: any) => String(v).replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
        const blocks = recovered.map(tc => {
          let name = tc.name;
          let argStr = '';
          let obj: any = null;
          try { obj = JSON.parse(tc.args || '{}'); } catch { obj = null; }
          if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
            // Generic wrapper name (e.g. "tool") — the argument keys identify the tool.
            if (GENERIC_TOOL.test(name)) {
              const inferred = inferToolName(obj);
              if (inferred) name = inferred;
            }
            argStr = Object.entries(obj).map(([k, v]) => `${k}="${esc(v)}"`).join(' ');
          } else if (tc.args) {
            // Raw form: "file_write path=\"x\" ..." — recover the name from the text itself.
            const m = /^([a-z_][a-z0-9_]*)\s+([\s\S]+)$/i.exec(tc.args.trim());
            if (GENERIC_TOOL.test(name) && m) { name = m[1]; argStr = m[2].trim(); }
            else argStr = `raw="${esc(tc.args)}"`;
          }
          return '```tool\n' + name + (argStr ? ' ' + argStr : '') + '\n```';
        }).join('\n');
        full = (full ? full + '\n' : '') + blocks;
        write(`data: ${JSON.stringify({ content: blocks })}\n\n`);
        console.log(`[stream] recovered ${recovered.length} native tool call(s): ` +
          recovered.map(t => t.name).join(', ') + ' => ' + blocks.replace(/```tool\n?/g, ' | ').replace(/\n```/g, ' ').replace(/\n/g, ' ').slice(0, 400));
      }
      if (!full) {
        console.log(`[stream] EMPTY url=${String(url).split('?')[0]} chunks=${chunks} reasoningChunks=${reasoningChunks} finish=${finish}`);
      }
      if (!tokens && full) {
        tokens = Math.ceil(full.length / 4);
      }
      return { content: full, tokens: tokens || undefined };
    } catch (e: any) {
      clearTimeout(timeout);
      if (e.name === 'AbortError') {
        return { content: '', error: 'Request timed out' };
      }
      return { content: '', error: e.message };
    }
  })();
}

function openaiExtract(data: any): string | null {
  return data.choices?.[0]?.delta?.content ?? null;
}

// ─── Ollama ────────────────────────────────────────────────
export class OllamaAdapter implements ProviderAdapter {
  readonly id = 'ollama';
  readonly name = 'Ollama (Local)';
  private base = 'http://localhost:11434';

  async checkAvailability(): Promise<boolean> {
    try { return (await fetch(`${this.base}/api/tags`, { signal: AbortSignal.timeout(3000) })).ok; }
    catch { return false; }
  }

  async stream(modelId: string, messages: any[], systemPrompt: string, write: WriteFn): Promise<StreamResult> {
    return openSSEStream(
      `${this.base}/api/chat`,
      { method: 'POST', headers: HEADERS_JSON, body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: systemPrompt }, ...messages], stream: true }) },
      (d) => d.message?.content ?? null,
      write
    );
  }

  getModels(): ModelConfig[] {
    return [
      { id: 'llama3.1', name: 'Llama 3.1', provider: 'ollama', contextWindow: 128000, free: true },
      { id: 'llama3.2', name: 'Llama 3.2', provider: 'ollama', contextWindow: 128000, free: true },
      { id: 'llama3.3', name: 'Llama 3.3', provider: 'ollama', contextWindow: 128000, free: true },
      { id: 'codellama', name: 'CodeLlama', provider: 'ollama', contextWindow: 16000, free: true },
      { id: 'deepseek-coder', name: 'DeepSeek Coder', provider: 'ollama', contextWindow: 16000, free: true },
      { id: 'mistral', name: 'Mistral', provider: 'ollama', contextWindow: 32000, free: true },
      { id: 'qwen2.5-coder', name: 'Qwen 2.5 Coder', provider: 'ollama', contextWindow: 32000, free: true },
      { id: 'gemma2', name: 'Gemma 2', provider: 'ollama', contextWindow: 8000, free: true },
      { id: 'phi3', name: 'Phi-3', provider: 'ollama', contextWindow: 128000, free: true },
    ];
  }
}

// ─── Groq ──────────────────────────────────────────────────
export class GroqAdapter implements ProviderAdapter {
  readonly id = 'groq';
  readonly name = 'Groq (Free Tier)';
  private getKey(): string { return process.env.GROQ_API_KEY || ''; }
  async checkAvailability(): Promise<boolean> { return !!this.getKey(); }

  async stream(modelId: string, messages: any[], systemPrompt: string, write: WriteFn): Promise<StreamResult> {
    const key = this.getKey();
    if (!key) return { content: '', error: 'GROQ_API_KEY not set. Get free key at https://console.groq.com/keys' };
    return openSSEStream(
      'https://api.groq.com/openai/v1/chat/completions',
      { method: 'POST', headers: { ...HEADERS_JSON, Authorization: `Bearer ${key}` }, body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: systemPrompt }, ...messages], stream: true, max_tokens: 4096 }) },
      openaiExtract,
      write
    );
  }

  getModels(): ModelConfig[] {
    return [
      { id: 'openai/gpt-oss-20b', name: 'GPT-OSS 20B', provider: 'groq', contextWindow: 131072, free: true },
      { id: 'openai/gpt-oss-120b', name: 'GPT-OSS 120B', provider: 'groq', contextWindow: 131072, free: true },
    ];
  }
}

// ─── Gemini ────────────────────────────────────────────────
export class GeminiAdapter implements ProviderAdapter {
  readonly id = 'gemini';
  readonly name = 'Google Gemini (Free Tier)';
  private getKey(): string { return process.env.GEMINI_API_KEY || ''; }
  async checkAvailability(): Promise<boolean> { return !!this.getKey(); }

  async stream(modelId: string, messages: any[], systemPrompt: string, write: WriteFn): Promise<StreamResult> {
    const key = this.getKey();
    if (!key) return { content: '', error: 'GEMINI_API_KEY not set. Get free key at https://aistudio.google.com/apikey' };
    const contents = messages.map((m: any) => {
      if (Array.isArray(m.content)) {
        const parts = m.content.map((c: any) => {
          if (c.type === 'text') return { text: c.text };
          if (c.type === 'image_url') {
            const url = c.image_url?.url || '';
            const match = url.match(/^data:([^;]+);base64,(.+)$/);
            if (match) return { inlineData: { mimeType: match[1], data: match[2] } };
            return { text: '[Image]' };
          }
          return { text: JSON.stringify(c) };
        });
        return { role: m.role === 'assistant' ? 'model' : 'user', parts };
      }
      return { role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] };
    });
    return openSSEStream(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:streamGenerateContent?alt=sse`,
      { method: 'POST', headers: { ...HEADERS_JSON, 'x-goog-api-key': this.getKey() }, body: JSON.stringify({ contents, systemInstruction: { parts: [{ text: systemPrompt }] }, generationConfig: { maxOutputTokens: 4096 } }) },
      (d) => d.candidates?.[0]?.content?.parts?.[0]?.text ?? null,
      write
    );
  }

  getModels(): ModelConfig[] {
    return [
      // gemini-2.0/2.5-* are 404 for this key ("no longer available"); 3.8-flash answers.
      { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', provider: 'gemini', contextWindow: 1000000, free: true, vision: true },
      { id: 'gemini-3.6-flash', name: 'Gemini 3.6 Flash', provider: 'gemini', contextWindow: 1000000, free: true, vision: true },
      { id: 'gemini-flash-latest', name: 'Gemini Flash (Latest)', provider: 'gemini', contextWindow: 1000000, free: true, vision: true },
      { id: 'gemini-pro-latest', name: 'Gemini Pro (Latest)', provider: 'gemini', contextWindow: 1000000, free: true, vision: true },
      { id: 'gemini-flash-lite-latest', name: 'Gemini Flash-Lite (Latest)', provider: 'gemini', contextWindow: 1000000, free: true, vision: true },
      { id: 'gemma-4-31b-it', name: 'Gemma 4 31B', provider: 'gemini', contextWindow: 262000, free: true },
    ];
  }
}

// ─── OpenRouter ────────────────────────────────────────────
export class OpenRouterAdapter implements ProviderAdapter {
  readonly id = 'openrouter';
  readonly name = 'OpenRouter';
  private dynamicModels: ModelConfig[] = [];
  private lastFetch: number = 0;
  private inflight: Promise<void> | null = null;
  private readonly DYNAMIC_TTL = 6 * 60 * 60 * 1000; // 6 hours

  private getKey(): string { return process.env.OPENROUTER_API_KEY || ''; }
  async checkAvailability(): Promise<boolean> { return !!this.getKey(); }

  private async fetchDynamicModels(): Promise<void> {
    if (this.inflight) return this.inflight;
    this.inflight = (async () => {
      try {
        const key = this.getKey();
        if (!key) return;
        const res = await fetch('https://openrouter.ai/api/v1/models', {
          headers: { Authorization: `Bearer ${key}` }
        });
        if (!res.ok) return;
        const data: any = await res.json();
        const free: ModelConfig[] = [];
        for (const m of data.data || []) {
          const price = Number(m.pricing?.prompt || 0) + Number(m.pricing?.completion || 0);
          if (price === 0) {
            free.push({
              id: m.id,
              name: m.name || m.id,
              provider: 'openrouter',
              contextWindow: m.context_length || 128000,
              free: true,
            });
          }
        }
        if (free.length > 0) {
          this.dynamicModels = free;
          this.lastFetch = Date.now();
          console.log(`OpenRouter dynamic: ${free.length} free models fetched`);
        }
      } catch (e) {
        console.error('OpenRouter dynamic fetch failed:', e);
      }
    })();
    await this.inflight;
    this.inflight = null;
  }

  async stream(modelId: string, messages: any[], systemPrompt: string, write: WriteFn): Promise<StreamResult> {
    const key = this.getKey();
    if (!key) return { content: '', error: 'API key not configured' };
    return openSSEStream(
      'https://openrouter.ai/api/v1/chat/completions',
      { method: 'POST', headers: { ...HEADERS_JSON, Authorization: `Bearer ${key}` }, body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: systemPrompt }, ...messages], stream: true }) },
      openaiExtract,
      write
    );
  }

  getModels(): ModelConfig[] {
    // Re-verified 2026-10-01: every entry answered a chat call and produced a
    // tool call. Removed slugs that now hard-fail — ling-fin/vl, nex-n2.5-* and
    // inkling-* return 404/403 ("unavailable for free" / "agentic harness only")
    // and content-safety answers "User Safety: safe" instead of chat.
    const staticModels: ModelConfig[] = [
      { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', name: 'Nemotron 3 Ultra 550B', provider: 'openrouter', contextWindow: 1000000, free: true },
      { id: 'nvidia/nemotron-3-super-120b-a12b:free', name: 'Nemotron 3 Super 120B', provider: 'openrouter', contextWindow: 262000, free: true },
      { id: 'nvidia/nemotron-3.5-lightning:free', name: 'Nemotron 3.5 Lightning', provider: 'openrouter', contextWindow: 1000000, free: true },
      { id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', name: 'Nemotron 3 Nano Omni', provider: 'openrouter', contextWindow: 256000, free: true },
      { id: 'google/gemma-4-31b-it:free', name: 'Gemma 4 31B', provider: 'openrouter', contextWindow: 262000, free: true, vision: true },
      { id: 'google/gemma-4-26b-a4b-it:free', name: 'Gemma 4 26B', provider: 'openrouter', contextWindow: 262000, free: true, vision: true },
      { id: 'stealth/space-bunny-alpha', name: 'Space Bunny Alpha', provider: 'openrouter', contextWindow: 1000000, free: true },
      { id: 'openrouter/free', name: 'Free Models Router', provider: 'openrouter', contextWindow: 200000, free: true },
      { id: 'dots-studio/dots-3-note-preview:free', name: 'Dots3 Note Preview', provider: 'openrouter', contextWindow: 512000, free: true },
      { id: 'liquid/lfm-2.5-2.6b:free', name: 'LFM2.5 2.6B', provider: 'openrouter', contextWindow: 65536, free: true },
      { id: 'qwen/qwen3.8-27b:free', name: 'Qwen3.8 27B', provider: 'openrouter', contextWindow: 262144, free: true },
      { id: 'cohere/north-mini-code:free', name: 'North Mini Code', provider: 'openrouter', contextWindow: 256000, free: true },
      { id: 'inclusionai/ling-3.0-flash-sante:free', name: 'Ling 3.0 Flash Sante', provider: 'openrouter', contextWindow: 262000, free: true },
      { id: 'poolside/laguna-s-2.1:free', name: 'Laguna S 2.1', provider: 'openrouter', contextWindow: 262000, free: true },
      { id: 'poolside/laguna-xs-2.1:free', name: 'Laguna XS 2.1', provider: 'openrouter', contextWindow: 262000, free: true },
      { id: 'venice/olafangensan-glm-4.7-flash-heretic', name: 'GLM 4.7 Flash Heretic', provider: 'openrouter', contextWindow: 200000, free: false },
    ];

    // Merge with dynamic models (dynamic takes precedence)
    if (this.dynamicModels.length > 0 && Date.now() - this.lastFetch < this.DYNAMIC_TTL) {
      const seen = new Set(staticModels.map(m => m.id));
      return [...staticModels, ...this.dynamicModels.filter(m => !seen.has(m.id))];
    }

    // Fetch in background for next time
    if (Date.now() - this.lastFetch > this.DYNAMIC_TTL) {
      this.fetchDynamicModels();
    }

    return staticModels;
  }
}

// ─── Ollama Cloud ─────────────────────────────────────────
export class OllamaCloudAdapter implements ProviderAdapter {
  readonly id = 'ollama-cloud';
  readonly name = 'Ollama Cloud';
  private getKey(): string { return process.env.OLLAMA_API_KEY || ''; }

  async checkAvailability(): Promise<boolean> { return !!this.getKey(); }

  async stream(modelId: string, messages: any[], systemPrompt: string, write: WriteFn): Promise<StreamResult> {
    const key = this.getKey();
    if (!key) return { content: '', error: 'OLLAMA_API_KEY not set. Get free key at https://ollama.com/settings/keys' };
    return openSSEStream(
      'https://ollama.com/v1/chat/completions',
      { method: 'POST', headers: { ...HEADERS_JSON, Authorization: `Bearer ${key}` }, body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: systemPrompt }, ...messages], stream: true, max_tokens: 32768 }) },
      openaiExtract,
      write
    );
  }

  getModels(): ModelConfig[] {
    // Re-verified 2026-10-01 against ollama.com/v1 with OLLAMA_API_KEY: only
    // gpt-oss / nemotron / gemma4 answer on the free tier. The old deepseek,
    // glm, kimi, minimax and qwen3.5 slugs are permanently gone — 410 "retired
    // at <date>" or 402 "not included in your free usage" — so they are not
    // advertised any more.
    return [
      { id: 'gpt-oss:120b', name: 'GPT-OSS 120B', provider: 'ollama-cloud', contextWindow: 131072, free: true },
      { id: 'nemotron-3-nano:30b', name: 'Nemotron 3 Nano 30B', provider: 'ollama-cloud', contextWindow: 1000000, free: true },
      { id: 'gpt-oss:20b', name: 'GPT-OSS 20B', provider: 'ollama-cloud', contextWindow: 131072, free: true },
      { id: 'gemma4:31b', name: 'Gemma 4 31B', provider: 'ollama-cloud', contextWindow: 262144, free: true },
      { id: 'nemotron-3-super', name: 'Nemotron 3 Super', provider: 'ollama-cloud', contextWindow: 262144, free: true },
      { id: 'nemotron-3-ultra', name: 'Nemotron 3 Ultra', provider: 'ollama-cloud', contextWindow: 262144, free: true },
    ];
  }
}

// ─── OpenCode Zen ──────────────────────────────────────────
export class OpenCodeZenAdapter implements ProviderAdapter {
  readonly id = 'opencode';
  readonly name = 'OpenCode Zen';
  private getKey(): string { return process.env.OPENCODE_API_KEY || ''; }
  async checkAvailability(): Promise<boolean> { return !!this.getKey(); }

  async stream(modelId: string, messages: any[], systemPrompt: string, write: WriteFn): Promise<StreamResult> {
    const key = this.getKey();
    if (!key) return { content: '', error: 'OPENCODE_API_KEY not set. Get a Zen key at https://opencode.ai/auth' };
    return openSSEStream(
      'https://opencode.ai/zen/v1/chat/completions',
      { method: 'POST', headers: { ...HEADERS_JSON, Authorization: `Bearer ${key}` }, body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: systemPrompt }, ...messages], stream: true }) },
      openaiExtract,
      write
    );
  }

  getModels(): ModelConfig[] {
    return [
      { id: 'big-pickle', name: 'Big Pickle', provider: 'opencode', contextWindow: 200000, free: true },
      { id: 'nemotron-3-ultra-free', name: 'Nemotron 3 Ultra Free', provider: 'opencode', contextWindow: 1000000, free: true },
      { id: 'nemotron-3.5-lightning-free', name: 'Nemotron 3.5 Lightning Free', provider: 'opencode', contextWindow: 1000000, free: true },
      { id: 'ling-3.0-flash-fin-free', name: 'Ling 3.0 Flash Fin Free', provider: 'opencode', contextWindow: 262144, free: true },
      { id: 'mimo-v2.5-free', name: 'MiMo V2.5 Free', provider: 'opencode', contextWindow: 200000, free: true },
    ];
  }
}

// ─── Registry ──────────────────────────────────────────────
export class ProviderRegistry {
  private adapters = new Map<string, ProviderAdapter>();
  private availCache: { at: number; value: ProviderAdapter[] } | null = null;

  constructor() {
    for (const a of [new OllamaAdapter(), new OllamaCloudAdapter(), new GroqAdapter(), new GeminiAdapter(), new OpenRouterAdapter(), new OpenCodeZenAdapter()]) {
      this.adapters.set(a.id, a);
    }
  }

  get(id: string): ProviderAdapter | undefined { return this.adapters.get(id); }
  getAll(): ProviderAdapter[] { return [...this.adapters.values()]; }

  async getAvailable(): Promise<ProviderAdapter[]> {
    if (this.availCache && Date.now() - this.availCache.at < 20000) return this.availCache.value;
    const results = await Promise.all([...this.adapters.values()].map(async (a) => ((await a.checkAvailability()) ? a : null)));
    const value = results.filter((a): a is ProviderAdapter => a !== null);
    this.availCache = { at: Date.now(), value };
    return value;
  }

  getAllModels(): ModelConfig[] {
    const out: ModelConfig[] = [];
    for (const a of this.adapters.values()) out.push(...a.getModels());
    return out;
  }

  getFreeModels(): ModelConfig[] {
    return this.getAllModels().filter(m => m.free);
  }

  findModel(modelId: string): { adapter: ProviderAdapter; model: ModelConfig } | undefined {
    for (const a of this.adapters.values()) {
      const m = a.getModels().find(x => x.id === modelId);
      if (m) return { adapter: a, model: m };
    }
    return undefined;
  }
}

export const providerRegistry = new ProviderRegistry();
