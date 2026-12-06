import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const ELEVENLABS_STT_URL = 'https://api.elevenlabs.io/v1/speech-to-text';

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
    ],
    server: {
      port: 3000,
      // Windows: chokidar crashes with EBUSY when dist/ changes mid-build
      watch: { ignored: ['**/dist/**', '**/.git/**', '**/node_modules/**'] },
    },
  };
});
