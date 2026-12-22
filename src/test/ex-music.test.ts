import { describe, expect, it } from 'vitest';
import { ACCOUNT_MUSIC_DAILY, MUSIC_MS, aiSongs, musicShownBody, songFileName } from '@/lib/ex-music';
import { feedbackText, isFeedbackKind, FEEDBACK_MAX } from '@/lib/exai-feedback';

describe('songs offered in an answer', () => {
  const body = 'Sigur!\n\n🎵 **Zori de vară** — upbeat tropical house, 120 bpm, bright synths\n\nApasă butonul.';
  it('reads one song with its title and description', () => {
    expect(aiSongs(body)).toEqual([{ title: 'Zori de vară', prompt: 'upbeat tropical house, 120 bpm, bright synths' }]);
    expect(aiSongs(`${body}\n🎵 **Alta** — slow piano ballad in minor`)).toHaveLength(1);
    expect(aiSongs('Îmi place muzica 🎵 mult')).toEqual([]);
  });
  it('hides the song line from the text', () => expect(musicShownBody(body)).toBe('Sigur!\n\nApasă butonul.'));
  it('names the stored song after its title', () => expect(songFileName('Zori: de/vară')).toBe('Zori de vară.mp3'));
  it('keeps the owner’s limits: 30 seconds, two songs a day per account', () => { expect(MUSIC_MS).toBe(30_000); expect(ACCOUNT_MUSIC_DAILY).toBe(2); });
});

describe('messages to the owner', () => {
  it('accepts only the three kinds', () => { expect(isFeedbackKind('wish')).toBe(true); expect(isFeedbackKind('spam')).toBe(false); });
  it('trims and caps the text', () => { expect(feedbackText('  salut\u0000  ')).toBe('salut'); expect(feedbackText('a'.repeat(FEEDBACK_MAX + 50))).toHaveLength(FEEDBACK_MAX); });
});
