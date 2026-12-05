import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { providerRegistry } from './adapter.js';
import { isRetiredModelId } from './retired.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export interface CatalogModel {
  id: string;
  name: string;
  provider: string;
  description?: string;
  contextWindow: number;
  maxTokens?: number;
  free: boolean;
  toolCall?: boolean;
  reasoning?: boolean;
  modalities?: string[];
  cost?: { input: number; output: number };
  dailyLimit?: number;
}

export interface CatalogStats {
  totalModels: number;
  freeModels: number;
  providers: string[];
  lastUpdated: Date;
}

const CATALOG_FILE = path.join(__dirname, '..', 'data', 'catalog.json');
const SYNC_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours
// Privacy: outbound catalog sync to models.dev is opt-in. Set PLUME_CATALOG_SYNC=1 to enable.
const REMOTE_SYNC_ENABLED = process.env.PLUME_CATALOG_SYNC === '1';

class ModelCatalog {
  private models = new Map<string, CatalogModel>();
  private lastFetch: Date | null = null;
  private inflight: Promise<void> | null = null;
  private etag: string = '';
  private syncTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.syncLocalModels();
    this.loadFromDisk();
    this.startPeriodicSync();
  }

  private syncLocalModels(): void {
    for (const m of providerRegistry.getAllModels()) {
      if (isRetiredModelId(`${m.provider}/${m.id}`)) continue;
      this.models.set(m.id, {
        id: m.id,
        name: m.name,
        provider: m.provider,
        contextWindow: m.contextWindow || 4096,
        maxTokens: m.maxTokens,
        free: m.free || false,
        toolCall: true,
        reasoning: false,
        dailyLimit: m.dailyLimit,
        cost: m.free ? { input: 0, output: 0 } : undefined,
      });
    }
  }

  private loadFromDisk(): void {
    try {
      if (fs.existsSync(CATALOG_FILE)) {
        const data = JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf-8'));
        if (data.models) {
          let skipped = 0;
          for (const [id, model] of Object.entries<any>(data.models)) {
            // The on-disk catalog is a models.dev snapshot: it still advertises
            // retired slugs (gemini-2.0-flash etc.) that 404 today. Filter them
            // so /api/catalog/free never offers a dead model in the picker.
            if (isRetiredModelId(id)) { skipped++; continue; }
            this.models.set(id, model);
          }
          if (skipped) console.log(`Catalog: skipped ${skipped} retired models`);
        }
        if (data.lastUpdated) this.lastFetch = new Date(data.lastUpdated);
        if (data.etag) this.etag = data.etag;
        console.log(`Catalog loaded from disk: ${this.models.size} models`);
      }
    } catch (e) {
      console.error('Failed to load catalog from disk:', e);
    }
  }

  private saveToDisk(): void {
    try {
      const dir = path.dirname(CATALOG_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const data = {
        models: Object.fromEntries(this.models),
        lastUpdated: new Date().toISOString(),
        etag: this.etag,
      };
      fs.writeFileSync(CATALOG_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch (e) {
      console.error('Failed to save catalog to disk:', e);
    }
  }

  private startPeriodicSync(): void {
    if (!REMOTE_SYNC_ENABLED) return;
    this.syncTimer = setInterval(() => this.refresh(), SYNC_INTERVAL);
    // Initial sync after 5 seconds (don't block startup)
    setTimeout(() => this.refresh(), 5000);
  }

  private async fetchDev(): Promise<void> {
    try {
      const headers: Record<string, string> = {};
      if (this.etag) headers['If-None-Match'] = this.etag;

      const res = await fetch('https://models.dev/api.json', { headers });
      if (res.status === 304) {
        this.lastFetch = new Date();
        return;
      }
      if (!res.ok) { console.error('models.dev:', res.status); return; }

      this.etag = res.headers.get('etag') || '';
      const data: any = await res.json();

      let added = 0;
      for (const [providerId, provider] of Object.entries<any>(data)) {
        if (!provider || typeof provider !== 'object' || !provider.models) continue;
        for (const [modelId, m] of Object.entries<any>(provider.models)) {
          const input = m.cost ? Number(m.cost.input) : undefined;
          const output = m.cost ? Number(m.cost.output) : undefined;
          const key = `${providerId}/${modelId}`;
          if (isRetiredModelId(key)) continue;
          if (!this.models.has(key)) added++;
          this.models.set(key, {
            id: key,
            name: m.name || modelId,
            provider: providerId,
            description: m.description,
            contextWindow: m.limit?.context || 4096,
            maxTokens: m.limit?.output,
            free: input === 0 && output === 0,
            toolCall: m.tool_call || false,
            reasoning: m.reasoning || false,
            modalities: m.modalities?.input,
            cost: input !== undefined && output !== undefined ? { input, output } : undefined,
          });
        }
      }
      this.lastFetch = new Date();
      this.saveToDisk();
      console.log(`Catalog synced: ${this.models.size} models (${added} new)`);
    } catch (e) {
      console.error('models.dev fetch failed:', e);
    }
  }

  async refresh(): Promise<void> {
    if (!REMOTE_SYNC_ENABLED) return;
    if (this.inflight) return this.inflight;
    this.inflight = this.fetchDev().finally(() => { this.inflight = null; });
    return this.inflight;
  }

  async ensureFresh(): Promise<void> {
    if (!REMOTE_SYNC_ENABLED) return;
    if (!this.lastFetch || Date.now() - this.lastFetch.getTime() > SYNC_INTERVAL) {
      await this.refresh();
    }
  }

  async getAll(): Promise<CatalogModel[]> {
    await this.ensureFresh();
    return [...this.models.values()].filter(m => !isRetiredModelId(m.id));
  }

  async getFree(): Promise<CatalogModel[]> {
    await this.ensureFresh();
    return [...this.models.values()].filter(m => m.free && !isRetiredModelId(m.id));
  }

  async getCoding(): Promise<CatalogModel[]> {
    await this.ensureFresh();
    return [...this.models.values()].filter(m => m.toolCall && m.contextWindow >= 32000 && !isRetiredModelId(m.id));
  }

  async getReasoning(): Promise<CatalogModel[]> {
    await this.ensureFresh();
    return [...this.models.values()].filter(m => m.reasoning && !isRetiredModelId(m.id));
  }

  async search(query: string): Promise<CatalogModel[]> {
    await this.ensureFresh();
    const q = query.toLowerCase();
    return [...this.models.values()].filter(m =>
      !isRetiredModelId(m.id) &&
      (m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.description?.toLowerCase().includes(q))
    );
  }

  getById(id: string): CatalogModel | undefined {
    const m = this.models.get(id);
    // Never resolve a retired slug — callers fall through to auto-select.
    if (m && isRetiredModelId(m.id)) return undefined;
    return m;
  }

  async getStats(): Promise<CatalogStats> {
    const all = await this.getAll();
    return {
      totalModels: all.length,
      freeModels: all.filter(m => m.free).length,
      providers: [...new Set(all.map(m => m.provider))],
      lastUpdated: this.lastFetch || new Date(),
    };
  }

  async getRecommended(task: 'coding' | 'chat' | 'analysis' | 'free'): Promise<CatalogModel[]> {
    const pool = task === 'free' ? await this.getFree()
      : task === 'coding' ? await this.getCoding()
      : task === 'analysis' ? await this.getReasoning()
      : await this.getAll();
    return pool.sort((a, b) => b.contextWindow - a.contextWindow).slice(0, task === 'free' ? 10 : 5);
  }

  estimateCost(modelId: string, inputTokens: number, outputTokens: number): { input: number; output: number; total: number } | null {
    const m = this.models.get(modelId);
    if (!m?.cost) return null;
    const ic = (inputTokens / 1_000_000) * m.cost.input;
    const oc = (outputTokens / 1_000_000) * m.cost.output;
    return { input: ic, output: oc, total: ic + oc };
  }
}

export const modelCatalog = new ModelCatalog();
