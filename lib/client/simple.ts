'use client';

import { useSyncExternalStore } from 'react';
import { SIMPLE_ATTR, SIMPLE_KEY } from '@/lib/simple';

const EVENT = 'tailored:simple';

function stored(): boolean {
  try {
    return window.localStorage.getItem(SIMPLE_KEY) === '1';
  } catch {
    return false;
  }
}

function apply(on: boolean): void {
  document.documentElement.toggleAttribute(SIMPLE_ATTR, on);
}

function subscribe(onChange: () => void): () => void {
  // Another tab changed the setting: follow it here too.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== SIMPLE_KEY) return;
    apply(stored());
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

function snapshot(): boolean {
  return document.documentElement.hasAttribute(SIMPLE_ATTR);
}

/** Whether easy mode is on. Always false on the server and during hydration. */
export function useSimpleMode(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}

export function setSimpleMode(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(SIMPLE_KEY, '1');
    else window.localStorage.removeItem(SIMPLE_KEY);
  } catch {
    // Storage can be unavailable (private mode); it still applies to this visit.
  }
  apply(on);
  window.dispatchEvent(new Event(EVENT));
}
