/** Spoken EX AI conversation → chat history. Shared by the voice page and the server that stores the turns. */
export type VoiceFragment = { id: string; role: 'user' | 'assistant'; text: string; start: number; order: number };
export type VoiceTurn = { id: string; role: 'user' | 'assistant'; text: string };
export type VoiceSavedMessage = { id: string; role: 'user' | 'assistant'; body: string; created_at: string; attachments?: import('./ex-ai').AiAttachment[] };
export type VoiceImageShape = 'square' | 'wide' | 'tall';
/** A picture EX AI is making, or has made, during a spoken conversation. */
export type VoicePicture =
  | { state: 'pending'; shape: VoiceImageShape; kind?: 'video' | 'search' }
  | { state: 'ready'; shape: VoiceImageShape; url: string }
  /** A YouTube video EX AI found during the call; it plays inside the same web window. */
  | { state: 'video'; shape: 'wide'; videoId: string; title: string }
  /** Real photographs found on the internet, to swipe through and save. */
  | { state: 'photos'; shape: 'square'; title: string; photos: import('./ex-ai-voice-search').VoicePhoto[] }
  /** A short answer found on the internet, with its sources. */
  | { state: 'info'; shape: 'square'; info: import('./ex-ai-voice-search').VoiceInfo };

export const VOICE_TURN_MAX = 6000;
export const VOICE_TURNS_MAX = 12;

/** Joins transcript pieces, in spoken order, into one row per speaker turn. */
export function voiceTurns(fragments: VoiceFragment[]): VoiceTurn[] {
  const rows: VoiceTurn[] = [];
  for (const part of [...fragments].sort((a, b) => a.start - b.start || a.order - b.order)) {
    const last = rows.at(-1);
    if (last?.role === part.role) last.text += part.text;
    else rows.push({ id: part.id, role: part.role, text: part.text });
  }
  return rows;
}

/**
 * Turns that are finished and not stored yet. While the call runs the last turn may still be growing,
 * so it waits; once the call ends (`final`) everything left is stored.
 */
export function voiceTurnsToSave(turns: VoiceTurn[], saved: ReadonlySet<string>, final: boolean): VoiceTurn[] {
  const ready = final ? turns : turns.slice(0, -1);
  return ready.filter((turn) => !saved.has(turn.id) && turn.text.trim().length > 0)
    .map((turn) => ({ ...turn, text: turn.text.trim().slice(0, VOICE_TURN_MAX) }));
}
