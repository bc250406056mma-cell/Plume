import { cleanTtsText } from './elevenLabsTts'
import { API_BASE } from './api'

/**
 * Free TTS via Microsoft Edge's Read-Aloud service (neural voices, no API key).
 * The backend proxies it so the WebSocket + DRM headers stay server-side.
 */
export type EdgeVoice = { id: string; name: string }

export const EDGE_VOICE_FLAG = 'plume-voice-edge-id'
export const EDGE_DEFAULT_VOICE = 'en-US-AriaNeural'

let cachedVoices: EdgeVoice[] | null = null

export async function listEdgeVoices(): Promise<EdgeVoice[]> {
  if (cachedVoices) return cachedVoices
  try {
    const r = await fetch(`${API_BASE}/api/tts/edge/voices`)
    if (!r.ok) throw new Error(`Edge voices HTTP ${r.status}`)
    const data: any = await r.json()
    const voices: EdgeVoice[] = Array.isArray(data?.voices) ? data.voices : []
    if (voices.length) cachedVoices = voices
    return voices
  } catch {
    // Backend down — fall back to the default so preview still works.
    return [{ id: EDGE_DEFAULT_VOICE, name: 'Aria (US · Female)' }]
  }
}

export function edgeVoiceId(): string {
  try {
    return localStorage.getItem(EDGE_VOICE_FLAG) || EDGE_DEFAULT_VOICE
  } catch {
    return EDGE_DEFAULT_VOICE
  }
}

export function setEdgeVoiceId(id: string): void {
  try {
    if (id && id !== EDGE_DEFAULT_VOICE) localStorage.setItem(EDGE_VOICE_FLAG, id)
    else localStorage.removeItem(EDGE_VOICE_FLAG)
  } catch { /* storage blocked */ }
}

export async function edgeTts(text: string): Promise<HTMLAudioElement> {
  const plain = cleanTtsText(text)
  if (!plain) throw new Error('empty text')
  const r = await fetch(`${API_BASE}/api/tts/edge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: plain, voice: edgeVoiceId() }),
  })
  if (!r.ok) {
    const data: any = await r.json().catch(() => ({}))
    throw new Error(data?.error || `Edge TTS HTTP ${r.status}`)
  }
  const blob = await r.blob()
  if (!blob.size) throw new Error('Edge TTS returned empty audio')
  const url = URL.createObjectURL(blob)
  const audio = new Audio(url)
  const release = () => {
    try { URL.revokeObjectURL(url) } catch { /* already released */ }
  }
  audio.addEventListener('ended', release, { once: true })
  audio.addEventListener('error', release, { once: true })
  return audio
}
