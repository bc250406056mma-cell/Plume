import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  AtSign,
  Box,
  Check,
  ChevronDown,
  Feather,
  Globe,
  Mic,
  Paperclip,
  Router,
  Sparkles,
  Square,
  Terminal,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Attachment } from '../api';
import { loadPickerGroups, type ModelGroup, type ModelInfo } from '../data/models';
import { nativeVoice, type NativeSpeechEvent } from '../native';

type Props = {
  onSend: (text: string, attachments: Attachment[]) => void;
  placeholder?: string;
  autoFocus?: boolean;
  prefill?: { text: string; key: number } | null;
  /** Picked model; null means Auto. */
  model?: ModelInfo | null;
  onPickModel?: (model: ModelInfo | null) => void;
  /** Line under the input — Claude puts it left of the model chip. */
  disclaimer?: string;
};

type MicState = 'idle' | 'recording' | 'transcribing';

/** Minimal shape of the browser speech API (Chrome, Edge, Safari). */
type SpeechResultList = ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
type SpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: SpeechResultList }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

/** Free on-device/online dictation that many phones and desktop browsers ship. */
const getSpeechRec = (): SpeechRec | null => {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRec;
    webkitSpeechRecognition?: new () => SpeechRec;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
};

/** Pick a recording format the browser can actually produce (Safari: mp4). */
const pickAudioType = (): string => {
  const list = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  const R = window.MediaRecorder as
    | (typeof MediaRecorder & { isTypeSupported?: (t: string) => boolean })
    | undefined;
  if (!R) return '';
  for (const t of list) if (R.isTypeSupported?.(t)) return t;
  return '';
};

const audioExt = (type: string): string =>
  type.includes('mp4') ? 'mp4' : type.includes('ogg') ? 'ogg' : 'webm';

const MAX_RECORD_MS = 120_000; // long clips are slow and often fail to upload

const MAX_FILES = 6;
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB per file
const SHRINK_OVER = 400 * 1024; // re-encode images bigger than this
const MAX_DIM = 1600; // longest edge after re-encode

/** Big photos (WhatsApp etc.) are stored in localStorage with the chat —
 *  re-encode them to a sane JPEG first or the history quota dies after one
 *  picture. GIFs are left alone so animations survive. */
const shrinkImage = (data: string, bytes: number): Promise<string> =>
  new Promise((resolve) => {
    if (bytes <= SHRINK_OVER) return resolve(data);
    const img = new Image();
    img.onload = () => {
      try {
        if (!img.width || !img.height) return resolve(data); // e.g. sizeless SVG
        const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve(data);
        ctx.drawImage(img, 0, 0, w, h);
        const out = c.toDataURL('image/jpeg', 0.85);
        // Keep the original if re-encoding somehow grew it.
        resolve(out.length < data.length ? out : data);
      } catch {
        resolve(data);
      }
    };
    img.onerror = () => resolve(data);
    img.src = data;
  });

/** One small icon per provider group in the model pop-up. */
const GROUP_ICON: Record<string, LucideIcon> = {
  freemodel: Feather,
  opencode: Terminal,
  '9router': Router,
  'ollama-cloud': Box,
  openrouter: Globe,
};

/** Settings → General: "Send with Enter" (on unless switched off). */
const enterSends = (): boolean => {
  try {
    return localStorage.getItem('plume-enter-sends') !== 'off';
  } catch {
    return true;
  }
};

export default function Composer({
  onSend,
  placeholder,
  autoFocus,
  prefill,
  model = null,
  onPickModel,
  disclaimer = 'Plume can make mistakes. Review generated code before applying.',
}: Props) {
  const [value, setValue] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [mic, setMic] = useState<MicState>('idle');
  const [micError, setMicError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [groups, setGroups] = useState<ModelGroup[] | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRef = useRef<SpeechRec | null>(null);
  /** Text already in the box when dictation started. */
  const speechBase = useRef('');
  /** Words the browser has confirmed so far. */
  const speechFinal = useRef('');
  /** Dictation failed, so fall back to recording + server transcript. */
  const speechFallback = useRef(false);
  const stopTimer = useRef<number | null>(null);
  const pickRef = useRef<HTMLDivElement>(null);

  // Close the model pop-up on an outside click or Escape.
  useEffect(() => {
    if (!pickerOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!pickRef.current?.contains(e.target as Node)) setPickerOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [pickerOpen]);

  const togglePicker = () => {
    const next = !pickerOpen;
    setPickerOpen(next);
    if (next && groups === null)
      void loadPickerGroups().then(setGroups);
  };

  const choose = (m: ModelInfo | null) => {
    onPickModel?.(m);
    setPickerOpen(false);
  };

  const isPicked = (m: ModelInfo) =>
    model?.provider === m.provider && model?.id === m.id;

  useEffect(() => {
    // Touch devices: no focus ring and no keyboard until the user taps.
    if (!autoFocus) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;
    ref.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (!prefill) return;
    setValue(prefill.text);
    requestAnimationFrame(() => {
      grow();
      const el = ref.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  }, [prefill]);

  // Leaving the screen must not keep the mic open.
  useEffect(
    () => () => {
      if (stopTimer.current !== null) window.clearTimeout(stopTimer.current);
      speechRef.current?.abort();
      speechRef.current = null;
      nativeVoice()?.stopListening();
      (window as unknown as { __plumeNative?: unknown }).__plumeNative = undefined;
      const rec = recRef.current;
      recRef.current = null;
      if (rec) {
        rec.onstop = null;
        try {
          rec.stop();
        } catch {
          /* already stopped */
        }
        rec.stream.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );

  const grow = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 220) + 'px';
  };

  const hint = (msg: string) => {
    setMicError(msg);
    setTimeout(() => setMicError(''), 4000);
  };

  const addFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const room = MAX_FILES - files.length;
    if (room <= 0) return hint(`Up to ${MAX_FILES} attachments`);
    const picked: Attachment[] = [];
    for (const f of Array.from(list).slice(0, room)) {
      if (f.size > MAX_BYTES) {
        hint(`${f.name} is over 5 MB`);
        continue;
      }
      try {
        if (f.type.startsWith('image/')) {
          const data = await new Promise<string>((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(String(r.result));
            r.onerror = () => rej(new Error('read failed'));
            r.readAsDataURL(f);
          });
          const safe =
            f.type === 'image/gif' ? data : await shrinkImage(data, f.size);
          picked.push({ name: f.name, kind: 'image', data: safe });
        } else {
          const text = await f.text();
          picked.push({ name: f.name, kind: 'text', text: text.slice(0, 30_000) });
        }
      } catch {
        hint(`Couldn't read ${f.name}`);
      }
    }
    if (picked.length) setFiles((v) => [...v, ...picked]);
    if (fileRef.current) fileRef.current.value = '';
  };

  /** Put a snippet at the caret (the @ button) instead of appending it. */
  const insertAt = (snippet: string) => {
    const el = ref.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? start;
    const before = value.slice(0, start);
    const pad = before && !/\s$/.test(before) ? ' ' : '';
    setValue(`${before}${pad}${snippet}${value.slice(end)}`);
    const pos = start + pad.length + snippet.length;
    requestAnimationFrame(() => {
      grow();
      el?.focus();
      el?.setSelectionRange(pos, pos);
    });
  };

  const submit = () => {
    const text = value.trim();
    if (!text && files.length === 0) return;
    onSend(text, files);
    setValue('');
    setFiles([]);
    requestAnimationFrame(() => {
      if (ref.current) ref.current.style.height = 'auto';
    });
  };

  const transcribe = async (blob: Blob) => {
    setMic('transcribing');
    setMicError('');
    try {
      const fd = new FormData();
      // Name the file after its real format or the service rejects it.
      fd.append('file', blob, `recording.${audioExt(blob.type)}`);
      fd.append('model_id', 'scribe_v1');
      const res = await fetch('/api/stt', { method: 'POST', body: fd });
      const j = (await res.json().catch(() => ({}))) as {
        text?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
      const text = (j.text ?? '').trim();
      if (text) {
        setValue((v) => (v ? `${v} ${text}` : text));
        requestAnimationFrame(() => {
          grow();
          ref.current?.focus();
        });
      } else {
        setMicError('Nothing recognized — try again');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMicError(
        /402|401|quota|credit/i.test(msg)
          ? 'Voice service has no credits left — use the keyboard for now'
          : `Voice input failed: ${msg}`,
      );
    } finally {
      setMic('idle');
      setTimeout(() => setMicError(''), 4000);
    }
  };

  const micDenied = (name: string) => {
    if (name === 'NotAllowedError' || name === 'SecurityError')
      return 'Microphone blocked — allow the mic in the browser settings';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError')
      return 'No microphone found on this device';
    if (name === 'NotReadableError') return 'The microphone is busy in another app';
    return 'Could not start the microphone';
  };

  /** Record to a file and send it to /api/stt (no browser dictation available). */
  const startRecorder = async () => {
    setMicError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      hint('Voice input is not supported in this browser');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = pickAudioType();
      const rec = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      const finish = () => {
        if (stopTimer.current !== null) {
          window.clearTimeout(stopTimer.current);
          stopTimer.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.onstop = () => {
        finish();
        const blob = new Blob(chunksRef.current, {
          type: rec.mimeType || type || 'audio/webm',
        });
        recRef.current = null;
        if (blob.size > 0) void transcribe(blob);
        else setMic('idle');
      };
      rec.onerror = () => {
        finish();
        recRef.current = null;
        hint('Recording stopped unexpectedly — try again');
        setMic('idle');
      };
      rec.start();
      recRef.current = rec;
      setMic('recording');
      stopTimer.current = window.setTimeout(() => {
        if (recRef.current?.state === 'recording') recRef.current.stop();
      }, MAX_RECORD_MS);
    } catch (err) {
      hint(micDenied(err instanceof DOMException ? err.name : ''));
    }
  };

  /** Live dictation in the box; free and instant on phones and Chrome/Edge. */
  const startSpeech = (): boolean => {
    const rec = getSpeechRec();
    if (!rec) return false;
    speechBase.current = value;
    speechFinal.current = '';
    speechFallback.current = false;
    let denied = false;
    rec.lang = (localStorage.getItem('plume-lang') || navigator.language || 'en').trim();
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const t = r[0]?.transcript ?? '';
        if (r.isFinal) speechFinal.current += t;
        else interim += t;
      }
      const heard = `${speechFinal.current}${interim}`.trim();
      const base = speechBase.current.trimEnd();
      setValue(base && heard ? `${base} ${heard}` : base || heard);
      requestAnimationFrame(grow);
    };
    rec.onerror = (e) => {
      const err = e?.error ?? '';
      if (!err || err === 'no-speech' || err === 'aborted') return;
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        denied = true;
        hint('Microphone blocked — allow the mic in the browser settings');
        return;
      }
      // Network or device trouble: record the clip and let the server transcribe.
      speechFallback.current = true;
    };
    rec.onend = () => {
      speechRef.current = null;
      setMic('idle');
      if (!denied && speechFallback.current) {
        speechFallback.current = false;
        void startRecorder();
      }
    };
    try {
      rec.start();
    } catch {
      return false;
    }
    speechRef.current = rec;
    setMic('recording');
    return true;
  };

  /** Android app: the phone's own dictation, heard through the bridge. */
  const startNativeSpeech = (): boolean => {
    const native = nativeVoice();
    if (!native?.startListening) return false;
    if (!native.canListen()) return false;
    const base = value;
    let finalText = '';
    const w = window as unknown as {
      __plumeNative?: (json: string) => void;
    };
    w.__plumeNative = (json: string) => {
      let e: NativeSpeechEvent;
      try {
        e = JSON.parse(json) as NativeSpeechEvent;
      } catch {
        return;
      }
      if (e.type === 'partial' || e.type === 'final') {
        if (e.type === 'final') finalText += e.text ?? '';
        const heard = `${finalText}${e.type === 'partial' ? (e.text ?? '') : ''}`.trim();
        const b = base.trimEnd();
        setValue(b && heard ? `${b} ${heard}` : b || heard);
        requestAnimationFrame(grow);
        return;
      }
      w.__plumeNative = undefined;
      setMic('idle');
      if (e.type === 'error') {
        hint(
          e.code === 'denied'
            ? 'Microphone blocked — allow the mic for Plume in phone settings'
            : e.code === 'no-speech'
              ? 'Nothing heard — tap the mic and speak again'
              : 'Voice input failed — try again',
        );
      }
    };
    native.startListening(localStorage.getItem('plume-lang') || navigator.language || 'en-US');
    setMic('recording');
    return true;
  };

  const toggleMic = () => {
    if (mic === 'transcribing') return;
    if (mic === 'recording') {
      if (speechRef.current) speechRef.current.stop();
      else if (recRef.current) recRef.current.stop();
      else nativeVoice()?.stopListening();
      return;
    }
    setMicError('');
    if (startSpeech()) return;
    if (startNativeSpeech()) return;
    void startRecorder();
  };

  return (
    <div className="composer-shell">
      <div className="composer">
        <textarea
          ref={ref}
          className="composer-input"
          rows={1}
          value={value}
          placeholder={placeholder ?? 'Message Plume…'}
          onChange={(e) => {
            setValue(e.target.value);
            grow();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && enterSends()) {
              e.preventDefault();
              submit();
            }
          }}
        />
        {micError && <div className="mic-hint">{micError}</div>}
        {files.length > 0 && (
          <div className="attach-row">
            {files.map((f, i) => (
              <span className="attach-chip" key={`${f.name}-${i}`}>
                {f.kind === 'image' && f.data ? (
                  <img className="attach-thumb" src={f.data} alt="" />
                ) : (
                  <Paperclip className="attach-ico" />
                )}
                <span className="attach-name">{f.name}</span>
                <button
                  className="attach-x"
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => setFiles((v) => v.filter((_, j) => j !== i))}
                >
                  <X />
                </button>
              </span>
            ))}
          </div>
        )}
        <input
          ref={fileRef}
          className="attach-input"
          type="file"
          multiple
          accept="image/*,.txt,.md,.markdown,.csv,.json,.js,.ts,.tsx,.jsx,.py,.java,.kt,.c,.cpp,.h,.cs,.go,.rs,.rb,.php,.sh,.bat,.ps1,.yml,.yaml,.toml,.xml,.html,.css,.sql,.log,.ini,.cfg,.env,.swift,.dart,.r,.m,.mm,.vue,.svelte"
          onChange={(e) => void addFiles(e.target.files)}
        />
        <div className="composer-bar">
          <button
            className="composer-tool"
            title="Attach file"
            type="button"
            onClick={() => fileRef.current?.click()}
          >
            <Paperclip />
          </button>
          <button
            className="composer-tool"
            title="Reference a file (@)"
            type="button"
            onClick={() => insertAt('@')}
          >
            <AtSign />
          </button>
          <span className="composer-divider" aria-hidden="true" />
          <div className="composer-right">
            <div className="model-pick" ref={pickRef}>
              <button
                className={`model-chip${pickerOpen ? ' open' : ''}`}
                type="button"
                aria-haspopup="listbox"
                aria-expanded={pickerOpen}
                title={
                  model
                    ? `${model.name} — click to change`
                    : 'Auto — picks the best free model'
                }
                onClick={togglePicker}
              >
                <span className="model-chip-dot" />
                <span className="model-chip-name">{model ? model.name : 'Auto'}</span>
                <ChevronDown className="model-chip-caret" />
              </button>
              {pickerOpen && (
                <div className="model-pop" role="listbox" aria-label="Choose a model">
                  <button
                    className={`model-pop-item${model ? '' : ' on'}`}
                    type="button"
                    role="option"
                    aria-selected={!model}
                    onClick={() => choose(null)}
                  >
                    <span className="model-pop-ico">
                      <Sparkles />
                    </span>
                    <span className="model-pop-text">
                      <span className="model-pop-name">Auto</span>
                      <span className="model-pop-sub">Picks the best free model</span>
                    </span>
                    {!model && <Check className="model-pop-check" />}
                  </button>
                  {groups === null && (
                    <div className="model-pop-note">Loading models…</div>
                  )}
                  {groups?.length === 0 && (
                    <div className="model-pop-note">No models available right now.</div>
                  )}
                  {groups?.map((g) => {
                    const Icon = GROUP_ICON[g.id] ?? Sparkles;
                    return (
                      <div className="model-pop-group" key={g.id}>
                        <div className="model-pop-label">{g.label}</div>
                        {g.models.map((m) => {
                          const on = isPicked(m);
                          return (
                            <button
                              key={`${g.id}/${m.id}`}
                              className={`model-pop-item${on ? ' on' : ''}`}
                              type="button"
                              role="option"
                              aria-selected={on}
                              onClick={() => choose(m)}
                            >
                              <span className="model-pop-ico">
                                <Icon />
                              </span>
                              <span className="model-pop-text">
                                <span className="model-pop-name">{m.name}</span>
                                <span className="model-pop-sub">{m.providerName}</span>
                              </span>
                              {on && <Check className="model-pop-check" />}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <button
              className={`composer-tool mic-btn${mic === 'recording' ? ' recording' : ''}`}
              title={
                mic === 'recording'
                  ? 'Stop & transcribe'
                  : mic === 'transcribing'
                    ? 'Transcribing…'
                    : 'Voice input'
              }
              type="button"
              disabled={mic === 'transcribing'}
              onClick={() => void toggleMic()}
            >
              {mic === 'recording' ? <Square /> : <Mic />}
            </button>
            {enterSends() && (value.trim().length > 0 || files.length > 0) && (
              <span className="composer-hint">Enter ↵</span>
            )}
            <button
              className="send-btn"
              type="button"
              disabled={!value.trim() && files.length === 0}
              onClick={submit}
              title="Send"
            >
              <ArrowUp />
            </button>
          </div>
        </div>
      </div>
      <div className="composer-under">
        <span className="disclaimer">{disclaimer}</span>
      </div>
    </div>
  );
}

