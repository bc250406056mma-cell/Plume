import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  FileText,
  Folder,
  GitBranch,
  Menu,
  Moon,
  MoreHorizontal,
  PanelLeft,
  PanelLeftClose,
  Search,
  Settings as SettingsIcon,
  Sun,
  Terminal,
} from 'lucide-react';
import Sidebar from './components/Sidebar';
import BrandMark from './components/BrandMark';
import Home from './components/Home';
import Chat from './components/Chat';
import Composer from './components/Composer';
import SearchModal from './components/SearchModal';
import Settings, { type SectionId } from './components/Settings';
import Auth from './components/Auth';
import { nextId, type Msg } from './data/mock';
import {
  loadHistory,
  newConvId,
  saveHistory,
  titleFrom,
  type Conversation,
} from './history';
import {
  DEFAULT_MODEL_INFO,
  buildChatCandidates,
  loadFreeModels,
  loadModels,
  loadNineRouterModels,
  loadFreeModelModels,
  loadOpenCodeModels,
  type ModelInfo,
} from './data/models';
import { SKILLS, DEFAULT_INSTALLED, type CustomSkill } from './data/skills';
import { personalizePrompt } from './personalize';
import {
  currentAccount,
  enterGuest,
  isGuest,
  signOut as endSession,
  type Account,
} from './auth';
import {
  friendlyError,
  isCreditsError,
  isDailyLimitError,
  isFailoverError,
  isRejectedError,
  streamChat,
  type Attachment,
  type ContentPart,
} from './api';
import {
  DEFAULT_EL_VOICE,
  fetchVoices,
  speakDevice,
  speakElevenLabs,
  stopAllSpeech,
  voiceStatusText,
  type ElVoice,
} from './voice';
import {
  APP_VERSION,
  consumeUpdatedFlag,
  fetchLatestVersion,
  isNewer,
  markUpdating,
} from './version';

const SYSTEM_PROMPT =
  'You are Plume, a concise and helpful AI assistant. Keep answers clear and to the point.';

/** How long a provider that ran out of credits/quota stays out of the queue. */
const WALL_COOLDOWN = 10 * 60 * 1000;

/** Persisted cross-reload memory: which models can (not) see images. */
const readSet = (k: string): Set<string> => {
  try {
    const v = JSON.parse(localStorage.getItem(k) || '[]');
    return new Set(Array.isArray(v) ? v : []);
  } catch {
    return new Set();
  }
};
const writeSet = (k: string, s: Set<string>) => {
  try {
    localStorage.setItem(k, JSON.stringify([...s]));
  } catch {
    /* storage unavailable — memory just won't survive the reload */
  }
};

type Theme = 'light' | 'dark' | 'system';

/** Which memory the workspace wears: Firenze (warm) or Frontier (cold). */
type Edition = 'florence' | 'frontier';

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('plume-theme');
    if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
    return 'light';
  });
  // Follows the OS while theme === 'system'.
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  // Workspace memory: Firenze (default) or Frontier — persisted.
  const [edition, setEdition] = useState<Edition>(
    () => (localStorage.getItem('plume-edition') === 'frontier' ? 'frontier' : 'florence'),
  );
  // "Review changes" pop-over in the thread header (design preview).
  const [changesOpen, setChangesOpen] = useState(false);
  const [changesApplied, setChangesApplied] = useState(false);
  const changesRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [thinking, setThinking] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Section the dialog should jump to when opened (profile → Account).
  const [settingsSection, setSettingsSection] = useState<SectionId | undefined>(
    undefined,
  );
  const [name, setName] = useState(() => localStorage.getItem('plume-name') ?? 'Guest');
  // Local account session: signed-in account, or the guest flag. Neither →
  // the sign in / sign up screen gates the app.
  const [account, setAccount] = useState<Account | null>(() => currentAccount());
  const [authed, setAuthed] = useState(() => !!account || isGuest());
  const [voiceOn, setVoiceOn] = useState(
    () => localStorage.getItem('plume-voice') === 'on',
  );
  // ElevenLabs voice id (primary engine); empty = fall back to device voice.
  const [elVoiceId, setElVoiceId] = useState(
    () => localStorage.getItem('plume-voice-id') ?? '',
  );
  // Device voice URI — used only while ElevenLabs isn't connected.
  const [voiceURI, setVoiceURI] = useState(
    () => localStorage.getItem('plume-voice-uri') ?? '',
  );
  const [rate, setRate] = useState(() => {
    const r = Number(localStorage.getItem('plume-voice-rate'));
    return r >= 0.5 && r <= 2 ? r : 1;
  });
  const [deviceVoices, setDeviceVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [elVoices, setElVoices] = useState<ElVoice[]>([]);
  const [elReady, setElReady] = useState(false);
  const [elReason, setElReason] = useState<string | undefined>(undefined);
  const [voiceWarn, setVoiceWarn] = useState<string | null>(null);
  const elAbortRef = useRef<AbortController | null>(null);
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
  /** Models that just failed (429/billing/…) → skip them for a minute. */
  const failedAtRef = useRef<Map<string, number>>(new Map());
  /** Providers that hit an account-level wall → skip them for ten minutes. */
  const wallAtRef = useRef<Map<string, number>>(new Map());
  // Models that refused image parts ("no endpoints support image input") —
  // an image turn must not waste attempts on them again, even after a reload.
  const noVisionRef = useRef<Set<string>>(readSet('plume-no-vision'));
  // Models that already answered an image turn — lead with them next time.
  const visionOkRef = useRef<Set<string>>(readSet('plume-vision-ok'));

  // ---- built-in updater: polls GitHub main, auto-installs when idle ----
  const [pendingUpdate, setPendingUpdate] = useState<string | null>(null);
  const [autoUpdateOn, setAutoUpdateOn] = useState(
    () => localStorage.getItem('plume-autoupdate') !== 'off',
  );
  const [updateToast, setUpdateToast] = useState<{
    text: string;
    sticky: boolean;
  } | null>(null);
  const installingRef = useRef(false);

  // ---- picked model (composer pop-up); null = Auto ----
  const [picked, setPicked] = useState<ModelInfo | null>(() => {
    try {
      const raw = localStorage.getItem('plume-picked-model');
      const m = raw ? (JSON.parse(raw) as ModelInfo) : null;
      return m && typeof m.id === 'string' && typeof m.provider === 'string'
        ? m
        : null;
    } catch {
      return null;
    }
  });
  const pickModel = (m: ModelInfo | null) => {
    setPicked(m);
    try {
      if (m) localStorage.setItem('plume-picked-model', JSON.stringify(m));
      else localStorage.removeItem('plume-picked-model');
    } catch {
      /* storage unavailable — the pick just won't persist */
    }
  };

  // ---- chat history: real saved conversations (sidebar + search) ----
  const [history, setHistory] = useState<Conversation[]>(() => loadHistory());
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const convIdRef = useRef<string | null>(null);

  const persist = (msgs: Msg[]) => {
    const clean = msgs.filter((m) => !m.error);
    if (clean.length === 0) return;
    if (!convIdRef.current) {
      convIdRef.current = newConvId();
      setActiveConvId(convIdRef.current);
    }
    const conv: Conversation = {
      id: convIdRef.current,
      title: titleFrom(clean),
      messages: clean,
      updatedAt: Date.now(),
    };
    setHistory((prev) => {
      const next = [conv, ...prev.filter((c) => c.id !== conv.id)].slice(0, 50);
      saveHistory(next);
      return next;
    });
  };

  // Debounced so a streaming reply saves once when it settles, not on
  // every token.
  useEffect(() => {
    if (messages.length === 0) return;
    const t = window.setTimeout(() => persist(messages), 500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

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

  const resolved: 'light' | 'dark' =
    theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  // System theme changes while "System" is selected.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolved);
    localStorage.setItem('plume-theme', theme);
    // mobile browser chrome (address bar) follows the app theme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', resolved === 'dark' ? '#101310' : '#fafaf7');
  }, [theme, resolved]);

  useEffect(() => {
    localStorage.setItem('plume-edition', edition);
  }, [edition]);

  // Interface language chosen in Settings → General.
  useEffect(() => {
    document.documentElement.lang = localStorage.getItem('plume-lang') || 'en';
  }, []);

  useEffect(() => {
    const trimmed = name.trim();
    localStorage.setItem('plume-name', trimmed || 'Guest');
  }, [name]);

  // ── Auth gate ──────────────────────────────────────────────
  const handleAuthed = (acc: Account) => {
    setAccount(acc);
    setAuthed(true);
    setName(acc.name); // the effect above persists it as plume-name
  };
  const handleGuest = () => {
    enterGuest();
    setAuthed(true);
  };
  /** Settings → "Sign in": step back to the auth screen (app state stays). */
  const openAuth = () => {
    setSettingsOpen(false);
    setAuthed(false);
  };
  const handleSignOut = () => {
    endSession();
    setAccount(null);
    setAuthed(false);
    setSettingsOpen(false);
  };

  useEffect(() => {
    localStorage.setItem('plume-voice', voiceOn ? 'on' : 'off');
    localStorage.setItem('plume-voice-id', elVoiceId);
    localStorage.setItem('plume-voice-uri', voiceURI);
    localStorage.setItem('plume-voice-rate', String(rate));
  }, [voiceOn, elVoiceId, voiceURI, rate]);

  useEffect(() => {
    localStorage.setItem('plume-skills', JSON.stringify(skills));
  }, [skills]);

  useEffect(() => {
    localStorage.setItem('plume-skills-installed', JSON.stringify(installedSkills));
  }, [installedSkills]);

  useEffect(() => {
    localStorage.setItem('plume-skills-custom', JSON.stringify(customSkills));
  }, [customSkills]);

  // device voices (fallback engine) — refresh on voiceschanged
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return;
    const load = () => setDeviceVoices(speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener('voiceschanged', load);
    return () => speechSynthesis.removeEventListener('voiceschanged', load);
  }, []);

  // ElevenLabs voices (primary engine)
  const loadVoices = async () => {
    const s = await fetchVoices();
    setElReady(s.ready);
    setElReason(s.reason);
    setElVoices(s.voices);
    if (s.ready) setVoiceWarn(null);
    if (s.ready && s.voices.length > 0) {
      setElVoiceId((prev) =>
        prev && s.voices.some((v) => v.id === prev) ? prev : s.voices[0].id,
      );
    }
    return s;
  };

  useEffect(() => {
    void loadVoices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // ⌘N / Ctrl+N starts a fresh thread (the sidebar button's shortcut).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        newChat();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  // The thread-header changes pop-over closes on outside click / Escape.
  useEffect(() => {
    if (!changesOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!changesRef.current?.contains(e.target as Node)) setChangesOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChangesOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [changesOpen]);

  // Settings → About flips this flag; listen so the toggle applies at once.
  useEffect(() => {
    const on = (e: Event) => setAutoUpdateOn((e as CustomEvent<boolean>).detail);
    window.addEventListener('plume-autoupdate', on);
    return () => window.removeEventListener('plume-autoupdate', on);
  }, []);

  // Confirmation toast after an update finished installing (flag set by
  // markUpdating right before the reload).
  useEffect(() => {
    const v = consumeUpdatedFlag();
    if (v) setUpdateToast({ text: `✓ Plume updated to v${v}`, sticky: false });
  }, []);

  useEffect(() => {
    if (!updateToast || updateToast.sticky) return;
    const t = window.setTimeout(() => setUpdateToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [updateToast]);

  // Background update check: once shortly after load, then every 30 minutes
  // and whenever the tab regains focus. Production only — dev tabs must
  // never reload under HMR.
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let dead = false;
    const check = async () => {
      if (localStorage.getItem('plume-autoupdate') === 'off') return;
      try {
        const latest = await fetchLatestVersion();
        if (!dead && isNewer(latest, APP_VERSION)) setPendingUpdate(latest);
      } catch {
        /* offline — the next tick retries */
      }
    };
    const first = window.setTimeout(check, 8000);
    const every = window.setInterval(check, 30 * 60 * 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') void check();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      dead = true;
      window.clearTimeout(first);
      window.clearInterval(every);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Install as soon as it is safe: home screen, not streaming, no unsent
  // draft, settings closed. A 15-minute per-version cooldown keeps a slow
  // Vercel rollout from triggering a reload loop.
  const tryInstall = useCallback(() => {
    const v = pendingUpdate;
    if (!v || !autoUpdateOn || installingRef.current) return;
    if (thinking || messages.length > 0 || settingsOpen) return;
    const draft = document.querySelector<HTMLTextAreaElement>('.composer-input');
    if (draft && draft.value.trim()) return;
    try {
      const raw = sessionStorage.getItem('plume-update-attempt');
      if (raw) {
        const i = raw.lastIndexOf('@');
        const av = i >= 0 ? raw.slice(0, i) : raw;
        const at = i >= 0 ? Number(raw.slice(i + 1)) || 0 : 0;
        if (av === v && Date.now() - at < 15 * 60_000) return;
      }
      sessionStorage.setItem('plume-update-attempt', `${v}@${Date.now()}`);
    } catch {
      /* storage unavailable — install anyway */
    }
    installingRef.current = true;
    markUpdating(v);
    setUpdateToast({ text: `Updating Plume to v${v}…`, sticky: false });
    window.setTimeout(() => window.location.reload(), 1400);
  }, [pendingUpdate, autoUpdateOn, thinking, messages.length, settingsOpen]);

  useEffect(() => {
    tryInstall();
  }, [tryInstall]);

  useEffect(() => {
    if (!pendingUpdate) return;
    const iv = window.setInterval(() => tryInstall(), 5000);
    return () => window.clearInterval(iv);
  }, [pendingUpdate, tryInstall]);

  // Once per version, tell the user an update is waiting for their chat to
  // end / the home screen to be free.
  useEffect(() => {
    if (!pendingUpdate || !autoUpdateOn) return;
    if (!thinking && messages.length === 0) return;
    try {
      if (sessionStorage.getItem('plume-update-notice') === pendingUpdate) return;
      sessionStorage.setItem('plume-update-notice', pendingUpdate);
    } catch {
      return;
    }
    setUpdateToast({
      text: `Update v${pendingUpdate} is ready — it will install when you're back on the home screen.`,
      sticky: true,
    });
  }, [pendingUpdate, autoUpdateOn, thinking, messages.length]);

  // ---- unified speech: ElevenLabs first, device voice as fallback ----
  const stopSpeech = () => {
    elAbortRef.current?.abort();
    elAbortRef.current = null;
    stopAllSpeech();
  };

  const speak = (text: string) => {
    if (!text.trim()) return;
    stopSpeech();
    if (elReady && elVoiceId) {
      const ctrl = new AbortController();
      elAbortRef.current = ctrl;
      speakElevenLabs({ text, voiceId: elVoiceId, speed: rate, signal: ctrl.signal })
        .then(() => setVoiceWarn(null))
        .catch(() => {
          if (ctrl.signal.aborted) return;
          // ElevenLabs rejected it (plan/permission) — degrade to device voice
          setVoiceWarn(
            'ElevenLabs couldn’t play that voice (plan or permission) — used your device voice instead.',
          );
          speakDevice(text, voiceURI, rate);
        })
        .finally(() => {
          if (elAbortRef.current === ctrl) elAbortRef.current = null;
        });
      return;
    }
    speakDevice(text, voiceURI, rate);
  };

  const send = (text: string, attachments: Attachment[] = []) => {
    // Chat bubble shows the message plus 📎 names; the model gets the real
    // content below (text files inline, images as image_url parts).
    const shown = attachments.length
      ? `${text}${text ? '\n' : ''}${attachments.map((a) => `📎 ${a.name}`).join('\n')}`
      : text;
    const userMsg: Msg = {
      id: nextId(),
      role: 'user',
      text: shown,
      ts: Date.now(),
      // Display copy of the files: image bytes ride along so the bubble can
      // render them; decoded text-file bodies are dropped (the model already
      // received them above, and they only bloat localStorage).
      ...(attachments.length
        ? { attachments: attachments.map(({ text: _body, ...a }) => a) }
        : {}),
    };
    const assistantId = nextId();
    const withUser = [...messages, userMsg];
    setMessages([
      ...withUser,
      { id: assistantId, role: 'assistant', text: '', ts: Date.now() },
    ]);
    setThinking(true);

    // What the model actually receives for this turn.
    const textFiles = attachments.filter((a) => a.kind === 'text');
    const images = attachments.filter((a) => a.kind === 'image' && a.data);
    const filesPart = textFiles
      .map((a) => `\n\n--- ${a.name} ---\n${a.text ?? ''}`)
      .join('');
    const baseText = text.trim() || (textFiles.length || images.length ? '' : 'See the attached file.');
    // Does this request carry any picture — this turn, or a kept one from
    // history? Image turns must queue vision-capable models only.
    const turnHasImg =
      images.length > 0 ||
      withUser.some(
        (m) =>
          m.id !== userMsg.id &&
          (m.attachments ?? []).some((a) => a.kind === 'image' && !!a.data),
      );
    const userContent: string | ContentPart[] = images.length
      ? [
          { type: 'text', text: `${baseText}${filesPart}`.trim() || 'Describe the attached image(s).' },
          ...images.map((a) => ({ type: 'image_url' as const, image_url: { url: a.data! } })),
        ]
      : `${baseText}${filesPart}`;

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    void (async () => {
      let full = '';
      try {
        const [all, free] = await Promise.all([
          loadModels(),
          loadFreeModels(),
          loadNineRouterModels(), // fills the cache the candidate queue reads
          loadFreeModelModels(),
          loadOpenCodeModels(),
        ]);
        // Best-first queue: Auto default → gateway → free list.
        const candidates = buildChatCandidates(picked, all, free);
        const key = (c: { target: { provider: string; id: string } }) =>
          `${c.target.provider}/${c.target.id}`;
        // "No limited select": a model that failed in the last minute goes to
        // the back of the queue instead of being tried again right away, and a
        // provider that hit an account-level wall (no credits, daily quota)
        // stays out for much longer — it would fail identically and only burn
        // attempts. A reload clears both, so a topped-up account recovers now.
        const now = Date.now();
        const fresh = candidates.filter((c) => {
          if (now - (wallAtRef.current.get(c.target.provider) ?? 0) < WALL_COOLDOWN)
            return false;
          return now - (failedAtRef.current.get(key(c)) ?? 0) > 60_000;
        });
        // Cap the walk: each extra try costs one of the 50 free requests/day,
        // and no single provider may fill the whole queue — after a couple of
        // failures its remaining models are unlikely to fare any better.
        const perProvider = new Map<string, number>();
        // Cap how many of one provider's models may sit in the queue — a
        // dead provider must not fill every slot and starve the rest — but
        // leave enough depth that the one provider that does work (usually
        // OpenRouter's free list) has models to fall through to when its
        // first picks are rate-limited, retired, or can't see images.
        const diverse = (fresh.length > 0 ? fresh : candidates).filter((c) => {
          const n = perProvider.get(c.target.provider) ?? 0;
          if (n >= 10) return false;
          perProvider.set(c.target.provider, n + 1);
          return true;
        });
        // Image turns only walk models that can actually see pictures: the
        // catalog's `attachment` flag, a naming hint (…-vl, vision, omni,
        // OpenRouter's auto-routing `openrouter/free`), plus what previous
        // sends have learned (a "no endpoints support image input" 404 bans
        // the model for good; a successful image answer promotes it to the
        // front). Unknown stays eligible — and if filtering would empty the
        // queue we fall back to everything rather than failing the send.
        const visionHint = (c: (typeof diverse)[number]) =>
          c.vision === true ||
          c.target.id === 'openrouter/free' ||
          /(^|[/_.:-])(vl|vision|omni)([/_.:-]|$)/i.test(c.target.id);
        let pool = diverse;
        if (turnHasImg) {
          const rank = (c: (typeof diverse)[number]) =>
            noVisionRef.current.has(key(c))
              ? 3
              : visionOkRef.current.has(key(c))
                ? 0
                : visionHint(c)
                  ? 1
                  : c.vision === false
                    ? 2
                    : 1.5; // catalog silent — try it, learn from the answer
          const seen = diverse.filter((c) => rank(c) < 3);
          if (seen.length > 0)
            pool = [...seen].sort((a, b) => rank(a) - rank(b));
        }
        // Round-robin across providers instead of taking the first N in
        // catalog order. A dead provider (no credits, quota exhausted) must
        // not be able to fill every slot — the known-good free models would
        // then sit past the end of the queue and never be tried.
        const byProvider = new Map<string, typeof pool>();
        for (const c of pool) {
          const list = byProvider.get(c.target.provider);
          if (list) list.push(c);
          else byProvider.set(c.target.provider, [c]);
        }
        const rounds = Math.max(
          0,
          ...[...byProvider.values()].map((list) => list.length),
        );
        const queue: typeof diverse = [];
        for (let r = 0; r < rounds; r++)
          for (const list of byProvider.values())
            if (list[r]) queue.push(list[r]);
        if (queue.length === 0) {
          // Everything is switched off in Settings → Models.
          throw new Error('0: all model groups are hidden');
        }

        // Personalization/Memory are read fresh from Settings at send time.
        const sysPrompt = personalizePrompt(
          systemPrompt,
          history.map((h) => h.title),
        );

        // Follow-up turns re-send past pictures too, so the model can still
        // see what was shared earlier instead of claiming it can't. Capped:
        // every kept image rides along in full on each request.
        const IMG_CONTEXT_MAX = 4;
        const keepImg = new Set<string>();
        let imgBudget = IMG_CONTEXT_MAX;
        for (let i = withUser.length - 1; i >= 0; i--) {
          const m = withUser[i];
          const n = (m.attachments ?? []).filter(
            (a) => a.kind === 'image' && !!a.data,
          ).length;
          if (n > 0 && imgBudget > 0) {
            keepImg.add(m.id);
            imgBudget -= n;
          }
        }
        const contentFor = (m: Msg): string | ContentPart[] => {
          if (m.id === userMsg.id) return userContent;
          const imgs = keepImg.has(m.id)
            ? (m.attachments ?? []).filter(
                (a): a is Attachment & { data: string } =>
                  a.kind === 'image' && !!a.data,
              )
            : [];
          if (imgs.length === 0) return m.text;
          return [
            { type: 'text', text: m.text },
            ...imgs.map((a) => ({
              type: 'image_url' as const,
              image_url: { url: a.data },
            })),
          ];
        };

        let lastErr: unknown = null;
        // A provider whose account is broke fails all of its models the same
        // way — after the first 402, skip its remaining models for this send
        // so the queue reaches the free ones instead of ending on 402 too.
        const brokeProviders = new Set<string>();
        // Attempts are what cost money/quota, so the budget counts tries —
        // entries skipped because their provider already failed are free.
        const MAX_TRIES = 5;
        let tries = 0;
        for (let i = 0; i < queue.length && tries < MAX_TRIES; i++) {
          const cand = queue[i];
          if (brokeProviders.has(cand.target.provider)) continue;
          tries++;
          full = '';
          let gotFirst = false;
          try {
            await streamChat({
              model: cand.target.id,
              provider: cand.target.provider,
              messages: [
                { role: 'system', content: sysPrompt },
                ...withUser.map((m) => ({
                  role: m.role,
                  content: contentFor(m),
                })),
              ],
              signal: ctrl.signal,
              onDelta: (delta) => {
                full += delta;
                if (!gotFirst) {
                  gotFirst = true;
                  setThinking(false);
                }
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId ? { ...m, text: m.text + delta } : m,
                  ),
                );
              },
            });
            lastErr = null;
            if (full !== '') {
              // It answered — whatever wall it had is over.
              wallAtRef.current.delete(cand.target.provider);
              // It handled the pictures too — lead with it on image turns.
              if (turnHasImg) {
                visionOkRef.current.add(key(cand));
                writeSet('plume-vision-ok', visionOkRef.current);
              }
              break;
            }
            // HTTP 200 but not a single token streamed. That is a failed
            // model, not a failed send — cool it down and keep walking the
            // queue instead of dead-ending on "Empty response".
            failedAtRef.current.set(key(cand), Date.now());
            if (
              !queue
                .slice(i + 1)
                .some((c) => !brokeProviders.has(c.target.provider))
            )
              break;
            continue;
          } catch (err) {
            if (ctrl.signal.aborted) return;
            failedAtRef.current.set(key(cand), Date.now());
            lastErr = err;
            // A model that can't take pictures must not be offered one
            // again — remember the refusal for the rest of the session.
            if (
              turnHasImg &&
              /support image input|image input/i.test(
                err instanceof Error ? err.message : String(err),
              )
            ) {
              noVisionRef.current.add(key(cand));
              writeSet('plume-no-vision', noVisionRef.current);
            }
            // A rejected request (rate-limited / model gone) never reached
            // inference — refund the attempt, otherwise Auto dies on dead
            // catalog entries before it ever reaches a working model.
            if (isRejectedError(err)) tries--;
            // Account-level walls (out of credits / daily cap) take their
            // whole provider out of this send — the rest of its models would
            // fail identically and only waste the attempt budget.
            if (isCreditsError(err) || isDailyLimitError(err)) {
              brokeProviders.add(cand.target.provider);
              wallAtRef.current.set(cand.target.provider, Date.now());
            }
            const canRotate =
              isFailoverError(err) ||
              isCreditsError(err) ||
              isDailyLimitError(err);
            const hasOther = queue
              .slice(i + 1)
              .some((c) => !brokeProviders.has(c.target.provider));
            // Keep whatever already streamed; only rotate on a clean failure
            // that still has a different provider waiting.
            if (full !== '' || !canRotate || !hasOther) break;
          }
        }
        if (lastErr) throw lastErr;

        setThinking(false);
        if (voiceOn && full.trim()) speak(full);
        // stream ended with no content at all
        if (full === '') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, text: '⚠ Empty response — try another free model.', error: true }
                : m,
            ),
          );
        }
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
    stopSpeech();
    persist(messages); // keep the chat we're leaving
    convIdRef.current = null;
    setActiveConvId(null);
    setMessages([]);
    setThinking(false);
    setSidebarOpen(false);
  };

  /** Settings → Data & privacy: drop every saved conversation. */
  const clearAllHistory = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopSpeech();
    convIdRef.current = null;
    setActiveConvId(null);
    setMessages([]);
    setThinking(false);
    setHistory([]);
    saveHistory([]);
    setSettingsOpen(false);
  };

  const openChat = (id: string) => {
    const conv = history.find((c) => c.id === id);
    if (!conv) return;
    abortRef.current?.abort();
    abortRef.current = null;
    stopSpeech();
    persist(messages); // flush the chat we're leaving
    convIdRef.current = id;
    setActiveConvId(id);
    setMessages(conv.messages);
    setThinking(false);
    setSidebarOpen(false);
  };

  const testVoice = () =>
    speak('Hello! This is Plume speaking. How can I help you today?');

  const onVoiceCreated = (voiceId: string) => {
    setElVoiceId(voiceId);
    setElReady(true);
    setElReason(undefined);
    void loadVoices();
  };

  const exportChat = () => {
    const data = {
      app: 'Plume',
      exportedAt: new Date().toISOString(),
      model: DEFAULT_MODEL_INFO.name,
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

  const activeTitle = activeConvId
    ? history.find((c) => c.id === activeConvId)?.title
    : undefined;

  // Thread chrome: when the thread started, and who the reader is.
  const since =
    messages.find((m) => m.ts)?.ts ??
    (activeConvId
      ? history.find((c) => c.id === activeConvId)?.updatedAt
      : undefined) ??
    Date.now();
  const trimmedName = name.trim();
  const isNamed = !!trimmedName && trimmedName.toLowerCase() !== 'guest';
  const userInitial = isNamed ? trimmedName.charAt(0).toUpperCase() : 'Y';
  const initials = isNamed
    ? trimmedName
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w.charAt(0).toUpperCase())
        .join('')
    : 'G';

  // Nothing signed in and no guest choice yet — show the auth screen.
  // (App state above stays mounted, so returning from it loses no chats.)
  if (!authed) return <Auth onAuthed={handleAuthed} onGuest={handleGuest} />;

  const isFlorence = edition === 'florence';

  return (
    <div className={`app theme-${resolved} edition-${edition}`}>
      <Sidebar
        open={sidebarOpen}
        collapsed={sidebarCollapsed}
        history={history}
        activeId={activeConvId}
        onNewChat={newChat}
        onOpenChat={openChat}
        onSearch={() => {
          setSearchOpen(true);
          setSidebarOpen(false);
        }}
        onClose={() => setSidebarOpen(false)}
        onSettings={() => {
          setSettingsSection(undefined);
          setSettingsOpen(true);
          setSidebarOpen(false);
        }}
        onProfile={() => {
          setSettingsSection('account');
          setSettingsOpen(true);
          setSidebarOpen(false);
        }}
      />

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-btn menu-btn"
              type="button"
              title="Menu"
              aria-label="Open menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu />
            </button>
            {sidebarCollapsed && (
              <button
                className="icon-btn rail-open-btn"
                type="button"
                title="Show sidebar"
                aria-label="Show sidebar"
                onClick={() => setSidebarCollapsed(false)}
              >
                <PanelLeft />
              </button>
            )}
            <span className="brand">
              <BrandMark />
              <span className="brand-name">Plume</span>
              <span className="heritage-edition">
                {isFlorence ? 'Firenze · 1476' : 'The Colonies · 1776'}
              </span>
            </span>
            <span className="topbar-divider" />
            <span className="project-switcher" title="Workspace">
              <span className="project-icon">
                <Folder />
              </span>
              <span>plume-dashboard</span>
            </span>
          </div>
          <div className="topbar-right">
            <span className="branch-button" title="Branch">
              <GitBranch />
              main
            </span>
            {!sidebarCollapsed && (
              <button
                className="icon-btn collapse-btn"
                type="button"
                title="Hide sidebar"
                aria-label="Hide sidebar"
                onClick={() => setSidebarCollapsed(true)}
              >
                <PanelLeftClose />
              </button>
            )}
            <button
              className="icon-btn"
              type="button"
              title="Search (⌘K)"
              aria-label="Search chats"
              onClick={() => setSearchOpen(true)}
            >
              <Search />
            </button>
            <button
              className="icon-btn theme-toggle"
              type="button"
              title={resolved === 'dark' ? 'Light mode' : 'Dark mode'}
              aria-label={
                resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              onClick={() => setTheme(resolved === 'dark' ? 'light' : 'dark')}
            >
              {resolved === 'dark' ? <Sun /> : <Moon />}
            </button>
            <button
              className="icon-btn"
              type="button"
              title="Settings"
              aria-label="Settings"
              onClick={() => {
                setSettingsSection(undefined);
                setSettingsOpen(true);
              }}
            >
              <SettingsIcon />
            </button>
            <button
              className="avatar"
              type="button"
              title="Account"
              aria-label="Account"
              onClick={() => {
                setSettingsSection('account');
                setSettingsOpen(true);
              }}
            >
              {initials}
            </button>
          </div>
        </header>

        <div className="workspace">
          <div className="workspace-art" aria-hidden="true" />
          <div className="florence-glitch" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="vertical-mark" aria-hidden="true">
            {isFlorence
              ? 'Plume / Firenze / Memory 01'
              : 'Plume / Frontier / Memory 03'}
          </div>

          <div className="thread-header">
            <div className="thread-head">
              <span className="sequence-label">
                {isFlorence
                  ? 'Sequence 01 · Agent memory'
                  : 'Sequence 03 · Frontier protocol'}
              </span>
              <div className="thread-title-row">
                <h1>{inChat ? (activeTitle ?? 'New thread') : 'New thread'}</h1>
                <span className="quiet-icon" aria-hidden="true">
                  <MoreHorizontal />
                </span>
              </div>
              <div className="thread-meta">
                <span className="status-dot" />
                <span>Ready · plume-dashboard</span>
              </div>
            </div>
            <div className="header-tools">
              <div className="memory-switch" role="group" aria-label="Memory">
                <button
                  type="button"
                  className={isFlorence ? 'active' : ''}
                  aria-pressed={isFlorence}
                  onClick={() => setEdition('florence')}
                >
                  Firenze
                </button>
                <button
                  type="button"
                  className={!isFlorence ? 'active' : ''}
                  aria-pressed={!isFlorence}
                  onClick={() => setEdition('frontier')}
                >
                  Frontier
                </button>
              </div>
              <div className="changes-wrap" ref={changesRef}>
                <button
                  className="tool-button primary"
                  type="button"
                  aria-expanded={changesOpen}
                  onClick={() => setChangesOpen((v) => !v)}
                >
                  <GitBranch />
                  <span className="button-label">Review changes</span>
                  <span className="count-badge">3</span>
                </button>
                {changesOpen && (
                  <div
                    className="changes-card changes-pop"
                    role="dialog"
                    aria-label="Review changes"
                  >
                    <div className="changes-header">
                      <div>
                        <GitBranch />
                        <strong>3 files changed</strong>
                        <span className="diff-total">+127 −7</span>
                      </div>
                      <button type="button" title="Design preview">
                        Open diff
                        <ArrowUpRight />
                      </button>
                    </div>
                    <div className="file-list">
                      {[
                        {
                          path: 'src/components/CommandMenu.tsx',
                          add: '+84',
                          del: '',
                        },
                        { path: 'src/hooks/useKeyboard.ts', add: '+31', del: '−4' },
                        { path: 'src/app.tsx', add: '+12', del: '−3' },
                      ].map((f) => (
                        <div className="file-row" key={f.path}>
                          <FileText />
                          <span>{f.path}</span>
                          <span className="file-diff">
                            <i>{f.add}</i>
                            {f.del && <b>{f.del}</b>}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="agent-actions">
                      <button
                        type="button"
                        disabled={changesApplied}
                        onClick={() => setChangesApplied(true)}
                      >
                        <Check />
                        {changesApplied ? 'Applied' : 'Apply changes'}
                      </button>
                      <button type="button" title="Design preview">
                        <Terminal />
                        Open terminal
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {inChat ? (
            <>
              <Chat
                messages={messages}
                thinking={thinking}
                since={since}
                initial={userInitial}
              />
              <div className="chat-footer">
                <Composer
                  onSend={send}
                  placeholder="Ask Plume to build, debug, or explain…"
                  model={picked}
                  onPickModel={pickModel}
                />
                <div className="disclaimer">
                  Plume can make mistakes. Review generated code before applying.
                </div>
              </div>
            </>
          ) : (
            <Home
              onSend={send}
              name={name}
              model={picked}
              onPickModel={pickModel}
            />
          )}

          <div className="animus-graph" aria-hidden="true">
            <div className="graph-label">
              <span>Genetic memory</span>
              <i>Signal 03.72</i>
            </div>
            <svg viewBox="0 0 180 58">
              <path
                className="graph-grid"
                d="M0 14.5h180M0 29h180M0 43.5h180M30 0v58M60 0v58M90 0v58M120 0v58M150 0v58"
              />
              <polyline
                className="graph-signal"
                points="0,43 12,40 22,42 33,29 45,34 57,24 70,27 82,16 95,23 108,18 120,31 132,25 145,12 158,18 170,9 180,13"
              />
              <circle className="graph-point" cx="145" cy="12" r="2.5" />
              <circle className="graph-point" cx="170" cy="9" r="2.5" />
            </svg>
          </div>
          <div className="animus-status" aria-hidden="true">
            <span className="sync-pulse" />
            <strong>Sync 97.4%</strong>
            <i>DNA stream stable</i>
          </div>
        </div>
      </div>

      {searchOpen && (
        <SearchModal
          history={history}
          onClose={() => setSearchOpen(false)}
          onOpen={(id) => {
            openChat(id);
            setSearchOpen(false);
          }}
        />
      )}
      <Settings
        open={settingsOpen}
        openSection={settingsSection}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        setTheme={setTheme}
        onNewChat={newChat}
        onClearHistory={clearAllHistory}
        name={name}
        setName={setName}
        account={account}
        onSignIn={openAuth}
        onSignOut={handleSignOut}
        onExport={exportChat}
        voiceOn={voiceOn}
        setVoiceOn={setVoiceOn}
        elVoices={elVoices}
        elReady={elReady}
        elReason={elReason}
        elVoiceId={elVoiceId}
        setElVoiceId={setElVoiceId}
        voiceURI={voiceURI}
        setVoiceURI={setVoiceURI}
        deviceVoices={deviceVoices}
        rate={rate}
        setRate={setRate}
        onTestVoice={testVoice}
        onVoiceCreated={onVoiceCreated}
        voiceWarn={voiceWarn}
      />
      {updateToast && (
        <div className="update-toast" role="status">
          <span>{updateToast.text}</span>
          <button
            className="update-toast-x"
            type="button"
            aria-label="Dismiss"
            onClick={() => setUpdateToast(null)}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
