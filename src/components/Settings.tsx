import { useEffect, useState } from 'react';
import {
  Check,
  Database,
  Download,
  Info,
  Keyboard,
  Mic,
  Moon,
  Palette,
  Puzzle,
  SlidersHorizontal,
  Sun,
  Trash2,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { SKILLS } from '../data/skills';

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
  voiceURI: string;
  setVoiceURI: (v: string) => void;
  rate: number;
  setRate: (r: number) => void;
  voices: SpeechSynthesisVoice[];
  onTestVoice: () => void;
  skills: string[];
  onToggleSkill: (id: string) => void;
};

const SECTIONS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'voice', label: 'Voice', icon: Mic },
  { id: 'skills', label: 'Skills', icon: Puzzle },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard },
  { id: 'data', label: 'Data', icon: Database },
  { id: 'about', label: 'About', icon: Info },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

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
  voiceURI,
  setVoiceURI,
  rate,
  setRate,
  voices,
  onTestVoice,
  skills,
  onToggleSkill,
}: Props) {
  const [section, setSection] = useState<SectionId>('appearance');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div
        className="settings-panel"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Settings"
      >
        <nav className="settings-nav">
          <div className="settings-nav-title">Settings</div>
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                className={`settings-nav-item${section === s.id ? ' active' : ''}`}
                type="button"
                onClick={() => setSection(s.id)}
              >
                <Icon />
                {s.label}
              </button>
            );
          })}
        </nav>

        <div className="settings-content">
          <button
            className="icon-btn settings-close"
            type="button"
            title="Close"
            onClick={onClose}
          >
            <X />
          </button>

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

          {section === 'voice' && (
            <>
              <h2 className="settings-heading">Voice</h2>
              <p className="settings-sub">
                Speech playback uses your browser&rsquo;s built-in engine — no API needed.
              </p>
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
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Voice</div>
                  <div className="settings-row-desc">
                    {voices.length} system voice{voices.length === 1 ? '' : 's'} available
                  </div>
                </div>
                <select
                  className="settings-select"
                  value={voiceURI}
                  disabled={!voices.length}
                  onChange={(e) => setVoiceURI(e.target.value)}
                >
                  <option value="">Default voice</option>
                  {voices.map((v) => (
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
            </>
          )}

          {section === 'skills' && (
            <>
              <h2 className="settings-heading">Skills</h2>
              <p className="settings-sub">
                {skills.length} of {SKILLS.length} enabled — skills are added to Plume&rsquo;s
                instructions.
              </p>
              {SKILLS.map((s) => {
                const Icon = s.icon;
                const on = skills.includes(s.id);
                return (
                  <div className="settings-row" key={s.id}>
                    <div className="skill-info">
                      <span className={`skill-icon${on ? ' on' : ''}`}>
                        <Icon />
                      </span>
                      <div>
                        <div className="settings-row-label">{s.label}</div>
                        <div className="settings-row-desc">{s.desc}</div>
                      </div>
                    </div>
                    <button
                      className={`switch${on ? ' on' : ''}`}
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={s.label}
                      onClick={() => onToggleSkill(s.id)}
                    >
                      <span className="switch-thumb" />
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
                <div className="settings-row-value">Plume 0.1.0</div>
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
