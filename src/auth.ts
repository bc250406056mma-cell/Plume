// ── Local accounts ────────────────────────────────────────────────
// Plume has no backend: accounts live in this browser only. The
// password is never stored — just a salted SHA-256 hash (Web Crypto
// needs a secure context; plain-http LAN previews fall back to FNV-1a
// so sign-in still works on-device).

export type Account = {
  name: string;
  email: string; // always stored lowercase
  salt: string;
  hash: string;
  createdAt: number;
};

const ACCOUNTS_KEY = 'plume-accounts';
const SESSION_KEY = 'plume-session';
const GUEST_KEY = 'plume-guest';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalizeEmail = (e: string) => e.trim().toLowerCase();

const readAccounts = (): Account[] => {
  try {
    const v = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '[]');
    return Array.isArray(v) ? (v as Account[]) : [];
  } catch {
    return [];
  }
};

const writeAccounts = (list: Account[]) => {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked — signUp will surface a generic error */
  }
};

const toHex = (buf: ArrayBuffer) =>
  [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

const hashPassword = async (salt: string, password: string): Promise<string> => {
  try {
    const data = new TextEncoder().encode(`${salt}:${password}`);
    return toHex(await crypto.subtle.digest('SHA-256', data));
  } catch {
    // Insecure context — Web Crypto is unavailable. FNV-1a keeps the
    // local sign-in flow working; it's device-local either way.
    let h = 0x811c9dc5;
    const s = `${salt}:${password}`;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return `fnv${(h >>> 0).toString(16)}`;
  }
};

const newSalt = () => {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  }
};

/** Create an account in this browser and start a session. */
export async function signUp(
  name: string,
  email: string,
  password: string,
): Promise<Account> {
  const mail = normalizeEmail(email);
  if (!name.trim()) throw new Error('Enter your name.');
  if (!EMAIL_RE.test(mail)) throw new Error('Enter a valid email address.');
  if (password.length < 6)
    throw new Error('Password must be at least 6 characters.');
  const accounts = readAccounts();
  if (accounts.some((a) => a.email === mail))
    throw new Error('An account with this email already exists — sign in instead.');
  const salt = newSalt();
  const acc: Account = {
    name: name.trim(),
    email: mail,
    salt,
    hash: await hashPassword(salt, password),
    createdAt: Date.now(),
  };
  writeAccounts([...accounts, acc]);
  localStorage.setItem(SESSION_KEY, mail);
  localStorage.removeItem(GUEST_KEY);
  return acc;
}

/** Sign in to an existing local account. */
export async function signIn(email: string, password: string): Promise<Account> {
  const mail = normalizeEmail(email);
  if (!EMAIL_RE.test(mail)) throw new Error('Enter a valid email address.');
  const acc = readAccounts().find((a) => a.email === mail);
  if (!acc)
    throw new Error('No account found with this email — create one instead.');
  const hash = await hashPassword(acc.salt, password);
  if (hash !== acc.hash) throw new Error('Incorrect password — try again.');
  localStorage.setItem(SESSION_KEY, mail);
  localStorage.removeItem(GUEST_KEY);
  return acc;
}

/** End the session (and any guest flag) — next load shows the auth page. */
export function signOut(): void {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(GUEST_KEY);
}

/** The signed-in account for this browser, or null. */
export function currentAccount(): Account | null {
  try {
    const mail = localStorage.getItem(SESSION_KEY);
    if (!mail) return null;
    return readAccounts().find((a) => a.email === mail) ?? null;
  } catch {
    return null;
  }
}

/** At least one account exists here — used to pick the default tab. */
export function hasAccounts(): boolean {
  return readAccounts().length > 0;
}

/** Use the app without an account (the pre-auth experience). */
export function enterGuest(): void {
  localStorage.setItem(GUEST_KEY, '1');
  localStorage.removeItem(SESSION_KEY);
}

export function isGuest(): boolean {
  try {
    return localStorage.getItem(GUEST_KEY) === '1';
  } catch {
    return false;
  }
}
