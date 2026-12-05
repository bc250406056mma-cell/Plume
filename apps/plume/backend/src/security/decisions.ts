import { Request, Response } from 'express';
import { WriteFn } from '../providers/adapter.js';

// ─── Decision gate — agent asks the user to choose between options ──────────
// When a choice has more than one valid approach, the model emits a fenced
// ```decision block instead of deciding silently. The turn PAUSES here until
// the user picks an option (selectable cards in the chat UI):
//   SSE event  { decision: { id, question, options } }   → opens the selector
//   POST /api/decision { id, optionId }                 → resumes the turn
//   5 min timeout → { decision_expired: { id } } + the model proceeds on its
//   own stated recommendation (never a dead end).
export interface DecisionOption { id: string; label: string; description?: string }
export interface DecisionCall { raw: string; question: string; options: DecisionOption[] }

const DECISION_TIMEOUT_MS = 300_000;
const pendingDecisions = new Map<string, { resolve: (a: { optionId: string } | null) => void; timer: ReturnType<typeof setTimeout> }>();
let decSeq = 0;

// Fenced block syntax the model emits:
//   ```decision
//   question: JWT or session cookies for auth?
//   option: JWT | Stateless, easy to scale, harder to revoke
//   option: Session cookie | Instant logout, needs sticky sessions
//   ```
// `ask` and `choice` are accepted aliases.
const DECISION_RE = /```(?:decision|ask|choice)[ \t]*\n([\s\S]*?)\n```/;

export function extractDecisionCall(text: string): DecisionCall | null {
  if (!text || text.indexOf('```') === -1) return null;
  const m = DECISION_RE.exec(text);
  if (!m) return null;
  let question = '';
  const options: DecisionOption[] = [];
  for (const rawLine of m[1].split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const qm = /^(?:question|q)\s*[:\-]\s*(.+)$/i.exec(line);
    if (qm) { question = qm[1].trim().slice(0, 300); continue; }
    const om = /^(?:option|choice|o)\s*[:\-]\s*(.+)$/i.exec(line) || /^[-*]\s+(.+)$/.exec(line);
    if (om) {
      const spec = om[1].trim();
      const bar = spec.indexOf('|');
      const label = (bar === -1 ? spec : spec.slice(0, bar)).trim().slice(0, 120);
      const description = bar === -1 ? '' : spec.slice(bar + 1).trim().slice(0, 200);
      if (label && options.length < 6 && !options.some(o => o.label === label)) {
        options.push({ id: `o${options.length + 1}`, label, description: description || undefined });
      }
    }
  }
  if (!question || options.length < 2) return null;
  return { raw: m[0], question, options };
}

export function requestDecision(write: WriteFn, call: DecisionCall): Promise<{ optionId: string } | null> {
  const id = `dec_${++decSeq}_${Date.now().toString(36)}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingDecisions.delete(id);
      write(`data: ${JSON.stringify({ decision_expired: { id } })}\n\n`);
      resolve(null);
    }, DECISION_TIMEOUT_MS);
    pendingDecisions.set(id, { resolve, timer });
    write(`data: ${JSON.stringify({ decision: { id, question: call.question, options: call.options } })}\n\n`);
  });
}

export function decisionRouteHandler(req: Request, res: Response): void {
  const { id, optionId } = req.body || {};
  const key = String(id || '');
  const p = pendingDecisions.get(key);
  if (!p) { res.status(404).json({ error: 'No pending decision (expired or already answered)' }); return; }
  pendingDecisions.delete(key);
  clearTimeout(p.timer);
  p.resolve({ optionId: String(optionId || '') });
  res.json({ ok: true, optionId: String(optionId || '') });
}
