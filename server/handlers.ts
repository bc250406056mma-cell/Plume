/**
 * Shared /api handlers — one implementation, two runtimes:
 *   • dev:      Vite middleware   (vite.config.ts)
 *   • deployed: Vercel functions  (api/*.ts)
 * API keys stay server-side in both cases (.env locally, Vercel env vars
 * in production) — the browser never sees them.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OLLAMA_URL = 'https://ollama.com/v1/chat/completions';
const OPENCODE_URL = 'https://opencode.ai/inference/v1/chat/completions';
const OPENCODE_MODELS_URL = 'https://opencode.ai/inference/v1/models';
/** FreeModel — OpenAI-compatible gateway, keys start with `fm_`. */
const FREEMODEL_BASE_URL = 'https://freemodel.in/v1';
const FREEMODEL_URL = `${FREEMODEL_BASE_URL}/chat/completions`;
const FREEMODEL_MODELS_URL = `${FREEMODEL_BASE_URL}/models`;
/** Local 9Router gateway — overridable for a tunnel / remote instance. */
const NINE_ROUTER_DEFAULT_URL = 'http://127.0.0.1:20128';

/** Server-side secrets for every chat provider (never sent to the browser). */
export type ChatKeys = {
  openrouter?: string;
  ollama?: string;
  opencode?: string;
  freemodel?: string;
  nineRouter?: string;
  nineRouterUrl?: string;
};

/** Keys the user typed in Settings → Models, sent by their own browser. */
function clientKeys(req: IncomingMessage): Record<string, string> {
  const raw = req.headers['x-plume-keys'];
  if (typeof raw !== 'string' || !raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed))
      if (typeof v === 'string' && v.trim()) out[k] = v.trim();
    return out;
  } catch {
    return {};
  }
}

/** Single-key variant used by the model-list endpoints. */
function clientKey(req: IncomingMessage): string {
  const raw = req.headers['x-plume-key'];
  return typeof raw === 'string' ? raw.trim() : '';
}
const ELEVENLABS_STT_URL = 'https://api.elevenlabs.io/v1/speech-to-text';
const EL_BASE = 'https://api.elevenlabs.io/v1';

/** Vercel pre-parses some bodies; the dev middleware leaves the stream raw. */
type MaybeParsed = IncomingMessage & {
  body?: unknown;
  rawBody?: Buffer | string;
};

/** Reply once with JSON (no-op if headers already went out). */
function json(res: ServerResponse, status: number, payload: unknown): void {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

/** Turn an upstream error body into a JSON payload (raw text → { error }). */
function upstreamPayload(raw: string, fallback: Record<string, unknown>): unknown {
  try {
    const parsed = JSON.parse(raw || 'null');
    if (parsed !== null) return parsed;
  } catch {
    /* not JSON — fall through */
  }
  return raw ? { error: raw } : fallback;
}

/** Production origin — attribution fallback when no page origin is sent. */
const SITE_ORIGIN = 'https://plume-xi-sable.vercel.app';

/**
 * Origin of the page that called us, for OpenRouter's HTTP-Referer:
 * browser Origin/Referer header first, then Vercel's forwarded host,
 * then the deployed site.
 */
function requestOrigin(req: IncomingMessage): string {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin !== 'null' && origin.startsWith('http')) {
    return origin;
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string') {
    try {
      return new URL(referer).origin;
    } catch {
      /* malformed — fall through */
    }
  }
  const proto = req.headers['x-forwarded-proto'];
  const host = req.headers.host;
  if (typeof host === 'string' && host) {
    const p = Array.isArray(proto) ? proto[0] : proto;
    if (p === 'http' || p === 'https') return `${p}://${host}`;
  }
  return SITE_ORIGIN;
}

/**
 * Read the request body as bytes.
 * Vercel may expose a pre-parsed body (req.body / req.rawBody); locally the
 * stream is untouched — check both, then fall back to streaming.
 */
async function readBody(req: IncomingMessage): Promise<Buffer> {
  const r = req as MaybeParsed;
  const b = r.body;
  if (Buffer.isBuffer(b)) return b;
  if (typeof b === 'string') return Buffer.from(b);
  if (b && typeof b === 'object') return Buffer.from(JSON.stringify(b));
  const raw = r.rawBody;
  if (raw) return Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

/** Abort the upstream call if the client goes away mid-request. */
function guard(req: IncomingMessage, res: ServerResponse): {
  ctrl: AbortController;
  done: () => void;
} {
  const ctrl = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) ctrl.abort();
  };
  req.on('close', onClose);
  return { ctrl, done: () => req.off('close', onClose) };
}

/** POST /api/chat → OpenRouter, Ollama Cloud, OpenCode, FreeModel or 9Router (SSE piped through). */
export async function handleChat(
  req: IncomingMessage,
  res: ServerResponse,
  keys: ChatKeys,
): Promise<void> {
  const body = await readBody(req);
  let payload: { model?: string; messages?: unknown; provider?: string } = {};
  try {
    payload = JSON.parse(body.toString('utf8') || '{}');
  } catch {
    json(res, 400, { error: '400: invalid JSON body' });
    return;
  }
  if (!payload.model || !Array.isArray(payload.messages)) {
    json(res, 400, { error: '400: model and messages are required' });
    return;
  }

  // The client names the provider; each one uses its own key + endpoint.
  const provider =
    payload.provider === 'ollama' ||
    payload.provider === 'opencode' ||
    payload.provider === 'freemodel' ||
    payload.provider === '9router'
      ? payload.provider
      : 'openrouter';
  const nineBase = (keys.nineRouterUrl || NINE_ROUTER_DEFAULT_URL).replace(/\/+$/, '');
  const target =
    provider === 'ollama'
      ? { url: OLLAMA_URL, key: keys.ollama, label: 'OLLAMA' }
      : provider === 'opencode'
        ? { url: OPENCODE_URL, key: keys.opencode, label: 'OPENCODE' }
        : provider === 'freemodel'
          ? { url: FREEMODEL_URL, key: keys.freemodel, label: 'FREEMODEL' }
          : provider === '9router'
          ? {
              url: `${nineBase}/v1/chat/completions`,
              key: keys.nineRouter,
              label: 'NINE_ROUTER',
            }
          : { url: OPENROUTER_URL, key: keys.openrouter, label: 'OPENROUTER' };
  // A key the user typed in Settings → Models overrides the server's env key
  // for this provider (it arrives from their own browser, over HTTPS).
  const ownKey = clientKeys(req)[
    provider === 'ollama'
      ? 'ollama'
      : provider === 'opencode'
        ? 'opencode'
        : provider === 'freemodel'
          ? 'freemodel'
          : provider === '9router'
            ? 'nineRouter'
            : 'openrouter'
  ];
  if (ownKey) target.key = ownKey;
  if (!target.key) {
    json(res, 500, {
      error: `500: ${target.label}_API_KEY missing in .env`,
    });
    return;
  }

  const { ctrl, done } = guard(req, res);
  // Attribute the request to the page that made it (dev server or the
  // deployed site) instead of hardcoding localhost.
  const pageOrigin = requestOrigin(req);
  try {
    const upstream = await fetch(target.url, {
      method: 'POST',
      headers:
        provider === 'openrouter'
          ? {
              Authorization: `Bearer ${target.key}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': pageOrigin,
              'X-Title': 'Plume',
            }
          : {
              Authorization: `Bearer ${target.key}`,
              'Content-Type': 'application/json',
            },
      body: JSON.stringify({
        model: payload.model,
        messages: payload.messages,
        stream: true,
      }),
      signal: ctrl.signal,
    });

    if (!upstream.ok || !upstream.body) {
      const text = await upstream.text().catch(() => '');
      let detail: unknown = null;
      try {
        detail = JSON.parse(text || 'null');
      } catch {
        detail = null;
      }
      json(
        res,
        upstream.status,
        detail ??
          (text
            ? { error: text }
            : { error: `${upstream.status}: upstream error` }),
      );
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const reader = upstream.body.getReader();
    for (;;) {
      const { done: d, value } = await reader.read();
      if (d) break;
      if (!res.write(Buffer.from(value))) {
        await new Promise<void>((resolve) => res.once('drain', resolve));
      }
    }
    res.end();
  } catch (err) {
    if (ctrl.signal.aborted) return; // client went away — not an error
    if (!res.headersSent) {
      json(res, 502, {
        error: `502: ${target.label}: ${String((err as Error)?.message ?? err)}`,
      });
    } else if (!res.writableEnded) {
      res.end();
    }
  } finally {
    done();
  }
}

/** GET /api/nine-router-models → local 9Router gateway's model list. */
export async function handleNineRouterModels(
  req: IncomingMessage,
  res: ServerResponse,
  nineKey = '',
  nineUrl = '',
): Promise<void> {
  // A key typed in Settings → Models overrides the server's env key, so the
  // group can also show up on a deployment without NINE_ROUTER_API_KEY.
  const key = clientKey(req) || nineKey;
  if (!key) {
    json(res, 200, { ready: false, reason: 'no_key', models: [] });
    return;
  }
  const base = (nineUrl || NINE_ROUTER_DEFAULT_URL).replace(/\/+$/, '');
  const { ctrl, done } = guard(req, res);
  try {
    const upstream = await fetch(`${base}/v1/models`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: ctrl.signal,
    });
    const text = await upstream.text().catch(() => '');
    if (!upstream.ok) {
      // Gateway down or key rejected — the picker just omits the group.
      json(res, 200, {
        ready: false,
        reason: upstream.status === 401 ? 'bad_key' : 'gateway_unreachable',
        models: [],
      });
      return;
    }
    let parsed: { data?: unknown[] } = {};
    try {
      parsed = JSON.parse(text || '{}');
    } catch {
      /* ignore */
    }
    const models = (Array.isArray(parsed.data) ? parsed.data : [])
      .map((m) => {
        const r = m as Record<string, unknown>;
        const id = String(r?.id ?? '');
        const caps = (r?.capabilities ?? {}) as {
          contextWindow?: number;
          maxOutput?: number;
          reasoning?: boolean;
          tools?: boolean;
          vision?: boolean;
        };
        const owner = String(r?.owned_by ?? '');
        // "ocz/claude-opus-5" → vendor "ocz"; bare ids fall back to owned_by
        const vendor = id.includes('/') ? id.split('/')[0] : owner || '9router';
        return {
          id,
          name: id,
          description: vendor,
          vendor,
          context: typeof caps.contextWindow === 'number' ? caps.contextWindow : undefined,
          output: typeof caps.maxOutput === 'number' ? caps.maxOutput : undefined,
          reasoning: caps.reasoning === true,
          toolCall: caps.tools === true,
          attachment: caps.vision === true,
        };
      })
      .filter((m) => m.id);

    json(res, 200, { ready: true, reason: '', models });
  } catch {
    if (ctrl.signal.aborted) return;
    json(res, 200, { ready: false, reason: 'gateway_unreachable', models: [] });
  } finally {
    done();
  }
}

/** GET /api/opencode-models → OpenCode's model list (key stays server-side). */
const OPENCODE_MODELS_TTL_MS = 10 * 60 * 1000;
let opencodeModelsCache: { at: number; body: unknown } | null = null;

export async function handleOpenCodeModels(
  req: IncomingMessage,
  res: ServerResponse,
  opencodeKey: string,
): Promise<void> {
  const key = clientKey(req) || opencodeKey;
  if (!key) {
    json(res, 200, { ready: false, reason: 'no_key', models: [] });
    return;
  }
  if (opencodeModelsCache && Date.now() - opencodeModelsCache.at < OPENCODE_MODELS_TTL_MS) {
    json(res, 200, opencodeModelsCache.body);
    return;
  }

  const { ctrl, done } = guard(req, res);
  try {
    const upstream = await fetch(OPENCODE_MODELS_URL, {
      headers: { Authorization: `Bearer ${key}` },
      signal: ctrl.signal,
    });
    const text = await upstream.text().catch(() => '');
    if (!upstream.ok) {
      // 401 = bad key, 403 = no permission — both mean "don't show the list"
      // rather than showing a broken one; the client falls back silently.
      json(res, 200, {
        ready: false,
        reason: upstream.status === 401 ? 'bad_key' : 'upstream_error',
        models: [],
      });
      return;
    }
    let parsed: { data?: unknown[] } = {};
    try {
      parsed = JSON.parse(text || '{}');
    } catch {
      /* ignore */
    }
    const models = (Array.isArray(parsed.data) ? parsed.data : [])
      .map((m) => {
        const r = m as Record<string, unknown>;
        const id = String(r?.id ?? '');
        const limit = (r?.limit ?? {}) as { context?: number; output?: number };
        const caps = (r?.capabilities ?? {}) as {
          reasoning?: { supported?: boolean };
          tools?: { supported?: boolean };
        };
        return {
          id,
          name: String(r?.name ?? id),
          description: typeof r?.description === 'string' ? r.description : undefined,
          context: typeof limit.context === 'number' ? limit.context : undefined,
          output: typeof limit.output === 'number' ? limit.output : undefined,
          reasoning: caps.reasoning?.supported === true,
          toolCall: caps.tools?.supported === true,
          // chat-capable only — skip embeddings/image/video/transcribe entries
          chat: String(r?.type ?? '') === 'chat',
        };
      })
      .filter((m) => m.id && m.chat);

    const body = { ready: true, reason: '', models };
    opencodeModelsCache = { at: Date.now(), body };
    json(res, 200, body);
  } catch {
    if (ctrl.signal.aborted) return;
    json(res, 200, { ready: false, reason: 'network_error', models: [] });
  } finally {
    done();
  }
}

/** GET /api/freemodel-models → FreeModel catalogue (key stays server-side). */
const FREEMODEL_MODELS_TTL_MS = 10 * 60 * 1000;
let freemodelModelsCache: { at: number; key: string; body: unknown } | null = null;

export async function handleFreeModelModels(
  req: IncomingMessage,
  res: ServerResponse,
  freemodelKey: string,
): Promise<void> {
  const key = clientKey(req) || freemodelKey;
  if (!key) {
    json(res, 200, { ready: false, reason: 'no_key', models: [] });
    return;
  }
  if (
    freemodelModelsCache &&
    freemodelModelsCache.key === key &&
    Date.now() - freemodelModelsCache.at < FREEMODEL_MODELS_TTL_MS
  ) {
    json(res, 200, freemodelModelsCache.body);
    return;
  }

  const { ctrl, done } = guard(req, res);
  try {
    const upstream = await fetch(FREEMODEL_MODELS_URL, {
      headers: { Authorization: `Bearer ${key}` },
      signal: ctrl.signal,
    });
    const text = await upstream.text().catch(() => '');
    if (!upstream.ok) {
      // A key without the models:read scope, or a paused key — hide the group
      // instead of showing a broken one; the client falls back silently.
      json(res, 200, {
        ready: false,
        reason: upstream.status === 401 ? 'bad_key' : 'upstream_error',
        models: [],
      });
      return;
    }
    let parsed: { data?: unknown[] } = {};
    try {
      parsed = JSON.parse(text || '{}');
    } catch {
      /* ignore */
    }
    const models = (Array.isArray(parsed.data) ? parsed.data : [])
      .map((m) => {
        const r = (m ?? {}) as Record<string, unknown>;
        const id = String(r.id ?? '');
        const caps = Array.isArray(r.capabilities) ? (r.capabilities as unknown[]) : [];
        const vision = (k: unknown) => Array.isArray(k) && k.includes('image');
        const ctx =
          typeof r.context_window === 'number'
            ? r.context_window
            : typeof r.context_length === 'number'
              ? r.context_length
              : undefined;
        // The catalogue also lists embedding and image entries; only chat
        // models belong in the picker. Ids with no type are kept.
        const type = String(r.type ?? r.modality ?? '');
        const chat = !type || /chat|text/i.test(type);
        return {
          id,
          name: String(r.name ?? id),
          description: typeof r.description === 'string' ? r.description : undefined,
          // 0 means "not stated" in FreeModel's catalogue, not an empty window.
          context: ctx && ctx > 0 ? ctx : undefined,
          output: typeof r.max_output_tokens === 'number' ? r.max_output_tokens : undefined,
          reasoning: r.reasoning === true || caps.includes('reasoning'),
          toolCall: r.tools === true || caps.includes('tools'),
          attachment:
            r.supports_vision === true ||
            vision(r.input_modalities) ||
            vision(r.modalities) ||
            r.vision === true,
          chat,
        };
      })
      .filter((m) => m.id && m.chat)
      .map(({ chat: _chat, ...m }) => m);

    const body = { ready: true, reason: '', models };
    freemodelModelsCache = { at: Date.now(), key, body };
    json(res, 200, body);
  } catch {
    if (ctrl.signal.aborted) return;
    json(res, 200, { ready: false, reason: 'network_error', models: [] });
  } finally {
    done();
  }
}

/** POST /api/stt (multipart) → ElevenLabs speech-to-text. */
export async function handleStt(
  req: IncomingMessage,
  res: ServerResponse,
  apiKey: string,
): Promise<void> {
  if (!apiKey) {
    json(res, 500, { error: '500: ELEVENLABS_API_KEY missing in .env' });
    return;
  }

  // forward the raw multipart body as-is (boundary comes from content-type)
  const body = await readBody(req);
  const contentType = req.headers['content-type'];
  if (!body.length || !contentType) {
    json(res, 400, { error: '400: multipart body required' });
    return;
  }

  const { ctrl, done } = guard(req, res);
  try {
    const upstream = await fetch(ELEVENLABS_STT_URL, {
      method: 'POST',
      headers: { 'xi-api-key': apiKey, 'Content-Type': contentType },
      body: new Uint8Array(body),
      signal: ctrl.signal,
    });
    const text = await upstream.text().catch(() => '');
    res.statusCode = upstream.status;
    res.setHeader('Content-Type', 'application/json');
    res.end(text || JSON.stringify({ error: `${upstream.status}: upstream error` }));
  } catch (err) {
    if (ctrl.signal.aborted) return;
    if (!res.headersSent) {
      json(res, 502, { error: `502: ${String((err as Error)?.message ?? err)}` });
    } else if (!res.writableEnded) {
      res.end();
    }
  } finally {
    done();
  }
}

/** GET /api/voices → account voice list (falls back to client-side built-ins). */
export async function handleVoices(
  req: IncomingMessage,
  res: ServerResponse,
  apiKey: string,
): Promise<void> {
  if (!apiKey) {
    json(res, 200, { ready: false, reason: 'no_key', voices: [] });
    return;
  }

  const { ctrl, done } = guard(req, res);
  try {
    const upstream = await fetch(`${EL_BASE}/voices`, {
      headers: { 'xi-api-key': apiKey },
      signal: ctrl.signal,
    });
    const text = await upstream.text().catch(() => '');
    if (!upstream.ok) {
      // The key exists and TTS works even when voices_read is missing
      // (free-tier keys ship with tts+stt only) — the client then uses its
      // built-in list of free-plan voices instead of an empty one.
      const reason =
        upstream.status === 402
          ? 'paid_plan_required'
          : upstream.status === 401 || upstream.status === 403
            ? 'voices_read_missing'
            : 'upstream_error';
      json(res, 200, { ready: true, source: 'builtin', reason, voices: [] });
      return;
    }
    let parsed: { voices?: unknown[] } = {};
    try {
      parsed = JSON.parse(text || '{}');
    } catch {
      /* ignore */
    }
    const voices = Array.isArray(parsed.voices)
      ? parsed.voices
          .map((v) => ({
            id: String((v as Record<string, unknown>)?.voice_id ?? ''),
            name: String((v as Record<string, unknown>)?.name ?? ''),
            category: String((v as Record<string, unknown>)?.category ?? 'other'),
            labels: (v as Record<string, unknown>)?.labels ?? {},
          }))
          .filter((v) => v.id)
      : [];
    json(res, 200, { ready: true, source: 'api', voices });
  } catch {
    if (ctrl.signal.aborted) return;
    json(res, 200, { ready: false, reason: 'network_error', voices: [] });
  } finally {
    done();
  }
}

/** POST /api/tts → ElevenLabs text-to-speech audio (mp3 bytes streamed back). */
export async function handleTts(
  req: IncomingMessage,
  res: ServerResponse,
  apiKey: string,
): Promise<void> {
  if (!apiKey) {
    json(res, 500, { error: '500: ELEVENLABS_API_KEY missing in .env' });
    return;
  }

  const body = await readBody(req);
  let payload: {
    text?: string;
    voice_id?: string;
    model_id?: string;
    speed?: number;
    stability?: number;
    similarity_boost?: number;
    style?: number;
  } = {};
  try {
    payload = JSON.parse(body.toString('utf8') || '{}');
  } catch {
    json(res, 400, { error: '400: invalid JSON body' });
    return;
  }
  const text = String(payload.text ?? '').slice(0, 5000);
  const voiceId = String(payload.voice_id ?? '').trim();
  if (!text || !voiceId) {
    json(res, 400, { error: '400: text and voice_id are required' });
    return;
  }

  const { ctrl, done } = guard(req, res);
  try {
    const upstream = await fetch(
      `${EL_BASE}/text-to-speech/${voiceId}?output_format=mp3_22050_32`,
      {
        method: 'POST',
        headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          model_id: String(payload.model_id ?? 'eleven_multilingual_v2'),
          voice_settings: {
            stability: Number(payload.stability ?? 0.5),
            similarity_boost: Number(payload.similarity_boost ?? 0.75),
            style: Number(payload.style ?? 0),
            use_speaker_boost: true,
            speed: Number(payload.speed ?? 1),
          },
        }),
        signal: ctrl.signal,
      },
    );

    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => '');
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(detail || 'null');
      } catch {
        parsed = null;
      }
      json(
        res,
        upstream.status,
        parsed ??
          (detail
            ? { error: detail }
            : {
                error: `${upstream.status}: ElevenLabs TTS error${
                  upstream.status === 402 ? ' (paid plan required)' : ''
                }`,
              }),
      );
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    const reader = upstream.body.getReader();
    for (;;) {
      const { done: d, value } = await reader.read();
      if (d) break;
      if (!res.write(Buffer.from(value))) {
        await new Promise<void>((resolve) => res.once('drain', resolve));
      }
    }
    res.end();
  } catch (err) {
    if (ctrl.signal.aborted) return;
    if (!res.headersSent) {
      json(res, 502, { error: `502: ${String((err as Error)?.message ?? err)}` });
    } else if (!res.writableEnded) {
      res.end();
    }
  } finally {
    done();
  }
}

/**
 * POST /api/voice-design → create a generated voice (Voice Design, free tier).
 * Design → generated_voice_id → text-to-voice → voice_id.
 */
export async function handleVoiceDesign(
  req: IncomingMessage,
  res: ServerResponse,
  apiKey: string,
): Promise<void> {
  if (!apiKey) {
    json(res, 500, { error: '500: ELEVENLABS_API_KEY missing in .env' });
    return;
  }

  const body = await readBody(req);
  let payload: { text?: string; description?: string; name?: string } = {};
  try {
    payload = JSON.parse(body.toString('utf8') || '{}');
  } catch {
    json(res, 400, { error: '400: invalid JSON body' });
    return;
  }
  const description = String(payload.description ?? 'Plume assistant voice').slice(0, 300);
  const name = String(payload.name ?? 'Plume Voice').slice(0, 100);
  // Voice Design requires a sample of at least 100 characters.
  const PAD =
    ' Every reply is written from scratch for you, in your own words, at your own pace, with care.';
  let sample = String(payload.text ?? '').trim().slice(0, 1000);
  if (sample && sample.length < 100) sample = (sample + PAD).slice(0, 1000);
  if (!sample) {
    json(res, 400, { error: '400: text is required' });
    return;
  }

  try {
    const designRes = await fetch(`${EL_BASE}/text-to-voice/design`, {
      method: 'POST',
      headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: sample, voice_description: description }),
    });
    const designText = await designRes.text().catch(() => '');
    if (!designRes.ok) {
      json(res, designRes.status, upstreamPayload(designText, {
        error: `${designRes.status}: voice design failed${
          designRes.status === 401 ? ' (key needs voice_generation permission)' : ''
        }`,
      }));
      return;
    }
    let generatedId = '';
    try {
      generatedId = String(JSON.parse(designText || '{}').generated_voice_id ?? '');
    } catch {
      /* ignore */
    }
    if (!generatedId) {
      json(res, 502, { error: '502: no generated_voice_id returned' });
      return;
    }

    const createRes = await fetch(`${EL_BASE}/text-to-voice`, {
      method: 'POST',
      headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        voice_name: name,
        voice_description: description,
        generated_voice_id: generatedId,
      }),
    });
    const createText = await createRes.text().catch(() => '');
    if (!createRes.ok) {
      json(res, createRes.status, upstreamPayload(createText, {
        error: `${createRes.status}: voice creation failed`,
      }));
      return;
    }
    let voiceId = '';
    try {
      voiceId = String(JSON.parse(createText || '{}').voice_id ?? '');
    } catch {
      /* ignore */
    }
    json(res, 200, { voice_id: voiceId, name });
  } catch (err) {
    if (!res.headersSent) {
      json(res, 502, { error: `502: ${String((err as Error)?.message ?? err)}` });
    } else if (!res.writableEnded) {
      res.end();
    }
  }
}
