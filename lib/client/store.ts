'use client';

import type { AgeBand, Locale } from '@/lib/domain';

export interface LocalProfile {
  id: string;
  locale: Locale;
  country: string;
  region: string | null;
  ageBand: AgeBand;
  interests: string[];
  sources: string[];
}

const PROFILE_KEY = 'tailored.profile.v1';
const KEY_KEY = 'tailored.gemini.v1';
const HINT_KEY = 'tailored.swipehint.v1';

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode); the session still works.
  }
}

export function loadProfile(): LocalProfile | null {
  const raw = read(PROFILE_KEY);
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as LocalProfile;
    return p && p.id && p.country && p.ageBand ? p : null;
  } catch {
    return null;
  }
}

export function saveProfile(p: LocalProfile): void {
  write(PROFILE_KEY, JSON.stringify(p));
}

export function clearProfile(): void {
  write(PROFILE_KEY, null);
  write(KEY_KEY, null);
}

export function newId(): string {
  return crypto.randomUUID();
}

export function loadGeminiKey(): string | null {
  return read(KEY_KEY);
}

export function saveGeminiKey(key: string | null): void {
  write(KEY_KEY, key);
}

export function swipeHintSeen(): boolean {
  return read(HINT_KEY) === '1';
}

export function markSwipeHint(): void {
  write(HINT_KEY, '1');
}

export class ApiError extends Error {
  constructor(public code: string, public status: number) {
    super(code);
  }
}

export async function api<T>(
  path: string,
  opts: { method?: string; body?: unknown; withKey?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  const profile = loadProfile();
  if (profile) headers['x-player-id'] = profile.id;
  if (opts.withKey) {
    const key = loadGeminiKey();
    if (key) headers['x-gemini-key'] = key;
  }
  const res = await fetch(path, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? 'error', res.status);
  return data as T;
}

// Re-registers the profile on the server (e.g. after a database reset)
// so a player never gets stuck with a stale local identity.
export async function syncProfile(p: LocalProfile): Promise<void> {
  await api('/api/profile', { body: p });
}
