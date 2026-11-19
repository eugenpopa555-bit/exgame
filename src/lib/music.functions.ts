import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { musicSearchSchema, musicTrackSchema, type MusicTrack } from './music';

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/udc_youtube_data_api';
export const searchMusic = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => musicSearchSchema.parse(input))
  .handler(async ({ data }) => {
    const appKey = process.env['LOVABLE_API_KEY'];
    const connectionKey = process.env['UDC_YOUTUBE_DATA_API_API_KEY'];
    if (!appKey || !connectionKey) return { tracks: [] as MusicTrack[], next: null as string | null, error: 'not_configured' };
    const params = new URLSearchParams({ part: 'snippet', q: data.query, type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', maxResults: '15', safeSearch: 'moderate' });
    if (data.page) params.set('pageToken', data.page);
    try {
      const response = await fetch(`${GATEWAY_URL}/search?${params}`, { headers: { Authorization: `Bearer ${appKey}`, 'X-Connection-Api-Key': connectionKey } });
      if (!response.ok) return { tracks: [] as MusicTrack[], next: null as string | null, error: response.status === 403 ? 'quota_or_access' : 'unavailable' };
      const payload = await response.json() as { items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }[]; nextPageToken?: string };
      const tracks = (payload.items ?? []).flatMap(item => {
        const track = musicTrackSchema.safeParse({ videoId: item.id?.videoId, title: item.snippet?.title, channelTitle: item.snippet?.channelTitle ?? '' });
        return track.success ? [track.data] : [];
      });
      return { tracks, next: payload.nextPageToken ?? null, error: null };
    } catch { return { tracks: [] as MusicTrack[], next: null as string | null, error: 'unavailable' }; }
  });

export const listMusicFavorites = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const result = await context.supabase.from('music_favorites').select('video_id,title,channel_title').eq('user_id', context.userId).order('created_at', { ascending: false });
    if (result.error) throw new Error('Favorites unavailable');
    return (result.data ?? []).map(row => ({ videoId: row.video_id, title: row.title, channelTitle: row.channel_title }));
  });
export const saveMusicFavorite = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ track: musicTrackSchema, favorite: z.boolean() }).parse(input))
  .handler(async ({ context, data }) => {
    const db = context.supabase.from('music_favorites');
    const result = data.favorite
      ? await db.upsert({ user_id: context.userId, video_id: data.track.videoId, title: data.track.title, channel_title: data.track.channelTitle }, { onConflict: 'user_id,video_id', ignoreDuplicates: true })
      : await db.delete().eq('user_id', context.userId).eq('video_id', data.track.videoId);
    if (result.error) throw new Error('Favorites unavailable');
    return { saved: data.favorite };
  });