import { Feather } from 'lucide-react';
import Composer from './Composer';
import { CHIPS } from '../data/mock';
import { chipIcon } from './Sidebar';

type Props = {
  onSend: (text: string) => void;
  modelLabel?: string;
  onPickModel?: () => void;
};

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Home({ onSend, modelLabel, onPickModel }: Props) {
  return (
    <div className="home">
      <div className="home-inner">
        <div className="home-head">
          <div className="home-mark">
            <Feather />
          </div>
          <h1 className="home-title">{greeting()}</h1>
          <p className="home-sub">What would you like to work on today?</p>
        </div>

        <div className="chips">
          {CHIPS.map((c) => {
            const Icon = chipIcon(c.icon);
            return (
              <button key={c.label} className="chip" type="button" onClick={() => onSend(c.label)}>
                <Icon />
                {c.label}
              </button>
            );
          })}
        </div>

        <div className="home-composer">
          <Composer onSend={onSend} autoFocus modelLabel={modelLabel} onPickModel={onPickModel} />
          <div className="disclaimer">
            Plume can make mistakes. Check important information.
          </div>
        </div>
      </div>
    </div>
  );
}
