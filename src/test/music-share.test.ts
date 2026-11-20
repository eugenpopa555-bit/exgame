import { expect, it } from 'vitest';
import { musicCoverUrl, musicPlaybackPath, musicShareSearch, musicShareUrl } from '@/lib/music-share';

const track = { videoId: 'nOeJuoFs6sM', title: 'КАМИН & Music', channelTitle: 'EMIN / JONY' };
it('shares an EX GAMING song link rather than sending recipients to YouTube', () => {
  const url = new URL(musicShareUrl(track));
  expect(url.origin).toBe('https://exgame.app');
  expect(url.pathname).toBe('/piesa/nOeJuoFs6sM');
  expect(url.searchParams.get('title')).toBe(track.title);
  expect(url.searchParams.get('artist')).toBe(track.channelTitle);
});
it('keeps the exact song in the sign-in return destination', () => {
  const url = new URL(musicPlaybackPath(track), 'https://exgame.app');
  expect(url.pathname).toBe('/muzica');
  expect(musicShareSearch(Object.fromEntries(url.searchParams))).toEqual({ song: track.videoId, title: track.title, artist: track.channelTitle });
});
it('uses the song cover and rejects malformed media identifiers', () => {
  expect(musicCoverUrl(track.videoId)).toBe('https://i.ytimg.com/vi/nOeJuoFs6sM/hqdefault.jpg');
  expect(() => musicCoverUrl('../bad')).toThrow();
  expect(musicShareSearch({ song: '../bad' }).song).toBeUndefined();
});