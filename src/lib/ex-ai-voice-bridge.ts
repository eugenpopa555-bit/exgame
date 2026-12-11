import { useSyncExternalStore } from 'react';
import type { VoiceSavedMessage, VoiceTurn } from './ex-ai-voice';

/**
 * Link between the EX AI chat screen and the voice call, which lives above the pages so it keeps
 * running while the player moves around the app.
 */
export type VoiceChat = {
  /** The unlocked conversation open in the chat, where a new call continues. */
  threadId: string | null;
  /** False while a panel of the chat covers the screen and the floating voice button would be in the way. */
  launcher: boolean;
  onSaved: (threadId: string, messages: VoiceSavedMessage[]) => void;
};
/** What is being said right now and is not stored in the chat yet. */
export type VoiceLive = { threadId: string | null; turns: VoiceTurn[]; thinking: boolean };

function store<T>() {
  let value: T | null = null;
  const listeners = new Set<() => void>();
  return {
    set(next: T | null) { if (next === value) return; value = next; for (const listener of listeners) listener(); },
    get: () => value,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
const chat = store<VoiceChat>();
const live = store<VoiceLive>();
const none = () => null;

export const setVoiceChat = chat.set;
export const setVoiceLive = live.set;
export const useVoiceChat = () => useSyncExternalStore(chat.subscribe, chat.get, none);
export const useVoiceLive = () => useSyncExternalStore(live.subscribe, live.get, none);
