import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleChat } from '../server/handlers.js';

/**
 * Vercel function — POST /api/chat → OpenRouter (SSE stream).
 * Same handler the Vite dev middleware uses (server/handlers.ts).
 */
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: '405: POST required' }));
    return;
  }
  try {
    await handleChat(
      req,
      res,
      process.env.OPENROUTER_API_KEY ?? '',
      process.env.OLLAMA_API_KEY ?? '',
      process.env.OPENCODE_API_KEY ?? '',
    );
  } catch (err) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: String((err as Error)?.message ?? err) }));
    } else if (!res.writableEnded) {
      res.end();
    }
  }
}
