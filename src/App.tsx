import { useEffect, useRef, useState } from 'react';
import { Menu, Moon, Sun } from 'lucide-react';
import Sidebar from './components/Sidebar';
import Home from './components/Home';
import Chat from './components/Chat';
import Composer from './components/Composer';
import SearchModal from './components/SearchModal';
import { MOCK_REPLY, nextId, type Msg } from './data/mock';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('plume-theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return 'light';
  });
  const [messages, setMessages] = useState<Msg[]>([]);
  const [thinking, setThinking] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const timers = useRef<number[]>([]);

  const inChat = messages.length > 0;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('plume-theme', theme);
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const send = (text: string) => {
    setMessages((prev) => [...prev, { id: nextId(), role: 'user', text }]);
    setThinking(true);
    timers.current.push(
      window.setTimeout(() => {
        setThinking(false);
        setMessages((prev) => [
          ...prev,
          {
            id: nextId(),
            role: 'assistant',
            text: MOCK_REPLY,
            tool: 'plume-web',
          },
        ]);
      }, 1400),
    );
  };

  const newChat = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setMessages([]);
    setThinking(false);
    setSidebarOpen(false);
  };

  return (
    <div className="app">
      <Sidebar
        open={sidebarOpen}
        onNewChat={newChat}
        onSearch={() => {
          setSearchOpen(true);
          setSidebarOpen(false);
        }}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="main">
        <header className="topbar">
          <button
            className="icon-btn menu-btn"
            type="button"
            title="Menu"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu />
          </button>
          <span className="topbar-label">{inChat ? 'New chat' : 'Home'}</span>
          <div className="topbar-right">
            <span className="status-pill">
              <span className="status-dot" />
              Connected
            </span>
            <button
              className="icon-btn"
              type="button"
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun /> : <Moon />}
            </button>
          </div>
        </header>

        {inChat ? (
          <>
            <Chat messages={messages} thinking={thinking} />
            <div className="chat-footer">
              <Composer onSend={send} placeholder="Follow up…" />
              <div className="disclaimer">
                Plume can make mistakes. Check important information.
              </div>
            </div>
          </>
        ) : (
          <Home onSend={send} />
        )}
      </div>

      {searchOpen && <SearchModal onClose={() => setSearchOpen(false)} />}
    </div>
  );
}
