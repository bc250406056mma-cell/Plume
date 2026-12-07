/**
 * Single source of truth for the app version shown in Settings → About.
 * Bump this (and package.json) when shipping: the update check compares it
 * against package.json on GitHub main and offers a reload when newer.
 */
export const APP_VERSION = '0.3.1';

/** package.json on GitHub main — the single source of "latest shipped". */
export const GITHUB_PACKAGE_URL =
  'https://raw.githubusercontent.com/bc250406056mma-cell/Plume/main/package.json';

/** Fetch the version currently deployed on GitHub main. */
export async function fetchLatestVersion(): Promise<string> {
  const res = await fetch(GITHUB_PACKAGE_URL, { cache: 'no-store' });
  if (!res.ok) throw new Error(String(res.status));
  const pkg = (await res.json()) as { version?: string };
  const latest = (pkg.version ?? '').trim();
  if (!latest) throw new Error('no version');
  return latest;
}

/** Remember that an update to `version` is being installed (pre-reload). */
export function markUpdating(version: string): void {
  try {
    sessionStorage.setItem('plume-updated-to', version);
  } catch {
    /* private mode — reload still works, just no confirmation toast */
  }
}

/**
 * Install an update: remember the version so the new build can confirm the
 * upgrade after reload, then reload (Vercel serves fresh HTML, so the new
 * bundle is picked up — the Capacitor APK shell follows automatically).
 */
export function beginUpdate(version: string): void {
  markUpdating(version);
  window.location.reload();
}

/** Read + clear the post-update confirmation flag (set by beginUpdate). */
export function consumeUpdatedFlag(): string | null {
  try {
    const v = sessionStorage.getItem('plume-updated-to');
    if (v) sessionStorage.removeItem('plume-updated-to');
    return v;
  } catch {
    return null;
  }
}

/** True when `a` is a higher dotted version than `b` (numeric segments). */
export function isNewer(a: string, b: string): boolean {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}
