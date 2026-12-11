// Voice inside the Android app. Android WebView has no dictation and no
// speechSynthesis voices, so the APK exposes the phone's own speech services
// as window.PlumeNative (see android/.../MainActivity.java).

export type NativeVoice = {
  speak: (text: string) => void;
  stopSpeaking: () => void;
  startListening: (lang: string) => void;
  stopListening: () => void;
  canListen: () => boolean;
};

/** The bridge object, or null in a normal browser. */
export const nativeVoice = (): NativeVoice | null => {
  const w = window as unknown as { PlumeNative?: NativeVoice };
  return w.PlumeNative ?? null;
};

/** Events pushed from the phone while it listens (see Composer). */
export type NativeSpeechEvent = {
  type: 'partial' | 'final' | 'error' | 'end';
  text?: string;
  code?: string;
};
