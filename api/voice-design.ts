import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleVoiceDesign } from '../server/handlers.js';

/** Vercel function — POST /api/voice-design → ElevenLabs Voice Design. */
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
    await handleVoiceDesign(req, res, process.env.ELEVENLABS_API_KEY ?? '');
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
