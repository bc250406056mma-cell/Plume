import { useEffect, useRef } from 'react';
import { Feather } from 'lucide-react';
import type { Msg } from '../data/mock';
import Markdown from './Markdown';

type Props = { messages: Msg[]; thinking: boolean; userName: string };

export default function Chat({ messages, thinking, userName }: Props) {
  const initial = userName.trim().charAt(0).toUpperCase() || 'G';
  const scrollRef = useRef<HTMLDivElement>(null);

  // pin the view to the latest message / thinking indicator
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, thinking]);

  return (
    <div className="chat" ref={scrollRef}>
      <div className="chat-inner">
        {messages
          .filter((m) => m.text.length > 0)
          .map((m) => (
            <div key={m.id} className={`msg ${m.role}`}>
              <div className={`msg-avatar ${m.role}`}>
                {m.role === 'assistant' ? <Feather /> : initial}
              </div>
              <div>
                <div className="msg-name">
                  {m.role === 'assistant' ? 'Plume' : userName || 'You'}
                </div>
                <div
                  className={
                    m.error
                      ? 'msg-text error'
                      : m.role === 'assistant'
                        ? 'msg-text md-text'
                        : 'msg-text'
                  }
                >
                  {m.role === 'assistant' && !m.error ? (
                    <Markdown>{m.text}</Markdown>
                  ) : (
                    m.text
                  )}
                </div>
              </div>
            </div>
          ))}

        {thinking && (
          <div className="msg assistant">
            <div className="msg-avatar assistant">
              <Feather />
            </div>
            <div>
              <div className="msg-name">Plume</div>
              <div className="typing">
                <span />
                <span />
                <span />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
