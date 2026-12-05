import { execFile } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import { getWorkspaceRoot } from '../core/state.js';
import { findDangerousCommand } from './dangerous.js';

// ─── Tool Execution ────────────────────────────────────────
export const execFileAsync = promisify(execFile);

// safe.directory must name the directory that holds .git - walk up from a
// subdirectory so git commands run inside src/ still pass the check.
function repoRootOf(start: string): string {
  let dir = start;
  for (let i = 0; i < 40; i++) {
    try {
      if (fs.existsSync(path.join(dir, '.git'))) return dir;
    } catch { /* keep walking */ }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return start;
}

// Git 2.35.2+ refuses repos whose files are owned by another Windows SID
// ("detached dubious ownership" - common for folders copied from another
// machine). Pass safe.directory via GIT_CONFIG_* env vars: unlike `-c
// "safe.directory=..."` this survives cmd.exe/PowerShell quote mangling and
// also covers nested shells in a single command chain.
export function gitTrustEnv(root?: string, base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const candidates = [root, getWorkspaceRoot()].filter(Boolean) as string[];
  const targets = new Set<string>();
  for (const r of candidates) {
    try {
      const norm = repoRootOf(String(r)).replace(/\\/g, '/').replace(/\/+$/, '');
      if (norm) targets.add(norm);
    } catch { /* ignore bad path */ }
  }
  if (!targets.size) return base;

  const env: NodeJS.ProcessEnv = { ...base };
  let count = Number(base.GIT_CONFIG_COUNT) || 0;
  if (!Number.isFinite(count) || count < 0) count = 0;
  for (const t of targets) {
    env[`GIT_CONFIG_KEY_${count}`] = 'safe.directory';
    env[`GIT_CONFIG_VALUE_${count}`] = t;
    count++;
  }
  env.GIT_CONFIG_COUNT = String(count);
  return env;
}

// Result of a shell run: the agent and the terminal both need the real exit
// code (a plain string can't tell "empty success" from "failed silently").
export interface ShellResult {
  output: string;
  exitCode: number;
}

export async function runShellDetailed(command: string): Promise<ShellResult> {
  try {
    const blocked = findDangerousCommand(command);
    if (blocked) {
      return { output: `Error: Dangerous command blocked (${blocked})`, exitCode: 1 };
    }
    const isWindows = process.platform === 'win32';
    const shellPath = isWindows ? (process.env.ComSpec || 'cmd.exe') : '/bin/bash';
    const args = isWindows ? ['/d', '/s', '/c', command] : ['-c', command];
    try {
      const { stdout, stderr } = await execFileAsync(shellPath, args, {
        timeout: 240000,
        maxBuffer: 10 * 1024 * 1024,
        windowsHide: true,
        encoding: 'utf-8',
        cwd: getWorkspaceRoot(),
        env: gitTrustEnv()
      });
      return { output: ((stdout || '') + (stderr || '')).trim() || '(no output)', exitCode: 0 };
    } catch (e: any) {
      const output = [e.stdout, e.stderr, e.message].filter(Boolean).join('\n').trim();
      const exitCode = typeof e.status === 'number' ? e.status : 1;
      return { output: output || `Command failed with no output (exit ${exitCode})`, exitCode };
    }
  } catch (e: any) {
    return { output: 'Error: ' + (e.message || 'command failed'), exitCode: 1 };
  }
}

// Back-compat string wrapper (github/web helpers and older callers).
export async function runShell(command: string): Promise<string> {
  return (await runShellDetailed(command)).output;
}
