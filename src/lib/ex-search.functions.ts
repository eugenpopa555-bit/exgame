import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { allowAction } from './rate-limit.server';
import { findVideos, findWeb } from './ex-search.server';
import { findVoicePhotos } from './ex-ai-voice-search.server';
import { SEARCH_QUERY_MAX, type WebResult } from './ex-search';
import type { VoicePhoto } from './ex-ai-voice-search';
import type { MusicTrack } from './music';

export type ExSearchReply =
  | { kind: 'web'; results: WebResult[]; source: 'internet' | 'encyclopedia' }
  | { kind: 'images'; photos: VoicePhoto[] }
  | { kind: 'videos'; tracks: MusicTrack[] }
  | { error: 'limit' | 'unavailable' };

/** Daily searches per player: pages and photographs together, videos separately because the video quota is shared by the whole app. */
const DAILY = { web: 150, images: 150, videos: 25 } as const;

/** EX Search for the signed-in, non-banned caller. */
export const exSearch = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ query: z.string().trim().min(1).max(SEARCH_QUERY_MAX), kind: z.enum(['web', 'images', 'videos']), ru: z.boolean() }).parse(value))
  .handler(async ({ data, context }): Promise<ExSearchReply> => {
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: profile } = await db.from('profiles').select('banned').eq('id', context.userId).maybeSingle();
    if (!profile || profile.banned) return { error: 'unavailable' };
    const bucket = data.kind === 'videos' ? 'videos' : 'pages';
    if (!(await allowAction(`ex-search-${bucket}:${context.userId}`, DAILY[data.kind], 86400))) return { error: 'limit' };
    try {
      if (data.kind === 'web') { const found = await findWeb(data.query, data.ru); return found === 'unavailable' ? { error: 'unavailable' } : { kind: 'web', ...found }; }
      if (data.kind === 'images') { const photos = await findVoicePhotos(data.query, 18); return photos === 'unavailable' ? { error: 'unavailable' } : { kind: 'images', photos: photos ?? [] }; }
      const tracks = await findVideos(data.query);
      return tracks === 'unavailable' ? { error: 'unavailable' } : { kind: 'videos', tracks };
    } catch { return { error: 'unavailable' }; }
  });
