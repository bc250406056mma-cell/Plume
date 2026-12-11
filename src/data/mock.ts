import type { Attachment } from '../api';

export type Msg = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
  /** Files the user sent with this message — images render in the bubble. */
  attachments?: Attachment[];
  /** Sent-at stamp — drives the thread's timestamps and date divider. */
  ts?: number;
};

let seq = 0;
// Ids must stay unique across reloads: history loaded from localStorage
// already owns m1, m2, … so a bare counter collides after a refresh —
// duplicate React keys, and streaming updates landing on the wrong message.
export const nextId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;
