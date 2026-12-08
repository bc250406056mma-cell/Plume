import { useState } from 'react';
import { Code2, Feather, Lightbulb, PenLine } from 'lucide-react';
import Composer from './Composer';
import type { Attachment } from '../api';

type Props = {
  onSend: (text: string, attachments?: Attachment[]) => void;
  name?: string;
};

const QUICK_CARDS = [
  {
    title: 'Write & refine',
    desc: 'Draft messages, docs, or concise notes',
    prompt: 'Help me draft a clear, concise message about ',
    icon: PenLine,
  },
  {
    title: 'Explain clearly',
    desc: 'Break down complex ideas step by step',
    prompt: 'Explain this simply: ',
    icon: Lightbulb,
  },
  {
    title: 'Build & debug',
    desc: 'Write, review, or fix code fast',
    prompt: 'Help me write or review code for ',
    icon: Code2,
  },
] as const;

export default function Home({ onSend, name }: Props) {
  const [prefill, setPrefill] = useState<{ text: string; key: number } | null>(null);
  const first = name?.trim();
  const showName = first && first.toLowerCase() !== 'guest';

  return (
    <div className="home">
      <div className="home-inner">
        <div className="home-head">
          <div className="home-badge">
            <span className="home-badge-icon">
              <Feather />
            </span>
            <span>Plume Workspace</span>
          </div>
          <h1 className="home-title">
            {showName ? `What’s next, ${first}?` : 'How can I help?'}
          </h1>
          <p className="home-sub">
            Ask anything, draft ideas, or work through code in one focused space.
          </p>

          <div className="home-cards">
            {QUICK_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  className="home-card"
                  type="button"
                  onClick={() =>
                    setPrefill((p) => ({ text: card.prompt, key: (p?.key ?? 0) + 1 }))
                  }
                >
                  <span className="home-card-icon">
                    <Icon />
                  </span>
                  <span>
                    <span className="home-card-title" style={{ display: 'block' }}>
                      {card.title}
                    </span>
                    <span className="home-card-desc" style={{ display: 'block' }}>
                      {card.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="home-composer">
          <Composer onSend={onSend} autoFocus prefill={prefill} />
          <div className="disclaimer">
            Plume can make mistakes. Check important information.
          </div>
        </div>
      </div>
    </div>
  );
}
