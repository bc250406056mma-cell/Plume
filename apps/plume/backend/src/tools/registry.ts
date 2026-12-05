import * as fs from 'fs';
import * as path from 'path';
import { getWorkspaceRoot } from '../core/state.js';

// Args that hold filesystem paths. Windows paths legitimately contain sequences
// like \n (\new) and \t (\tools) - those must NOT be turned into control chars.
const PATH_ARG_KEYS = new Set(['path', 'src', 'dest', 'from', 'to', 'file', 'dir', 'directory', 'target', 'root', 'filepath']);

const UNESCAPE_MAP: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"' };

// Single-pass unescape. `\\` is part of the same alternation, so input "\\n"
// (escaped backslash + n) collapses to a literal \n and input "\n" becomes a
// newline - running the replaces sequentially (the old code) corrupted both.
function unescapeText(v: string): string {
  return v.replace(/\\(n|t|r|\\|")/g, (_m, k: string) => UNESCAPE_MAP[k] ?? '\\' + k);
}
function unescapePath(v: string): string {
  return v.replace(/\\(\\|")/g, (_m, k: string) => k);
}
function unescapeArg(key: string, v: string): string {
  return PATH_ARG_KEYS.has(key) ? unescapePath(v) : unescapeText(v);
}

const KEY_CHAR = /[A-Za-z0-9_]/;

// Quote-aware key="value" scanner. The old regex stopped at the first raw
// quote, so `command="node -e "x""` silently lost everything after `x`.
// This one prefers a closing quote that ends the string or is followed by the
// next `key=`, and only then treats it as a value terminator.
export function parseArgs(argsStr: string): Record<string, string> {
  const args: Record<string, string> = {};
  const s = argsStr || '';
  const n = s.length;
  let i = 0;
  while (i < n) {
    while (i < n && !/[A-Za-z_]/.test(s[i])) i++;
    if (i >= n) break;
    let j = i;
    while (j < n && KEY_CHAR.test(s[j])) j++;
    const key = s.slice(i, j);
    let k = j;
    while (k < n && /\s/.test(s[k])) k++;
    if (s[k] !== '=') { i = j; continue; }
    k++;
    if (s[k] !== '"') {
      let e = k;
      while (e < n && !/\s/.test(s[e])) e++;
      if (e > k) args[key] = unescapeArg(key, s.slice(k, e));
      i = e;
      continue;
    }
    k++;
    let close = -1;
    for (let p = k; p < n; p++) {
      if (s[p] === '\\' && p + 1 < n) { p++; continue; }
      if (s[p] !== '"') continue;
      let q = p + 1;
      while (q < n && /\s/.test(s[q])) q++;
      if (q >= n) { close = p; break; }
      if (/^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(s.slice(q, q + 64))) { close = p; break; }
    }
    if (close < 0) { args[key] = unescapeArg(key, s.slice(k)); break; }
    args[key] = unescapeArg(key, s.slice(k, close));
    i = close + 1;
  }
  return args;
}
export const KNOWN_TOOL_NAMES = new Set([
  'shell', 'git', 'file_read', 'file_write', 'file_edit', 'file_list', 'file_search', 'search',
  'file_info', 'file_delete', 'file_move', 'file_copy', 'web_fetch', 'web_search', 'browser_inspect',
  'subagent', 'github_repos', 'github_repo', 'github_issues', 'github_create_issue', 'github_pr',
  'github_create_pr', 'github_search', 'github_file', 'github_commits'
]);

// Models frequently call tools by names borrowed from other agent runtimes
// (opencode, Cursor, Claude Code, ...). Map them instead of burning a round
// on an "Unknown tool" error that stalls the whole run.
export const TOOL_ALIASES: Record<string, string> = {
  container: 'shell', 'container.exec': 'shell', 'container_exec': 'shell', 'container.exec_cmd': 'shell',
  exec: 'shell', execute: 'shell', execute_command: 'shell', run: 'shell', run_command: 'shell',
  runcommand: 'shell', command: 'shell', bash: 'shell', sh: 'shell', shell_command: 'shell',
  terminal: 'shell', terminal_exec: 'shell', powershell: 'shell', cmd: 'shell', console: 'shell',
  cli: 'shell', cli_exec: 'shell', run_cli: 'shell',
  system: 'shell', run_shell: 'shell', run_command_in_dir: 'shell',
  read_file: 'file_read', readfile: 'file_read', view: 'file_read', get_file: 'file_read',
  open_file: 'file_read', load_file: 'file_read', view_file: 'file_read',
  write_file: 'file_write', writefile: 'file_write', create_file: 'file_write',
  save_file: 'file_write', new_file: 'file_write', create_file_at: 'file_write',
  edit_file: 'file_edit', edit: 'file_edit', str_replace: 'file_edit', str_replace_editor: 'file_edit',
  apply_patch: 'file_edit', replace_in_file: 'file_edit', patch: 'file_edit',
  list_dir: 'file_list', list_files: 'file_list', list_directory: 'file_list',
  ls: 'file_list', directory_listing: 'file_list', glob: 'file_list',
  search_files: 'file_search', grep: 'file_search', find: 'file_search',
  search_code: 'file_search', code_search: 'file_search', search_in_files: 'file_search',
  delete_file: 'file_delete', remove_file: 'file_delete', rm: 'file_delete',
  move_file: 'file_move', rename_file: 'file_move', copy_file: 'file_copy',
  fetch_url: 'web_fetch', fetch: 'web_fetch', download_url: 'web_fetch', http_get: 'web_fetch',
  websearch: 'web_search', search_web: 'web_search', internet_search: 'web_search',
  browser: 'browser_inspect', inspect_browser: 'browser_inspect', open_browser: 'browser_inspect',
  delegate: 'subagent', run_subagent: 'subagent',
};

// Returns a canonical tool name for anything the model emits.
export function resolveToolName(raw: string): string {
  const n = (raw || '').trim();
  if (KNOWN_TOOL_NAMES.has(n)) return n;
  const lower = n.toLowerCase();
  if (KNOWN_TOOL_NAMES.has(lower)) return lower;
  return TOOL_ALIASES[n] || TOOL_ALIASES[lower] || n;
}

// Models sometimes emit a malformed/nested fence as a "tool call" (e.g. a bare
// ``` body). Executing those costs a whole round and confuses the agent.
function isNoiseCall(body: string): boolean {
  const t = body.trim();
  if (!t) return true;
  if (/^`{1,6}$/.test(t)) return true;
  return !/^[a-z_]/i.test(t);
}


export function extractToolCalls(text: string, acceptMisTagged = false): string[] {
  const calls: string[] = [];
  // Match ```tool ... ``` blocks (flexible ending)
  const re = /```tool\s*\n([\s\S]*?)\n```/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const body = m[1];
    if (isNoiseCall(body)) continue;
    calls.push(body);
  }

  // Models habitually write command fences (```bash / ```shell) instead of tool syntax —
  // in code modes execute them as shell (never in chat).
  if (acceptMisTagged) {
    const re2 = /```(?:shell|bash|sh|zsh|powershell|ps1|cmd|console|terminal)\s*\n([\s\S]*?)\n```/gi;
    while ((m = re2.exec(text)) !== null) {
      const body = m[1];
      const first = body.trim().split('\n')[0].trim();
      const sp = first.indexOf(' ');
      const name = resolveToolName(sp > 0 ? first.substring(0, sp) : first);
      // (a) mis-tagged tool body (tool name + key="value") — pass through as a tool call
      if (KNOWN_TOOL_NAMES.has(name) && /(?:command|path|src|dest|from|to|pattern|old|new|query|url|owner|content)="/.test(first)) {
        calls.push(body);
        continue;
      }
      // (b) plain command body — strip prompt markers ($, #, >) and run as shell
      const cmd = body.split('\n').map(l => l.replace(/^\s*[$#>]\s?/, '')).join('\n').trim();
      if (!cmd || /^[\[{]/.test(cmd)) continue;
      // tool-lookalike whose name we can't map to anything — don't run it as shell
      if (/^[a-z_.]+\s+(?:command|path|src|dest|from|to|pattern|old|new|query|url|owner|content)=/i.test(cmd)) continue;
      const esc = cmd.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
      calls.push(`shell command="${esc}"`);
    }
  }

  // Also match incomplete tool blocks (for when stream cuts off)
  if (calls.length === 0) {
    const incomplete = text.match(/```tool\s*\n([\s\S]*?)$/);
    if (incomplete && incomplete[1].length > 10) {
      const body = incomplete[1];
      if (!isNoiseCall(body)) calls.push(body);
    }
  }

  return calls;
}

// Code fences with a file path (e.g. ```ts:src/foo.ts or ```src/foo.ts) are auto-saved to the workspace.
export const COMMON_LANGS = new Set(['js','jsx','ts','tsx','py','json','html','css','scss','md','markdown','sh','bash','bat','ps1','sql','yaml','yml','xml','svg','java','kt','swift','c','cpp','h','cs','go','rs','rb','php','lua','r','dart','vue','svelte','toml','ini','dockerfile','txt','text']);
// Parse path-tagged code fences WITHOUT writing (caller asks permission first)
export function planCodeBlocks(content: string): { path: string; name: string; code: string }[] {
  const plans: { path: string; name: string; code: string }[] = [];
  const re = /```([^\n`]+)\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    const header = m[1].trim();
    if (header.toLowerCase().startsWith('tool')) continue;
    let lang = '';
    let rel = '';
    const colon = header.indexOf(':');
    if (colon > 0) {
      lang = header.slice(0, colon).trim();
      rel = header.slice(colon + 1).trim();
    } else {
      rel = header.trim();
    }
    if (!rel && lang && (lang.includes('/') || lang.includes('\\') || /\.[a-z0-9]+$/i.test(lang))) rel = lang;
    if (!rel) continue;
    const clean = rel.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
    const parts = clean.split('/');
    const name = parts[parts.length - 1] || '';
    if (!name || clean.includes('..') || clean.length > 260 || !/\.[a-zA-Z0-9]+$/.test(name)) continue;
    plans.push({ path: clean, name, code: m[2].replace(/\n$/, '') });
  }
  return plans;
}

export function writeCodeBlock(pl: { path: string; name: string; code: string }): { path: string; name: string; result: string } {
  try {
    const root = path.resolve(getWorkspaceRoot());
    const target = path.resolve(root, pl.path);
    // path.relative, not startsWith: a prefix match lets D:\Worm-GT through for
    // root D:\Worm-GPT, and startsWith is case-sensitive on Windows.
    const rel = path.relative(root, target);
    if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) {
      return { path: pl.path, name: pl.name, result: 'Save failed: outside workspace' };
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, pl.code, 'utf8');
    return { path: pl.path, name: pl.name, result: `Saved ${pl.name} (${Buffer.byteLength(pl.code)} bytes)` };
  } catch (e: any) {
    return { path: pl.path, name: pl.name, result: 'Save failed: ' + e.message };
  }
}
