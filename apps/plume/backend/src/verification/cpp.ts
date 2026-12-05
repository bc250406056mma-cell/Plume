import * as fs from 'fs';
import * as path from 'path';
import { createRequire } from 'module';
import { Request, Response } from 'express';
import { RUN_LOGS_DIR } from '../core/config.js';

const require = createRequire(import.meta.url);
// ─── C++ Compile & Run (MSYS2 MinGW g++) ───────────────────
export const GPP = 'C:\\msys64\\mingw64\\bin\\g++.exe';
export const CPP_ENV = { ...process.env, PATH: `C:\\msys64\\mingw64\\bin;C:\\msys64\\usr\\bin;${process.env.PATH || ''}` };

export function runCommand(cmd: string, args: string[], timeoutMs: number): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const { spawn } = require('child_process');
    const child = spawn(cmd, args, { windowsHide: true, env: CPP_ENV });
    let stdout = '', stderr = '';
    const killTimer = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} }, timeoutMs);
    child.stdout.on('data', (d: any) => { stdout += d.toString(); if (stdout.length > 20000) { try { child.kill('SIGKILL'); } catch {} } });
    child.stderr.on('data', (d: any) => { stderr += d.toString(); if (stderr.length > 20000) { try { child.kill('SIGKILL'); } catch {} } });
    child.on('error', (e: any) => resolve({ code: -1, stdout, stderr: e.message }));
    child.on('close', (code: number | null) => { clearTimeout(killTimer); resolve({ code: code ?? -1, stdout, stderr }); });
  });
}

export async function runCppHandler(req: Request, res: Response): Promise<void> {
  const { code, filename } = req.body || {};
  if (typeof code !== 'string' || !code.trim()) { res.status(400).json({ error: 'No code provided' }); return; }
  const dir = path.join(RUN_LOGS_DIR, 'cpp');
  fs.mkdirSync(dir, { recursive: true });
  const safe = (filename || 'program.cpp').replace(/[^a-zA-Z0-9._-]/g, '_');
  const src = path.join(dir, safe);
  const exe = src.replace(/\.(cpp|cc|cxx|c\+\+|c)$/i, '.exe');
  try {
    fs.writeFileSync(src, code, 'utf-8');
    const compile = await runCommand(GPP, ['-std=c++17', '-O2', '-o', exe, src], 25000);
    if (compile.code !== 0) {
      fs.unlinkSync(src);
      res.json({ compiled: false, compileError: compile.stderr || compile.stdout || 'Compilation failed' });
      return;
    }
    const run = await runCommand(exe, [], 10000);
    try { fs.unlinkSync(src); } catch {}
    try { fs.unlinkSync(exe); } catch {}
    res.json({ compiled: true, exitCode: run.code, stdout: run.stdout, stderr: run.stderr });
  } catch (e: any) {
    try { fs.unlinkSync(src); } catch {}
    res.json({ compiled: false, compileError: e.message });
  }
}
