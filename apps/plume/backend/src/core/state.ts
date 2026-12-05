import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_WORKSPACE_ROOT = path.resolve(__dirname, '../../../../..');
// Workspace root = folder selected in the app (Open Folder / project).
// Mutable at runtime (POST /api/workspace/root) + persisted across restarts.
// The backend-local .workspace-root resolves identically from src/core and dist/core.
const WS_ROOT_FILE = path.resolve(__dirname, '..', '..', '.workspace-root');

let WORKSPACE_ROOT = (() => {
  try {
    const saved = fs.readFileSync(WS_ROOT_FILE, 'utf8').trim();
    if (saved && fs.existsSync(saved) && fs.statSync(saved).isDirectory()) return saved;
  } catch { /* no saved root yet */ }
  return process.env.WORKSPACE_ROOT || DEFAULT_WORKSPACE_ROOT;
})();

export function getWorkspaceRoot(): string {
  return WORKSPACE_ROOT;
}

export function setWorkspaceRoot(p: string): boolean {
  try {
    const r = path.resolve(String(p || '').trim());
    if (!r || !fs.existsSync(r) || !fs.statSync(r).isDirectory()) return false;
    WORKSPACE_ROOT = r;
    try { fs.writeFileSync(WS_ROOT_FILE, r, 'utf8'); } catch { /* ignore */ }
    return true;
  } catch { return false; }
}
