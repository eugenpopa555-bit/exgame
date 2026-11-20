import { expect, it } from 'vitest';
import { musicAndroidIntent } from '@/lib/music-app-link';
import { musicShareUrl, sharedMusicTrack } from '@/lib/music-share';
const track = { videoId: 'nOeJuoFs6sM', title: 'КАМИН & Music', channelTitle: 'EMIN' };
it('opens the Android package with the exact song and HTTPS browser fallback', () => {
  const intent = musicAndroidIntent(track);
  expect(intent).toContain('intent://exgame.app/muzica?song=nOeJuoFs6sM');
  expect(intent).toContain(';package=app.exgame.android;');
  const fallback = intent.split('S.browser_fallback_url=')[1]?.split(';')[0];
  expect(fallback).toBeDefined();
  const url = new URL(decodeURIComponent(fallback ?? ''));
  expect(url.origin).toBe('https://exgame.app');
  expect(url.searchParams.get('song')).toBe(track.videoId);
});
it('resolves the shared song in chat and never accepts a foreign link', () => {
  expect(sharedMusicTrack(`🎵 ${track.title}\n${musicShareUrl(track)}`)).toEqual(track);
  expect(sharedMusicTrack('https://evil.example/piesa/nOeJuoFs6sM')).toBeNull();
});