import { allowAction } from './rate-limit.server';
import { musicTrackSchema, type MusicTrack } from './music';
import { threadTitle } from './ex-ai';
import { voiceThread } from './ex-ai-voice-image.server';
import type { VoiceSavedMessage } from './ex-ai-voice';

type Db = typeof import('@/integrations/supabase/client.server').supabaseAdmin;
const GATEWAY_URL = 'https://connector-gateway.lovable.dev/udc_youtube_data_api';
export const VOICE_VIDEOS_DAILY = 40;

/** The YouTube search tool the spoken assistant's backend may call. */
export const VOICE_VIDEO_TOOL = {
  type: 'function' as const,
  name: 'show_youtube_video',
  description: 'Caută pe YouTube un videoclip, un film, un trailer, o melodie sau un canal cerut de jucător cu vocea și îl arată pe ecranul lui, în pagina vocală, unde îl poate porni. Se salvează și în chat.',
  strict: true,
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['query'],
    properties: {
      query: { type: 'string', description: 'Căutarea pentru YouTube, scurtă și exactă, în limba în care se găsește cel mai bine videoclipul (de exemplu numele filmului și „trailer” sau „film complet”).' },
    },
  },
};

/** Reads the tool arguments the model produced; an empty search is refused before YouTube is asked. */
export function parseVoiceVideoArgs(raw: string): { query: string } | null {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== 'object') return null;
  const query = (value as Record<string, unknown>)['query'];
  const text = typeof query === 'string' ? query.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  return text ? { query: text } : null;
}

/** Spoken searches are limited per player and day so one call cannot use up the shared YouTube quota. */
export async function reserveVoiceVideo(userId: string): Promise<boolean> {
  return allowAction(`ai-video:${userId}`, VOICE_VIDEOS_DAILY, 86400);
}

/** First embeddable YouTube result for the search; `null` when nothing playable was found, 'unavailable' when YouTube cannot be asked. */
export async function findVoiceVideo(query: string): Promise<MusicTrack | null | 'unavailable'> {
  const appKey = process.env['LOVABLE_API_KEY'];
  const connectionKey = process.env['UDC_YOUTUBE_DATA_API_API_KEY'];
  if (!appKey || !connectionKey) return 'unavailable';
  const params = new URLSearchParams({ part: 'snippet', q: query, type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', maxResults: '5', safeSearch: 'moderate' });
  let payload: Record<string, unknown>;
  try {
    const response = await fetch(`${GATEWAY_URL}/search?${params}`, { headers: { Authorization: `Bearer ${appKey}`, 'X-Connection-Api-Key': connectionKey } });
    if (!response.ok) return 'unavailable';
    payload = await response.json() as Record<string, unknown>;
  } catch { return 'unavailable'; }
  const items = Array.isArray(payload['items']) ? payload['items'] as { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }[] : [];
  for (const item of items) {
    const track = musicTrackSchema.safeParse({ videoId: item.id?.videoId, title: item.snippet?.title, channelTitle: item.snippet?.channelTitle ?? '' });
    if (track.success) return track.data;
  }
  return null;
}

/** Adds the found video to the caller's own chat as an EX AI message, where it plays like any YouTube link. */
export async function saveVoiceVideo(db: Db, userId: string, threadId: string | null, since: string, track: MusicTrack, ru: boolean): Promise<{ threadId: string; message: VoiceSavedMessage } | null> {
  const title = track.title.replace(/[[\]]/g, ' ').replace(/\s+/g, ' ').trim() || 'YouTube';
  const thread = await voiceThread(db, userId, threadId, since, threadTitle(title, ru ? 'Голосовой разговор' : 'Conversație vocală'));
  if (!thread) return null;
  const { data: row, error } = await db.from('ai_messages').insert({ thread_id: thread, user_id: userId, role: 'assistant', body: `[${title}](https://www.youtube.com/watch?v=${track.videoId})` }).select('id, body, created_at').single();
  if (error || !row) return null;
  await db.from('ai_threads').update({ updated_at: new Date().toISOString() }).eq('id', thread);
  return { threadId: thread, message: { id: row.id, role: 'assistant', body: row.body, created_at: row.created_at } };
}
