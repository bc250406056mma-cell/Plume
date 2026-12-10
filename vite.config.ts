import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  handleChat,
  handleFreeModelModels,
  handleNineRouterModels,
  handleOpenCodeModels,
  handleStt,
  handleTts,
  handleVoiceDesign,
  handleVoices,
} from './server/handlers';

type ApiHandler = (
  req: IncomingMessage,
  res: ServerResponse,
  apiKey: string,
) => Promise<void>;

type Route = {
  path: string;
  method?: 'GET' | 'POST';
  /** Which env var authorises this route (keys never reach the browser). */
  key: string;
  run: ApiHandler;
};

/**
 * Dev-only /api middleware. The same handlers ship as Vercel functions in
 * api/*.ts, so local dev and the deployed site behave identically.
 */
function apiPlugin(routes: Route[]): Plugin {
  return {
    name: 'plume-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        const route = routes.find(
          (r) => r.path === path && (!r.method || r.method === req.method),
        );
        if (!route) {
          next();
          return;
        }
        route.run(req, res, route.key).catch((err) => {
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
          }
          if (!res.writableEnded) {
            res.end(JSON.stringify({ error: String(err?.message ?? err) }));
          }
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const openrouter = env.OPENROUTER_API_KEY ?? '';
  const ollama = env.OLLAMA_API_KEY ?? '';
  const opencode = env.OPENCODE_API_KEY ?? '';
  const freemodel =
    env.FREEMODEL_API_KEY ??
    env.FREEMODEL_API_KEY_DEFAULT ??
    env.FREEMODEL_API_KEY_FREE_TIER ??
    '';
  const nineRouter = env.NINE_ROUTER_API_KEY ?? '';
  const nineRouterUrl = env.NINE_ROUTER_URL ?? '';
  const elevenlabs = env.ELEVENLABS_API_KEY ?? '';
  return {
    plugins: [
      react(),
      apiPlugin([
        {
          path: '/api/chat',
          method: 'POST',
          key: openrouter,
          run: (req, res) =>
            handleChat(req, res, {
              openrouter,
              ollama,
              opencode,
              freemodel,
              nineRouter,
              nineRouterUrl,
            }),
        },
        {
          path: '/api/nine-router-models',
          method: 'GET',
          key: nineRouter,
          run: (req, res) =>
            handleNineRouterModels(req, res, nineRouter, nineRouterUrl),
        },
        {
          path: '/api/opencode-models',
          method: 'GET',
          key: opencode,
          run: (req, res) => handleOpenCodeModels(req, res, opencode),
        },
        {
          path: '/api/freemodel-models',
          method: 'GET',
          key: freemodel,
          run: (req, res) => handleFreeModelModels(req, res, freemodel),
        },
        { path: '/api/stt', method: 'POST', key: elevenlabs, run: handleStt },
        { path: '/api/voices', method: 'GET', key: elevenlabs, run: handleVoices },
        { path: '/api/tts', method: 'POST', key: elevenlabs, run: handleTts },
        {
          path: '/api/voice-design',
          method: 'POST',
          key: elevenlabs,
          run: handleVoiceDesign,
        },
      ]),
    ],
    server: {
      port: 3000,
      // Windows: chokidar crashes with EBUSY when dist/ changes mid-build
      watch: { ignored: ['**/dist/**', '**/.git/**', '**/node_modules/**'] },
    },
  };
});
