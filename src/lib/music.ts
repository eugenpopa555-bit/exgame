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

export function mayPlayYouTube(visible: boolean, userId: string | null, path: string, callActive: boolean) {
  return visible && !!userId && path !== '/auth' && !path.startsWith('/gaming/diamond-racing') && !path.startsWith('/gaming/race-room/') && !callActive;
}