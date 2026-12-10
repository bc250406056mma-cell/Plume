import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleFreeModelModels } from '../server/handlers.js';

/**
 * Vercel function — GET /api/freemodel-models → FreeModel model list.
 * Same handler the Vite dev middleware uses (server/handlers.ts); the
 * FREEMODEL_API_KEY stays on the server, the browser only sees the list.
 */
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: '405: GET required' }));
    return;
  }
  try {
    await handleFreeModelModels(
      req,
      res,
      process.env.FREEMODEL_API_KEY ??
        process.env.FREEMODEL_API_KEY_DEFAULT ??
        process.env.FREEMODEL_API_KEY_FREE_TIER ??
        '',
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
