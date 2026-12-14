import { useEffect, useSyncExternalStore } from 'react';

/** The entry screens (reel, cube, reaction training) run one after another; each earlier one reports here so the next waits for it. */
export type EntryGateState = 'loading' | 'open' | 'idle';

const states = new Map<string, EntryGateState>();
const listeners = new Set<() => void>();
let preview = 0;
let missions = 0;
const emit = () => { listeners.forEach((listener) => listener()); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export function useGateReport(name: string, state: EntryGateState): void {
  useEffect(() => { states.set(name, state); emit(); }, [name, state]);
  useEffect(() => () => { states.delete(name); emit(); }, [name]);
}

/** True only when every named gate has loaded and is not showing. */
export function useGatesSettled(names: readonly string[]): boolean {
  return useSyncExternalStore(subscribe, () => names.every((name) => states.get(name) === 'idle'), () => false);
}

/** Admin's "try it" button: shows the training once without saving anything. */
export function requestReactionPreview(): void { preview += 1; emit(); }
export function useReactionPreview(): number { return useSyncExternalStore(subscribe, () => preview, () => 0); }

/** The missions intro follows the training; this asks for it once more (after an administrator's one-off training, or from Admin). */
export function requestMissionsIntro(): void { missions += 1; emit(); }
export function useMissionsIntroRequest(): number { return useSyncExternalStore(subscribe, () => missions, () => 0); }
