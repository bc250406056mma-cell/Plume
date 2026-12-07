import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleNineRouterModels } from '../server/handlers.js';

/**
 * Vercel function — GET /api/nine-router-models → 9Router gateway model list.
 * Same handler the Vite dev middleware uses (server/handlers.ts). The gateway
 * URL and key stay server-side; on Vercel the gateway is only reachable if
 * NINE_ROUTER_URL points at a tunnel (e.g. `9router` → Enable Tunnel), so
 * otherwise the handler answers `ready:false` and the picker omits the group.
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
    await handleNineRouterModels(
      req,
      res,
      process.env.NINE_ROUTER_API_KEY ?? '',
      process.env.NINE_ROUTER_URL ?? '',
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
