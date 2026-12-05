// Shared dangerous-command guard for the agent's shell tool (shell.ts) and the
// terminal HTTP endpoint (/api/shell). One list, one matcher — the old copy in
// each file drifted and used naive substrings, so `git log --pretty=format:`,
// `npm run format` or `git log --grep fork` were blocked as "dangerous".
//
// This is a speed bump, not a sandbox: it stops fat-fingered destruction
// (format C:, rm -rf /, fork bombs) without breaking everyday dev commands.

interface Rule {
  // Matches anywhere in the command line (possibly inside a pipeline segment).
  anywhere?: RegExp;
  // Matches only when the keyword is in command position (start of the line or
  // after &&, ||, ; or |) so prose/args like --pretty=format: don't trip it.
  commandPos?: RegExp;
  label: string;
}

const RULES: Rule[] = [
  { anywhere: /\brm\s+-rf\s+["']?(?:\/|~|\$HOME)/i, label: 'rm -rf of / or home' },
  { anywhere: /\brm\s+-fr\s+["']?(?:\/|~|\$HOME)/i, label: 'rm -fr of / or home' },
  { anywhere: /\bdel\s+\/s\s+\/q\b/i, label: 'del /s /q' },
  { anywhere: /\brd\s+\/s\s+\/q\s+["']?[a-z]:\\?["']?\s*$/i, label: 'rd /s /q of a drive root' },
  { anywhere: /:\(\)\s*\{/, label: 'fork bomb' },
  { anywhere: /\bmkfs(?:\.\w+)?\b/i, label: 'mkfs' },
  // Windows format needs a drive letter or /fs: switch — bare `format` in
  // `--pretty=format:` or `npm run format` must pass.
  { commandPos: /\bformat(?:\s+[a-z]:|\s+\/fs\b)/i, label: 'format of a drive' },
  { commandPos: /\b(?:shutdown|reboot|poweroff|halt)\b/i, label: 'system power command' },
  { commandPos: /\bdiskpart\b/i, label: 'diskpart' },
];

// Returns a short reason when `command` looks destructive, else null.
export function findDangerousCommand(command: string): string | null {
  const cmd = String(command || '');
  if (!cmd.trim()) return null;
  for (const rule of RULES) {
    if (rule.anywhere?.test(cmd)) return rule.label;
    if (rule.commandPos && isCommandPosition(rule.commandPos, cmd)) return rule.label;
  }
  return null;
}

// commandPos patterns are written as ^-less alternations; check each pipeline
// segment start so `cd /tmp && shutdown now` is caught but `echo shutdown` is not.
function isCommandPosition(re: RegExp, cmd: string): boolean {
  const source = re.source;
  const flags = re.flags.includes('i') ? re.flags : re.flags + 'i';
  const anchored = new RegExp(`^(?:${source})`, flags);
  if (anchored.test(cmd.trim())) return true;
  const afterSep = new RegExp(`(?:&&|\\|\\||;|\\|)\\s*(?:${source})`, flags);
  return afterSep.test(cmd);
}
