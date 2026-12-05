import { providerRegistry } from '../providers/adapter.js';
import { modelCatalog } from '../providers/catalog.js';
import { isRetiredModelId, liveModels } from '../providers/retired.js';

// Model resolution: exact provider/model → catalog lookup → bare name → openrouter fallback
export function resolveModel(model?: string): { adapter: any; modelId: string } | null {
  if (!model) return null;

  // 1. Exact / provider/model (handles openai/gpt-oss-20b etc.)
  if (model.includes('/')) {
    const [providerId, ...rest] = model.split('/');
    const adapter = providerRegistry.get(providerId);
    if (adapter) {
      const mid = rest.join('/');
      // Prefer exact id on that adapter; else let catalog/suffix logic normalize
      if (adapter.getModels().some((m: any) => m.id === mid)) {
        if (!isRetiredModelId(`${providerId}/${mid}`)) return { adapter, modelId: mid };
        // Retired slug that the adapter still lists — swap to a live sibling
        // instead of burning the request on a guaranteed 404.
        const swap = liveModels(providerId, adapter.getModels())[0];
        if (swap) return { adapter, modelId: swap.id };
        return null;
      }
      // Common UI form: groq/gpt-oss-20b → groq/openai/gpt-oss-20b
      const bySuffix = adapter.getModels().find((m: any) => m.id === mid || m.id.endsWith('/' + mid) || m.id.split('/').pop() === mid);
      if (bySuffix && !isRetiredModelId(`${providerId}/${bySuffix.id}`)) return { adapter, modelId: bySuffix.id };
      // The requested id is NOT on this adapter's live list. Never forward it
      // blindly — that is exactly how gemini/gemini-2.0-flash reached Google and
      // 404'd on every message. Resolve to a live model on the same provider.
      const fallback = liveModels(providerId, adapter.getModels())[0];
      if (fallback) return { adapter, modelId: fallback.id };
      return null;
    }
  }

  // 2. Catalog lookup (full or bare id) — retired catalog entries resolve to a
  //    live sibling too, since models.dev still lists retired Gemini slugs.
  const cat = modelCatalog.getById(model) || modelCatalog.getById(model.split('/').pop() || model);
  if (cat && !isRetiredModelId(cat.id)) {
    const adapter = providerRegistry.get(cat.provider);
    if (adapter) {
      const mid = cat.id.includes('/') ? cat.id : `${cat.provider}/${cat.id}`;
      if (adapter.getModels().some((m: any) => m.id === cat.id || m.id === mid)) {
        const exact = adapter.getModels().find((m: any) => m.id === cat.id || m.id === mid);
        return { adapter, modelId: exact ? exact.id : cat.id };
      }
      return { adapter, modelId: cat.id };
    }
  }

  // 3. Bare name across all adapters (e.g. gpt-oss-20b, gemini-3.6-flash)
  const bare = model.split('/').pop() || model;
  if (!isRetiredModelId(bare)) {
    for (const a of providerRegistry.getAll()) {
      const m = a.getModels().find((x: any) => x.id === bare || x.id.endsWith('/' + bare) || x.id.split('/').pop() === bare);
      if (m && !isRetiredModelId(`${a.id}/${m.id}`)) return { adapter: a, modelId: m.id };
    }
  }

  // 4. Remaining multi-segment ids → OpenRouter (their native form)
  if (model.includes('/')) {
    const adapter = providerRegistry.get('openrouter');
    if (adapter && !isRetiredModelId(model)) return { adapter, modelId: model };
  }

  return null;
}
