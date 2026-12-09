import type { Msg } from './data/mock';

/** A saved conversation — real chat history, persisted in localStorage. */
export type Conversation = {
  id: string;
  title: string;
  messages: Msg[];
  updatedAt: number;
};

const KEY = 'plume-history';
const MAX = 50;

/** Older builds prepended a failover notice ("ℹ️ X is busy — answered by
 *  Y") to replies. It is internal plumbing, never meant for the reader —
 *  strip it from anything loaded off disk. */
const FAILOVER_NOTE = /^\*ℹ️ .*? is busy — answered by .*?\.\*\n?/gm;

const sanitize = (c: Conversation): Conversation => ({
  ...c,
  messages: c.messages.map((m) =>
    typeof m.text === 'string'
      ? { ...m, text: m.text.replace(FAILOVER_NOTE, '') }
      : m,
  ),
});

export const loadHistory = (): Conversation[] => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (c): c is Conversation =>
          !!c &&
          typeof (c as Conversation).id === 'string' &&
          typeof (c as Conversation).title === 'string' &&
          Array.isArray((c as Conversation).messages),
      )
      .map(sanitize);
  } catch {
    return [];
  }
};

export const saveHistory = (list: Conversation[]): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {
    /* quota/unavailable — history is a convenience, never block the chat */
  }
};

export const newConvId = (): string =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** First user message, collapsed to one line, becomes the chat's title. */
export const titleFrom = (msgs: Msg[]): string => {
  const first = msgs.find((m) => m.role === 'user' && m.text.trim());
  const t = first?.text.trim().replace(/\s+/g, ' ') ?? 'New chat';
  return t.length > 48 ? `${t.slice(0, 48)}…` : t;
};
