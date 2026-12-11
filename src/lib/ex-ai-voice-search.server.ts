import { streamResponse } from '@lovable.dev/ai-gateway';
import { allowAction } from './rate-limit.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { threadTitle } from './ex-ai';
import { voiceThread } from './ex-ai-voice-image.server';
import type { VoiceSavedMessage } from './ex-ai-voice';
import { voiceInfo, voicePhotos, type VoiceInfo, type VoicePhoto } from './ex-ai-voice-search';

type Db = typeof import('@/integrations/supabase/client.server').supabaseAdmin;
export const VOICE_SEARCHES_DAILY = 40;

/** The internet search tool the spoken assistant's backend may call. */
export const VOICE_SEARCH_TOOL = {
  type: 'function' as const,
  name: 'show_web_results',
  description: 'Caută pe internet ce a cerut jucătorul cu vocea și arată rezultatul pe ecranul lui, în fereastra din pagina vocală: fotografii reale (kind "photos") sau un răspuns scurt cu surse (kind "info": setări, știri, date despre un film, un joc, o persoană, un telefon etc.). Se salvează și în chat.',
  strict: true,
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['query', 'kind'],
    properties: {
      query: { type: 'string', description: 'Căutarea, scurtă și exactă. Pentru fotografii: numele lucrului, al persoanei, al filmului sau al locului, fără cuvinte ca „poze”.' },
      kind: { type: 'string', enum: ['photos', 'info'], description: '"photos" când jucătorul vrea să vadă poze, fotografii sau imagini existente de pe internet; "info" pentru orice altă căutare.' },
    },
  },
};

/** Reads the tool arguments the model produced; an empty search is refused before anything is asked. */
export function parseVoiceSearchArgs(raw: string): { query: string; kind: 'photos' | 'info' } | null {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== 'object') return null;
  const args = value as Record<string, unknown>;
  const query = typeof args['query'] === 'string' ? args['query'].replace(/\s+/g, ' ').trim().slice(0, 160) : '';
  return query ? { query, kind: args['kind'] === 'photos' ? 'photos' : 'info' } : null;
}

/** Spoken searches are limited per player and day; an answer with sources is paid work and follows the administrator's credit pause. */
export async function reserveVoiceSearch(userId: string, kind: 'photos' | 'info'): Promise<'ok' | 'limit' | 'credits'> {
  if (kind === 'info' && await aiCreditsPaused()) return 'credits';
  return (await allowAction(`ai-search:${userId}`, VOICE_SEARCHES_DAILY, 86400)) ? 'ok' : 'limit';
}

async function library(site: string, params: Record<string, string>): Promise<Record<string, unknown>[]> {
  const response = await fetch(`https://${site}/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', generator: 'search', ...params })}`, { headers: { 'User-Agent': 'EXGamingApp/1.0 (https://exgame.app)' }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('library');
  const pages = ((await response.json()) as { query?: { pages?: Record<string, Record<string, unknown>> } }).query?.pages ?? {};
  return Object.values(pages).sort((a, b) => Number(a['index'] ?? 0) - Number(b['index'] ?? 0));
}

/** Real photographs for the search from the public encyclopedia and its media library; `null` when none, 'unavailable' when it cannot be asked. */
export async function findVoicePhotos(query: string, max = 6): Promise<VoicePhoto[] | null | 'unavailable'> {
  const site = /[\u0400-\u04ff]/.test(query) ? 'ru.wikipedia.org' : 'en.wikipedia.org';
  const [articles, files] = await Promise.allSettled([
    library(site, { gsrsearch: query, gsrlimit: '6', prop: 'pageimages|info', inprop: 'url', piprop: 'thumbnail', pithumbsize: '800', pilicense: 'any' }),
    library('commons.wikimedia.org', { gsrsearch: `${query} filetype:bitmap`, gsrnamespace: '6', gsrlimit: String(max + 2), prop: 'imageinfo', iiprop: 'url', iiurlwidth: '800' }),
  ]);
  if (articles.status === 'rejected' && files.status === 'rejected') return 'unavailable';
  const found: { url: unknown; title: unknown; page: unknown }[] = [];
  const fromArticles = articles.status === 'fulfilled' ? articles.value.map((page) => ({ url: (page['thumbnail'] as { source?: unknown } | undefined)?.source, title: page['title'], page: page['fullurl'] })) : [];
  const fromFiles = files.status === 'fulfilled' ? files.value.map((page) => { const info = (page['imageinfo'] as { thumburl?: unknown; descriptionurl?: unknown }[] | undefined)?.[0]; return { url: info?.thumburl, title: String(page['title'] ?? '').replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, ''), page: info?.descriptionurl }; }) : [];
  // The best article picture leads, then the library's photographs, then the remaining article pictures.
  found.push(...fromArticles.slice(0, 2), ...fromFiles, ...fromArticles.slice(2));
  const photos = voicePhotos(found, max);
  return photos.length ? photos : null;
}

/** A short verified answer with its sources, written from a live internet search. */
export async function findVoiceInfo(query: string, ru: boolean, signal?: AbortSignal): Promise<VoiceInfo | null> {
  const stream = await streamResponse({
    model: 'openai/gpt-6-astra',
    input: query,
    instructions: `Caută pe internet și răspunde în ${ru ? 'rusă' : 'română'} DOAR cu un obiect JSON, fără alt text: {"title": titlu scurt, "points": [3-6 propoziții scurte cu faptele, pașii sau setările cerute, fiecare sub 200 de caractere], "sources": [{"title": numele site-ului, "url": adresa https a paginii folosite}]}. Folosește numai ce ai găsit; nu inventa.`,
    tools: [{ type: 'web_search', search_context_size: 'low' }],
    reasoning: { effort: 'low' },
  }, { ...(signal ? { signal } : {}), maxRetries: 0 });
  let text = '';
  for await (const event of stream) if (event.type === 'response.output_text.delta') text += event.delta;
  const start = text.indexOf('{'); const end = text.lastIndexOf('}');
  let parsed: unknown = null;
  if (start >= 0 && end > start) { try { parsed = JSON.parse(text.slice(start, end + 1)); } catch { parsed = null; } }
  return voiceInfo(parsed) ?? voiceInfo({ title: query, points: text.split(/\n+/).map((line) => line.replace(/^[\s\-*•\d.)]+/, '')).filter((line) => line.length > 8) });
}

/** Adds what was found to the caller's own chat as an EX AI message. */
export async function saveVoiceSearch(db: Db, userId: string, threadId: string | null, since: string, query: string, found: { photos: VoicePhoto[] } | { info: VoiceInfo }, ru: boolean): Promise<{ threadId: string; message: VoiceSavedMessage } | null> {
  const label = (text: string) => text.replace(/[[\]()]/g, ' ').replace(/\s+/g, ' ').trim();
  const body = 'photos' in found
    ? [`🔎 ${label(query)}`, ...found.photos.map((photo, index) => `- [${label(photo.title) || `${ru ? 'Фото' : 'Poza'} ${index + 1}`}](${photo.page || photo.url})`)].join('\n')
    : [`**${label(found.info.title || query)}**`, ...found.info.points.map((point) => `- ${point}`), ...found.info.sources.map((source) => `[${label(source.title)}](${source.url})`)].join('\n');
  const thread = await voiceThread(db, userId, threadId, since, threadTitle(query, ru ? 'Голосовой разговор' : 'Conversație vocală'));
  if (!thread) return null;
  const { data: row, error } = await db.from('ai_messages').insert({ thread_id: thread, user_id: userId, role: 'assistant', body: body.slice(0, 6000) }).select('id, body, created_at').single();
  if (error || !row) return null;
  await db.from('ai_threads').update({ updated_at: new Date().toISOString() }).eq('id', thread);
  return { threadId: thread, message: { id: row.id, role: 'assistant', body: row.body, created_at: row.created_at } };
}
