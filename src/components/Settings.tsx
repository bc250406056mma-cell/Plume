import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  Cloud,
  Cpu,
  Download,
  FileText,
  Github,
  Info,
  Keyboard,
  Loader2,
  Mic,
  Moon,
  Palette,
  Plus,
  Puzzle,
  Router,
  Shield,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  User,
  Volume2,
  Wand2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { voiceStatusText, type ElVoice } from '../voice';
import { getHiddenGroups, PROVIDER_GROUPS, setGroupHidden } from '../data/models';
import {
  loadInstructions,
  loadLanguage,
  loadMemories,
  loadStyle,
  memoriesOn,
  referenceHistoryOn,
  type ResponseStyle,
} from '../personalize';
import {
  APP_VERSION,
  beginUpdate,
  fetchLatestVersion,
  isNewer,
} from '../version';
import { EDITIONS, EDITION_ORDER, type Edition } from '../editions';

type Theme = 'light' | 'dark' | 'system';

type Props = {
  open: boolean;
  onClose: () => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
  /** Active workspace edition (the theme grid in Appearance). */
  edition: Edition;
  setEdition: (e: Edition) => void;
  onNewChat: () => void;
  onClearHistory: () => void;
  /** Section to jump to when the dialog opens (sidebar profile → Account). */
  openSection?: SectionId;
  name: string;
  setName: (n: string) => void;
  account: { name: string; email: string } | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onExport: () => void;
  voiceOn: boolean;
  setVoiceOn: (v: boolean) => void;
  elVoices: ElVoice[];
  elReady: boolean;
  elReason?: string;
  elVoiceId: string;
  setElVoiceId: (id: string) => void;
  voiceURI: string;
  setVoiceURI: (v: string) => void;
  deviceVoices: SpeechSynthesisVoice[];
  rate: number;
  setRate: (r: number) => void;
  onTestVoice: () => void;
  onVoiceCreated: (voiceId: string) => void;
  voiceWarn?: string | null;
};

const SECTIONS = [
  { id: 'account', label: 'Account', icon: User, group: 'Account' },
  { id: 'general', label: 'General', icon: SlidersHorizontal, group: 'Preferences' },
  { id: 'appearance', label: 'Appearance', icon: Palette, group: 'Preferences' },
  { id: 'models', label: 'Models', icon: Cpu, group: 'Preferences' },
  { id: 'voice', label: 'Voice & audio', icon: Mic, group: 'Preferences' },
  { id: 'personalization', label: 'Personalization', icon: Sparkles, group: 'Preferences' },
  { id: 'memory', label: 'Memory', icon: Brain, group: 'Preferences' },
  { id: 'apps', label: 'Connected apps', icon: Puzzle, group: 'Preferences' },
  { id: 'privacy', label: 'Data & privacy', icon: Shield, group: 'App' },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard, group: 'App' },
  { id: 'about', label: 'About', icon: Info, group: 'App' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];

/** Icons for the Settings → Models provider rows. */
const GROUP_ICONS: Record<string, LucideIcon> = {
  '9router': Router,
  opencode: Terminal,
  freemodel: Sparkles,
  'ollama-cloud': Cloud,
  openrouter: Shuffle,
};

/** Nested groups, Claude-style: a heading with its sections beneath it. */
const GROUPS = (['Account', 'Preferences', 'App'] as const).map((label) => ({
  label,
  items: SECTIONS.filter((s) => s.group === label),
}));

/** Settings → Personalization: how long replies should be. */
const RESPONSE_STYLES: { id: ResponseStyle; label: string }[] = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'concise', label: 'Concise' },
  { id: 'detailed', label: 'Detailed' },
];

/** Settings → Connected apps. */
const CONNECTED_APPS: {
  id: string;
  label: string;
  desc: string;
  icon: LucideIcon;
}[] = [
  {
    id: 'drive',
    label: 'Google Drive',
    desc: 'Search and summarize Docs, Sheets and Slides.',
    icon: Cloud,
  },
  {
    id: 'slack',
    label: 'Slack',
    desc: 'Draft messages and recap channel threads.',
    icon: Puzzle,
  },
  {
    id: 'notion',
    label: 'Notion',
    desc: 'Pull notes and pages into your answers.',
    icon: FileText,
  },
  {
    id: 'github',
    label: 'GitHub',
    desc: 'Read issues and reviews from your repos.',
    icon: Github,
  },
];

export default function Settings({
  open,
  onClose,
  theme,
  setTheme,
  edition,
  setEdition,
  onNewChat,
  onClearHistory,
  openSection,
  name,
  setName,
  account,
  onSignIn,
  onSignOut,
  onExport,
  voiceOn,
  setVoiceOn,
  elVoices,
  elReady,
  elReason,
  elVoiceId,
  setElVoiceId,
  voiceURI,
  setVoiceURI,
  deviceVoices,
  rate,
  setRate,
  onTestVoice,
  onVoiceCreated,
  voiceWarn,
}: Props) {
  const [section, setSection] = useState<SectionId>('general');
  const [designing, setDesigning] = useState(false);
  const [designMsg, setDesignMsg] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<
    'idle' | 'checking' | 'ok' | 'available' | 'error'
  >('idle');
  const [latestVersion, setLatestVersion] = useState('');

  // Auto-update: background checker in App installs new builds by itself
  // when the app is idle on the home screen (toggle lives in About).
  const [autoUpdate, setAutoUpdateState] = useState(
    () => localStorage.getItem('plume-autoupdate') !== 'off',
  );
  const setAutoUpdate = (on: boolean) => {
    setAutoUpdateState(on);
    localStorage.setItem('plume-autoupdate', on ? 'on' : 'off');
    // let App's background updater pick the toggle up immediately
    window.dispatchEvent(new CustomEvent('plume-autoupdate', { detail: on }));
  };

  // Mobile (≤480px): Settings is its own full-screen page — a grouped list
  // screen and a section screen that swap in place — not the two-column
  // modal desktop keeps.
  const [isNarrow, setIsNarrow] = useState(
    () => window.matchMedia('(max-width: 480px)').matches,
  );
  const [mobileView, setMobileView] = useState<'list' | 'section'>('list');

  // Settings → Models: provider groups Auto skips when switched off.
  // Empty (default) = unleashed — every group is on.
  const [hiddenGroups, setHiddenGroups] = useState(getHiddenGroups);

  const toggleGroup = (provider: string, show: boolean) => {
    setGroupHidden(provider, !show);
    setHiddenGroups(getHiddenGroups());
  };

  // ---- Personalization / Memory / General / Privacy --------------------
  // Each setter writes straight to localStorage; src/personalize.ts reads it
  // back when the next message is sent, so edits apply immediately.
  const store = (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* storage unavailable — the setting just won't persist */
    }
  };

  const [instructions, setInstructions] = useState(() => loadInstructions());
  const [style, setStyle] = useState<ResponseStyle>(() => loadStyle());
  const [memoryOn, setMemoryOn] = useState(() => memoriesOn());
  const [reference, setReference] = useState(() => referenceHistoryOn());
  const [memories, setMemories] = useState<string[]>(() => loadMemories());
  const [draftMemory, setDraftMemory] = useState('');

  const [lang, setLang] = useState(() => loadLanguage());
  const [enterSends, setEnterSends] = useState(
    () => localStorage.getItem('plume-enter-sends') !== 'off',
  );
  const [training, setTraining] = useState(
    () => localStorage.getItem('plume-training') === 'on',
  );

  const APP_DEFAULTS: Record<string, boolean> = {
    drive: true,
    slack: false,
    notion: false,
    github: false,
  };
  const [connected, setConnected] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('plume-apps');
      const saved = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
      return { ...APP_DEFAULTS, ...saved };
    } catch {
      return { ...APP_DEFAULTS };
    }
  });
  const setApp = (id: string, on: boolean) => {
    const next = { ...connected, [id]: on };
    setConnected(next);
    store('plume-apps', JSON.stringify(next));
  };

  const addMemory = () => {
    const text = draftMemory.trim();
    if (!text) return;
    const next = [...memories, text];
    setMemories(next);
    setDraftMemory('');
    store('plume-memories', JSON.stringify(next));
  };
  const removeMemory = (index: number) => {
    const next = memories.filter((_, i) => i !== index);
    setMemories(next);
    store('plume-memories', JSON.stringify(next));
  };

  /** Account → wipe every Plume key on this device and start over. */
  const resetDevice = () => {
    const ok = window.confirm(
      'Reset Plume on this device?\n\nThis clears every chat, memory and setting stored in this browser. It cannot be undone.',
    );
    if (!ok) return;
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith('plume-'))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      /* storage unavailable — nothing to clear */
    }
    window.location.reload();
  };

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 480px)');
    const onChange = () => {
      setIsNarrow(mq.matches);
      setMobileView('list');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Every open starts at the list screen on mobile.
  useEffect(() => {
    if (open) setMobileView('list');
  }, [open]);

  // Compare our bundled version against package.json on GitHub main — if the
  // repo is ahead (stale open tab / old APK shell), offer a reload.
  const checkForUpdate = async () => {
    if (updateState === 'checking') return;
    setUpdateState('checking');
    try {
      const latest = await fetchLatestVersion();
      setLatestVersion(latest);
      setUpdateState(isNewer(latest, APP_VERSION) ? 'available' : 'ok');
    } catch {
      setUpdateState('error');
    }
  };

  const createVoice = async () => {
    if (designing) return;
    setDesigning(true);
    setDesignMsg(null);
    try {
      const res = await fetch('/api/voice-design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text:
            'Hi, I am Plume, your friendly AI assistant. I can write code, explain ideas, draft messages, and help you think through hard problems. Every reply is written from scratch for you, in your own words, at your own pace, with care.',
          description: 'Warm, friendly assistant voice for Plume',
          name: 'Plume Voice',
        }),
      });
      const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const detail =
          typeof j?.detail === 'string'
            ? j.detail
            : (j?.detail as { message?: string })?.message ??
              (typeof j?.error === 'string' ? j.error : '');
        setDesignMsg(`Couldn't create voice — ${detail || String(res.status)}`);
        return;
      }
      const id = String(j?.voice_id ?? '');
      if (!id) {
        setDesignMsg('Voice created, but no id came back.');
        return;
      }
      setDesignMsg('Custom voice created ✓');
      onVoiceCreated(id);
    } catch (err) {
      setDesignMsg(
        `Couldn't reach the server — ${String(
          err instanceof Error ? err.message : err,
        )}`,
      );
    } finally {
      setDesigning(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Opened with a target section (sidebar profile → Account): jump there —
  // on narrow screens straight to that section's screen, not the list.
  // Opened without one (the gear) the dialog resumes the last section, but
  // Account itself belongs to the profile row: falling back to General
  // keeps the two entry points visibly distinct. The ref limits that
  // fallback to the actual closed → open transition, so resizing the
  // window while inside Account never kicks you out of it.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (!open) {
      wasOpen.current = false;
      return;
    }
    if (openSection) {
      setSection(openSection);
      if (isNarrow) setMobileView('section');
    } else if (!wasOpen.current && section === 'account') {
      setSection('general');
    }
    wasOpen.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, openSection, isNarrow]);

  if (!open) return null;

  const sectionLabel =
    SECTIONS.find((s) => s.id === section)?.label ?? 'Settings';

  return (
    <div
      className={`settings-page${isNarrow ? ' is-narrow' : ''}${
        isNarrow && mobileView === 'list' ? ' view-list' : ''
      }`}
      role="dialog"
      aria-label="Settings"
    >
      {/* Top bar: ← steps back to the list on mobile, closes on desktop. */}
      <div className="settings-bar">
        <button
          className="icon-btn settings-back"
          type="button"
          aria-label={
            isNarrow && mobileView === 'section' ? 'Back' : 'Close settings'
          }
          onClick={() =>
            isNarrow && mobileView === 'section'
              ? setMobileView('list')
              : onClose()
          }
        >
          <ArrowLeft />
        </button>
        <span className="settings-bar-title">
          {isNarrow && mobileView === 'section' ? sectionLabel : 'Settings'}
        </span>
      </div>

      <div className="settings-body">
        <nav className="settings-nav" aria-label="Settings sections">
          {/* Claude-style grouped vertical list — shown at every width,
              including portrait phones. */}
          <div className="settings-nav-list">
            {GROUPS.map((g) => (
              <div key={g.label} className="settings-nav-group">
                <div className="settings-nav-group-label">{g.label}</div>
                {g.items.map((s) => {
                  const Icon = s.icon;
                  return (
                    <button
                      key={s.id}
                      className={`settings-nav-item${
                        section === s.id ? ' active' : ''
                      }`}
                      type="button"
                      onClick={() => {
                        setSection(s.id);
                        // mobile page: a tap opens that section's screen
                        if (isNarrow) setMobileView('section');
                      }}
                    >
                      <Icon />
                      {s.label}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </nav>

        <div className="settings-content">
          {section === 'account' && (
            <>
              <h2 className="settings-heading">Account</h2>
              <p className="settings-sub">Your Plume profile on this device.</p>
              <div className="settings-card">
                <div className="settings-profile">
                  <span className="settings-avatar">
                    {name.trim().charAt(0).toUpperCase() || 'G'}
                  </span>
                  <div>
                    <div className="settings-profile-name">
                      {name || 'Guest'}{' '}
                      <span className="pill-ok">Free plan</span>
                    </div>
                    <div className="settings-profile-plan">
                      {account
                        ? `${account.email} · stored in this browser`
                        : 'Not signed in · chats stay in this browser'}
                    </div>
                  </div>
                </div>
                <div className="settings-row">
                  <div>
                    <div className="settings-row-label">Display name</div>
                    <div className="settings-row-desc">
                      Shown in the sidebar and chat
                    </div>
                  </div>
                  <input
                    className="settings-input"
                    type="text"
                    value={name}
                    maxLength={40}
                    placeholder="Guest"
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="settings-row">
                  <div className="settings-row-label">Plan</div>
                  <div className="settings-row-value">
                    Free · 50 model requests / day
                  </div>
                </div>
                <div className="settings-row">
                  <div>
                    <div className="settings-row-label">
                      {account ? 'Session' : 'Sign in'}
                    </div>
                    <div className="settings-row-desc">
                      {account
                        ? 'Signed in on this device'
                        : 'Attach chats and your name to an account'}
                    </div>
                  </div>
                  {account ? (
                    <button
                      className="settings-btn"
                      type="button"
                      onClick={onSignOut}
                    >
                      Sign out
                    </button>
                  ) : (
                    <button
                      className="settings-btn"
                      type="button"
                      onClick={onSignIn}
                    >
                      Sign in
                    </button>
                  )}
                </div>
              </div>

              <div className="settings-row">
                <div className="settings-row-main">
                  <span className="settings-row-icon danger" aria-hidden="true">
                    <Trash2 size={15} />
                  </span>
                  <div>
                    <div className="settings-row-label">Reset Plume</div>
                    <div className="settings-row-desc">
                      Delete every chat, memory and setting stored in this
                      browser
                    </div>
                  </div>
                </div>
                <button
                  className="settings-btn danger"
                  type="button"
                  onClick={resetDevice}
                >
                  Reset device
                </button>
              </div>
            </>
          )}

          {section === 'appearance' && (
            <>
              <h2 className="settings-heading">Appearance</h2>
              <p className="settings-sub">Light or dark, and the workspace edition.</p>

              <div className="settings-row mode-row">
                <div>
                  <div className="settings-row-label">Mode</div>
                  <div className="settings-row-desc">
                    Choose how Plume looks on this device
                  </div>
                </div>
                <div className="seg-group" role="group" aria-label="Appearance">
                  {(['light', 'dark', 'system'] as Theme[]).map((t) => (
                    <button
                      key={t}
                      className={`seg-btn${theme === t ? ' on' : ''}`}
                      type="button"
                      aria-pressed={theme === t}
                      onClick={() => setTheme(t)}
                    >
                      {t === 'light'
                        ? 'Light'
                        : t === 'dark'
                          ? 'Dark'
                          : 'System'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-row stack">
                <div>
                  <div className="settings-row-label">Theme</div>
                  <div className="settings-row-desc">
                    Workspace edition — paints the whole app, paper to ink
                  </div>
                </div>
                <div className="theme-grid" role="group" aria-label="Theme">
                  {EDITION_ORDER.map((key) => {
                    const meta = EDITIONS[key];
                    const on = edition === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`theme-card${on ? ' on' : ''}`}
                        aria-pressed={on}
                        onClick={() => setEdition(key)}
                      >
                        <span className="theme-card-swatches" aria-hidden="true">
                          {meta.swatch.map((c) => (
                            <i key={c} style={{ background: c }} />
                          ))}
                        </span>
                        <span className="theme-card-name">{meta.label}</span>
                        <span className="theme-card-era">{meta.heritage}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {section === 'general' && (
            <>
              <h2 className="settings-heading">General</h2>
              <p className="settings-sub">Chat and app preferences.</p>

              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Language</div>
                  <div className="settings-row-desc">
                    Interface and spell-check language
                  </div>
                </div>
                <select
                  className="settings-select"
                  aria-label="Language"
                  value={lang}
                  onChange={(e) => {
                    const v = e.target.value;
                    setLang(v);
                    store('plume-lang', v);
                    document.documentElement.lang = v;
                  }}
                >
                  <option value="en">English (US)</option>
                  <option value="en-GB">English (UK)</option>
                  <option value="fr">Français</option>
                  <option value="es">Español</option>
                  <option value="de">Deutsch</option>
                  <option value="hi">हिन्दी</option>
                </select>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Send with Enter</div>
                  <div className="settings-row-desc">
                    Press Shift + Enter to add a new line
                  </div>
                </div>
                <button
                  className={`switch${enterSends ? ' on' : ''}`}
                  type="button"
                  role="switch"
                  aria-checked={enterSends}
                  aria-label="Send with Enter"
                  onClick={() => {
                    const next = !enterSends;
                    setEnterSends(next);
                    store('plume-enter-sends', next ? 'on' : 'off');
                  }}
                >
                  <span className="switch-thumb" />
                </button>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Search</div>
                  <div className="settings-row-desc">Open search from anywhere</div>
                </div>
                <span className="kbd">⌘K</span>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">New chat</div>
                  <div className="settings-row-desc">Clear the current conversation</div>
                </div>
                <button
                  className="settings-btn"
                  type="button"
                  onClick={() => {
                    onNewChat();
                    onClose();
                  }}
                >
                  Start new chat
                </button>
              </div>
            </>
          )}

          {section === 'models' && (
            <>
              <h2 className="settings-heading">Models</h2>
              <p className="settings-sub">
                On by default — Auto walks the whole queue, cheapest/free
                first. Switch a group off and Auto skips it.
              </p>
              {PROVIDER_GROUPS.map((g) => {
                const on = !hiddenGroups.includes(g.provider);
                const Icon = GROUP_ICONS[g.provider] ?? Cpu;
                return (
                  <div key={g.id} className="model-group-block">
                    <div className="settings-row">
                      <div className="settings-row-main">
                        <span className="settings-row-icon" aria-hidden="true">
                          <Icon size={15} />
                        </span>
                        <div>
                          <div className="settings-row-label">{g.label}</div>
                          <div className="settings-row-desc">{g.desc}</div>
                        </div>
                      </div>
                      <button
                        className={`switch${on ? ' on' : ''}`}
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={`${g.label} in Auto`}
                        title={on ? 'On — click to switch off' : 'Off — click to switch on'}
                        onClick={() => toggleGroup(g.provider, !on)}
                      >
                        <span className="switch-thumb" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {section === 'voice' && (
            <>
              <h2 className="settings-heading">Voice &amp; audio</h2>
              <p className="settings-sub">
                {elReady
                  ? 'Replies are spoken with ElevenLabs neural voices.'
                  : 'ElevenLabs isn’t connected yet, so Plume uses your device voice.'}
              </p>
              {!elReady && (
                <div className="voice-hint">
                  <span className="voice-hint-dot" />
                  <span>{voiceStatusText(elReason)}</span>
                </div>
              )}
              {voiceWarn && (
                <div className="voice-hint">
                  <span className="voice-hint-dot" />
                  <span>{voiceWarn}</span>
                </div>
              )}
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Read replies aloud</div>
                  <div className="settings-row-desc">Plume speaks each finished response aloud</div>
                </div>
                <button
                  className={`switch${voiceOn ? ' on' : ''}`}
                  type="button"
                  role="switch"
                  aria-checked={voiceOn}
                  aria-label="Read replies aloud"
                  onClick={() => setVoiceOn(!voiceOn)}
                >
                  <span className="switch-thumb" />
                </button>
              </div>

              {elReady && (
                <div className="settings-row">
                  <div>
                    <div className="settings-row-label">ElevenLabs voice</div>
                    <div className="settings-row-desc">
                      {elVoices.length} neural voice{elVoices.length === 1 ? '' : 's'} ·{' '}
                      {elVoices.every((v) => v.category === 'free')
                        ? 'free on ElevenLabs'
                        : 'from your account'}
                    </div>
                  </div>
                  <select
                    className="settings-select"
                    value={elVoiceId}
                    onChange={(e) => setElVoiceId(e.target.value)}
                  >
                    {elVoices.map((v: ElVoice) => (
                      <option key={v.id} value={v.id}>
                        {v.name} — {v.blurb ?? v.category}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="settings-row">
                <div>
                  <div className="settings-row-label">
                    {elReady ? 'Fallback voice' : 'Voice'}
                  </div>
                  <div className="settings-row-desc">
                    {elReady
                      ? 'Used if ElevenLabs is unreachable'
                      : `${deviceVoices.length} system voice${
                          deviceVoices.length === 1 ? '' : 's'
                        } available`}
                  </div>
                </div>
                <select
                  className="settings-select"
                  value={voiceURI}
                  disabled={!deviceVoices.length}
                  onChange={(e) => setVoiceURI(e.target.value)}
                >
                  <option value="">Default voice</option>
                  {deviceVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} · {v.lang}
                    </option>
                  ))}
                </select>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Speech rate</div>
                  <div className="settings-row-desc">How fast replies are spoken</div>
                </div>
                <div className="settings-rate">
                  <input
                    className="settings-range"
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.1}
                    value={rate}
                    aria-label="Speech rate"
                    onChange={(e) => setRate(Number(e.target.value))}
                  />
                  <span className="settings-row-value">{rate.toFixed(1)}×</span>
                </div>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Test</div>
                  <div className="settings-row-desc">Preview the selected voice</div>
                </div>
                <button className="settings-btn" type="button" onClick={onTestVoice}>
                  <Volume2 style={{ width: 13, height: 13, marginRight: 6, verticalAlign: -2 }} />
                  Play sample
                </button>
              </div>

              {elReady && (
                <div className="settings-row">
                  <div>
                    <div className="settings-row-label">Create custom voice</div>
                    <div className="settings-row-desc">
                      Design a new voice from a short sample (free tier: 10 voices)
                    </div>
                  </div>
                  <button
                    className="settings-btn"
                    type="button"
                    disabled={designing}
                    onClick={() => void createVoice()}
                  >
                    {designing ? (
                      <Loader2 className="spin" style={{ width: 13, height: 13, marginRight: 6 }} />
                    ) : (
                      <Wand2 style={{ width: 13, height: 13, marginRight: 6, verticalAlign: -2 }} />
                    )}
                    {designing ? 'Designing…' : 'Design voice'}
                  </button>
                </div>
              )}
              {designMsg && <p className="voice-msg">{designMsg}</p>}
            </>
          )}

          {section === 'personalization' && (
            <>
              <h2 className="settings-heading">Personalization</h2>
              <p className="settings-sub">
                Added to Plume's instructions every time you send a message.
              </p>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Custom instructions</div>
                  <div className="settings-row-desc">
                    How Plume should write, format and behave
                  </div>
                </div>
              </div>
              <textarea
                className="settings-textarea"
                value={instructions}
                maxLength={600}
                placeholder="e.g. Answer in bullet points, sentence case. Prefer examples over theory."
                aria-label="Custom instructions"
                onChange={(e) => {
                  const v = e.target.value;
                  setInstructions(v);
                  store('plume-instructions', v);
                }}
              />
              <p className="settings-note">
                {instructions.trim()
                  ? `Active · ${instructions.trim().length}/600 characters`
                  : 'Nothing saved yet — Plume replies in its default style.'}
              </p>

              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Response style</div>
                  <div className="settings-row-desc">
                    Default tone and level of detail
                  </div>
                </div>
                <div className="seg-group" role="group" aria-label="Response style">
                  {RESPONSE_STYLES.map((s) => (
                    <button
                      key={s.id}
                      className={`seg-btn${style === s.id ? ' on' : ''}`}
                      type="button"
                      aria-pressed={style === s.id}
                      onClick={() => {
                        setStyle(s.id);
                        store('plume-style', s.id);
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {section === 'memory' && (
            <>
              <h2 className="settings-heading">Memory</h2>
              <p className="settings-sub">
                Facts Plume keeps between chats and sends along with your
                messages.
              </p>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Saved memories</div>
                  <div className="settings-row-desc">
                    Let Plume use what it remembers about you
                  </div>
                </div>
                <button
                  className={`switch${memoryOn ? ' on' : ''}`}
                  type="button"
                  role="switch"
                  aria-checked={memoryOn}
                  aria-label="Saved memories"
                  onClick={() => {
                    const next = !memoryOn;
                    setMemoryOn(next);
                    store('plume-memory', next ? 'on' : 'off');
                  }}
                >
                  <span className="switch-thumb" />
                </button>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Reference chat history</div>
                  <div className="settings-row-desc">
                    Share your recent chat titles as context
                  </div>
                </div>
                <button
                  className={`switch${reference ? ' on' : ''}`}
                  type="button"
                  role="switch"
                  aria-checked={reference}
                  aria-label="Reference chat history"
                  onClick={() => {
                    const next = !reference;
                    setReference(next);
                    store('plume-reference', next ? 'on' : 'off');
                  }}
                >
                  <span className="switch-thumb" />
                </button>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Manage memories</div>
                  <div className="settings-row-desc">
                    {memories.length === 0
                      ? 'No saved facts yet'
                      : `${memories.length} saved fact${memories.length === 1 ? '' : 's'}`}
                  </div>
                </div>
              </div>
              <div className="memory-add">
                <input
                  className="settings-input"
                  type="text"
                  value={draftMemory}
                  maxLength={140}
                  placeholder="e.g. I write TypeScript for a living"
                  aria-label="New memory"
                  onChange={(e) => setDraftMemory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addMemory();
                    }
                  }}
                />
                <button
                  className="settings-btn"
                  type="button"
                  onClick={addMemory}
                  disabled={!draftMemory.trim()}
                >
                  <Plus style={{ width: 13, height: 13, marginRight: 6 }} />
                  Add
                </button>
              </div>
              <ul className="memory-list">
                {memories.length === 0 && (
                  <li className="memory-empty">
                    Nothing saved yet. Add a fact and Plume will use it in
                    every reply.
                  </li>
                )}
                {memories.map((m, i) => (
                  <li className="memory-item" key={`${m}-${i}`}>
                    <span className="memory-text">{m}</span>
                    <button
                      className="memory-x"
                      type="button"
                      aria-label={`Forget: ${m}`}
                      title="Forget this"
                      onClick={() => removeMemory(i)}
                    >
                      <X />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {section === 'apps' && (
            <>
              <h2 className="settings-heading">Connected apps</h2>
              <p className="settings-sub">
                Services Plume can read from and write to.
              </p>
              {CONNECTED_APPS.map((app) => {
                const on = !!connected[app.id];
                const Icon = app.icon;
                return (
                  <div className="settings-row" key={app.id}>
                    <div className="settings-row-main">
                      <span
                        className={`settings-row-icon${on ? ' ok' : ''}`}
                        aria-hidden="true"
                      >
                        <Icon size={15} />
                      </span>
                      <div>
                        <div className="settings-row-label">
                          {app.label}{' '}
                          {on && <span className="pill-ok">Connected</span>}
                        </div>
                        <div className="settings-row-desc">{app.desc}</div>
                      </div>
                    </div>
                    <button
                      className="settings-btn"
                      type="button"
                      onClick={() => setApp(app.id, !on)}
                    >
                      {on ? 'Disconnect' : 'Connect'}
                    </button>
                  </div>
                );
              })}
            </>
          )}

          {section === 'shortcuts' && (
            <>
              <h2 className="settings-heading">Shortcuts</h2>
              <p className="settings-sub">Keyboard shortcuts for Plume.</p>
              <div className="settings-row">
                <div className="settings-row-label">Search</div>
                <span className="kbd">⌘K</span>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Send message</div>
                <span className="kbd">Enter</span>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">New line in message</div>
                <span className="kbd">Shift + Enter</span>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Close modal / overlay</div>
                <span className="kbd">Esc</span>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Toggle theme</div>
                <span className="kbd">
                  <Moon style={{ width: 12, height: 12, marginRight: 5, verticalAlign: -1.5 }} />
                  top bar
                </span>
              </div>
            </>
          )}

          {section === 'privacy' && (
            <>
              <h2 className="settings-heading">Data &amp; privacy</h2>
              <p className="settings-sub">Manage the data stored in this browser.</p>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Export conversation</div>
                  <div className="settings-row-desc">Download the current chat as a JSON file</div>
                </div>
                <button className="settings-btn" type="button" onClick={onExport}>
                  <Download style={{ width: 13, height: 13, marginRight: 6, verticalAlign: -2 }} />
                  Export
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Clear conversation</div>
                  <div className="settings-row-desc">Remove all messages from this chat</div>
                </div>
                <button
                  className="settings-btn danger"
                  type="button"
                  onClick={() => {
                    onNewChat();
                    onClose();
                  }}
                >
                  <Trash2 style={{ width: 13, height: 13, marginRight: 6, verticalAlign: -2 }} />
                  Clear
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Clear all history</div>
                  <div className="settings-row-desc">Delete every saved conversation from the sidebar</div>
                </div>
                <button
                  className="settings-btn danger"
                  type="button"
                  onClick={() => {
                    if (window.confirm('Delete all saved conversations? This cannot be undone.')) {
                      onClearHistory();
                    }
                  }}
                >
                  <Trash2 style={{ width: 13, height: 13, marginRight: 6, verticalAlign: -2 }} />
                  Clear all
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Improve Plume</div>
                  <div className="settings-row-desc">
                    Share anonymized usage data to help fix bugs and shape new features
                  </div>
                </div>
                <button
                  className={`switch${training ? ' on' : ''}`}
                  type="button"
                  role="switch"
                  aria-checked={training}
                  aria-label="Improve Plume"
                  onClick={() => {
                    const next = !training;
                    setTraining(next);
                    store('plume-training', next ? 'on' : 'off');
                  }}
                >
                  <span className="switch-thumb" />
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Stored locally</div>
                  <div className="settings-row-desc">Chats, theme and settings · never leave this device</div>
                </div>
                <div className="settings-row-value">localStorage</div>
              </div>
            </>
          )}

          {section === 'about' && (
            <>
              <h2 className="settings-heading">About</h2>
              <p className="settings-sub">Build information.</p>
              <div className="settings-row">
                <div className="settings-row-label">Version</div>
                <div className="settings-row-value">Plume {APP_VERSION}</div>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Update</div>
                <div className="settings-row-value">
                  <button
                    className="settings-btn"
                    type="button"
                    onClick={checkForUpdate}
                    disabled={updateState === 'checking'}
                  >
                    {updateState === 'checking' && (
                      <Loader2 className="update-spin" size={13} />
                    )}
                    {updateState === 'checking'
                      ? 'Checking…'
                      : 'Check for update'}
                  </button>
                </div>
              </div>
              {updateState !== 'idle' && updateState !== 'checking' && (
                <p className={`update-status ${updateState}`}>
                  {updateState === 'ok' && `✓ You're up to date (v${APP_VERSION}).`}
                  {updateState === 'available' && (
                    <>
                      v{latestVersion} is available.{' '}
                      <button
                        className="settings-btn update-reload"
                        type="button"
                        onClick={() => beginUpdate(latestVersion)}
                      >
                        Update now
                      </button>
                    </>
                  )}
                  {updateState === 'error' &&
                    "⚠ Couldn't reach GitHub — check your connection."}
                </p>
              )}
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Auto update</div>
                  <div className="settings-row-desc">
                    Install new versions automatically when Plume is idle
                  </div>
                </div>
                <button
                  className={`switch${autoUpdate ? ' on' : ''}`}
                  type="button"
                  role="switch"
                  aria-checked={autoUpdate}
                  aria-label="Auto update"
                  onClick={() => setAutoUpdate(!autoUpdate)}
                >
                  <span className="switch-thumb" />
                </button>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Android app</div>
                <div className="settings-row-value">
                  <a
                    href="https://github.com/bc250406056mma-cell/Plume/releases/download/android-latest/Plume.apk"
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    Download APK
                  </a>
                </div>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Design</div>
                <div className="settings-row-value">Figma — Plume Agent Interface</div>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Model catalog</div>
                <div className="settings-row-value">models.dev</div>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Ollama Cloud</div>
                  <div className="settings-row-desc">
                    30 key-backed models in Auto’s queue — inference needs an
                    Ollama plan at ollama.com/plans
                  </div>
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">OpenCode</div>
                  <div className="settings-row-desc">
                    Gateway models (Claude, GPT, Gemini, Grok…) in Auto’s
                    queue — needs balance or opencode.ai/go
                  </div>
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">FreeModel</div>
                  <div className="settings-row-desc">
                    OpenAI-compatible gateway on an fm_ key — its chat models
                    join Auto’s queue
                  </div>
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">9Router</div>
                  <div className="settings-row-desc">
                    Local gateway on port 20128 — 970 models, free
                  </div>
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">OpenRouter</div>
                  <div className="settings-row-desc">
                    Free model list — 50 requests / day
                  </div>
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Voice</div>
                  <div className="settings-row-desc">
                    ElevenLabs neural voices when a key is set — your device
                    voice otherwise
                  </div>
                </div>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Accounts</div>
                <div className="settings-row-value">This browser only</div>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Built with</div>
                <div className="settings-row-value">React 18 · Vite · TypeScript</div>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Fonts</div>
                <div className="settings-row-value">DM Sans (bundled)</div>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Live site</div>
                <div className="settings-row-value">
                  <a
                    href="https://plume-xi-sable.vercel.app/"
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    plume-xi-sable.vercel.app
                  </a>
                </div>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Source code</div>
                <div className="settings-row-value">
                  <a
                    href="https://github.com/bc250406056mma-cell/Plume"
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    GitHub — bc250406056mma-cell/Plume
                  </a>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
