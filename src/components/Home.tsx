import { useEffect, useState } from 'react';
import BrandMark from './BrandMark';
import Composer from './Composer';
import type { Attachment } from '../api';
import type { ModelInfo } from '../data/models';

/* ── Writing animation ────────────────────────────────────
   The heading types itself out on first paint, then the
   subtitle follows. Respects the user's reduced-motion
   setting (static text there). */

const REDUCED_MOTION =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const TITLE_SPEED = 45; // ms per character
const TITLE_DELAY = 200; // pause before the title starts
const SUB_SPEED = 20;
const SUB_GAP = 180; // pause between title finish and subtitle

let hasAnimated = false;

function useTypewriter(text: string, speed: number, delay: number, animate: boolean) {
  const [st, setSt] = useState(() => ({ text, count: animate ? 0 : text.length }));
  // Swapping to another line — restart in the same render so the old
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

/** The line that stays in the middle of the home screen. */
const PHRASE = {
  title: 'Quiet hours, clear thoughts.',
  sub: 'One page read beats ten tabs open.',
};

export default function Home({ onSend, model, onPickModel }: Props) {
  // First visit types the line in; coming back shows it instantly.
  const [typeFirst] = useState(() => !REDUCED_MOTION && !hasAnimated);

  const title = useTypewriter(PHRASE.title, TITLE_SPEED, TITLE_DELAY, typeFirst);
  const subDelay = TITLE_DELAY + PHRASE.title.length * TITLE_SPEED + SUB_GAP;
  const sub = useTypewriter(PHRASE.sub, SUB_SPEED, subDelay, typeFirst);
  const titleDone = title.length >= PHRASE.title.length;
  const subDone = sub.length >= PHRASE.sub.length;

  useEffect(() => {
    hasAnimated = true;
  }, []);

  return (
    <div className={`home${typeFirst ? ' is-writing' : ''}`}>
      <div className="home-inner">
        <div className="home-head">
          {/* Reference hero: a red-10% tile carrying the feather */}
          <div className="home-hero-chip" aria-hidden="true">
            <BrandMark />
          </div>
          <h1 className="home-title" aria-label={PHRASE.title}>
            <span className="type-ghost" aria-hidden="true">
              {PHRASE.title}
            </span>
            <span className="type-live">
              {title}
              {!titleDone && <span className="type-caret" aria-hidden="true" />}
            </span>
          </h1>
          <p className="home-sub" aria-label={PHRASE.sub}>
            <span className="type-ghost" aria-hidden="true">
              {PHRASE.sub}
            </span>
            <span className="type-live">
              {sub}
              {titleDone && !subDone && <span className="type-caret" aria-hidden="true" />}
            </span>
          </p>
        </div>

        <div className="home-composer">
          <Composer
            onSend={onSend}
            autoFocus
            model={model}
            onPickModel={onPickModel}
          />
        </div>
      </div>
    </div>
  );
}
