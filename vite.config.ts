import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const ELEVENLABS_STT_URL = 'https://api.elevenlabs.io/v1/speech-to-text';
const EL_BASE = 'https://api.elevenlabs.io/v1';

/**
 * Dev-only proxy: POST /api/chat → OpenRouter (streaming SSE).
 * Keeps OPENROUTER_API_KEY server-side; the browser never sees it.
 */
function chatApiPlugin(apiKey: string): Plugin {
  return {
    name: 'plume-chat-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        if (req.method !== 'POST' || path !== '/api/chat') {
          next();
          return;
        }
        handleChat(req, res, apiKey).catch((err) => {
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
          }
          res.end(JSON.stringify({ error: String(err?.message ?? err) }));
        });
      });
    },
  };
}

/**
 * Dev-only proxy: POST /api/stt (multipart) → ElevenLabs speech-to-text.
 * Keeps ELEVENLABS_API_KEY server-side; the browser never sees it.
 */
function sttApiPlugin(apiKey: string): Plugin {
  return {
    name: 'plume-stt-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        if (req.method !== 'POST' || path !== '/api/stt') {
          next();
          return;
        }
        handleStt(req, res, apiKey).catch((err) => {
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
          }
          res.end(JSON.stringify({ error: String(err?.message ?? err) }));
        });
      });
    },
  };
}

async function handleStt(
  req: IncomingMessage,
  res: ServerResponse,
  apiKey: string,
): Promise<void> {
  if (!apiKey) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: '500: ELEVENLABS_API_KEY missing in .env' }));
    return;
  }

  // forward the raw multipart body as-is (boundary comes from content-type)
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const body = Buffer.concat(chunks);
  const contentType = req.headers['content-type'];
  if (!body.length || !contentType) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: '400: multipart body required' }));
    return;
  }

  const ctrl = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) ctrl.abort();
  };
  req.on('close', onClose);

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
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: `502: ${String(err?.message ?? err)}` }));
    } else {
      res.end();
    }
  } finally {
    req.off('close', onClose);
  }
}

/**
 * Dev-only proxy: GET /api/voices, POST /api/tts, POST /api/voice-design
 * → ElevenLabs. Keeps ELEVENLABS_API_KEY server-side.
 */
function voiceApiPlugin(apiKey: string): Plugin {
  return {
    name: 'plume-voice-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        if (path !== '/api/voices' && path !== '/api/tts' && path !== '/api/voice-design') {
          next();
          return;
        }
        if (!apiKey) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: '500: ELEVENLABS_API_KEY missing in .env' }));
          return;
        }
        const run =
          path === '/api/voices'
            ? handleVoices(req, res, apiKey)
            : path === '/api/tts'
              ? handleTts(req, res, apiKey)
              : handleVoiceDesign(req, res, apiKey);
        run.catch((err) => {
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
          }
          res.end(JSON.stringify({ error: String(err?.message ?? err) }));
        });
      });
    },
  };
}

/** GET /api/voices → account voice list (falls back to client-side built-ins). */
async function handleVoices(
  req: IncomingMessage,
  res: ServerResponse,
  apiKey: string,
): Promise<void> {
  const reply = (payload: Record<string, unknown>) => {
    if (res.headersSent) return;
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(payload));
  };

  if (!apiKey) {
    reply({ ready: false, reason: 'no_key', voices: [] });
    return;
  }

  const ctrl = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) ctrl.abort();
  };
  req.on('close', onClose);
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
      reply({ ready: true, source: 'builtin', reason, voices: [] });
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
    reply({ ready: true, source: 'api', voices });
  } catch (err) {
    if (ctrl.signal.aborted) return;
    reply({ ready: false, reason: 'network_error', voices: [] });
  } finally {
    req.off('close', onClose);
  }
}

/** POST /api/tts → ElevenLabs text-to-speech audio (mp3 bytes streamed back). */
async function handleTts(
  req: IncomingMessage,
  res: ServerResponse,
  apiKey: string,
): Promise<void> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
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
    payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: '400: invalid JSON body' }));
    return;
  }
  const text = String(payload.text ?? '').slice(0, 5000);
  const voiceId = String(payload.voice_id ?? '').trim();
  if (!text || !voiceId) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: '400: text and voice_id are required' }));
    return;
  }

  const ctrl = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) ctrl.abort();
  };
  req.on('close', onClose);

  try {
    const upstream = await fetch(`${EL_BASE}/text-to-speech/${voiceId}?output_format=mp3_22050_32`, {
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
    });

    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => '');
      res.statusCode = upstream.status;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        detail ||
          JSON.stringify({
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
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(Buffer.from(value))) {
        await new Promise<void>((resolve) => res.once('drain', resolve));
      }
    }
    res.end();
  } catch (err) {
    if (ctrl.signal.aborted) return;
    if (!res.headersSent) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: `502: ${String(err?.message ?? err)}` }));
    } else {
      res.end();
    }
  } finally {
    req.off('close', onClose);
  }
}

/**
 * POST /api/voice-design → create a generated voice (Voice Design, free tier).
 * Design → generated_voice_id → text-to-voice → voice_id.
 */
async function handleVoiceDesign(
  req: IncomingMessage,
  res: ServerResponse,
  apiKey: string,
): Promise<void> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  let payload: { text?: string; description?: string; name?: string } = {};
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: '400: invalid JSON body' }));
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
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: '400: text is required' }));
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
      res.statusCode = designRes.status;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        designText ||
          JSON.stringify({
            error: `${designRes.status}: voice design failed${
              designRes.status === 401 ? ' (key needs voice_generation permission)' : ''
            }`,
          }),
      );
      return;
    }
    let generatedId = '';
    try {
      generatedId = String(JSON.parse(designText || '{}').generated_voice_id ?? '');
    } catch {
      /* ignore */
    }
    if (!generatedId) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: '502: no generated_voice_id returned' }));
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
      res.statusCode = createRes.status;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        createText ||
          JSON.stringify({ error: `${createRes.status}: voice creation failed` }),
      );
      return;
    }
    let voiceId = '';
    try {
      voiceId = String(JSON.parse(createText || '{}').voice_id ?? '');
    } catch {
      /* ignore */
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ voice_id: voiceId, name }));
  } catch (err) {
    if (!res.headersSent) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: `502: ${String(err?.message ?? err)}` }));
    } else {
      res.end();
    }
  }
}

async function handleChat(
  req: IncomingMessage,
  res: ServerResponse,
  apiKey: string,
): Promise<void> {
  if (!apiKey) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: '500: OPENROUTER_API_KEY missing in .env' }));
    return;
  }

  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  let payload: { model?: string; messages?: unknown } = {};
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: '400: invalid JSON body' }));
    return;
  }
  if (!payload.model || !Array.isArray(payload.messages)) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: '400: model and messages are required' }));
    return;
  }

  const ctrl = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) ctrl.abort();
  };
  req.on('close', onClose);

  try {
    const upstream = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://localhost:3000',
        'X-Title': 'Plume',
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
      res.statusCode = upstream.status;
      res.setHeader('Content-Type', 'application/json');
      res.end(text || JSON.stringify({ error: `${upstream.status}: upstream error` }));
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const reader = upstream.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(Buffer.from(value))) {
        await new Promise<void>((resolve) => res.once('drain', resolve));
      }
    }
    res.end();
  } catch (err) {
    if (ctrl.signal.aborted) return; // client went away — not an error
    if (!res.headersSent) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: `502: ${String(err?.message ?? err)}` }));
    } else {
      res.end();
    }
  } finally {
    req.off('close', onClose);
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [
      react(),
      chatApiPlugin(env.OPENROUTER_API_KEY ?? ''),
      sttApiPlugin(env.ELEVENLABS_API_KEY ?? ''),
      voiceApiPlugin(env.ELEVENLABS_API_KEY ?? ''),
    ],
    server: {
      port: 3000,
      // Windows: chokidar crashes with EBUSY when dist/ changes mid-build
      watch: { ignored: ['**/dist/**', '**/.git/**', '**/node_modules/**'] },
    },
  };
});
