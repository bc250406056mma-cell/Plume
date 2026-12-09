import { useEffect, useState } from 'react';
import { Code2, Feather, Lightbulb, PenLine } from 'lucide-react';
import Composer from './Composer';
import type { Attachment } from '../api';

/* ── Writing animation ─────────────────────────────────────
   The greeting types itself out on first paint, then the
   subtitle follows. Runs once per page load; coming back to
   the home screen shows the text instantly. Respects the
   user's reduced-motion setting. */

const REDUCED_MOTION =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const TITLE_SPEED = 45; // ms per character
const TITLE_DELAY = 200; // pause before the title starts
const SUB_SPEED = 20;
const SUB_GAP = 180; // pause between title finish and subtitle

let hasAnimated = false;

function useTypewriter(text: string, speed: number, delay: number, animate: boolean) {
  const [count, setCount] = useState(() => (animate ? 0 : text.length));

  useEffect(() => {
    if (!animate) {
      setCount(text.length);
      return;
    }
    setCount(0);
    let n = 0;
    let tick: number | undefined;
    const start = window.setTimeout(() => {
      tick = window.setInterval(() => {
        n += 1;
        setCount(n);
        if (n >= text.length && tick !== undefined) window.clearInterval(tick);
      }, speed);
    }, delay);
    return () => {
      window.clearTimeout(start);
      if (tick !== undefined) window.clearInterval(tick);
    };
  }, [text, speed, delay, animate]);

  return text.slice(0, Math.min(count, text.length));
}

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

  const titleText = showName ? `What’s next, ${first}?` : 'How can I help?';
  const subText =
    'Ask anything, draft ideas, or work through code in one focused space.';

  // Decide once per mount whether this visit gets the writing effect.
  const [animate] = useState(() => !REDUCED_MOTION && !hasAnimated);

  const title = useTypewriter(titleText, TITLE_SPEED, TITLE_DELAY, animate);
  const subDelay = TITLE_DELAY + titleText.length * TITLE_SPEED + SUB_GAP;
  const sub = useTypewriter(subText, SUB_SPEED, subDelay, animate);
  const titleDone = title.length >= titleText.length;
  const subDone = sub.length >= subText.length;

  useEffect(() => {
    hasAnimated = true;
  }, []);

  return (
    <div className={`home${animate ? ' is-writing' : ''}`}>
      <div className="home-inner">
        <div className="home-head">
          <div className="home-badge">
            <span className="home-badge-icon">
              <Feather />
            </span>
            <span>Plume Workspace</span>
          </div>
          <h1 className="home-title" aria-label={titleText}>
            <span className="type-ghost" aria-hidden="true">
              {titleText}
            </span>
            <span className="type-live">
              {title}
              {animate && !titleDone && (
                <span className="type-caret" aria-hidden="true" />
              )}
            </span>
          </h1>
          <p className="home-sub" aria-label={subText}>
            <span className="type-ghost" aria-hidden="true">
              {subText}
            </span>
            <span className="type-live">
              {sub}
              {animate && titleDone && !subDone && (
                <span className="type-caret" aria-hidden="true" />
              )}
            </span>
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
