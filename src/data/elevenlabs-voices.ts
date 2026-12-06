// ElevenLabs premade voices that work on the FREE plan via the API.
// Verified live against /v1/text-to-speech — the rest of the premade library
// returns HTTP 402 `paid_plan_required` for free accounts, so only these 16
// are listed here. Used as the fallback voice list when the API key lacks the
// `voices_read` permission (which is the default for free-tier keys).

export type FreeVoice = {
  id: string;
  name: string;
  /** short one-liner shown next to the name in the picker */
  blurb: string;
  gender: 'male' | 'female';
  accent: string;
};

export const FREE_ELEVENLABS_VOICES: FreeVoice[] = [
  {
    id: 'pNInz6obpgDQGcFmaJgB',
    name: 'Adam',
    blurb: 'Deep, calm male narrator',
    gender: 'male',
    accent: 'American',
  },
  {
    id: 'Xb7hH8MSUJpSbSDYk0k2',
    name: 'Alice',
    blurb: 'Confident female news presenter',
    gender: 'female',
    accent: 'British',
  },
  {
    id: 'ErXwobaYiN019PkySvjV',
    name: 'Antoni',
    blurb: 'Well-rounded, versatile male',
    gender: 'male',
    accent: 'American',
  },
  {
    id: 'VR6AewLTigWG4xSOukaG',
    name: 'Arnold',
    blurb: 'Crisp, clear male narration',
    gender: 'male',
    accent: 'American',
  },
  {
    id: 'pqHfZKP75CvOlQylNhV4',
    name: 'Bill',
    blurb: 'Strong documentary male',
    gender: 'male',
    accent: 'American',
  },
  {
    id: 'nPczCjzI2devNBz1zQrb',
    name: 'Brian',
    blurb: 'Rich, deep male narrator',
    gender: 'male',
    accent: 'American',
  },
  {
    id: 'N2lVS1w4EtoT3dr4eOWO',
    name: 'Callum',
    blurb: 'Hoarse, characterful male',
    gender: 'male',
    accent: 'American',
  },
  {
    id: 'IKne3meq5aSn9XLyUdCD',
    name: 'Charlie',
    blurb: 'Casual, conversational male',
    gender: 'male',
    accent: 'Australian',
  },
  {
    id: 'iP95p4xoKVk53GoZ742B',
    name: 'Chris',
    blurb: 'Relaxed, friendly male',
    gender: 'male',
    accent: 'American',
  },
  {
    id: 'onwK4e9ZLuTAKqWW03F9',
    name: 'Daniel',
    blurb: 'Deep, formal male presenter',
    gender: 'male',
    accent: 'British',
  },
  {
    id: 'JBFqnCBsd6RMkjVDRZzb',
    name: 'George',
    blurb: 'Raspy, distinctive male',
    gender: 'male',
    accent: 'British',
  },
  {
    id: 'SOYHLrjzK2X1ezoPC6cr',
    name: 'Harry',
    blurb: 'Young, expressive male',
    gender: 'male',
    accent: 'American',
  },
  {
    id: 'TX3LPaxmHKxFdv7VOQHJ',
    name: 'Liam',
    blurb: 'Smooth, all-round male',
    gender: 'male',
    accent: 'American',
  },
  {
    id: 'pFZP5JQG7iQjIQuC4Bku',
    name: 'Lily',
    blurb: 'Raspy, warm female narrator',
    gender: 'female',
    accent: 'British',
  },
  {
    id: 'XrExE9yKIg1WjnnlVkGX',
    name: 'Matilda',
    blurb: 'Warm, friendly female',
    gender: 'female',
    accent: 'American',
  },
  {
    id: 'EXAVITQu4vr4xnSDxMaL',
    name: 'Sarah',
    blurb: 'Soft, gentle female voice',
    gender: 'female',
    accent: 'American',
  },
];

export const DEFAULT_FREE_VOICE_ID = 'pNInz6obpgDQGcFmaJgB'; // Adam
