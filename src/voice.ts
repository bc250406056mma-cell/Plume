// Voice engine — ElevenLabs TTS through the Vite proxy, with device
// speechSynthesis as a fallback when the ElevenLabs key/plan isn't ready.
// The API key never reaches the browser; everything goes through /api/*.

import { FREE_ELEVENLABS_VOICES, type FreeVoice } from './data/elevenlabs-voices';
import { nativeVoice } from './native';

export type ElVoice = {
  id: string;
  name: string;
  category: string;
  labels?: Record<string, string>;
  blurb?: string;
  gender?: 'male' | 'female';
  accent?: string;
};

export type VoiceStatus = {
  ready: boolean;
  reason?: string;
  source?: 'api' | 'builtin';
  voices: ElVoice[];
};

export const DEFAULT_EL_VOICE = FREE_ELEVENLABS_VOICES[0].id; // Adam

const asElVoice = (v: FreeVoice): ElVoice => ({
  id: v.id,
  name: v.name,
  category: 'free',
  blurb: v.blurb,
  gender: v.gender,
  accent: v.accent,
});

/**
 * Load ElevenLabs voices. If the key can't read the account list
 * (free-tier keys ship without `voices_read`), fall back to the built-in
 * list of voices that are verified to work on the free plan.
 */
export async function fetchVoices(): Promise<VoiceStatus> {
  try {
    const res = await fetch('/api/voices');
    if (!res.ok) return { ready: false, voices: [] };
    const j = (await res.json()) as Partial<VoiceStatus> & { voices?: ElVoice[] };
    const ready = !!j.ready;
    const apiVoices = Array.isArray(j.voices) ? j.voices : [];
    const voices = apiVoices.length > 0 ? apiVoices : ready ? FREE_ELEVENLABS_VOICES.map(asElVoice) : [];
    return { ready, reason: j.reason, source: apiVoices.length > 0 ? 'api' : 'builtin', voices };
  } catch {
    return { ready: false, voices: [] };
  }
}

type SpeakOpts = {
  text: string;
  voiceId: string;
  /** 0.5 – 2, mapped to ElevenLabs voice_settings.speed */
  speed: number;
  stability?: number;
  similarityBoost?: number;
  style?: number;
  signal?: AbortSignal;
};

/**
 * Synthesize with ElevenLabs and play the returned mp3.
 * Retries once without `speed` if the model rejects that field.
 */
export async function speakElevenLabs(opts: SpeakOpts): Promise<void> {
  const body = (withSpeed: boolean) =>
    JSON.stringify({
      text: opts.text,
      voice_id: opts.voiceId,
      model_id: 'eleven_multilingual_v2',
      ...(withSpeed && opts.speed !== 1 ? { speed: opts.speed } : {}),
      stability: opts.stability ?? 0.5,
      similarity_boost: opts.similarityBoost ?? 0.75,
      style: opts.style ?? 0,
    });

  let res: Response;
  try {
    res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body(true),
      signal: opts.signal,
    });
    if (res.status === 422 && opts.speed !== 1) {
      res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body(false),
        signal: opts.signal,
      });
    }
  } catch (err) {
    if (opts.signal?.aborted) return;
    throw new Error(String(err instanceof Error ? err.message : err));
  }

  if (!res.ok || !res.body) {
    let detail = '';
    try {
      detail = (await res.text()).slice(0, 400);
    } catch {
      /* ignore */
    }
    throw new Error(`${res.status}: ${detail || 'ElevenLabs TTS failed'}`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  await new Promise<void>((resolve, reject) => {
    const audio = new Audio(url);
    const done = () => URL.revokeObjectURL(url);
    audio.onended = () => {
      done();
      resolve();
    };
    audio.onerror = () => {
      done();
      reject(new Error('Playback failed'));
    };
    audio.play().catch((e) => {
      done();
      reject(e instanceof Error ? e : new Error(String(e)));
    });
  });
}

/** Bumped on every new request or stop, so stale queues go quiet. */
let speakSeq = 0;

/** Phone browsers fill the voice list late — wait a moment for it. */
const loadDeviceVoices = (): Promise<SpeechSynthesisVoice[]> =>
  new Promise((resolve) => {
    const have = speechSynthesis.getVoices();
    if (have.length > 0) return resolve(have);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve(speechSynthesis.getVoices());
    };
    speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
    window.setTimeout(finish, 1200);
  });

/** Long replies hang or get cut by device voices — read them in sentences. */
const chunkForVoice = (text: string, max = 220): string[] => {
  const sentences = text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]*\s*/g) ?? [text];
  const out: string[] = [];
  let buf = '';
  for (const s of sentences) {
    if (buf && (buf + s).length > max) {
      out.push(buf.trim());
      buf = s;
    } else {
      buf += s;
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
};

/** Device voice playback — the free fallback when ElevenLabs isn't connected.
 *  Resolves when playback ends, is cancelled, or fails. */
export async function speakDevice(
  text: string,
  voiceURI: string,
  rate: number,
): Promise<void> {
  if (!text.trim()) return;
  // Android app: only the phone's own text-to-speech has voices.
  const native = nativeVoice();
  if (native?.speak) {
    const seq = ++speakSeq;
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      (window as unknown as { __plumeTtsEnd?: () => void }).__plumeTtsEnd = finish;
      native.speak(text);
      // Safety net: never leave the button stuck on "Stop".
      void seq;
      window.setTimeout(finish, 180_000);
    });
    return;
  }
  if (typeof speechSynthesis === 'undefined') return;
  const seq = ++speakSeq;
  speechSynthesis.cancel();
  const voices = await loadDeviceVoices();
  if (seq !== speakSeq) return;
  const voice = voices.find((x) => x.voiceURI === voiceURI);
  for (const piece of chunkForVoice(text)) {
    if (seq !== speakSeq) return;
    await new Promise<void>((resolve) => {
      const u = new SpeechSynthesisUtterance(piece);
      if (voice) u.voice = voice;
      u.rate = rate;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      speechSynthesis.speak(u);
    });
  }
}

export function stopAllSpeech(): void {
  speakSeq++;
  nativeVoice()?.stopSpeaking();
  (window as unknown as { __plumeTtsEnd?: () => void }).__plumeTtsEnd?.();
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

/** Human label for why ElevenLabs isn't usable yet. */
export function voiceStatusText(reason?: string): string {
  switch (reason) {
    case 'no_key':
      return 'Add an ElevenLabs API key to .env to unlock neural voices.';
    case 'voices_read_missing':
      return 'Using the 16 voices that are free on ElevenLabs.';
    case 'paid_plan_required':
      return 'ElevenLabs free plan — showing free voices only.';
    case 'network_error':
      return "Can't reach ElevenLabs — using device voice.";
    default:
      return 'ElevenLabs not connected — using device voice.';
  }
}
