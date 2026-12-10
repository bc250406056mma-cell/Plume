// Streaming chat client — talks to the Vite dev proxy at /api/chat.

import { getClientKeys } from './data/models';

export type ChatRole = 'user' | 'assistant' | 'system';

/** A file the user attached in the composer (image → data URL, rest → text). */
export interface Attachment {
  name: string;
  kind: 'image' | 'text';
  /** base64 data URL — only for kind === 'image' */
  data?: string;
  /** decoded file text — only for kind === 'text' */
  text?: string;
}

/** OpenAI-style content part (images ride as image_url data URLs). */
export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface ChatTurn {
  role: ChatRole;
  content: string | ContentPart[];
}

interface StreamOpts {
  model: string;
  /** Upstream provider — 'openrouter' (default), 'ollama' or 'opencode'. */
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
  // Keys the user typed in Settings → Models ride along (their own key, over
  // HTTPS to our proxy) and override the server's env key for that provider.
  const own = getClientKeys();
  const hasOwn = Object.keys(own).length > 0;
  let res: Response;
  try {
    res = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(hasOwn ? { 'x-plume-keys': JSON.stringify(own) } : {}),
      },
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

/**
 * Is this error worth trying the next model for? Rate limits, billing,
 * retired/missing models and upstream flakiness are — the queue rotates past
 * them. Missing keys, bad payloads and an unreachable server are fatal:
 * every candidate would fail the same way, so show the real reason.
 */
/**
 * Account-level "you're out of money" failures (402, no credits, payment
 * required). Every other model on the same provider would fail the same way,
 * so the caller skips the rest of that provider for this send instead of
 * burning the whole failover queue on it.
 */
export function isCreditsError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return /402|payment required|no[- ]credits|add (usage )?credits|needs? paid|balance is empty|add balance|FreeUsageLimit|free usage limit|usage limit reached|out of (credits|quota)|quota exceeded|insufficient (credit|balance)/i.test(
    raw,
  );
}

/**
 * The account-wide OpenRouter free-model daily cap. Rotating *within*
 * OpenRouter is pointless, but other providers are still fair game — so the
 * caller skips OpenRouter for this send and keeps walking the queue.
 */
export function isDailyLimitError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return /free-models-per-day|free_model_daily|free-model daily limit/i.test(raw);
}

export function isFailoverError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY missing|invalid JSON|Can't reach the API|^\s*0:/i.test(raw))
    return false;
  // Account-wide daily cap — every free model fails the same way, so
  // rotating would only burn the remaining requests for nothing.
  if (/free-models-per-day|free_model_daily|free-model daily limit/i.test(raw))
    return false;
  // Tool-only models can't answer a plain message — rotate past them too.
  if (/toolcall model|non-empty 'tools' array|tool choice/i.test(raw)) return true;
  // 9Router models whose provider isn't connected yet — try the next one.
  if (/No active credentials|Model is unavailable/i.test(raw)) return true;
  // Model retired/renamed upstream — the request never reached inference.
  if (/model.*not found|model.*not available|model.*does not exist/i.test(raw))
    return true;
  return /^\s*(401|402|403|404|409|410|429|5\d\d)\b|rate limit|retired|No endpoints found|balance is empty|FreeUsageLimit|Payment Required/i.test(
    raw,
  );
}

/**
 * A request the provider rejected outright — rate-limited, model
 * retired/renamed, no endpoint. Inference never ran, so it costs nothing
 * and must not eat the attempt budget: without this, Auto burns all its
 * tries on dead catalog entries before it ever reaches a working model.
 */
export function isRejectedError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  // Our own missing route (bare "404: Not Found") fails every candidate
  // identically — refunding would only walk the whole queue for nothing.
  if (/^\s*404:\s*(Not Found|NOT_FOUND)?\s*$/i.test(raw)) return false;
  return (
    /^\s*(404|409|410|429)\b|rate limit|model.*not found|model.*not available|model.*does not exist|no longer available|No endpoints found|retired/i.test(
      raw,
    )
  );
}

/** Turn a thrown error into a user-friendly chat message. */
export function friendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/aborted/i.test(raw)) return '';
  if (/all model groups are hidden/i.test(raw))
    return '⚠ Every model group is off — open Settings → Models and switch one back on.';
  if (/balance is empty|add balance|OpenCode Go|FreeUsageLimit/i.test(raw))
    return '⚠ OpenCode needs billing — add balance or subscribe at opencode.ai/go, then try again.';
  if (/^\s*402\b|payment required|add credits|add usage credits/i.test(raw))
    return '⚠ This model needs paid credits — add OpenRouter credits, an Ollama plan (ollama.com/plans) or OpenCode balance, or pick a free model.';
  if (/free-models-per-day|free_model_daily|free-model daily limit/i.test(raw))
    return '⚠ OpenRouter free-model daily limit reached (50/day) — resets at midnight UTC (5 AM local). Add $10 credits for 1000/day: openrouter.ai/settings/credits';
  if (/^\s*429\b|rate limit/i.test(raw))
    return '⚠ Rate limited — wait a few seconds and send again.';
  if (/^\s*401\b|unauthorized/i.test(raw))
    return '⚠ The provider rejected the API key — check OPENROUTER_API_KEY / OLLAMA_API_KEY / OPENCODE_API_KEY in .env.';
  if (/OPENROUTER_API_KEY missing/i.test(raw))
    return '⚠ Server has no OpenRouter key — set OPENROUTER_API_KEY in .env (local) or in Vercel → Settings → Environment Variables, then redeploy.';
  if (/OLLAMA_API_KEY missing/i.test(raw))
    return '⚠ Server has no Ollama key — set OLLAMA_API_KEY in .env (local) or in Vercel → Settings → Environment Variables, then redeploy.';
  if (/OPENCODE_API_KEY missing/i.test(raw))
    return '⚠ Server has no OpenCode key — set OPENCODE_API_KEY in .env (local) or in Vercel → Settings → Environment Variables, then redeploy.';
  if (/FREEMODEL_API_KEY missing/i.test(raw))
    return '⚠ Server has no FreeModel key — set FREEMODEL_API_KEY in .env (local) or in Vercel → Settings → Environment Variables, then redeploy.';
  if (/NINE_ROUTER_API_KEY missing/i.test(raw))
    return '⚠ Server has no 9Router key — set NINE_ROUTER_API_KEY in .env (local) or in Vercel → Settings → Environment Variables, then redeploy.';
  if (/NINE_ROUTER:|No active credentials/i.test(raw))
    return '⚠ 9Router: connect a provider first — open the 9Router dashboard → Providers and add one (or start the gateway with `9router`).';
  if (/^\s*0:|Failed to fetch|NetworkError|load failed/i.test(raw))
    return "⚠ Can't reach the API server — is `npm run dev` still running?";
  if (/^\s*404\b|model.*not found|No endpoints found/i.test(raw)) {
    // A bare "404: Not Found" is our own missing route (deploy without the
    // api/ functions) — not OpenRouter rejecting the model.
    if (/^\s*404:\s*(Not Found|NOT_FOUND)?\s*$/i.test(raw))
      return "⚠ API route missing — this deployment isn't serving Plume's server functions.";
    return '⚠ Model not available — Auto walked the whole queue and no model answered. Try again.';
  }
  return `⚠ ${raw}`;
}
