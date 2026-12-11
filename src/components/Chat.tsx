import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Volume2, Square } from 'lucide-react';
import type { Msg } from '../data/mock';
import type { Attachment } from '../api';
import Markdown from './Markdown';
import BrandMark from './BrandMark';

type Props = {
  messages: Msg[];
  thinking: boolean;
  /** When the thread started — heads the date divider. */
  since?: number;
  /** Read a reply aloud. Resolves when playback finishes. */
  onSpeak?: (text: string) => Promise<void>;
  /** Stop any speech that is playing now. */
  onStopSpeak?: () => void;
};

/** Strip markdown noise so the voice reads words, not symbols. */
const toSpeech = (text: string): string =>
  text
    .replace(/```[\s\S]*?```/g, ' Code block. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/[*_~>#|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Images are rendered as pictures now, so their "📎 name" chip lines in the
 *  stored text are redundant — drop just those, keep text-file chips. */
const stripImageChips = (text: string, imgNames: Set<string>): string => {
  if (imgNames.size === 0) return text;
  return text
    .split('\n')
    .filter((line) => {
      const t = line.trim();
      if (!t.startsWith('📎 ')) return true;
      return !imgNames.has(t.slice(2).trim());
    })
    .join('\n')
    .replace(/^\n+/, '')
    .replace(/\n+$/, '');
};

const fmtTime = (ts: number): string =>
  new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** "TODAY, 10:42 AM" / "YESTERDAY, …" / "MON, 10:42 AM". */
const dividerLabel = (ts: number): string => {
  const d = new Date(ts);
  const now = new Date();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const day = sameDay(d, now)
    ? 'Today'
    : sameDay(d, yest)
      ? 'Yesterday'
      : d.toLocaleDateString([], {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        });
  return `${day}, ${fmtTime(ts)}`.toUpperCase();
};

export default function Chat({
  messages,
  thinking,
  since,
  onSpeak,
  onStopSpeak,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const stopRef = useRef(onStopSpeak);
  stopRef.current = onStopSpeak;

  // Leaving the thread stops the voice.
  useEffect(() => () => stopRef.current?.(), []);
  const [viewer, setViewer] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);

  // pin the view to the latest message / thinking indicator
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, thinking]);

  // seconds counter for the "working" activity row
  useEffect(() => {
    if (!thinking) {
      setElapsed(0);
      return;
    }
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, [thinking]);

  // Esc closes the full-size image viewer
  useEffect(() => {
    if (!viewer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewer(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewer]);

  const listen = async (id: string, text: string) => {
    if (!onSpeak) return;
    if (speakingId === id) {
      onStopSpeak?.();
      setSpeakingId(null);
      return;
    }
    const clean = toSpeech(text);
    if (!clean) return;
    setSpeakingId(id);
    try {
      await onSpeak(clean);
    } finally {
      setSpeakingId((cur) => (cur === id ? null : cur));
    }
  };

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  const last = messages[messages.length - 1];
  const inlineThinkingId =
    thinking && last?.role === 'assistant' && last.text.length === 0 ? last.id : null;

  const workingRow = (
    <div
      className="activity-card thinking-card"
      role="status"
      aria-label="Plume is thinking"
    >
      <div className="activity-row">
        <span className="activity-spin" aria-hidden="true" />
        <span>Plume is working on it…</span>
        <span className="activity-time">{elapsed}s</span>
      </div>
    </div>
  );

  const renderUser = (m: Msg) => {
    const imgs = (m.attachments ?? []).filter(
      (a): a is Attachment & { data: string } => a.kind === 'image' && !!a.data,
    );
    const body = stripImageChips(m.text, new Set(imgs.map((a) => a.name)));
    return (
      <div key={m.id} className="msg msg-user">
        <div className="user-wrap">
        <div className="user-card">
          {imgs.length > 0 && (
            <div className="msg-imgs">
              {imgs.map((a) => (
                <img
                  key={a.name}
                  className="msg-img"
                  src={a.data}
                  alt={a.name}
                  title="Click to view full size"
                  onClick={() => setViewer(a.data)}
                />
              ))}
            </div>
          )}
          {body && <p className="msg-body">{body}</p>}
        </div>
        {m.ts && <span className="msg-time">{fmtTime(m.ts)}</span>}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="chat" ref={scrollRef}>
        <div className="conversation">
          <div className="date-divider">{dividerLabel(since ?? Date.now())}</div>

          {messages
            .filter((m) => m.text.length > 0 || m.id === inlineThinkingId)
            .map((m) =>
              m.role === 'user' ? (
                renderUser(m)
              ) : (
                <div key={m.id} className="msg msg-agent">
                  {m.id === inlineThinkingId ? (
                    workingRow
                  ) : (
                    <>
                      {!m.error && (
                        <div className="msg-agent-head">
                          <span className="agent-avatar">
                            <BrandMark />
                          </span>
                          <strong>Plume</strong>
                          <span className="agent-label">CODING AGENT</span>
                        </div>
                      )}
                      <div
                        className={m.error ? 'msg-text error' : 'msg-text md-text'}
                      >
                        {m.error ? m.text : <Markdown>{m.text}</Markdown>}
                      </div>
                      {!m.error && (
                        <div className="msg-actions">
                          <button
                            className={`msg-copy${speakingId === m.id ? ' speaking' : ''}`}
                            type="button"
                            aria-label={
                              speakingId === m.id
                                ? 'Stop reading aloud'
                                : 'Read response aloud'
                            }
                            title={
                              speakingId === m.id ? 'Stop reading' : 'Listen'
                            }
                            onClick={() => void listen(m.id, m.text)}
                          >
                            {speakingId === m.id ? <Square /> : <Volume2 />}
                            <span>{speakingId === m.id ? 'Stop' : 'Listen'}</span>
                          </button>
                          <button
                            className={`msg-copy${copiedId === m.id ? ' copied' : ''}`}
                            type="button"
                            aria-label="Copy response"
                            title="Copy"
                            onClick={() => void copy(m.id, m.text)}
                          >
                            {copiedId === m.id ? <Check /> : <Copy />}
                            <span>{copiedId === m.id ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ),
            )}

          {thinking && !inlineThinkingId && (
            <div className="msg msg-agent">{workingRow}</div>
          )}
        </div>
      </div>

      {viewer && (
        <div
          className="img-viewer"
          role="dialog"
          aria-label="Image preview"
          onClick={() => setViewer(null)}
        >
          <img src={viewer} alt="" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </>
  );
}
