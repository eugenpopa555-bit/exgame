import { musicPlaybackPath } from './music-share';
import type { MusicTrack } from './music';

export function musicAndroidIntent(track: MusicTrack) {
  const path = musicPlaybackPath(track);
  const fallback = encodeURIComponent(`https://exgame.app${path}`);
  return `intent://exgame.app${path}#Intent;scheme=https;package=app.exgame.android;S.browser_fallback_url=${fallback};end`;
}