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