import * as fs from 'fs';
import * as path from 'path';
import { getWorkspaceRoot } from '../core/state.js';

// Relative tool paths resolve inside the folder selected in the root (root is mutable).
// Throws on an empty path or anything outside the workspace: every caller here is
// already wrapped in try/catch, so containment is enforced uniformly instead of
// letting an agent read/write/delete arbitrary paths on the machine.
export function wsResolve(fp: string): string {
  const root = path.resolve(getWorkspaceRoot());
  const raw = typeof fp === 'string' ? fp.trim() : '';
  if (!raw) throw new Error('missing path - pass a file or folder path ("." is the workspace root)');
  const target = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(root, raw);
  const rel = path.relative(root, target);
  // path.relative (not startsWith) is case-insensitive on Windows and cannot be
  // fooled by a sibling dir sharing the root's prefix (D:\Worm-GT vs D:\Worm-GPT).
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`path is outside the workspace: ${target} (workspace root is ${root})`);
  }
  return target;
}

// The workspace root itself is a legal read target but never a legal write/delete
// target - deleting it would wipe the whole project.
function assertNotRoot(r: string, what: string): string {
  if (path.resolve(r) === path.resolve(getWorkspaceRoot())) {
    throw new Error(`refusing to ${what} the workspace root itself - name a file or subfolder`);
  }
  return r;
}

export function readFile(fp: string): string {
  try {
    const r = wsResolve(fp);
    if (!fs.existsSync(r)) return 'File not found: ' + fp;
    if (fs.statSync(r).isDirectory()) return 'Is directory: ' + fp;
    return fs.readFileSync(r, 'utf-8');
  } catch (e: any) { return 'Error: ' + e.message; }
}
export function writeFile(fp: string, content: string): string {
  try {
    const r = assertNotRoot(wsResolve(fp), 'write');
    // content arrives already unescaped from parseArgs (or raw from the
    // multi-line fallback) - unescaping again here corrupted C:\new into a newline.
    fs.mkdirSync(path.dirname(r), { recursive: true });
    fs.writeFileSync(r, content, 'utf-8');
    return 'Written: ' + fp + ' (' + Buffer.byteLength(content, 'utf-8') + ' bytes)';
  } catch (e: any) { return 'Error: ' + e.message; }
}

export function listDir(dp: string): string {
  try {
    const r = wsResolve(dp);
    if (!fs.existsSync(r)) return 'Not found: ' + dp;
    const items = fs.readdirSync(r, { withFileTypes: true });
    const CAP = 500;
    const shown = items.slice(0, CAP);
    const lines = shown.map(i => (i.isDirectory() ? '[DIR] ' : '      ') + i.name);
    if (items.length > CAP) lines.push(`… ${items.length - CAP} more entries (of ${items.length}) - narrow with file_search path="<subfolder>" pattern="..."`);
    return lines.join('\n');
  } catch (e: any) { return 'Error: ' + e.message; }
}

export function editFile(fp: string, old: string, nw: string): string {
  try {
    const r = assertNotRoot(wsResolve(fp), 'edit');
    if (!fs.existsSync(r)) return 'Not found: ' + fp;
    if (!old) return 'Error: file_edit has no old text to replace - provide old=... new=... (or old text, ---NEW---, new text).';
    if (nw === undefined || nw === null) return 'Error: file_edit has no new text - provide new=... (use new="" only to delete the matched text).';
    const c = fs.readFileSync(r, 'utf-8');
    if (!c.includes(old)) return 'Text not found in ' + fp + ' — read the file again and match its exact current content (including indentation).';
    const count = c.split(old).length - 1;
    fs.writeFileSync(r, c.split(old).join(nw), 'utf-8');
    return 'Edited: ' + fp + ' (' + count + ' replacements)';
  } catch (e: any) { return 'Error: ' + e.message; }
}

export const AGENT_IGNORE = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.cache', 'coverage', '__pycache__', '.venv', 'venv', 'target', '.vite', '.turbo', 'conversations', '.plume-runs', 'src-tauri']);

export function matchGlob(name: string, pattern: string): boolean {
  const esc = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp('^' + esc + '$', 'i').test(name);
}

export function fileSearch(rootRel: string, pattern: string, maxResults = 200): string {
  try {
    if (!pattern || !pattern.trim()) return 'Error: file_search requires pattern="..." (e.g. pattern="*.ts" or pattern="App.tsx")';
    const root = wsResolve(rootRel || '.');
    if (!fs.existsSync(root)) return 'Not found: ' + rootRel;
    const hits: string[] = [];
    let scanErrors = 0;
    const walk = (dir: string) => {
      if (hits.length >= maxResults) return;
      let items: import('fs').Dirent[];
      try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { scanErrors++; return; }
      for (const it of items) {
        if (hits.length >= maxResults) return;
        if (it.isDirectory()) {
          if (AGENT_IGNORE.has(it.name) || it.name.startsWith('.')) continue;
          walk(path.join(dir, it.name));
        } else if (matchGlob(it.name, pattern) || matchGlob(path.relative(root, path.join(dir, it.name)).replace(/\\/g, '/'), pattern)) {
          hits.push(path.relative(root, path.join(dir, it.name)).replace(/\\/g, '/'));
        }
      }
    };
    if (fs.statSync(root).isDirectory()) walk(root);
    else if (matchGlob(path.basename(root), pattern)) hits.push(path.basename(root));
    if (hits.length === 0) return 'No files matching "' + pattern + '" under ' + (rootRel || 'workspace') + (scanErrors ? ` (${scanErrors} folders could not be read)` : '');
    return hits.join('\n')
      + (hits.length >= maxResults ? '\n… truncated at ' + maxResults : '')
      + (scanErrors ? `\n(${scanErrors} folders could not be read - skipped)` : '');
  } catch (e: any) { return 'Error: ' + e.message; }
}

export function contentSearch(rootRel: string, pattern: string, maxHits = 100): string {
  try {
    if (!pattern) return 'Error: search requires pattern="..."';
    const root = wsResolve(rootRel || '.');
    if (!fs.existsSync(root)) return 'Not found: ' + rootRel;
    let re: RegExp;
    try { re = new RegExp(pattern, 'i'); } catch { re = null as any; }
    if (!re) {
      const esc = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      re = new RegExp(esc, 'i');
    }
    const out: string[] = [];
    let scanErrors = 0;
    const walk = (dir: string) => {
      if (out.length >= maxHits) return;
      let items: import('fs').Dirent[];
      try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { scanErrors++; return; }
      for (const it of items) {
        if (out.length >= maxHits) return;
        const full = path.join(dir, it.name);
        if (it.isDirectory()) {
          if (AGENT_IGNORE.has(it.name) || it.name.startsWith('.')) continue;
          walk(full);
          continue;
        }
        if (!it.isFile()) continue;
        const ext = path.extname(it.name).toLowerCase();
        if (!['.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.py', '.html', '.css', '.scss', '.yml', '.yaml', '.toml', '.env', '.txt', '.sh', '.ps1', '.sql', '.go', '.rs', '.java', '.cpp', '.c', '.h', '.cs', '.rb', '.php', '.vue', '.svelte'].includes(ext) && !it.name.includes('.')) continue;
        let stat: fs.Stats;
        try { stat = fs.statSync(full); } catch { continue; }
        if (stat.size > 512 * 1024) continue;
        let text: string;
        try { text = fs.readFileSync(full, 'utf-8'); } catch { continue; }
        const lines = text.split(/\r?\n/);
        for (let i = 0; i < lines.length && out.length < maxHits; i++) {
          if (re.test(lines[i])) {
            const rel = path.relative(getWorkspaceRoot(), full).replace(/\\/g, '/');
            out.push(`${rel}:${i + 1}: ${lines[i].trim().slice(0, 200)}`);
          }
        }
      }
    };
    if (fs.statSync(root).isDirectory()) walk(root);
    else {
      try {
        const text = fs.readFileSync(root, 'utf-8');
        text.split(/\r?\n/).forEach((line, i) => {
          if (out.length < maxHits && re.test(line)) out.push(`${path.basename(root)}:${i + 1}: ${line.trim().slice(0, 200)}`);
        });
      } catch (e: any) { return 'Error: could not read ' + rootRel + ' - ' + e.message; }
    }
    const note = scanErrors ? `\n(${scanErrors} folders could not be read - skipped)` : '';
    if (out.length === 0) return 'No matches for "' + pattern + '"' + note;
    return out.join('\n') + (out.length >= maxHits ? '\n… truncated at ' + maxHits : '') + note;
  } catch (e: any) { return 'Error: ' + e.message; }
}

export function deletePath(fp: string): string {
  try {
    const r = assertNotRoot(wsResolve(fp), 'delete');
    if (!fs.existsSync(r)) return 'Not found: ' + fp;
    if (fs.statSync(r).isDirectory()) {
      fs.rmSync(r, { recursive: true, force: true });
      return 'Deleted directory: ' + fp;
    }
    fs.unlinkSync(r);
    return 'Deleted: ' + fp;
  } catch (e: any) { return 'Error: ' + e.message; }
}

export function movePath(src: string, dest: string): string {
  try {
    const s = assertNotRoot(wsResolve(src), 'move');
    const d = assertNotRoot(wsResolve(dest), 'move onto');
    if (!fs.existsSync(s)) return 'Not found: ' + src;
    fs.mkdirSync(path.dirname(d), { recursive: true });
    fs.renameSync(s, d);
    return 'Moved: ' + src + ' → ' + dest;
  } catch (e: any) {
    try {
      const s = wsResolve(src);
      const d = wsResolve(dest);
      if (fs.statSync(s).isDirectory()) {
        fs.cpSync(s, d, { recursive: true });
        fs.rmSync(s, { recursive: true, force: true });
      } else {
        fs.copyFileSync(s, d);
        fs.unlinkSync(s);
      }
      return 'Moved: ' + src + ' → ' + dest;
    } catch (e2: any) { return 'Error: ' + (e2.message || e.message); }
  }
}

export function copyPath(src: string, dest: string): string {
  try {
    const s = assertNotRoot(wsResolve(src), 'copy');
    const d = assertNotRoot(wsResolve(dest), 'copy onto');
    if (!fs.existsSync(s)) return 'Not found: ' + src;
    fs.mkdirSync(path.dirname(d), { recursive: true });
    if (fs.statSync(s).isDirectory()) fs.cpSync(s, d, { recursive: true });
    else fs.copyFileSync(s, d);
    return 'Copied: ' + src + ' → ' + dest;
  } catch (e: any) { return 'Error: ' + e.message; }
}

export function fileInfo(fp: string): string {
  try {
    const r = wsResolve(fp);
    if (!fs.existsSync(r)) return 'Not found: ' + fp;
    const st = fs.statSync(r);
    const lines = [
      'path: ' + r,
      'type: ' + (st.isDirectory() ? 'directory' : 'file'),
      'size: ' + st.size + ' bytes',
      'modified: ' + new Date(st.mtime).toISOString(),
    ];
    if (st.isFile() && st.size <= 200 * 1024) {
      const ext = path.extname(r).toLowerCase();
      if (['.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.py', '.html', '.css', '.txt', '.yml', '.yaml', '.toml'].includes(ext)) {
        const text = fs.readFileSync(r, 'utf-8');
        lines.push('lines: ' + text.split(/\r?\n/).length);
        lines.push('preview:\n' + text.split(/\r?\n/).slice(0, 40).join('\n'));
      }
    } else if (st.isDirectory()) {
      try {
        const names = fs.readdirSync(r).slice(0, 50);
        lines.push('entries (' + fs.readdirSync(r).length + '): ' + names.join(', '));
      } catch {}
    }
    return lines.join('\n');
  } catch (e: any) { return 'Error: ' + e.message; }
}
