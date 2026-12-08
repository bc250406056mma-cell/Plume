/**
 * Settings → Personalization & Memory.
 *
 * Everything here is read straight from localStorage when a message is sent,
 * so an edit in Settings applies to the very next reply without threading
 * new state through the whole app.
 */

export type ResponseStyle = 'balanced' | 'concise' | 'detailed';

const read = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};

const readList = (key: string): string[] => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((v): v is string => typeof v === 'string' && !!v.trim());
  } catch {
    return [];
  }
};

/** Free-form extra instructions (Settings → Personalization). */
export const loadInstructions = (): string => read('plume-instructions').trim();

/** Balanced / Concise / Detailed — how long replies should be. */
export const loadStyle = (): ResponseStyle => {
  const s = read('plume-style');
  return s === 'concise' || s === 'detailed' ? s : 'balanced';
};

/** Facts the user asked Plume to remember. */
export const loadMemories = (): string[] => readList('plume-memories');

/** Master switch for using saved memories (on unless explicitly switched off). */
export const memoriesOn = (): boolean => read('plume-memory') !== 'off';

/** Whether recent chat titles are shared as context (off by default). */
export const referenceHistoryOn = (): boolean =>
  read('plume-reference') === 'on';

/** Interface language tag, e.g. `en`, `en-GB`, `fr`. */
export const loadLanguage = (): string => read('plume-lang') || 'en';

const STYLE_TEXT: Record<ResponseStyle, string> = {
  balanced: '',
  concise: 'Be concise: short answers, bullet points, no padding.',
  detailed:
    'Be thorough: explain your reasoning, give examples and concrete next steps.',
};

/**
 * Layers the user's personalization on top of the base system prompt.
 * `historyTitles` feeds the optional "reference chat history" setting.
 */
export function personalizePrompt(
  base: string,
  historyTitles: string[] = [],
): string {
  const parts: string[] = [base];

  const styleText = STYLE_TEXT[loadStyle()];
  if (styleText) parts.push(styleText);

  const instructions = loadInstructions();
  if (instructions) {
    parts.push(`Extra instructions from the user:\n${instructions}`);
  }

  if (memoriesOn()) {
    const facts = loadMemories();
    if (facts.length > 0) {
      parts.push(
        `Things you remember about the user:\n${facts
          .map((f) => `- ${f}`)
          .join('\n')}`,
      );
    }
  }

  if (referenceHistoryOn() && historyTitles.length > 0) {
    parts.push(
      `Recent conversations with the user:\n${historyTitles
        .slice(0, 8)
        .map((t) => `- ${t}`)
        .join('\n')}`,
    );
  }

  return parts.filter(Boolean).join('\n\n');
}
