'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { api, ApiError, loadProfile, syncProfile, type LocalProfile } from './store';

const noop = () => () => undefined;

// True only in the browser after hydration, so pages can read device
// storage without a server/client markup mismatch.
export function useHydrated(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

// Loads the local profile or sends the player to onboarding first.
export function useProfile(locale: string): LocalProfile | null {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useHydrated();
  const profile = useMemo(() => (hydrated ? loadProfile() : null), [hydrated]);
  useEffect(() => {
    if (hydrated && !profile) {
      router.replace(`/${locale}/start?next=${encodeURIComponent(pathname ?? `/${locale}/play`)}`);
    }
  }, [hydrated, profile, locale, pathname, router]);
  return profile;
}

// Calls the API as the current player, re-registering the profile once if
// the server no longer knows it (for example after a database reset).
export async function playerApi<T>(
  path: string, opts: { method?: string; body?: unknown; withKey?: boolean } = {},
): Promise<T> {
  try {
    return await api<T>(path, opts);
  } catch (error) {
    const p = loadProfile();
    if (error instanceof ApiError && error.code === 'unknown_player' && p) {
      await syncProfile(p);
      return api<T>(path, opts);
    }
    throw error;
  }
}
