import { Feather } from 'lucide-react';
import type { Msg } from '../data/mock';

type Props = { messages: Msg[]; thinking: boolean };

export default function Chat({ messages, thinking }: Props) {
  return (
    <div className="chat">
      <div className="chat-inner">
        {messages.map((m) => (
          <div key={m.id} className={`msg ${m.role}`}>
            <div className={`msg-avatar ${m.role}`}>
              {m.role === 'assistant' ? <Feather /> : 'G'}
            </div>
            <div>
              <div className="msg-name">{m.role === 'assistant' ? 'Plume' : 'You'}</div>
              <div className="msg-text">{m.text}</div>
              {m.tool && (
                <div className="tool-status">
                  <span className="status-dot" />
                  <span>
                    Exploring <b>{m.tool}</b>
                  </span>
                </div>
              )}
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
