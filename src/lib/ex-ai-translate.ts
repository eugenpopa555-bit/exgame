/** The translator turns the speech around the player into the lines shown on their screen. */
import { voiceTurns, type VoiceFragment } from './ex-ai-voice';

export type TranslateFragment = VoiceFragment;

/** One translation, together with the words it came from. */
export type TranslateLine = { id: string; original: string; text: string };

export const TRANSLATE_LINES_MAX = 60;

/**
 * Pairs every translation the voice produced with the spoken words right before it.
 * A translation with nothing behind it is still shown: the player needs to see it.
 */
export function translateLines(fragments: TranslateFragment[]): TranslateLine[] {
  const lines: TranslateLine[] = [];
  let original = '';
  for (const turn of voiceTurns(fragments)) {
    if (turn.role === 'user') { original = turn.text.trim(); continue; }
    const text = turn.text.trim();
    if (!text) continue;
    lines.push({ id: turn.id, original, text });
    original = '';
  }
  return lines.slice(-TRANSLATE_LINES_MAX);
}
