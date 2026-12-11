import { musicTrackSchema, type MusicTrack } from './music';
import { webResults, type WebResult } from './ex-search';

const EXA_URL = 'https://connector-gateway.lovable.dev/exa';
const YOUTUBE_URL = 'https://connector-gateway.lovable.dev/udc_youtube_data_api';

/** Whole-internet results through the linked search connector; `null` when it is not linked or cannot be asked. */
async function internet(query: string): Promise<WebResult[] | null> {
  const appKey = process.env['LOVABLE_API_KEY'];
  const connectionKey = process.env['EXA_CONNECTION_KEY'];
  if (!appKey || !connectionKey) return null;
  try {
    const response = await fetch(`${EXA_URL}/search`, {
      method: 'POST', signal: AbortSignal.timeout(12000),
      headers: { Authorization: `Bearer ${appKey}`, 'X-Connection-Api-Key': connectionKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, type: 'auto', numResults: 10, contents: { highlights: true } }),
    });
    if (!response.ok) { console.error(`EX Search provider failed [${response.status}]: ${(await response.text()).slice(0, 300)}`); return null; }
    const payload = await response.json() as { results?: { title?: unknown; url?: unknown; publishedDate?: unknown; highlights?: unknown }[] };
    return webResults((payload.results ?? []).map((item) => ({ title: item.title, url: item.url, date: item.publishedDate, snippet: Array.isArray(item.highlights) ? item.highlights[0] : '' })));
  } catch (error) { console.error('EX Search provider unreachable', error instanceof Error ? error.message : ''); return null; }
}

async function encyclopedia(site: string, query: string): Promise<unknown[]> {
  const params = new URLSearchParams({ action: 'query', format: 'json', list: 'search', srsearch: query, srlimit: '8', srprop: 'snippet|timestamp' });
  const response = await fetch(`https://${site}/w/api.php?${params}`, { headers: { 'User-Agent': 'EXGamingApp/1.0 (https://exgame.app)' }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('encyclopedia');
  const rows = ((await response.json()) as { query?: { search?: { title?: string; snippet?: string; timestamp?: string }[] } }).query?.search ?? [];
  return rows.map((row) => ({ title: row.title, snippet: row.snippet, date: row.timestamp, url: `https://${site}/wiki/${encodeURIComponent(String(row.title ?? '').replace(/ /g, '_'))}` }));
}

/** Pages for the search: the whole internet when the search connector is linked, otherwise the public encyclopedia. */
export async function findWeb(query: string, ru: boolean): Promise<{ results: WebResult[]; source: 'internet' | 'encyclopedia' } | 'unavailable'> {
  const found = await internet(query);
  if (found?.length) return { results: found, source: 'internet' };
  const local = /[\u0400-\u04ff]/.test(query) || ru ? 'ru.wikipedia.org' : 'ro.wikipedia.org';
  const lists = await Promise.allSettled([encyclopedia(local, query), encyclopedia('en.wikipedia.org', query)]);
  if (lists.every((list) => list.status === 'rejected')) return 'unavailable';
  const [first, second] = lists.map((list) => (list.status === 'fulfilled' ? list.value : []));
  const mixed: unknown[] = [];
  for (let i = 0; i < 8; i++) { if (first?.[i]) mixed.push(first[i]); if (second?.[i]) mixed.push(second[i]); }
  return { results: webResults(mixed), source: 'encyclopedia' };
}

/** Playable YouTube results for the search. */
export async function findVideos(query: string): Promise<MusicTrack[] | 'unavailable'> {
  const appKey = process.env['LOVABLE_API_KEY'];
  const connectionKey = process.env['UDC_YOUTUBE_DATA_API_API_KEY'];
  if (!appKey || !connectionKey) return 'unavailable';
  const params = new URLSearchParams({ part: 'snippet', q: query, type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', maxResults: '12', safeSearch: 'moderate' });
  try {
    const response = await fetch(`${YOUTUBE_URL}/search?${params}`, { headers: { Authorization: `Bearer ${appKey}`, 'X-Connection-Api-Key': connectionKey }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) return 'unavailable';
    const items = ((await response.json()) as { items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }[] }).items ?? [];
    return items.flatMap((item) => { const track = musicTrackSchema.safeParse({ videoId: item.id?.videoId, title: item.snippet?.title, channelTitle: item.snippet?.channelTitle ?? '' }); return track.success ? [track.data] : []; });
  } catch { return 'unavailable'; }
}
