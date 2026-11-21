import { z } from 'zod';

export const musicTrackSchema = z.object({
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  title: z.string().min(1).max(300),
  channelTitle: z.string().max(200),
});
export type MusicTrack = z.infer<typeof musicTrackSchema>;
export const musicSearchSchema = z.object({ query: z.string().trim().min(1).max(120), page: z.string().max(200).optional() });
export function youtubeVideoId(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    const id = host === 'youtu.be' ? url.pathname.slice(1) : ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(host) ? url.searchParams.get('v') ?? url.pathname.match(/^\/(?:shorts|embed)\/([^/]+)$/)?.[1] : null;
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}

// YouTube Music share links carry the same playlist id as youtube.com, so both hosts are accepted.
export function youtubePlaylistId(value: string): string | null {
  const raw = value.trim();
  if (/^(?:PL|UU|OU)[A-Za-z0-9_-]{10,60}$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'].includes(host)) return null;
    const list = url.searchParams.get('list');
    return list && /^(?:PL|UU|OU)[A-Za-z0-9_-]{10,60}$/.test(list) ? list : null;
  } catch { return null; }
}

// Playback continues app-wide through the visible circular bubble; hidden or covered players pause.
export function musicPlayerIsVisible(host: HTMLElement | null, openControl: HTMLElement | null): boolean {
  if (!host || document.visibilityState !== 'visible') return false;
  const box = host.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return false;
  const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
  // The bubble's own return button intentionally covers its video, not its playback.
  return !!target && (host.contains(target) || !!openControl?.contains(target));
}

export function mayPlayYouTube(visible: boolean, userId: string | null, callActive: boolean) {
  return visible && !!userId && !callActive;
}

// The music page stays portrait; only the video's own fullscreen may rotate.
export function musicOrientationLock(fullscreenElement: Element | null, host: HTMLElement | null): 'any' | 'portrait' {
  return fullscreenElement && host?.contains(fullscreenElement) ? 'any' : 'portrait';
}

export const recommendedMusic: MusicTrack[] = [
  { videoId: 'nOeJuoFs6sM', title: 'EMIN feat. JONY — КАМИН', channelTitle: 'EminOfficial' },
  { videoId: '6Tuh6ejKSek', title: 'Мэвл — Патамушка', channelTitle: 'Мэвл' },
  { videoId: '_FcvmypiHg4', title: 'Грибы — Тает Лёд', channelTitle: 'ГРИБЫ' },
  { videoId: 'kacHLh3fPpg', title: 'MATRANG — Медуза', channelTitle: 'Koala production' },
];
export const musicHistorySchema = z.object({
  recent: z.array(z.string().trim().min(1).max(120)).max(12),
  query: z.string().max(120),
  items: z.array(musicTrackSchema).max(90),
  next: z.string().max(200).nullable(),
});
export function rememberMusicSearch(recent: string[], query: string) {
  const value = query.trim();
  return value ? [value, ...recent.filter(item => item.toLocaleLowerCase() !== value.toLocaleLowerCase())].slice(0, 12) : recent;
}

export function musicRecommendationQuery(recent: string[], favorites: MusicTrack[]): string {
  return (recent[0]?.trim() || favorites[0]?.channelTitle.trim() || '').slice(0, 120);
}

export function mergeMusicTracks(...groups: MusicTrack[][]): MusicTrack[] {
  return [...new Map(groups.flat().map(item => [item.videoId, item])).values()];
}

export function adjacentMusicTrack(queue: MusicTrack[], id: string, direction: number): MusicTrack | null {
  if (!queue.length) return null;
  const index = queue.findIndex(item => item.videoId === id);
  return queue[((index < 0 ? 0 : index) + direction + queue.length) % queue.length] ?? null;
}

// External iframe methods can throw after React detaches the host during navigation.
export function disposeMusicPlayer(player: { pauseVideo: () => void; destroy: () => void } | null, host: HTMLElement | null) {
  try { player?.pauseVideo(); } catch { /* Already detached or not ready. */ }
  try { player?.destroy(); } catch { /* Still remove the iframe below. */ }
  host?.replaceChildren();
}