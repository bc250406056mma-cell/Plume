// Streaming chat client — talks to the Vite dev proxy at /api/chat.

export type ChatRole = 'user' | 'assistant' | 'system';

export interface ChatTurn {
  role: ChatRole;
  content: string;
}

interface StreamOpts {
  model: string;
  /** Upstream provider — 'openrouter' (default) or 'ollama'. */
  provider?: string;
  messages: ChatTurn[];
  signal?: AbortSignal;
  onDelta: (text: string) => void;
}

/**
 * POST /api/chat and invoke onDelta for every content chunk.
 * Throws Error(message) on HTTP errors (message starts with the status code).
 */
export async function streamChat(opts: StreamOpts): Promise<void> {
  let res: Response;
  try {
    res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: opts.model,
        provider: opts.provider ?? 'openrouter',
        messages: opts.messages,
      }),
      signal: opts.signal,
    });
  } catch (err) {
    if (opts.signal?.aborted) return;
    throw new Error(
      `0: Can't reach the API server (${String(err instanceof Error ? err.message : err)})`,
    );
  }

  if (!res.ok || !res.body) {
    let detail = '';
    try {
      const j = (await res.json()) as { error?: unknown; message?: string };
      if (typeof j.error === 'string') detail = j.error;
      else if (j.error && typeof j.error === 'object' && 'message' in j.error)
        detail = String((j.error as { message: unknown }).message);
      else if (j.message) detail = j.message;
    } catch {
      /* body wasn't JSON */
    }
    throw new Error(`${res.status}: ${detail || res.statusText || 'request failed'}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      let j: {
        error?: unknown;
        choices?: { delta?: { content?: string } }[];
      };
      try {
        j = JSON.parse(data);
      } catch {
        continue;
      }
      if (j.error) {
        const msg =
          typeof j.error === 'string'
            ? j.error
            : String((j.error as { message?: unknown })?.message ?? j.error);
        throw new Error(msg);
      }
      const delta = j.choices?.[0]?.delta?.content;
      if (delta) opts.onDelta(delta);
    }
  }
}

/** Turn a thrown error into a user-friendly chat message. */
export function friendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/aborted/i.test(raw)) return '';
  if (/^\s*402\b|payment required|add credits|add usage credits/i.test(raw))
    return '⚠ This model needs paid credits — add OpenRouter credits or an Ollama plan (ollama.com/plans), or pick a free (:free) model.';
  if (/^\s*429\b|rate limit/i.test(raw))
    return '⚠ Rate limited by OpenRouter — wait a few seconds and send again.';
  if (/^\s*401\b|unauthorized/i.test(raw))
    return '⚠ The provider rejected the API key — check OPENROUTER_API_KEY / OLLAMA_API_KEY in .env.';
  if (/OPENROUTER_API_KEY missing/i.test(raw))
    return '⚠ Server has no OpenRouter key — set OPENROUTER_API_KEY in .env (local) or in Vercel → Settings → Environment Variables, then redeploy.';
  if (/OLLAMA_API_KEY missing/i.test(raw))
    return '⚠ Server has no Ollama key — set OLLAMA_API_KEY in .env (local) or in Vercel → Settings → Environment Variables, then redeploy.';
  if (/^\s*0:|Failed to fetch|NetworkError|load failed/i.test(raw))
    return "⚠ Can't reach the API server — is `npm run dev` still running?";
  if (/^\s*404\b|model.*not found|No endpoints found/i.test(raw)) {
    // A bare "404: Not Found" is our own missing route (deploy without the
    // api/ functions) — not OpenRouter rejecting the model.
    if (/^\s*404:\s*(Not Found|NOT_FOUND)?\s*$/i.test(raw))
      return "⚠ API route missing — this deployment isn't serving Plume's server functions.";
    return '⚠ Model not available on OpenRouter — pick another from the picker.';
  }
  return `⚠ ${raw}`;
}
