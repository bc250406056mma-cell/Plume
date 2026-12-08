import { Feather } from 'lucide-react';
import Composer from './Composer';

type Props = {
  onSend: (text: string) => void;
};

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Home({ onSend }: Props) {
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

        <div className="home-composer">
          <Composer onSend={onSend} autoFocus />
          <div className="disclaimer">
            Plume can make mistakes. Check important information.
          </div>
        </div>
      </div>
    </div>
  );
}
