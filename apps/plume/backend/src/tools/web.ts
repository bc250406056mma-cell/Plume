

export async function githubApi(endpoint: string, token?: string): Promise<string> {
  try {
    const headers: Record<string, string> = { 'Authorization': 'Bearer ' + (token || ''), 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'Plume-App' };
    const res = await fetch('https://api.github.com' + endpoint, { headers });
    if (!res.ok) return 'GitHub API error: ' + res.status + ' ' + (await res.text()).slice(0, 200);
    return JSON.stringify(await res.json(), null, 2).slice(0, 3000);
  } catch (e: any) { return 'Error: ' + e.message; }
}

export async function githubPost(endpoint: string, body: any, token?: string): Promise<string> {
  try {
    const headers: Record<string, string> = { 'Authorization': 'Bearer ' + (token || ''), 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'Plume-App' };
    const res = await fetch('https://api.github.com' + endpoint, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) return 'GitHub API error: ' + res.status + ' ' + (await res.text()).slice(0, 200);
    return JSON.stringify(await res.json(), null, 2).slice(0, 3000);
  } catch (e: any) { return 'Error: ' + (e.message || 'request failed'); }
}

// ─── Web tools (page fetch + keyless search) ───────────────
export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|section|article|figcaption)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const WEB_HEADERS: Record<string, string> = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

export async function webFetch(urlRaw: string): Promise<string> {
  const raw = String(urlRaw || '').trim();
  if (!raw) return 'Error: web_fetch requires url="https://..."';
  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const r = await fetch(url, { headers: WEB_HEADERS, redirect: 'follow', signal: controller.signal });
    const ct = r.headers.get('content-type') || '';
    const buf = Buffer.from(await r.arrayBuffer());
    if (ct.includes('html') || ct.includes('xml')) {
      const text = htmlToText(buf.toString('utf8'));
      return `URL: ${url} (HTTP ${r.status})\n\n${text.slice(0, 14000)}${text.length > 14000 ? '\n… [truncated]' : ''}`;
    }
    if (ct.includes('json')) return buf.toString('utf8').slice(0, 14000);
    return `URL: ${url} (HTTP ${r.status}, ${ct || 'unknown type'}):\n${buf.toString('utf8').slice(0, 8000)}`;
  } catch (e: any) {
    return 'Error fetching ' + url + ': ' + (e?.name === 'AbortError' ? 'timeout after 20s' : e?.message || e);
  } finally { clearTimeout(timer); }
}

export async function webSearch(query: string): Promise<string> {
  const q = String(query || '').trim();
  if (!q) return 'Error: web_search requires query="..."';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  const decodeHref = (href: string): string => {
    try {
      const u = new URL(href, 'https://duckduckgo.com');
      return u.searchParams.get('uddg') || href;
    } catch { return href; }
  };
  const parseHtml = (html: string): string[] => {
    const out: string[] = [];
    const re = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>([\s\S]*?)(?=<a[^>]*class="result__a"|class="results_links|$)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) && out.length < 8) {
      const title = htmlToText(m[2] || '').slice(0, 140);
      const snippet = htmlToText(m[3] || '').slice(0, 280);
      if (!title) continue;
      out.push(`${out.length + 1}. ${title}\n   ${decodeHref(m[1])}${snippet ? `\n   ${snippet}` : ''}`);
    }
    return out;
  };
  const parseLite = (html: string): string[] => {
    const out: string[] = [];
    const re = /<a[^>]*rel="nofollow"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) && out.length < 8) {
      const title = htmlToText(m[2] || '').slice(0, 140);
      if (!title) continue;
      out.push(`${out.length + 1}. ${title}\n   ${decodeHref(m[1])}`);
    }
    return out;
  };
  try {
    let results: string[] = [];
    let fetched = false;
    let lastErr = '';
    try {
      const r = await fetch('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q), { headers: WEB_HEADERS, signal: controller.signal });
      results = parseHtml(await r.text());
      fetched = true;
    } catch (e: any) { lastErr = e?.message || String(e); }
    if (!results.length) {
      try {
        const r2 = await fetch('https://lite.duckduckgo.com/lite/?q=' + encodeURIComponent(q), { headers: WEB_HEADERS, signal: controller.signal });
        results = parseLite(await r2.text());
        fetched = true;
      } catch (e: any) { lastErr = e?.message || String(e); }
    }
    if (!results.length) {
      // Never disguise a failed request as an empty result set - the model would
      // tell the user "there is no such information" instead of retrying.
      if (!fetched) return `web_search failed (network error): ${lastErr || 'request could not be completed'}. Do not report this as "no results" - try web_fetch on a known docs URL instead.`;
      return `No web results for "${q}". Try web_fetch directly on a known docs/site URL.` + (lastErr ? ` (secondary source also failed: ${lastErr})` : '');
    }
    return `Search: ${q}\n\n` + results.join('\n\n');
  } catch (e: any) {
    return 'Search error: ' + (e?.name === 'AbortError' ? 'timeout' : e?.message || e);
  } finally { clearTimeout(timer); }
}
