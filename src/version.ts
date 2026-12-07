/**
 * Single source of truth for the app version shown in Settings → About.
 * Bump this (and package.json) when shipping: the update check compares it
 * against package.json on GitHub main and offers a reload when newer.
 */
export const APP_VERSION = '0.2.0';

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
