import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  Cpu,
  Mic,
  Paperclip,
  Sparkles,
  Square,
} from 'lucide-react';

type Props = {
  onSend: (text: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  modelLabel?: string;
  onPickModel?: () => void;
};

type MicState = 'idle' | 'recording' | 'transcribing';

export default function Composer({
  onSend,
  placeholder,
  autoFocus,
  modelLabel,
  onPickModel,
}: Props) {
  const [value, setValue] = useState('');
  const [mic, setMic] = useState<MicState>('idle');
  const [micError, setMicError] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  const grow = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 220) + 'px';
  };

  const submit = () => {
    const text = value.trim();
    if (!text) return;
    onSend(text);
    setValue('');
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
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
      />
      {micError && <div className="mic-hint">{micError}</div>}
      <div className="composer-bar">
        <button className="composer-tool" title="Attach file" type="button">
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
        <button
          className="model-chip"
          type="button"
          title={modelLabel ? 'Choose model' : 'Choose model — Auto'}
          onClick={onPickModel}
        >
          {modelLabel ? (
            <Cpu style={{ width: 13, height: 13 }} />
          ) : (
            <Sparkles style={{ width: 13, height: 13 }} />
          )}
          {modelLabel ?? 'Auto'}
          <ChevronDown />
        </button>
        <div className="composer-right">
          <button
            className="send-btn"
            type="button"
            disabled={!value.trim()}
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
