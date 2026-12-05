import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// ─── .plume/ configuration (project root) ──────────────────────────────────────
// config.json | providers.json | permissions.json | agents.json | commands.json
// Loaded lazily per access is unnecessary — files change rarely; read once at
// startup (restart the backend to pick up edits). Missing file → built-in default.

export const PLUME_ROOT = (() => {
  for (const start of [__dirname, process.cwd()]) {
    let dir = start;
    for (let i = 0; i < 9; i++) {
      if (fs.existsSync(path.join(dir, 'prompts', 'skill.md'))) return dir;
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return '';
})();

function readJson<T>(rel: string, fallback: T): T {
  if (!PLUME_ROOT) return fallback;
  try {
    const raw = fs.readFileSync(path.join(PLUME_ROOT, rel), 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? { ...fallback, ...parsed } : fallback;
  } catch { return fallback; }
}

interface PlumeConfig { name: string; defaultMode: string; language: string; commandPrefix: string; runLogs: string }
interface PermissionConfig { defaultMode: string; sensitiveTools: string[] }
interface AgentsConfig { roles: string[] }
interface CommandsConfig { available: string[] }
interface ProvidersConfig { order: string[] }

export const PLUME_CONFIG: PlumeConfig = readJson<PlumeConfig>('.plume/config.json', {
  name: 'Plume', defaultMode: 'chat', language: 'en', commandPrefix: '/', runLogs: '.plume-runs/sessions',
});

// Session/run logs must never land in the user's project - they show up as
// thousands of untracked files in that repo's git status. Root them at the
// Plume install dir instead (fallback: the user home folder).
export const RUN_LOGS_DIR = path.join(PLUME_ROOT || os.homedir(), PLUME_CONFIG.runLogs || '.plume-runs/sessions');

export const PROVIDER_ORDER: string[] =
  readJson<ProvidersConfig>('.plume/providers.json', { order: [] }).order ||
  [];

export const PERMISSION_CONFIG: PermissionConfig = readJson<PermissionConfig>('.plume/permissions.json', {
  defaultMode: 'auto', sensitiveTools: ['shell', 'file_write', 'file_edit', 'file_delete', 'file_move'],
});

export const AGENT_ROLES: string[] =
  readJson<AgentsConfig>('.plume/agents.json', { roles: [] }).roles ||
  [];

export const COMMANDS_AVAILABLE: string[] =
  readJson<CommandsConfig>('.plume/commands.json', { available: [] }).available ||
  [];

if (!PROVIDER_ORDER.length) PROVIDER_ORDER.push('ollama-cloud', 'openrouter', 'groq', 'gemini', 'ollama', 'opencode');
if (!AGENT_ROLES.length) AGENT_ROLES.push('architect', 'planner', 'coder', 'debugger', 'tester', 'reviewer', 'researcher');
if (!COMMANDS_AVAILABLE.length) COMMANDS_AVAILABLE.push('init', 'plan', 'code', 'fix', 'test', 'review', 'refactor');
