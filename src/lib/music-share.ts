import { musicTrackSchema, type MusicTrack } from './music';

export type MusicShareSearch = { song?: string; title?: string; artist?: string };
export function musicShareSearch(input: Record<string, unknown>): MusicShareSearch {
  const result: MusicShareSearch = {};
  if (typeof input['song'] === 'string' && /^[A-Za-z0-9_-]{11}$/.test(input['song'])) result.song = input['song'];
  if (typeof input['title'] === 'string' && input['title'].trim()) result.title = input['title'].trim().slice(0, 300);
  if (typeof input['artist'] === 'string') result.artist = input['artist'].trim().slice(0, 200);
  return result;
}
export function musicShareUrl(track: MusicTrack) {
  const valid = musicTrackSchema.parse(track);
  const url = new URL(`https://exgame.app/piesa/${valid.videoId}`);
  url.searchParams.set('title', valid.title);
  url.searchParams.set('artist', valid.channelTitle);
  return url.href;
}
export function musicCoverUrl(id: string) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) throw new Error('Invalid song');
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}
export function musicPlaybackPath(track: MusicTrack) {
  const valid = musicTrackSchema.parse(track);
  return `/muzica?${new URLSearchParams({ song: valid.videoId, title: valid.title, artist: valid.channelTitle })}`;
}
export function sharedMusicTrack(body: string): MusicTrack | null {
  const value = body.match(/https:\/\/exgame\.app\/piesa\/[A-Za-z0-9_-]{11}(?:\?[^\s]*)?/u)?.[0];
  if (!value) return null;
  try {
    const url = new URL(value);
    const parsed = musicTrackSchema.safeParse({ videoId: url.pathname.slice('/piesa/'.length), title: url.searchParams.get('title') ?? 'Muzică', channelTitle: url.searchParams.get('artist') ?? '' });
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}