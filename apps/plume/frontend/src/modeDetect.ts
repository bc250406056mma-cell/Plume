export type ModeId =
  | 'chat' | 'code' | 'debug' | 'agent' | 'explain' | 'plan'
  | 'review' | 'git' | 'test' | 'build' | 'refactor' | 'security' | 'performance'

type Rule = { mode: ModeId; re: RegExp }

const RULES: Rule[] = [
  { mode: 'security', re: /\b(security|vulnerabilit\w*|cve-\d+|xss|csrf|sql\s*injection|pentest\w*|exploit\w*|hardcoded\s+(secret|password|key|token)|secret\s+scan|auth\s+bypass|encrypt\w*|decrypt\w*|malware|phishing|unsafe\s+(code|auth))\b/i },
  { mode: 'performance', re: /\b(performance|optimi[sz]\w*|slow|latency|throughput|profil\w*|benchmark\w*|memory\s+leak|cpu|bundle\s+size|cache|fps|n\s*\+\s*1)\b/i },
  { mode: 'agent', re: /\b(agent\s+mode|agent\s+(se|chala|karo)|autonomous\w*|end\s*to\s*end|do\s+(it\s+(all|yourself)|everything)|entire\s+(project|task|codebase)|full\s+(task|control)|take\s+over|sab\s+kuch|poora\s+(kaam|task)|pura\s+(kaam|task|project)|all\s+by\s+yourself|bina\s+(meri\s+)?help)\b/i },
  { mode: 'review', re: /\b(review|reviews|reviewing|lgtm|nitpick\w*|approve|feedback\s+on)\b/i },
  { mode: 'debug', re: /\b(bug\w*|debug\w*|error\w*|exception|stack\s*trace|traceback|crash\w*|not\s+working|failing|failed|fails|panic|undefined\s+is\s+not|typeerror|referenceerror|cannot\s+read|broken|regression|fix\s+(it|this|the|these|my)|kaam\s+nahi|error\s+aa|galat\s+chal)\b/i },
  { mode: 'test', re: /\b(test\w*|jest|vitest|pytest|junit|mocha|cypress|playwright|spec\w*|coverage|assert\w*|tdd|e2e)\b/i },
  { mode: 'build', re: /\b(npm|pnpm|yarn|bun)\s+(run\s+)?build\b|\bcompile\w*\b|\bbundl\w*\b|\bwebpack\b|\bvite\b|\brollup\b|\besbuild\b|\btsc\b|\btype-?check\b|\bbuild\s+(error|errors|fail|failing|failed|the\s+project|this\s+project|process)\b|\blint\w*\b|\beslint\b|\bprettier\b|\bcargo\s+(build|check)\b|\bdeploy\w*\b/i },
  { mode: 'git', re: /\bgit\b|\bcommit\w*\b|\bpull\s+request\b|\bmerge\w*\b|\brebase\w*\b|\bbranch(es|ing)?\b|\bstash\w*\b|\bconflict\w*\b|\bblame\b|\bchangelog\b|\bstaged\b|\bstage\b|\bunstage\w*\b|\bgithub\b|\bgitlab\b|\brepo\b|\bclone\b|\bdiff\b/i },
  { mode: 'refactor', re: /\brefactor\w*\b|\brestructure\b|\bclean\s*up\b|\breorgan\w*\b|\bduplicate\s+code\b|\btechnical\s+debt\b|\btech\s+debt\b|\bdead\s+code\b|\bsimplify\b/i },
  { mode: 'plan', re: /\bplan\w*\b|\broadmap\b|\barchitecture\b|\bblueprint\b|\bmilestone\w*\b|\bstrategy\b|\bproposal\b|\bdesign\s+(a|an|the)\b|\bhow\s+should\s+we\b|\bstep\s+by\s+step\b/i },
  { mode: 'explain', re: /\bexplain\w*\b|\bwhat\s+is\b|\bwhat\s+are\b|\bwhat\s+does\b|\bhow\s+does\b|\bhow\s+do(es)?\b|\bwhy\s+(is|are|do|does|did)\b|\bwalk\s+me\s+through\b|\bmeaning\s+of\b|\bdifference\s+between\b|\bsamjhao\b|\bsamjao\b|\bkya\s+hota\s+hai\b|\bkaise\s+kaam\b/i },
  { mode: 'code', re: /\b(write|create|make|generate|implement|build|code)\s+(me\s+)?(a\s+|an\s+|the\s+)?[\w\s]{0,30}\b(code|function|script|class|component|api|endpoint|route|feature|algorithm|regex|module|helper|utility|query|snippet|app|program|widget|page)\b|\bimplement\b|\bcode\s+likho\b|\bfunction\s+banao\b|\b(code|coding)\b|\bbanao\b|\bbanado\b|\bbana\s+do\b/i },
]

export const MODE_AUTO_FLAG = 'plume-mode-auto'

export function autoModeEnabled(): boolean {
  try { return localStorage.getItem(MODE_AUTO_FLAG) !== '0' } catch { return true }
}

export function detectMode(text: string, current: string): string {
  const t = (text || '').trim().toLowerCase()
  if (!t) return current
  const explicitImplementation = /^(?:(?:please|can you|could you|i want you to|i need you to)\s+)*(?:code|implement|write|create|make|generate|add|enhance|improve)\b/i.test(t)
    || /\bcode\s+(?:kro|karo|kar|do)\b/i.test(t)
  if (explicitImplementation) return 'code'
  for (const rule of RULES) if (rule.re.test(t)) return rule.mode
  return current
}
