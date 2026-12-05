export interface VoicePreset {
  id: string
  label: string
  tagline: string
  gender: 'male' | 'female'
  version: 5 | 6
  desc: string
  gradient: string
}

export const VOICE_MODELS: VoicePreset[] = [
  { id: 'male-v5', label: 'Adam', tagline: 'Deep and confident', gender: 'male', version: 5, desc: 'Adam · deep, clear', gradient: 'radial-gradient(circle at 35% 30%, #a5b4fc 0%, #6366f1 38%, #4338ca 68%, #312e81 100%)' },
  { id: 'male-v6', label: 'George', tagline: 'Rich and steady', gender: 'male', version: 6, desc: 'George · rich, steady', gradient: 'radial-gradient(circle at 35% 30%, #93c5fd 0%, #3b82f6 38%, #1d4ed8 68%, #1e3a5f 100%)' },
  { id: 'female-v5', label: 'Jessica', tagline: 'Warm and natural', gender: 'female', version: 5, desc: 'Jessica · warm, natural', gradient: 'radial-gradient(circle at 35% 30%, #f9a8d4 0%, #ec4899 38%, #db2777 68%, #831843 100%)' },
  { id: 'female-v6', label: 'Alice', tagline: 'Smooth and lively', gender: 'female', version: 6, desc: 'Alice · smooth, lively', gradient: 'radial-gradient(circle at 35% 30%, #c4b5fd 0%, #8b5cf6 38%, #6d28d9 68%, #4c1d95 100%)' },
  { id: 'arnold', label: 'Arnold', tagline: 'Bold and classic', gender: 'male', version: 6, desc: 'Arnold · bold, classic', gradient: 'radial-gradient(circle at 35% 30%, #fde68a 0%, #f59e0b 38%, #d97706 68%, #78350f 100%)' },
  { id: 'antonie', label: 'Antoni', tagline: 'Friendly and open', gender: 'male', version: 5, desc: 'Antoni · friendly, open', gradient: 'radial-gradient(circle at 35% 30%, #6ee7b7 0%, #10b981 38%, #059669 68%, #064e3b 100%)' },
  { id: 'alice-laura', label: 'Laura', tagline: 'Calm and clear', gender: 'female', version: 5, desc: 'Laura · calm, clear', gradient: 'radial-gradient(circle at 35% 30%, #a5f3fc 0%, #06b6d4 38%, #0e7490 68%, #164e63 100%)' },
  { id: 'bella', label: 'Bella', tagline: 'Expressive and bright', gender: 'female', version: 6, desc: 'Bella · expressive, bright', gradient: 'radial-gradient(circle at 35% 30%, #ddd6fe 0%, #a78bfa 38%, #7c3aed 68%, #4c1d95 100%)' },
  { id: 'chris', label: 'Chris', tagline: 'Casual and easygoing', gender: 'male', version: 5, desc: 'Chris · casual, easy', gradient: 'radial-gradient(circle at 35% 30%, #fda4af 0%, #f43f5e 38%, #e11d48 68%, #881337 100%)' },
  { id: 'michael', label: 'Michael', tagline: 'Professional and calm', gender: 'male', version: 6, desc: 'Michael · professional, calm', gradient: 'radial-gradient(circle at 35% 30%, #e9d5ff 0%, #9333ea 38%, #7e22ce 68%, #3b0764 100%)' },
]

export function getSelectedVoice(): VoicePreset {
  const id = localStorage.getItem('plume-voice-model') || 'female-v5'
  const found = VOICE_MODELS.find(v => v.id === id)
  if (!found) return VOICE_MODELS.find(v => v.id === 'female-v5') || VOICE_MODELS[0]
  return found
}
