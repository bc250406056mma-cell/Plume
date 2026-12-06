import { useEffect, useRef, useState } from 'react';
import { Menu, Moon, Sun } from 'lucide-react';
import Sidebar from './components/Sidebar';
import Home from './components/Home';
import Chat from './components/Chat';
import Composer from './components/Composer';
import SearchModal from './components/SearchModal';
import ModelPicker from './components/ModelPicker';
import Settings from './components/Settings';
import { nextId, type Msg } from './data/mock';
import {
  DEFAULT_MODEL_INFO,
  loadModels,
  resolveOpenRouterId,
  type ModelInfo,
} from './data/models';
import { SKILLS, DEFAULT_INSTALLED, type CustomSkill } from './data/skills';
import { friendlyError, streamChat } from './api';

const SYSTEM_PROMPT =
  'You are Plume, a concise and helpful AI assistant. Keep answers clear and to the point.';

const speak = (text: string, voiceURI: string, rate: number) => {
  if (typeof speechSynthesis === 'undefined' || !text.trim()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = speechSynthesis.getVoices().find((x) => x.voiceURI === voiceURI);
  if (v) u.voice = v;
  u.rate = rate;
  speechSynthesis.speak(u);
};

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
  const [modelOpen, setModelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [model, setModel] = useState<ModelInfo | null>(DEFAULT_MODEL_INFO);
  const [name, setName] = useState(() => localStorage.getItem('plume-name') ?? 'Guest');
  const [voiceOn, setVoiceOn] = useState(
    () => localStorage.getItem('plume-voice') === 'on',
  );
  const [voiceURI, setVoiceURI] = useState(
    () => localStorage.getItem('plume-voice-uri') ?? '',
  );
  const [rate, setRate] = useState(() => {
    const r = Number(localStorage.getItem('plume-voice-rate'));
    return r >= 0.5 && r <= 2 ? r : 1;
  });
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [skills, setSkills] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('plume-skills');
      if (raw) return JSON.parse(raw) as string[];
    } catch {
      /* ignore corrupt storage */
    }
    return ['code-review', 'explain'];
  });
  const [installedSkills, setInstalledSkills] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('plume-skills-installed');
      if (raw) return JSON.parse(raw) as string[];
    } catch {
      /* ignore corrupt storage */
    }
    return DEFAULT_INSTALLED;
  });
  const [customSkills, setCustomSkills] = useState<CustomSkill[]>(() => {
    try {
      const raw = localStorage.getItem('plume-skills-custom');
      if (raw) return JSON.parse(raw) as CustomSkill[];
    } catch {
      /* ignore corrupt storage */
    }
    return [];
  });
  const abortRef = useRef<AbortController | null>(null);

  const modelLabel = model ? model.name : undefined;

  const inChat = messages.length > 0;

  const activeIds = new Set(installedSkills);
  const skillLabels = [
    ...SKILLS.filter((s) => activeIds.has(s.id) && skills.includes(s.id)).map((s) => s.label),
    ...customSkills.filter((c) => skills.includes(c.id)).map((c) => c.label),
  ];
  const systemPrompt =
    skillLabels.length > 0
      ? `${SYSTEM_PROMPT} The user has enabled these skills: ${skillLabels.join(
          ', ',
        )}. Apply them when relevant.`
      : SYSTEM_PROMPT;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('plume-theme', theme);
  }, [theme]);

  useEffect(() => {
    const trimmed = name.trim();
    localStorage.setItem('plume-name', trimmed || 'Guest');
  }, [name]);

  useEffect(() => {
    localStorage.setItem('plume-voice', voiceOn ? 'on' : 'off');
    localStorage.setItem('plume-voice-uri', voiceURI);
    localStorage.setItem('plume-voice-rate', String(rate));
  }, [voiceOn, voiceURI, rate]);

  useEffect(() => {
    localStorage.setItem('plume-skills', JSON.stringify(skills));
  }, [skills]);

  useEffect(() => {
    localStorage.setItem('plume-skills-installed', JSON.stringify(installedSkills));
  }, [installedSkills]);

  useEffect(() => {
    localStorage.setItem('plume-skills-custom', JSON.stringify(customSkills));
  }, [customSkills]);

  // load browser voices (async — refresh on voiceschanged)
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return;
    const load = () => setVoices(speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener('voiceschanged', load);
    return () => speechSynthesis.removeEventListener('voiceschanged', load);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const send = (text: string) => {
    const userMsg: Msg = { id: nextId(), role: 'user', text };
    const assistantId = nextId();
    const history = [...messages, userMsg];
    setMessages([...history, { id: assistantId, role: 'assistant', text: '' }]);
    setThinking(true);

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    void (async () => {
      let firstDelta = true;
      let full = '';
      try {
        const all = await loadModels();
        const modelId = resolveOpenRouterId(model, all);
        await streamChat({
          model: modelId,
          messages: [
            { role: 'system', content: systemPrompt },
            ...history.map((m) => ({ role: m.role, content: m.text })),
          ],
          signal: ctrl.signal,
          onDelta: (delta) => {
            full += delta;
            if (firstDelta) {
              firstDelta = false;
              setThinking(false);
            }
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, text: m.text + delta } : m,
              ),
            );
          },
        });
        setThinking(false);
        if (voiceOn && full.trim()) speak(full, voiceURI, rate);
        // stream ended with no content at all
        setMessages((prev) => {
          const cur = prev.find((m) => m.id === assistantId);
          if (cur && cur.text === '')
            return prev.map((m) =>
              m.id === assistantId
                ? { ...m, text: '⚠ Empty response — try another free model.', error: true }
                : m,
            );
          return prev;
        });
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setThinking(false);
        const msg = friendlyError(err);
        if (!msg) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, text: msg, error: true } : m,
          ),
        );
      } finally {
        if (abortRef.current === ctrl) abortRef.current = null;
      }
    })();
  };

  const newChat = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    setMessages([]);
    setThinking(false);
    setSidebarOpen(false);
  };

  const testVoice = () =>
    speak('Hello! This is Plume speaking. How can I help you today?', voiceURI, rate);

  const exportChat = () => {
    const data = {
      app: 'Plume',
      exportedAt: new Date().toISOString(),
      model: modelLabel ?? DEFAULT_MODEL_INFO.name,
      messages: messages.map((m) => ({ role: m.role, text: m.text })),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plume-chat-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="app">
      <Sidebar
        open={sidebarOpen}
        name={name}
        onNewChat={newChat}
        onSearch={() => {
          setSearchOpen(true);
          setSidebarOpen(false);
        }}
        onClose={() => setSidebarOpen(false)}
        onSettings={() => {
          setSettingsOpen(true);
          setSidebarOpen(false);
        }}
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
            <Chat messages={messages} thinking={thinking} userName={name} />
            <div className="chat-footer">
              <Composer
                onSend={send}
                placeholder="Follow up…"
                modelLabel={modelLabel}
                onPickModel={() => setModelOpen(true)}
              />
              <div className="disclaimer">
                Plume can make mistakes. Check important information.
              </div>
            </div>
          </>
        ) : (
          <Home
            onSend={send}
            modelLabel={modelLabel}
            onPickModel={() => setModelOpen(true)}
          />
        )}
      </div>

      {searchOpen && <SearchModal onClose={() => setSearchOpen(false)} />}
      <Settings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        setTheme={setTheme}
        defaultModel={modelLabel ?? DEFAULT_MODEL_INFO.name}
        onPickModel={() => {
          setSettingsOpen(false);
          setModelOpen(true);
        }}
        onNewChat={newChat}
        name={name}
        setName={setName}
        onExport={exportChat}
        voiceOn={voiceOn}
        setVoiceOn={setVoiceOn}
        voiceURI={voiceURI}
        setVoiceURI={setVoiceURI}
        rate={rate}
        setRate={setRate}
        voices={voices}
        onTestVoice={testVoice}
        installedSkills={installedSkills}
        setInstalledSkills={setInstalledSkills}
        skills={skills}
        setSkills={setSkills}
        customSkills={customSkills}
        setCustomSkills={setCustomSkills}
      />
      {modelOpen && (
        <ModelPicker
          open={modelOpen}
          onClose={() => setModelOpen(false)}
          selected={model ? `${model.provider}/${model.id}` : null}
          onSelect={setModel}
        />
      )}
    </div>
  );
}
