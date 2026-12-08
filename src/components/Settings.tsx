import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Cpu,
  Database,
  Download,
  Info,
  Keyboard,
  Loader2,
  Mic,
  Moon,
  Palette,
  Play,
  SlidersHorizontal,
  Sun,
  Trash2,
  User,
  Volume2,
  Wand2,
} from 'lucide-react';
import { voiceStatusText, type ElVoice } from '../voice';
import {
  getClientKeys,
  getHiddenGroups,
  PROVIDER_GROUPS,
  saveClientKey,
  setGroupHidden,
  type ClientKeyId,
} from '../data/models';
import {
  APP_VERSION,
  beginUpdate,
  fetchLatestVersion,
  isNewer,
} from '../version';

type Theme = 'light' | 'dark';

type Props = {
  open: boolean;
  onClose: () => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
  defaultModel: string;
  onPickModel: () => void;
  onNewChat: () => void;
  name: string;
  setName: (n: string) => void;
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
  { id: 'profile', label: 'Profile', icon: User, group: 'Account' },
  { id: 'appearance', label: 'Appearance', icon: Palette, group: 'Preferences' },
  { id: 'general', label: 'General', icon: SlidersHorizontal, group: 'Preferences' },
  { id: 'models', label: 'Models', icon: Cpu, group: 'Preferences' },
  { id: 'voice', label: 'Voice', icon: Mic, group: 'Preferences' },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard, group: 'App' },
  { id: 'data', label: 'Data', icon: Database, group: 'App' },
  { id: 'about', label: 'About', icon: Info, group: 'App' },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

/** Nested groups, Claude-style: a heading with its sections beneath it. */
const GROUPS = (['Account', 'Preferences', 'App'] as const).map((label) => ({
  label,
  items: SECTIONS.filter((s) => s.group === label),
}));

export default function Settings({
  open,
  onClose,
  theme,
  setTheme,
  defaultModel,
  onPickModel,
  onNewChat,
  name,
  setName,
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
  const [section, setSection] = useState<SectionId>('appearance');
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

  // Settings → Models: which provider groups the picker shows, plus keys the
  // user types themselves (kept on this device, sent only to our /api proxy
  // over HTTPS, where they override the server's env key for that provider).
  const [hiddenGroups, setHiddenGroups] = useState(getHiddenGroups);
  const [savedKeys, setSavedKeys] = useState(getClientKeys);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});

  const toggleGroup = (provider: string, show: boolean) => {
    setGroupHidden(provider, !show);
    setHiddenGroups(getHiddenGroups());
  };
  const persistKey = (id: ClientKeyId) => {
    saveClientKey(id, keyDrafts[id] ?? '');
    setKeyDrafts((d) => ({ ...d, [id]: '' }));
    setSavedKeys(getClientKeys());
  };
  const clearKey = (id: ClientKeyId) => {
    saveClientKey(id, '');
    setKeyDrafts((d) => ({ ...d, [id]: '' }));
    setSavedKeys(getClientKeys());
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
          {section === 'profile' && (
            <>
              <h2 className="settings-heading">Profile</h2>
              <p className="settings-sub">Your account on this device.</p>
              <div className="settings-profile">
                <span className="settings-avatar">
                  {name.trim().charAt(0).toUpperCase() || 'G'}
                </span>
                <div>
                  <div className="settings-profile-name">{name || 'Guest'}</div>
                  <div className="settings-profile-plan">Free plan</div>
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Display name</div>
                  <div className="settings-row-desc">Shown in the sidebar and chat</div>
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
                <div className="settings-row-label">Email</div>
                <div className="settings-row-value">Not signed in</div>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Plan</div>
                <div className="settings-row-value">Free · 50 model requests / day</div>
              </div>
            </>
          )}

          {section === 'appearance' && (
            <>
              <h2 className="settings-heading">Appearance</h2>
              <p className="settings-sub">Choose how Plume looks on this device.</p>
              <div className="theme-cards">
                {(['light', 'dark'] as Theme[]).map((t) => (
                  <button
                    key={t}
                    className={`theme-card${theme === t ? ' selected' : ''}`}
                    type="button"
                    onClick={() => setTheme(t)}
                  >
                    <div className={`theme-preview tp-${t}`}>
                      <div className="tp-side" />
                      <div className="tp-main">
                        <span className="tp-bar w60" />
                        <span className="tp-bar w90" />
                        <span className="tp-bar w75" />
                      </div>
                    </div>
                    <span className="theme-card-label">
                      {t === 'light' ? <Sun /> : <Moon />}
                      {t === 'light' ? 'Light' : 'Dark'}
                      {theme === t && <Check className="theme-card-check" />}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}

          {section === 'general' && (
            <>
              <h2 className="settings-heading">General</h2>
              <p className="settings-sub">Chat and app preferences.</p>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Default model</div>
                  <div className="settings-row-desc">Used for new conversations</div>
                </div>
                <button className="settings-btn" type="button" onClick={onPickModel}>
                  {defaultModel}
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
                Switch a group off to hide it from the picker — Auto skips it
                too. Keys you enter stay on this device and travel only to
                Plume’s own /api proxy, never to a third party.
              </p>
              {PROVIDER_GROUPS.map((g) => {
                const shown = !hiddenGroups.includes(g.provider);
                const saved = savedKeys[g.id];
                const draft = keyDrafts[g.id] ?? '';
                return (
                  <div key={g.id} className="model-group-block">
                    <div className="settings-row">
                      <div>
                        <div className="settings-row-label">{g.label}</div>
                        <div className="settings-row-desc">{g.desc}</div>
                      </div>
                      <button
                        className={`switch${shown ? ' on' : ''}`}
                        type="button"
                        role="switch"
                        aria-checked={shown}
                        aria-label={`Show ${g.label} in the model picker`}
                        onClick={() => toggleGroup(g.provider, !shown)}
                      >
                        <span className="switch-thumb" />
                      </button>
                    </div>
                    <div className="settings-row">
                      <div>
                        <div className="settings-row-label">API key</div>
                        <div className="settings-row-desc">
                          {saved
                            ? 'Saved on this device'
                            : 'Optional — uses the server key when empty'}
                        </div>
                      </div>
                      <div className="settings-key-row">
                        <input
                          className="settings-input"
                          type="password"
                          autoComplete="off"
                          spellCheck={false}
                          placeholder={g.placeholder}
                          value={draft}
                          onChange={(e) =>
                            setKeyDrafts((d) => ({
                              ...d,
                              [g.id]: e.target.value,
                            }))
                          }
                        />
                        <button
                          className="settings-btn"
                          type="button"
                          disabled={!draft.trim()}
                          onClick={() => persistKey(g.id)}
                        >
                          Save
                        </button>
                        {saved && (
                          <button
                            className="settings-btn"
                            type="button"
                            onClick={() => clearKey(g.id)}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {section === 'voice' && (
            <>
              <h2 className="settings-heading">Voice</h2>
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

          {section === 'data' && (
            <>
              <h2 className="settings-heading">Data</h2>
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
                  <div className="settings-row-label">Stored locally</div>
                  <div className="settings-row-desc">Theme and display name · never leaves this device</div>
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
                    30 key-backed models in the picker — inference needs an
                    Ollama plan at ollama.com/plans
                  </div>
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">OpenCode</div>
                  <div className="settings-row-desc">
                    Gateway models (Claude, GPT, Gemini, Grok…) in the picker —
                    needs balance or opencode.ai/go
                  </div>
                </div>
              </div>
              <div className="settings-row">
                <div className="settings-row-label">Fonts</div>
                <div className="settings-row-value">DM Sans · Newsreader (bundled)</div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
