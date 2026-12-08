import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Feather } from 'lucide-react';
import type { Msg } from '../data/mock';
import Markdown from './Markdown';

type Props = { messages: Msg[]; thinking: boolean };

export default function Chat({ messages, thinking }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // pin the view to the latest message / thinking indicator
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, thinking]);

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

  return (
    <div className="chat" ref={scrollRef}>
      <div className="chat-inner">
        {messages
          .filter((m) => m.text.length > 0 || m.id === inlineThinkingId)
          .map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="msg user">
                <div className="msg-bubble">{m.text}</div>
              </div>
            ) : (
              <div
                key={m.id}
                className={`msg assistant${m.id === inlineThinkingId ? ' is-thinking' : ''}`}
              >
                <div className="msg-head">
                  <span className="msg-author">
                    <span className="msg-avatar assistant">
                      <Feather />
                    </span>
                    {m.id === inlineThinkingId ? (
                      <span
                        className="thinking-bubble"
                        role="status"
                        aria-label="Plume is thinking"
                      >
                        <span className="typing" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </span>
                      </span>
                    ) : (
                      <span className="msg-name">Plume</span>
                    )}
                  </span>
                  {m.id !== inlineThinkingId && !m.error && (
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
                  )}
                </div>
                {m.id !== inlineThinkingId && (
                  <div className={m.error ? 'msg-text error' : 'msg-text md-text'}>
                    {m.error ? m.text : <Markdown>{m.text}</Markdown>}
                  </div>
                )}
              </div>
            ),
          )}

        {thinking && !inlineThinkingId && (
          <div className="msg assistant is-thinking">
            <div className="msg-head">
              <span className="msg-author">
                <span className="msg-avatar assistant">
                  <Feather />
                </span>
                <span className="thinking-bubble" role="status" aria-label="Plume is thinking">
                  <span className="typing" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                </span>
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
