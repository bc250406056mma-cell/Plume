import { runShellDetailed } from './shell.js';
import { getWorkspaceRoot } from '../core/state.js';
import { readAnyFile } from './file-extract.js';
import { writeFile, editFile, listDir, fileSearch, contentSearch, deletePath, movePath, copyPath, fileInfo } from './files.js';
import { parseArgs, resolveToolName, KNOWN_TOOL_NAMES } from './registry.js';
import { githubApi, githubPost, webFetch, webSearch } from './web.js';
import { inspectBrowser } from './browser.js';

// True when `key="` opens a value on this line that is never closed on this line.
// Mirrors parseArgs' closer rule (quote at end of line, or quote followed by the
// next key=), so we can tell "value continues on the following lines" apart from
// "value is complete but happens to be non-empty" - without that, parseArgs'
// unterminated slice (e.g. content="{ ) made the multi-line fallback below look
// unnecessary and file_write silently saved only line 1.
function hasUnclosedValue(line: string, key: string): boolean {
  const marker = key + '="';
  const li = line.indexOf(marker);
  if (li < 0) return false;
  const start = li + marker.length;
  for (let p = start; p < line.length; p++) {
    if (line[p] === '\\') { p++; continue; }
    if (line[p] !== '"') continue;
    let q = p + 1;
    while (q < line.length && /\s/.test(line[q])) q++;
    if (q >= line.length) return false;
    if (/^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(line.slice(q, q + 64))) return false;
  }
  return true;
}

// Multi-line bodies arrive in two conventions: RAW (file text verbatim, what
// file-write.test.ts pins down) and ESCAPED (every quote as \", the same habit
// parseArgs unescapes for single-line values - escape-style JSON written raw
// reaches disk as {\"name\"... and npm fails with EJSONPARSE). Unconditionally
// unescaping corrupts raw bodies (C:\new, regexes, code with \" inside
// strings); never unescaping corrupts escaped ones. An escape-style body cannot
// contain a raw quote - every quote is escaped and the attribute's closing
// quote was stripped above - so at least one \" plus zero raw quotes proves
// the escaped convention. Only \\ and \" are unescaped: \n stays literal
// because a multi-line body already uses real line breaks for newlines, and
// code files need their \n backslash-n sequences preserved.
function unescapeEscapedBody(v: string): string {
  if (!v || !v.includes('\\"')) return v;
  if (/(^|[^\\])"/.test(v)) return v;
  return v.replace(/\\(\\|")/g, (_m, k: string) => k);
}

export interface ToolResult {
  name: string;
  result: string;
  images?: string[];
  // shell/git only: real process exit code + the directory it actually ran in
  // (the terminal replays these instead of guessing exit 0 / a wrong cwd).
  exitCode?: number;
  cwd?: string;
  browserUrl?: string;
}

export async function executeTool(call: string, githubToken?: string): Promise<ToolResult> {
  const lines = call.trim().split('\n');
  const first = lines[0].trim();
  const spaceIdx = first.indexOf(' ');
  const toolName = resolveToolName(spaceIdx > 0 ? first.substring(0, spaceIdx) : first);
  const args = parseArgs(spaceIdx > 0 ? first.substring(spaceIdx + 1) : '');

  // Multi-line fallback: model opened content=" on line 1 (quote left unclosed →
  // parseArgs keeps only line 1's fragment) and wrote a RAW multi-line body,
  // usually closing with a trailing quote on the last line. Rebuild the full body
  // from line 1's remainder + following lines, then drop exactly one trailing quote.
  if (toolName === 'file_write' && lines.length > 1 && (hasUnclosedValue(first, 'content') || args.content === undefined)) {
    const li = first.indexOf('content="');
    let body = li >= 0
      ? first.slice(li + 'content="'.length) + '\n' + lines.slice(1).join('\n')
      : lines.slice(1).join('\n');
    if (li >= 0 && body.endsWith('"')) body = body.slice(0, -1);
    args.content = unescapeEscapedBody(body);
  }
  if (toolName === 'file_edit' && lines.length > 1) {
    const joined = lines.slice(1).join('\n');
    const parts = joined.split('---NEW---');
    if (parts.length === 2) {
      // Line 1 may hold an unclosed old=" fragment — keep it as the start of the old text.
      const unclosedOld = hasUnclosedValue(first, 'old');
      const li = unclosedOld ? first.indexOf('old="') : -1;
      const head = li >= 0 ? first.slice(li + 'old="'.length) : '';
      const oldBody = parts[0].replace(/^\n+|\n+$/g, '');
      args.old = unescapeEscapedBody(head ? (head + (oldBody ? '\n' + oldBody : '')) : oldBody);
      args.new = unescapeEscapedBody(parts[1].replace(/^\n+|\n+$/g, ''));
    } else if (hasUnclosedValue(first, 'new')) {
      // new=" opened on line 1 and continued raw with no ---NEW--- separator.
      const li = first.indexOf('new="');
      let body = first.slice(li + 'new="'.length) + '\n' + joined;
      if (body.endsWith('"')) body = body.slice(0, -1);
      args.new = unescapeEscapedBody(body);
    }
  }

  const c = async (cmd: string): Promise<ToolResult> => {
    const r = await runShellDetailed(cmd);
    return { name: 'shell', result: r.output, exitCode: r.exitCode, cwd: getWorkspaceRoot() };
  };
  // A missing required argument must fail loudly. The old fallbacks (`|| ''`,
  // `|| '*'`) turned a malformed call into a silent no-op or, for file_delete,
  // into a recursive delete of the workspace root.
  const need = (label: string, v: string | undefined): string => {
    if (v === undefined) return `Error: ${toolName} is missing ${label} - provide it and retry.`;
    if (!String(v).trim()) return `Error: ${toolName} got an empty ${label} - provide it and retry.`;
    return '';
  };

  switch (toolName) {
    case 'shell': {
      const err = need('command=', args.command);
      if (err) return { name: 'shell', result: err, exitCode: 1 };
      return c(args.command!);
    }
    case 'file_read': {
      const err = need('path=', args.path);
      if (err) return { name: 'file_read', result: err };
      const r = await readAnyFile(args.path!);
      return { name: 'file_read', result: r.text, images: r.images.length ? r.images : undefined };
    }
    case 'file_write': {
      if (args.content === undefined) {
        return { name: 'file_write', result: 'Error: file_write is missing content="..." - nothing was written. Pass content even if the file should be empty (content="").' };
      }
      const err = need('path=', args.path);
      if (err) return { name: 'file_write', result: err };
      return { name: 'file_write', result: writeFile(args.path!, args.content) };
    }
    case 'file_edit': {
      const errPath = need('path=', args.path);
      if (errPath) return { name: 'file_edit', result: errPath };
      if (args.old === undefined) return { name: 'file_edit', result: 'Error: file_edit is missing old="..." - nothing was changed.' };
      if (args.new === undefined) return { name: 'file_edit', result: 'Error: file_edit is missing new="..." - pass new="" to delete the matched text.' };
      return { name: 'file_edit', result: editFile(args.path!, args.old, args.new) };
    }
    case 'file_list': return { name: 'file_list', result: listDir(args.path || '.') };
    case 'file_search': {
      if (!args.pattern) return { name: 'file_search', result: 'Error: file_search requires pattern="..." (e.g. pattern="*.ts").' };
      return { name: 'file_search', result: fileSearch(args.path || args.root || '', args.pattern) };
    }
    case 'search': {
      if (!args.pattern && !args.query) return { name: 'search', result: 'Error: search requires pattern="..." (a regex/substring to find).' };
      return { name: 'search', result: contentSearch(args.path || args.root || '', args.pattern || args.query || '') };
    }
    case 'file_delete': {
      const err = need('path=', args.path);
      if (err) return { name: 'file_delete', result: err };
      return { name: 'file_delete', result: deletePath(args.path!) };
    }
    case 'file_move':
    case 'file_copy': {
      const src = args.src || args.from;
      const dest = args.dest || args.to;
      const errS = need('src=', src);
      if (errS) return { name: toolName, result: errS };
      const errD = need('dest=', dest);
      if (errD) return { name: toolName, result: errD };
      return toolName === 'file_move'
        ? { name: 'file_move', result: movePath(src!, dest!) }
        : { name: 'file_copy', result: copyPath(src!, dest!) };
    }
    case 'file_info': {
      const err = need('path=', args.path);
      if (err) return { name: 'file_info', result: err };
      return { name: 'file_info', result: fileInfo(args.path!) };
    }
    case 'git': {
      const r = await c('git ' + (args.command || 'status'));
      return { ...r, name: 'git' };
    }
    case 'github_repos': return { name: 'github_repos', result: await githubApi('/user/repos?per_page=10&sort=updated', githubToken) };
    case 'github_repo': return { name: 'github_repo', result: await githubApi(`/repos/${args.owner}/${args.repo}`, githubToken) };
    case 'github_issues': return { name: 'github_issues', result: await githubApi(`/repos/${args.owner}/${args.repo}/issues?state=${args.state || 'open'}&per_page=10`, githubToken) };
    case 'github_create_issue': return { name: 'github_create_issue', result: await githubPost(`/repos/${args.owner}/${args.repo}/issues`, { title: args.title, body: args.body || '' }, githubToken) };
    case 'github_pr': return { name: 'github_pr', result: await githubApi(`/repos/${args.owner}/${args.repo}/pulls?state=${args.state || 'open'}&per_page=10`, githubToken) };
    case 'github_create_pr': return { name: 'github_create_pr', result: await githubPost(`/repos/${args.owner}/${args.repo}/pulls`, { title: args.title, body: args.body || '', head: args.head, base: args.base || 'main' }, githubToken) };
    case 'github_search': return { name: 'github_search', result: await githubApi(`/search/repositories?q=${encodeURIComponent(args.query || '')}&per_page=5`, githubToken) };
    case 'github_file': return { name: 'github_file', result: await githubApi(`/repos/${args.owner}/${args.repo}/contents/${args.path}?ref=${args.ref || 'main'}`, githubToken) };
    case 'github_commits': return { name: 'github_commits', result: await githubApi(`/repos/${args.owner}/${args.repo}/commits?per_page=10`, githubToken) };
    case 'web_fetch': return { name: 'web_fetch', result: await webFetch(args.url || args.href || args.link || '') };
    case 'web_search': return { name: 'web_search', result: await webSearch(args.query || args.q || args.term || '') };
    case 'browser_inspect': {
      try {
        const inspection = await inspectBrowser(args.url || '', args.viewport || 'desktop');
        return {
          name: 'browser_inspect',
          result: inspection.result,
          images: [inspection.image],
          browserUrl: inspection.url,
        };
      } catch (e: any) {
        return { name: 'browser_inspect', result: `Error: ${e?.message || 'browser inspection failed'}` };
      }
    }
    default: return {
      name: toolName,
      result: `Unknown tool: ${toolName}\nAvailable tools: ${[...KNOWN_TOOL_NAMES].join(', ')}.\nUse shell command="..." for anything else, and never retry a tool name that was rejected.`,
    };
  }
}
