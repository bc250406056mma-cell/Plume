import * as fs from 'fs';
import { Request, Response } from 'express';
import { WriteFn } from '../providers/adapter.js';
import { PERMISSION_CONFIG } from '../core/config.js';
import { parseArgs, resolveToolName } from '../tools/registry.js';
import { wsResolve } from '../tools/files.js';

// ─── Permission gate (opencode / VS Code Copilot style admin confirmation) ──
// Side-effecting work PAUSES here until the admin answers Allow / Always / Deny.
// The SSE event { permission: { id, tool, input } } opens the dialog;
// POST /api/permission { id, action: 'allow'|'deny'|'always' } resumes it.
// Sensitive tool set + default mode come from .plume/permissions.json.
export const SENSITIVE_TOOLS = new Set(PERMISSION_CONFIG.sensitiveTools);
export const PERMISSION_DEFAULT_MODE = PERMISSION_CONFIG.defaultMode === 'auto' ? 'auto' : 'ask';

const HIGH_RISK_COMMAND = /(?:^|(?:&&|\|\||[;|&])\s*)(?:(?:sudo|command)\s+)*(?:rm\b|del\b|erase\b|rmdir\b|rd\b|remove-item\b|git\s+(?:push\b|clean\b|reset\s+--hard\b|checkout\s+--|restore\b.*--worktree|branch\s+-D\b)|(?:npm|pnpm|yarn)\s+(?:run\s+)?(?:publish|deploy)\b|(?:npx\s+)?(?:vercel|netlify|wrangler|firebase)\s+deploy\b|docker\s+push\b|kubectl\s+(?:apply|delete)\b|terraform\s+(?:apply|destroy)\b|pulumi\s+(?:up|destroy)\b|helm\s+(?:upgrade|install|uninstall)\b)/im;

export interface PermissionRequirement {
  tool: string;
  required: boolean;
  alwaysPrompt: boolean;
}

function existsInWorkspace(filePath: string | undefined): boolean {
  if (!filePath) return false;
  try {
    const resolved = wsResolve(filePath);
    return fs.existsSync(resolved) && !fs.statSync(resolved).isDirectory();
  } catch {
    return false;
  }
}

function isHighRiskCall(tool: string, call: string, args: Record<string, string>): boolean {
  if (tool === 'file_delete' || tool === 'file_move') return true;
  if (tool === 'file_write') return existsInWorkspace(args.path);
  if (tool === 'file_copy') return existsInWorkspace(args.dest || args.to);

  const command = tool === 'git' ? `git ${args.command || ''}` : tool === 'shell' ? args.command || '' : '';
  return Boolean(command && HIGH_RISK_COMMAND.test(command));
}

export function permissionRequirementForCall(
  mode: 'auto' | 'ask',
  call: string,
): PermissionRequirement {
  const first = call.trim().split('\n')[0] || '';
  const splitAt = first.search(/\s/);
  const tool = resolveToolName(splitAt < 0 ? first : first.slice(0, splitAt)).toLowerCase();
  const args = parseArgs(splitAt < 0 ? '' : first.slice(splitAt + 1));
  const alwaysPrompt = isHighRiskCall(tool, call, args);
  return {
    tool,
    required: alwaysPrompt || (mode === 'ask' && SENSITIVE_TOOLS.has(tool)),
    alwaysPrompt,
  };
}

export function fileWriteWouldOverwrite(filePath: string): boolean {
  return existsInWorkspace(filePath);
}

const PERMISSION_TIMEOUT_MS = 120_000;
const alwaysAllowed = new Map<string, Set<string>>(); // userId -> tool names approved for the whole session
const pendingPermissions = new Map<string, { tool: string; userId: string; resolve: (ok: boolean) => void; timer: ReturnType<typeof setTimeout> }>();
let permSeq = 0;

export function requestPermission(write: WriteFn, userId: string | undefined, tool: string, input: string, alwaysPrompt = false): Promise<boolean> {
  const uid = userId || 'default';
  if (!alwaysPrompt && alwaysAllowed.get(uid)?.has(tool)) return Promise.resolve(true);
  const id = `perm_${++permSeq}_${Date.now().toString(36)}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingPermissions.delete(id);
      write(`data: ${JSON.stringify({ permission_expired: { id } })}\n\n`);
      resolve(false);
    }, PERMISSION_TIMEOUT_MS);
    pendingPermissions.set(id, { tool, userId: uid, resolve, timer });
    write(`data: ${JSON.stringify({ permission: { id, tool, input: input.split('\n')[0].slice(0, 500) } })}\n\n`);
  });
}

export function permissionRouteHandler(req: Request, res: Response): void {
  const { id, action } = req.body || {};
  const key = String(id || '');
  const p = pendingPermissions.get(key);
  if (!p) { res.status(404).json({ error: 'No pending permission request (expired or already answered)' }); return; }
  pendingPermissions.delete(key);
  clearTimeout(p.timer);
  if (action === 'always') {
    let s = alwaysAllowed.get(p.userId);
    if (!s) { s = new Set<string>(); alwaysAllowed.set(p.userId, s); }
    s.add(p.tool);
  }
  p.resolve(action !== 'deny');
  res.json({ ok: true, action: action || 'allow' });
}
