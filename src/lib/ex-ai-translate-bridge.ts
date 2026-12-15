import { useSyncExternalStore } from 'react';

/**
 * Keeps the translator's floating button on screen while the player moves around the app,
 * so a translation that is still running can always be opened again.
 */
let open = false;
const listeners = new Set<() => void>();

export function setTranslateOpen(value: boolean) {
  if (value === open) return;
  open = value;
  for (const listener of listeners) listener();
}

export function useTranslateOpen(): boolean {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => open,
    () => false,
  );
}
