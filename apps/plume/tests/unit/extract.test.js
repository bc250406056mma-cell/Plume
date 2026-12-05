// Unit test for extractToolCalls mis-tag tolerance (mirrors server.ts implementation)
const KNOWN_TOOL_NAMES = new Set([
  'shell', 'git', 'file_read', 'file_write', 'file_edit', 'file_list', 'file_search', 'search',
  'file_info', 'file_delete', 'file_move', 'file_copy', 'web_fetch', 'web_search',
  'github_repos', 'github_repo', 'github_issues', 'github_create_issue', 'github_pr',
  'github_create_pr', 'github_search', 'github_file', 'github_commits'
]);

function extractToolCalls(text, acceptMisTagged = false) {
  const calls = [];
  const re = /```tool\s*\n([\s\S]*?)\n```/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    calls.push(m[1].replace(/\\n/g, '\n').replace(/\\t/g, '\t'));
  }
  if (acceptMisTagged) {
    const re2 = /```(?:shell|bash|sh|zsh|powershell|ps1|cmd|console|terminal)\s*\n([\s\S]*?)\n```/gi;
    while ((m = re2.exec(text)) !== null) {
      const body = m[1].replace(/\\n/g, '\n').replace(/\\t/g, '\t');
      const first = body.trim().split('\n')[0].trim();
      const sp = first.indexOf(' ');
      const name = (sp > 0 ? first.substring(0, sp) : first).toLowerCase();
      if (KNOWN_TOOL_NAMES.has(name) && /(?:command|path|src|dest|from|to|pattern|old|new|query|url|owner|content)="/.test(first)) {
        calls.push(body);
        continue;
      }
      const cmd = body.split('\n').map(l => l.replace(/^\s*[$#>]\s?/, '')).join('\n').trim();
      if (!cmd || /^[\[{]/.test(cmd)) continue;
      if (/^[a-z_]+\s+(?:command|path|src|dest|from|to|pattern|old|new|query|url|owner|content)=/i.test(cmd)) continue;
      const esc = cmd.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
      calls.push(`shell command="${esc}"`);
    }
  }
  if (calls.length === 0) {
    const incomplete = text.match(/```tool\s*\n([\s\S]*?)$/);
    if (incomplete && incomplete[1].length > 10) {
      calls.push(incomplete[1].replace(/\\n/g, '\n').replace(/\\t/g, '\t'));
    }
  }
  return calls;
}

const cases = [
  ['plain tool tag', '```tool\nshell command="dir"\n```', true, 1],
  ['plain tool tag chat-mode', '```tool\nshell command="dir"\n```', false, 1],
  ['mis-tagged shell + tool syntax (code mode)', '```shell\nfile_edit path="a.ts" old="x" new="y"\n```', true, 1],
  ['mis-tagged shell + tool syntax (chat mode = reject)', '```shell\nfile_edit path="a.ts" old="x" new="y"\n```', false, 0],
  ['mis-tagged shell + raw command (now executes)', '```shell\ngit status\n```', true, 1],
  ['mis-tagged bash + tool syntax (passthrough, not shell)', '```bash\nfile_write path="b.txt" content="hi"\n```', true, 1, 'file_write path="b.txt" content="hi"'],
  ['bash with $ prompt marker executes', '```bash\n$ node test.js\n```', true, 1, 'shell command="node test.js"'],
  ['bash chat mode = reject', '```bash\n$ node test.js\n```', false, 0],
  ['unknown tool-lookalike not executed', '```shell\nfoo command="bar"\n```', true, 0],
  ['json body skipped', '```bash\n{"a":1}\n```', true, 0],
  ['multi-line bash strips prompts', '```bash\n$ npm install\n$ npm test\n```', true, 1, 'shell command="npm install\\nnpm test"'],
  ['mixed tags both collected', '```tool\nfile_read path="a"\n```\n```shell\nshell command="npm test"\n```', true, 2],
  ['empty', 'no blocks here', true, 0],
];

let all = true;
for (const [name, text, flag, want, exact] of cases) {
  const calls = extractToolCalls(text, flag);
  const got = calls.length;
  const ok = got === want && (!exact || calls.some(c => c === exact));
  if (!ok) all = false;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: got ${got}, want ${want}` + (exact && calls.every(c => c !== exact) ? ` (no match: ${JSON.stringify(calls)})` : ''));
}
console.log(all ? '\nUNIT: GREEN' : '\nUNIT: RED');
process.exit(all ? 0 : 1);
