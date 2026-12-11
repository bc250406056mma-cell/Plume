import { useEffect, useState } from 'react';
import { Code2, Lightbulb, PenLine } from 'lucide-react';
import BrandMark from './BrandMark';
import Composer from './Composer';
import type { Attachment } from '../api';
import type { ModelInfo } from '../data/models';

/* ── Writing animation + daily quotes ─────────────────────
   The greeting types itself out on first paint, then the
   subtitle follows. The heading then rotates through short
   daily-activity quotes — a time-of-day pick plus random
   ones — re-typing each pair every ~11s. Respects the
   user's reduced-motion setting (static greeting there). */

const REDUCED_MOTION =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const TITLE_SPEED = 45; // ms per character
const TITLE_DELAY = 200; // pause before the title starts
const SUB_SPEED = 20;
const SUB_GAP = 180; // pause between title finish and subtitle
const PHRASE_MS = 11_000; // how long each quote stays up

let hasAnimated = false;

function useTypewriter(text: string, speed: number, delay: number, animate: boolean) {
  const [st, setSt] = useState(() => ({ text, count: animate ? 0 : text.length }));
  // Swapping to the next quote — restart in the same render so the old
  // count never flashes the new text for a frame.
  if (st.text !== text) setSt({ text, count: animate ? 0 : text.length });

  useEffect(() => {
    if (!animate) {
      setSt({ text, count: text.length });
      return;
    }
    let n = 0;
    let tick: number | undefined;
    setSt({ text, count: 0 });
    const start = window.setTimeout(() => {
      tick = window.setInterval(() => {
        n += 1;
        setSt({ text, count: n });
        if (n >= text.length && tick !== undefined) window.clearInterval(tick);
      }, speed);
    }, delay);
    return () => {
      window.clearTimeout(start);
      if (tick !== undefined) window.clearInterval(tick);
    };
  }, [text, speed, delay, animate]);

  return st.text.slice(0, Math.min(st.count, st.text.length));
}

type Props = {
  onSend: (text: string, attachments?: Attachment[]) => void;
  name?: string;
  model?: ModelInfo | null;
  onPickModel?: (model: ModelInfo | null) => void;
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

type Phrase = { title: string; sub: string };

/** Short daily-activity quotes — tagged with the part of the day that
 *  suits them; titles stay one line on desktop. */
const QUOTES: (Phrase & {
  when?: 'morning' | 'afternoon' | 'evening' | 'night';
})[] = [
  { when: 'morning', title: 'Fresh page, fresh mind.', sub: 'Write three lines before the notifications start.' },
  { when: 'morning', title: 'Start with one small win.', sub: 'A finished first task makes the whole day easier.' },
  { when: 'morning', title: 'Plan before you dive in.', sub: 'Five minutes of planning saves an hour of chaos.' },
  { when: 'afternoon', title: 'Do less, but finish it.', sub: 'Single-tasking beats juggling every time.' },
  { when: 'afternoon', title: 'Take the five-minute break.', sub: 'Your best idea arrives when you stop staring.' },
  { when: 'afternoon', title: 'Ship the smallest thing.', sub: 'You can always refine what actually runs.' },
  { when: 'evening', title: 'Done beats perfect.', sub: 'Close the tabs, keep the progress.' },
  { when: 'evening', title: 'Wrap the day in a note.', sub: 'A short plan tonight saves a confused morning.' },
  { when: 'evening', title: 'Walk it off.', sub: 'Movement unsticks problems that thinking can’t.' },
  { when: 'night', title: 'Rest is part of the work.', sub: 'Even machines cool down between runs.' },
  { when: 'night', title: 'Tomorrow starts with sleep.', sub: 'The answer often comes after you stop looking.' },
  { when: 'night', title: 'Quiet hours, clear thoughts.', sub: 'One page read beats ten tabs open.' },
  { title: 'Write the ugly first draft.', sub: 'Editing is where the good version appears.' },
  { title: 'Curiosity compounds.', sub: 'Ask one more question than feels comfortable.' },
  { title: 'Progress, not perfection.', sub: 'Small steps still cross the map.' },
  { title: 'Simplicity is a feature.', sub: 'Cut one thing — see if anyone notices.' },
  { title: 'Inbox later, life now.', sub: 'Messages can wait fifteen minutes. You can too.' },
  { title: 'Move a little every day.', sub: 'A short walk is a reset button for the brain.' },
];

const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const timeOfDay = (): 'morning' | 'afternoon' | 'evening' | 'night' => {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 22) return 'evening';
  return 'night';
};

/** Greeting first, then two quotes for this time of day, then four
 *  random ones. Reduced-motion users just get the greeting. */
const buildPhrases = (greeting: Phrase): Phrase[] => {
  if (REDUCED_MOTION) return [greeting];
  const now = timeOfDay();
  const timed = shuffle(QUOTES.filter((q) => q.when === now));
  const rest = shuffle(QUOTES.filter((q) => q.when !== now));
  return [greeting, ...timed.slice(0, 2), ...rest.slice(0, 4)];
};

export default function Home({ onSend, name, model, onPickModel }: Props) {
  const [prefill, setPrefill] = useState<{ text: string; key: number } | null>(null);
  const first = name?.trim();
  const showName = first && first.toLowerCase() !== 'guest';

  const greeting: Phrase = {
    title: showName ? `What’s next, ${first}?` : 'How can I help?',
    sub: 'Ask anything, draft ideas, or work through code in one focused space.',
  };

  // First visit types the greeting in; coming back shows it instantly,
  // and the rotating quotes type themselves either way.
  const [typeFirst] = useState(() => !REDUCED_MOTION && !hasAnimated);
  const [phrases] = useState<Phrase[]>(() => buildPhrases(greeting));
  const [idx, setIdx] = useState(0);
  const phrase = phrases[idx] ?? greeting;

  const typeLater = !REDUCED_MOTION;
  const title = useTypewriter(
    phrase.title,
    TITLE_SPEED,
    TITLE_DELAY,
    idx === 0 ? typeFirst : typeLater,
  );
  const subDelay = TITLE_DELAY + phrase.title.length * TITLE_SPEED + SUB_GAP;
  const sub = useTypewriter(
    phrase.sub,
    SUB_SPEED,
    subDelay,
    idx === 0 ? typeFirst : typeLater,
  );
  const titleDone = title.length >= phrase.title.length;
  const subDone = sub.length >= phrase.sub.length;

  useEffect(() => {
    hasAnimated = true;
  }, []);

  // Rotate to the next quote every PHRASE_MS.
  useEffect(() => {
    if (REDUCED_MOTION || phrases.length < 2) return;
    const t = window.setTimeout(
      () => setIdx((i) => (i + 1) % phrases.length),
      PHRASE_MS,
    );
    return () => window.clearTimeout(t);
  }, [idx, phrases.length]);

  return (
    <div className={`home${typeFirst ? ' is-writing' : ''}`}>
      <div className="home-inner">
        <div className="home-head">
          {/* Reference hero: a red-10% tile carrying the feather */}
          <div className="home-hero-chip" aria-hidden="true">
            <BrandMark />
          </div>
          <h1 className="home-title" aria-label={phrase.title}>
            <span className="type-ghost" aria-hidden="true">
              {phrase.title}
            </span>
            <span className="type-live">
              {title}
              {!titleDone && <span className="type-caret" aria-hidden="true" />}
            </span>
          </h1>
          <p className="home-sub" aria-label={phrase.sub}>
            <span className="type-ghost" aria-hidden="true">
              {phrase.sub}
            </span>
            <span className="type-live">
              {sub}
              {titleDone && !subDone && (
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
          <Composer
            onSend={onSend}
            autoFocus
            prefill={prefill}
            model={model}
            onPickModel={onPickModel}
          />
          <div className="disclaimer">
            Plume can make mistakes. Review generated code before applying.
          </div>
        </div>
      </div>
    </div>
  );
}
