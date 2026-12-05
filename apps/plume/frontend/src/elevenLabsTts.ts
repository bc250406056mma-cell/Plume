import type { VoicePreset } from './voicePresets'

import { API_BASE } from './api'

/** TTS engines: Edge (free, no key) and ElevenLabs (own API key). */
export type TtsEngine = 'edge' | 'elevenlabs'

export const TTS_ENGINE_FLAG = 'plume-tts-engine'
export const DEFAULT_TTS_ENGINE: TtsEngine = 'edge'

export function ttsEngine(): TtsEngine {
  try {
    const v = localStorage.getItem(TTS_ENGINE_FLAG)
    return v === 'elevenlabs' || v === 'edge' ? v : DEFAULT_TTS_ENGINE
  } catch {
    return DEFAULT_TTS_ENGINE
  }
}

export function setTtsEngine(engine: TtsEngine): void {
  try {
    localStorage.setItem(TTS_ENGINE_FLAG, engine)
  } catch { /* storage blocked */ }
}

/** Strip markdown/noise so TTS reads clean, short text. */
export function cleanTtsText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' code block ')
    .replace(/[#*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2900)
}

export const ELEVEN_VOICE_FLAG = 'plume-voice-eleven-id'

export type ElevenVoice = { voice_id: string; name: string; category: string }

// Restricted keys (voices_read off) can't list voices — these are ElevenLabs'
// public premade voices, so the picker still works with known voice IDs.
export const BUILTIN_ELEVEN_VOICES: ElevenVoice[] = [
  // Adam first: free-plan keys get 402 on other library voices via the API.
  { voice_id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', category: 'premade' },
  { voice_id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel', category: 'premade' },
  { voice_id: 'ErXwobaYiN019PkySvjV', name: 'Antoni', category: 'premade' },
  { voice_id: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella', category: 'premade' },
  { voice_id: 'TxGEqnHWrfWFTfGW9XjX', name: 'Josh', category: 'premade' },
  { voice_id: 'MF3mGyEYCl7XYWbV9V6O', name: 'Elli', category: 'premade' },
  { voice_id: 'N2lVS1w4EtoT3dr4eOWO', name: 'Callum', category: 'premade' },
  { voice_id: 'ODq5zmih8GrVes37Dizd', name: 'Patrick', category: 'premade' },
  { voice_id: 'pFZP5JQG7iQjIQuC4Bku', name: 'Lily', category: 'premade' },
  { voice_id: 'SOYFERrq6Pp0HRwYDz2I', name: 'Harry', category: 'premade' },
  { voice_id: 'TX3LPaxmHKxFdv7VOQHJ', name: 'Liam', category: 'premade' },
]

export function isPermissionError(message: string): boolean {
  return /missing the permission|missing_permissions|insufficient_permissions/i.test(message || '')
}

export function elevenPermissionHint(message: string): string {
  if (isPermissionError(message)) {
    const m = /missing the permission (\w+)/.exec(message)
    const perm = m ? m[1] : 'text_to_speech'
    return `Key is restricted (missing "${perm}") — open elevenlabs.io/app/settings/api-keys, edit the key and set Text to Speech / Voices / Models to Access, then Save. Built-in voices are shown meanwhile.`
  }
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return 'Cannot reach the Plume voice backend at localhost:3001. Start it with npm run dev from the backend folder, then retry.'
  }
  if (/\b401\b|unauthorized|invalid[_ ]api[_ ]key/i.test(message)) {
    return 'ElevenLabs rejected the API key. Check ELEVEN_LABS_API_KEY in backend/.env and verify the key is active.'
  }
  return message
}

export function elevenVoiceId(): string {
  try {
    return localStorage.getItem(ELEVEN_VOICE_FLAG) || ''
  } catch {
    return ''
  }
}

export function setElevenVoiceId(id: string): void {
  try {
    if (id) localStorage.setItem(ELEVEN_VOICE_FLAG, id)
    else localStorage.removeItem(ELEVEN_VOICE_FLAG)
  } catch { /* storage blocked */ }
}

export async function elevenStatus(): Promise<{ configured: boolean }> {
  try {
    const r = await fetch(`${API_BASE}/api/tts/elevenlabs/status`)
    if (!r.ok) return { configured: false }
    return (await r.json()) as { configured: boolean }
  } catch {
    return { configured: false }
  }
}

export async function listElevenVoices(): Promise<ElevenVoice[]> {
  const r = await fetch(`${API_BASE}/api/tts/elevenlabs/voices`)
  const data: any = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data?.error || `ElevenLabs voices HTTP ${r.status}`)
  const voices: ElevenVoice[] = Array.isArray(data?.voices) ? data.voices : []
  return voices.filter(v => v && v.voice_id)
}

export async function elevenTts(text: string, _preset: VoicePreset): Promise<HTMLAudioElement> {
  const plain = cleanTtsText(text)
  if (!plain) throw new Error('empty text')
  const r = await fetch(`${API_BASE}/api/tts/elevenlabs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: plain, voice_id: elevenVoiceId() || undefined }),
  })
  if (!r.ok) {
    const data: any = await r.json().catch(() => ({}))
    throw new Error(data?.error || `ElevenLabs HTTP ${r.status}`)
  }
  const blob = await r.blob()
  if (!blob.size) throw new Error('ElevenLabs returned empty audio')
  const url = URL.createObjectURL(blob)
  const audio = new Audio(url)
  const release = () => {
    try { URL.revokeObjectURL(url) } catch { /* already released */ }
  }
  audio.addEventListener('ended', release, { once: true })
  audio.addEventListener('error', release, { once: true })
  return audio
}
