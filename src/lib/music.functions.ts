import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { musicSearchSchema, musicTrackSchema, youtubePlaylistId, type MusicTrack } from './music';

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/udc_youtube_data_api';

async function gatewayGet(path: string, params: URLSearchParams): Promise<Record<string, unknown> | null> {
  const appKey = process.env['LOVABLE_API_KEY'];
  const connectionKey = process.env['UDC_YOUTUBE_DATA_API_API_KEY'];
  if (!appKey || !connectionKey) return null;
  try {
    const response = await fetch(`${GATEWAY_URL}${path}?${params}`, { headers: { Authorization: `Bearer ${appKey}`, 'X-Connection-Api-Key': connectionKey } });
    if (!response.ok) return null;
    return await response.json() as Record<string, unknown>;
  } catch { return null; }
}

export const searchMusic = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => musicSearchSchema.parse(input))
  .handler(async ({ data }) => {
    const params = new URLSearchParams({ part: 'snippet', q: data.query, type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', maxResults: '15', safeSearch: 'moderate' });
    if (data.page) params.set('pageToken', data.page);
    const payload = await gatewayGet('/search', params);
    if (!payload) return { tracks: [] as MusicTrack[], next: null as string | null, error: 'not_configured' as string | null };
    const tracks = ((payload['items'] ?? []) as { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }[]).flatMap(item => {
      const track = musicTrackSchema.safeParse({ videoId: item.id?.videoId, title: item.snippet?.title, channelTitle: item.snippet?.channelTitle ?? '' });
      return track.success ? [track.data] : [];
    });
    return { tracks, next: typeof payload['nextPageToken'] === 'string' ? payload['nextPageToken'] : null, error: null };
  });

export const listMusicFavorites = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const result = await context.supabase.from('music_favorites').select('video_id,title,channel_title').eq('user_id', context.userId).order('created_at', { ascending: false });
    if (result.error) throw new Error('Favorites unavailable');
    return (result.data ?? []).map(row => ({ videoId: row.video_id, title: row.title, channelTitle: row.channel_title }));
  });

export const listCommunityMusic = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ offset: z.number().int().min(0).max(10000) }).parse(input))
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc('music_community_tracks', { p_offset: data.offset });
    if (result.error) throw new Error('Community playlist unavailable');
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

type PlaylistItem = { snippet?: { title?: string; channelTitle?: string; videoOwnerChannelTitle?: string }; contentDetails?: { videoId?: string } };

async function loadPlaylistTracks(playlistId: string): Promise<MusicTrack[]> {
  const payload = await gatewayGet('/playlistItems', new URLSearchParams({ part: 'snippet,contentDetails', maxResults: '50', playlistId }));
  if (!payload) throw new Error('Playlist temporarily unavailable');
  const candidates = ((payload['items'] ?? []) as PlaylistItem[]).flatMap(item => {
    const videoId = item.contentDetails?.videoId;
    const title = (item.snippet?.title ?? '').trim();
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId) || /^(private video|deleted video)$/i.test(title)) return [];
    const parsed = musicTrackSchema.safeParse({ videoId, title: title || videoId, channelTitle: (item.snippet?.videoOwnerChannelTitle ?? item.snippet?.channelTitle ?? '').slice(0, 200) });
    return parsed.success ? [parsed.data] : [];
  });
  if (!candidates.length) return [];
  const details = await gatewayGet('/videos', new URLSearchParams({ part: 'snippet,status', id: candidates.map(item => item.videoId).join(',') }));
  if (!details) throw new Error('Playlist details temporarily unavailable');
  const allowed = new Set(((details['items'] ?? []) as { id?: string; status?: { embeddable?: boolean; privacyStatus?: string } }[])
    .filter(video => video.status?.embeddable !== false && video.status?.privacyStatus === 'public')
    .map(video => video.id));
  return candidates.filter(item => allowed.has(item.videoId));
}

export const getMusicPlaylist = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const row = await context.supabase.from('music_playlist').select('playlist_id').eq('id', true).maybeSingle();
    if (row.error) throw new Error('Playlist unavailable');
    const playlistId = row.data?.playlist_id ?? null;
    return { playlistId, tracks: playlistId ? await loadPlaylistTracks(playlistId) : [] as MusicTrack[] };
  });

export const setMusicPlaylist = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ link: z.string().trim().max(300) }).parse(input))
  .handler(async ({ context, data }) => {
    const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!role.data) throw new Error('Forbidden');
    if (!data.link) {
      const removed = await context.supabase.from('music_playlist').delete().eq('id', true);
      if (removed.error) throw new Error('Playlist unavailable');
      return { playlistId: null as string | null };
    }
    const playlistId = youtubePlaylistId(data.link);
    if (!playlistId) throw new Error('Invalid playlist link');
    const meta = await gatewayGet('/playlists', new URLSearchParams({ part: 'snippet', id: playlistId }));
    if (!meta) throw new Error('Playlist temporarily unavailable');
    if (!((meta['items'] ?? []) as unknown[]).length) throw new Error('Playlist not found');
    const saved = await context.supabase.from('music_playlist').upsert({ id: true, playlist_id: playlistId, updated_by: context.userId, updated_at: new Date().toISOString() }, { onConflict: 'id' });
    if (saved.error) throw new Error('Playlist unavailable');
    return { playlistId: playlistId as string | null };
  });
