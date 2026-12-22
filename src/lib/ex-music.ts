/**
 * Songs EX AI offers to compose. An answer names one with a `🎵 **Title** — description` line; the
 * app shows a card, and the song is composed (and paid for) only when the person taps its button.
 */
export const MUSIC_MODEL = 'elevenlabs/music_v2';
/** Every song is this long; the owner pays per second. */
export const MUSIC_MS = 30_000;
export const ACCOUNT_MUSIC_DAILY = 2;
export const ACCOUNT_MUSIC_TOTAL_DAILY = 15;
export const MUSIC_MIME = 'audio/mpeg';
export type AiSong = { title: string; prompt: string };

const SONG = /^[ \t>*\-\d.)#]*🎵[ \t]*\*{0,2}[ \t]*([^*\n]{2,80}?)[ \t]*\*{0,2}[ \t]*[—–-][ \t]*([^\n]{8,600})$/gmu;
const tidy = (value: string, max: number) => value.replace(/\s+/g, ' ').trim().slice(0, max);

/** The song an answer offers, at most one. */
export function aiSongs(body: string): AiSong[] {
  for (const hit of body.matchAll(SONG)) {
    const title = tidy(hit[1] ?? '', 60), prompt = tidy(hit[2] ?? '', 500);
    if (title && prompt.length >= 8) return [{ title, prompt }];
  }
  return [];
}
/** The answer without its song line, which the app draws as a card. */
export const musicShownBody = (body: string): string => (body.includes('🎵') ? body.replace(SONG, '').replace(/\n{3,}/g, '\n\n').trim() : body);
/** The stored name of a composed song; the card recognises its own song by it. */
export const songFileName = (title: string): string => `${title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'melodie'}.mp3`;
