import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  Mic,
  Paperclip,
  Sparkles,
} from 'lucide-react';

type Props = {
  onSend: (text: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  modelLabel?: string;
  onPickModel?: () => void;
};

export default function Composer({
  onSend,
  placeholder,
  autoFocus,
  modelLabel,
  onPickModel,
}: Props) {
  const [value, setValue] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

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
      <div className="composer-bar">
        <button className="composer-tool" title="Attach file" type="button">
          <Paperclip />
        </button>
        <button className="composer-tool" title="Voice input" type="button">
          <Mic />
        </button>
        <button
          className="model-chip"
          type="button"
          title="Choose model"
          onClick={onPickModel}
        >
          <Sparkles style={{ width: 13, height: 13 }} />
          {modelLabel ?? 'Plume Auto'}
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
