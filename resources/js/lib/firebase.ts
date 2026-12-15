export interface LaravelAuthUser {
  uid: string;
  email: string;
  displayName: string;
  role: 'super_admin' | 'admin' | 'presenter';
  emailVerified: boolean;
  isAnonymous: boolean;
}

export type User = LaravelAuthUser;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export class ParticipantAuthUnavailableError extends Error {
  readonly code: string;
  constructor(message: string, code = 'auth/session-unavailable') {
    super(message);
    this.name = 'ParticipantAuthUnavailableError';
    this.code = code;
  }
}

interface LaravelBootPayload {
  csrfToken?: string;
  user?: LaravelAuthUser | null;
  appSettings?: Record<string, unknown>;
}

declare global {
  interface Window {
    __LARAVEL_BOOT__?: LaravelBootPayload;
  }
}

let currentUser: LaravelAuthUser | null =
  typeof window !== 'undefined' ? (window.__LARAVEL_BOOT__?.user ?? null) : null;
let authChecked: boolean =
  typeof window !== 'undefined'
    ? Boolean(window.__LARAVEL_BOOT__ && 'user' in window.__LARAVEL_BOOT__)
    : false;
let currentCsrf: string =
  typeof window !== 'undefined'
    ? (window.__LARAVEL_BOOT__?.csrfToken ||
        document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ||
        '')
    : '';
let cachedSettings: Record<string, unknown> | null =
  typeof window !== 'undefined' && window.__LARAVEL_BOOT__?.appSettings
    ? window.__LARAVEL_BOOT__.appSettings
    : null;
let authMePromise: Promise<void> | null = null;

const authListeners = new Set<(user: LaravelAuthUser | null) => void>();

function setCsrfToken(token?: string) {
  if (!token) return;
  currentCsrf = token;
  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="csrf-token"]');
    if (meta) meta.setAttribute('content', token);
  }
}

function notifyAuth() {
  authListeners.forEach((cb) => {
    try {
      cb(currentUser);
    } catch {
      // ignore subscriber failure
    }
  });
}

const ADMIN_TOKEN_STORAGE_KEY = 'nel_admin_session_token';

function readStoredAdminToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

let currentSessionToken: string = readStoredAdminToken();

export function getAdminSessionToken(): string {
  if (currentSessionToken) return currentSessionToken;
  currentSessionToken = readStoredAdminToken();
  return currentSessionToken;
}

function setAdminSessionToken(token?: string | null) {
  currentSessionToken = token || '';
  if (typeof window !== 'undefined') {
    try {
      if (currentSessionToken) {
        window.sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, currentSessionToken);
      } else {
        window.sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
}

export function clearAdminSessionState() {
  setAdminSessionToken('');
  if (currentUser !== null) {
    currentUser = null;
    authChecked = true;
    notifyAuth();
  }
}

export function getCsrfToken(): string {
  if (currentCsrf) return currentCsrf;
  if (typeof document !== 'undefined') {
    return document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
  }
  return '';
}

export async function refreshSessionCsrf(): Promise<string> {
  try {
    const token = getAdminSessionToken();
    const resp = await fetch('/app-api/auth/me', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (resp.ok) {
      const data = (await resp.json()) as { csrfToken?: string; sessionToken?: string };
      if (data?.csrfToken) {
        setCsrfToken(data.csrfToken);
      }
      if (data?.sessionToken) {
        setAdminSessionToken(data.sessionToken);
      }
      if (data?.csrfToken) return data.csrfToken;
    }
  } catch {
    // ignore network failure while refreshing CSRF
  }
  return getCsrfToken();
}

export function getLaravelBootUser(): LaravelAuthUser | null {
  return currentUser;
}

export function getCachedBootSettings(): Record<string, unknown> | null {
  return cachedSettings;
}

function hydrateAuthOnce(): Promise<void> {
  if (authMePromise) return authMePromise;
  const token = getAdminSessionToken();
  authMePromise = fetch('/app-api/auth/me', {
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
    .then((r) => (r.ok ? r.json() : null))
    .then(
      (
        data: {
          user?: LaravelAuthUser | null;
          csrfToken?: string;
          sessionToken?: string;
          settings?: Record<string, unknown>;
        } | null
      ) => {
        const wasChecked = authChecked;
        authChecked = true;
        if (!data) {
          if (!wasChecked) notifyAuth();
          return;
        }
        if (data.csrfToken) setCsrfToken(data.csrfToken);
        if (data.sessionToken) {
          setAdminSessionToken(data.sessionToken);
        } else if (!data.user) {
          setAdminSessionToken('');
        }
        if (data.settings) cachedSettings = data.settings;
        const nextUid = data.user?.uid ?? null;
        const prevUid = currentUser?.uid ?? null;
        currentUser = data.user ?? null;
        if (!wasChecked || nextUid !== prevUid) notifyAuth();
      }
    )
    .catch(() => {
      if (!authChecked) {
        authChecked = true;
        notifyAuth();
      }
    })
    .finally(() => {
      authMePromise = null;
    });
  return authMePromise;
}

export function subscribeLaravelAuth(cb: (user: LaravelAuthUser | null) => void): () => void {
  authListeners.add(cb);
  if (authChecked) {
    cb(currentUser);
  } else {
    void hydrateAuthOnce();
  }

  return () => {
    authListeners.delete(cb);
  };
}

export async function loginAdminWithLaravel(email: string, password: string): Promise<LaravelAuthUser> {
  const res = await apiFetch<{ user: LaravelAuthUser; csrfToken?: string; sessionToken?: string }>('/app-api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (res.csrfToken) setCsrfToken(res.csrfToken);
  if (res.sessionToken) setAdminSessionToken(res.sessionToken);
  authChecked = true;
  currentUser = res.user;
  notifyAuth();
  return res.user;
}

export async function logoutLaravel(): Promise<void> {
  const res = await apiFetch<{ csrfToken?: string }>('/app-api/auth/logout', {
    method: 'POST',
  }).catch(() => ({ csrfToken: undefined }));
  if (res.csrfToken) setCsrfToken(res.csrfToken);
  setAdminSessionToken('');
  authChecked = true;
  currentUser = null;
  notifyAuth();
}

export async function apiFetch<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const sessionToken = getAdminSessionToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    'X-CSRF-TOKEN': getCsrfToken(),
    ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...((init.headers as Record<string, string>) || {}),
  };

  const resp = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers,
  });

  if (!resp.ok) {
    if (resp.status === 401 && url.includes('/app-api/admin/')) {
      clearAdminSessionState();
    }
    let msg = `Permintaan gagal (${resp.status}).`;
    try {
      const body = (await resp.json()) as {
        message?: string;
        error?: string;
        errors?: Record<string, string[]>;
      };
      if (body.errors) {
        const firstKey = Object.keys(body.errors)[0];
        if (firstKey && body.errors[firstKey]?.[0]) {
          msg = body.errors[firstKey][0];
        }
      } else if (body.message) {
        msg = body.message;
      } else if (body.error) {
        msg = body.error;
      }
    } catch {
      // ignore non-json error body
    }
    throw new Error(msg);
  }

  return (await resp.json()) as T;
}

export async function getCurrentIdToken(): Promise<string | null> {
  return null;
}

export function handleFirestoreError(error: unknown, _op: OperationType, _path: string): never {
  if (error instanceof Error) throw error;
  throw new Error(String(error));
}
