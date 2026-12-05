// Shared "this model id is dead" detection.
//
// Google now 404s older Gemini slugs ("This model models/gemini-2.0-flash is no
// longer available") while models.dev / our on-disk catalog still advertise
// them. resolveModel() used to pass such a stale id straight through, so every
// message burned a request on a guaranteed 404 before fallback kicked in.
//
// Two sources of truth, both consulted here:
//   1. Static slug patterns confirmed 404 against our key (see backend.log and
//      the gemini getModels() comment in adapter.ts).
//   2. Session-learned bans from adapter.markModelFailureIfHard — the first 404
//      teaches us, every later request skips the round-trip.
import { modelRecentlyFailed, healthyModels, preferKnownGood } from './adapter.js';

const RETIRED_PATTERNS: RegExp[] = [
  // Google retired the 1.x / 2.x Gemini line for API keys (404 "no longer
  // available"). 3.x answers. Matches gemini-1.5-flash, gemini-2.0-flash,
  // gemini-2.5-pro, gemini-2.0-flash-lite, ...
  /^gemini-[12]\./,
];

// Exact slugs confirmed 404 against our key. Kept separate from the patterns
// above because they are provider-specific — e.g. the openrouter FREE build of
// GPT-OSS is dead ("use this slug instead: openai/gpt-oss-20b") while the
// groq one still works, so a bare-name pattern would kill a live model.
//
// Registered in both forms: `openrouter/openai/gpt-oss-20b:free` (what we ask
// for) and `openai/gpt-oss-20b:free` (the provider-qualified id models.dev
// catalogues it under). The live groq model is `groq/openai/gpt-oss-20b` — no
// `:free` suffix — so neither form can collide with it.
const DEAD_SLUGS: Set<string> = new Set([
  'openrouter/openai/gpt-oss-20b:free',
  'openai/gpt-oss-20b:free',
]);

function bareId(id: string): string {
  return (id.split('/').pop() || id).toLowerCase();
}

function isDeadSlug(id: string): boolean {
  if (DEAD_SLUGS.has(id) || DEAD_SLUGS.has(bareId(id))) return true;
  // `openrouter/foo/bar:free` also matches a request for `foo/bar:free`.
  const slash = id.indexOf('/');
  return slash > 0 && DEAD_SLUGS.has(id.slice(slash + 1));
}

/** True when this id is known-dead (static slug/pattern or a session 404/410 ban). */
export function isRetiredModelId(id: string): boolean {
  if (!id) return false;
  const bare = bareId(id);
  if (isDeadSlug(id)) return true;
  if (RETIRED_PATTERNS.some(re => re.test(bare))) return true;
  // Session bans are keyed the way server.ts writes them: `provider/modelId`.
  if (modelRecentlyFailed(id)) return true;
  const slash = id.indexOf('/');
  if (slash > 0) {
    const provider = id.slice(0, slash);
    if (modelRecentlyFailed(`${provider}/${bare}`)) return true;
  }
  return false;
}

/** Same shape as ModelConfig but only the fields this module needs. */
interface LiveModel { id: string }

/**
 * Live (non-retired, non-banned) models of `adapter`, known-good ones first.
 * Returns [] when the provider has nothing usable left.
 */
export function liveModels<T extends LiveModel>(providerId: string, models: T[]): T[] {
  const byId = new Map(models.map(m => [m.id, m]));
  const healthy = healthyModels(models as any);
  const live = healthy
    .map(m => byId.get(m.id))
    .filter((m): m is T => !!m && !isRetiredModelId(m.id) && !isRetiredModelId(`${providerId}/${m.id}`));
  return preferKnownGood(providerId, live, () => 50);
}
