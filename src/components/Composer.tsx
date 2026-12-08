import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Mic, Paperclip, Square, X } from 'lucide-react';
import type { Attachment } from '../api';

type Props = {
  onSend: (text: string, attachments: Attachment[]) => void;
  placeholder?: string;
  autoFocus?: boolean;
  prefill?: { text: string; key: number } | null;
};

type MicState = 'idle' | 'recording' | 'transcribing';

const MAX_FILES = 6;
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB per file

/** Settings → General: "Send with Enter" (on unless switched off). */
const enterSends = (): boolean => {
  try {
    return localStorage.getItem('plume-enter-sends') !== 'off';
  } catch {
    return true;
  }
};

export default function Composer({ onSend, placeholder, autoFocus, prefill }: Props) {
  const [value, setValue] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [mic, setMic] = useState<MicState>('idle');
  const [micError, setMicError] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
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
          picked.push({ name: f.name, kind: 'image', data });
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
      fd.append('file', blob, 'recording.webm');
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
      setMicError(
        err instanceof Error && err.message.includes('402')
          ? 'Voice plan required on this key'
          : `Voice input failed: ${String(err instanceof Error ? err.message : err)}`,
      );
    } finally {
      setMic('idle');
      setTimeout(() => setMicError(''), 4000);
    }
  };

  const toggleMic = async () => {
    if (mic === 'transcribing') return;
    if (mic === 'recording') {
      recRef.current?.stop();
      return;
    }
    setMicError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {
          type: rec.mimeType || 'audio/webm',
        });
        recRef.current = null;
        if (blob.size > 0) void transcribe(blob);
        else setMic('idle');
      };
      rec.start();
      recRef.current = rec;
      setMic('recording');
    } catch {
      setMicError('Microphone access denied');
      setTimeout(() => setMicError(''), 4000);
    }
  };

  return (
    <div className="composer">
      <textarea
        ref={ref}
        className="composer-input"
        rows={1}
        value={value}
        placeholder={placeholder ?? 'How can I help you today?'}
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
        <div className="model-chip" title="Auto — picks the best free model">
          <span className="model-chip-dot" />
          Auto
        </div>
        <div className="composer-right">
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
  );
}
