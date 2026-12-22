import type { Json } from '@/integrations/supabase/types';
import { liveImages, videoClock, type LiveFilm, type LiveImage, type LiveVideo } from './ex-live';

const EXA = 'https://connector-gateway.lovable.dev/exa';
const YOUTUBE = 'https://connector-gateway.lovable.dev/udc_youtube_data_api';
const TMDB = 'https://api.themoviedb.org/3';
const ART = 'https://image.tmdb.org/t/p';
const admin = async () => (await import('@/integrations/supabase/client.server')).supabaseAdmin;

/** A result found earlier and still fresh; the same search is not paid for twice. */
export async function cached<T>(key: string): Promise<T | null> {
  try {
    const db = await admin();
    const { data } = await db.from('exai_live_cache').select('payload').eq('key', key.slice(0, 300)).gt('expires_at', new Date().toISOString()).maybeSingle();
    return data ? (data.payload as unknown as T) : null;
  } catch { return null; }
}

export async function keep(key: string, payload: unknown, days: number): Promise<void> {
  try {
    const db = await admin();
    await db.from('exai_live_cache').upsert({ key: key.slice(0, 300), payload: payload as NonNullable<Json>, expires_at: new Date(Date.now() + days * 86400_000).toISOString() });
    // Old entries are cleared now and then, so the table does not grow without end.
    if (Math.random() < 0.03) await db.from('exai_live_cache').delete().lt('expires_at', new Date().toISOString());
  } catch { /* Without the copy the next search simply asks again. */ }
}

type ExaResult = { title?: unknown; url?: unknown; publishedDate?: unknown; image?: unknown; highlights?: unknown; extras?: { imageLinks?: unknown } };
/** One search through the linked internet search service; `null` when it is not linked or did not answer. */
async function exa(body: Record<string, unknown>): Promise<ExaResult[] | null> {
  const appKey = process.env['LOVABLE_API_KEY'];
  const connectionKey = process.env['EXA_CONNECTION_KEY'];
  if (!appKey || !connectionKey) return null;
  try {
    const response = await fetch(`${EXA}/search`, { method: 'POST', signal: AbortSignal.timeout(14000), headers: { Authorization: `Bearer ${appKey}`, 'X-Connection-Api-Key': connectionKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!response.ok) { console.error(`Live search provider failed [${response.status}]: ${(await response.text()).slice(0, 300)}`); return null; }
    const payload = await response.json() as { results?: ExaResult[] };
    return Array.isArray(payload.results) ? payload.results : [];
  } catch (error) { console.error('Live search provider unreachable', error instanceof Error ? error.message : ''); return null; }
}

/** Freely licensed photographs from the shared media library; `null` when it did not answer. */
async function libraryPhotos(query: string, max: number): Promise<{ url: unknown; title: string; page: unknown }[] | null> {
  const params = new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrsearch: `${query} filetype:bitmap`, gsrnamespace: '6', gsrlimit: String(max), prop: 'imageinfo', iiprop: 'url', iiurlwidth: '1280' });
  try {
    const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, { headers: { 'User-Agent': 'EXGamingApp/1.0 (https://exgame.app)' }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const pages = ((await response.json()) as { query?: { pages?: Record<string, { index?: number; title?: string; imageinfo?: { thumburl?: unknown; descriptionurl?: unknown }[] }> } }).query?.pages ?? {};
    return Object.values(pages).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((page) => ({ url: page.imageinfo?.[0]?.thumburl, page: page.imageinfo?.[0]?.descriptionurl, title: String(page.title ?? '').replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '') }));
  } catch { return null; }
}

/** Real photographs for a search: pictures from the pages the internet search found, plus the public media library. */
export async function findLiveImages(query: string): Promise<LiveImage[] | 'unavailable'> {
  const [pages, library] = await Promise.all([exa({ query, type: 'auto', numResults: 10, contents: { extras: { imageLinks: 3 } } }), libraryPhotos(query, 8)]);
  if (!pages && !library) return 'unavailable';
  const free = library ?? [];
  const lead = (pages ?? []).map((row) => ({ url: row.image, title: row.title, page: row.url }));
  const more = (pages ?? []).flatMap((row) => (Array.isArray(row.extras?.imageLinks) ? row.extras.imageLinks.slice(0, 2) : []).map((url) => ({ url, title: row.title, page: row.url })));
  return liveImages([...lead, ...free, ...more]);
}

export type LivePage = { title: string; url: string; date: string; text: string };
/** Pages found on the internet for a question, each with the passages that answer it. */
export async function findLiveWeb(query: string): Promise<LivePage[] | null> {
  const rows = await exa({ query, type: 'auto', numResults: 6, contents: { highlights: { numSentences: 3, highlightsPerUrl: 2 } } });
  if (!rows) return null;
  const pages: LivePage[] = [];
  for (const row of rows) {
    const url = typeof row.url === 'string' && /^https:\/\/[^\s"'<>()]{4,500}$/.test(row.url) ? row.url : '';
    if (!url || pages.some((old) => old.url === url)) continue;
    const text = (Array.isArray(row.highlights) ? row.highlights : []).filter((part): part is string => typeof part === 'string').join(' … ').replace(/\s+/g, ' ').trim().slice(0, 1200);
    pages.push({ url, title: (typeof row.title === 'string' ? row.title : '').replace(/[[\]\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) || new URL(url).hostname, date: typeof row.publishedDate === 'string' ? row.publishedDate.slice(0, 10) : '', text });
  }
  return pages;
}

/** Title, author and length of YouTube videos, from the official video service. */
export async function findLiveVideos(ids: string[]): Promise<Record<string, LiveVideo> | null> {
  const appKey = process.env['LOVABLE_API_KEY'];
  const connectionKey = process.env['UDC_YOUTUBE_DATA_API_API_KEY'];
  if (!appKey || !connectionKey) return null;
  try {
    const response = await fetch(`${YOUTUBE}/videos?${new URLSearchParams({ part: 'snippet,contentDetails', id: ids.join(','), maxResults: '10' })}`, { headers: { Authorization: `Bearer ${appKey}`, 'X-Connection-Api-Key': connectionKey }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) { console.error(`Video facts failed [${response.status}]`); return null; }
    const items = ((await response.json()) as { items?: { id?: unknown; snippet?: { title?: unknown; channelTitle?: unknown }; contentDetails?: { duration?: unknown } }[] }).items ?? [];
    const found: Record<string, LiveVideo> = {};
    for (const item of items) {
      if (typeof item.id !== 'string' || !ids.includes(item.id) || typeof item.snippet?.title !== 'string') continue;
      found[item.id] = { title: item.snippet.title.slice(0, 200), channel: typeof item.snippet.channelTitle === 'string' ? item.snippet.channelTitle.slice(0, 100) : '', duration: videoClock(item.contentDetails?.duration) };
    }
    return found;
  } catch { return null; }
}

/** The film service key: the one saved from Admin wins, the project secret is the reserve. */
export async function tmdbKey(): Promise<{ key: string; source: 'admin' | 'secret'; updatedAt: string | null } | null> {
  try {
    const db = await admin();
    const { data } = await db.from('exai_search_keys').select('key_value, updated_at').eq('provider', 'tmdb').maybeSingle();
    if (data?.key_value) return { key: data.key_value, source: 'admin', updatedAt: data.updated_at };
  } catch { /* The reserve below is tried. */ }
  const secret = process.env['TMDB_API_KEY'];
  return secret ? { key: secret, source: 'secret', updatedAt: null } : null;
}

type Loose = Record<string, unknown>;
const list = (value: unknown): Loose[] => (Array.isArray(value) ? value.filter((item): item is Loose => !!item && typeof item === 'object') : []);
const text = (value: unknown, max = 200) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const art = (path: unknown, size: string) => (typeof path === 'string' && /^\/[\w.-]{6,80}$/.test(path) ? `${ART}/${size}${path}` : null);

/** One read from the film service; the long token form goes in the header, the short key in the address. */
async function tmdb(key: string, path: string, params: Record<string, string>): Promise<{ status: number; body: Loose | null }> {
  const bearer = key.startsWith('eyJ');
  const query = new URLSearchParams(bearer ? params : { ...params, api_key: key });
  const response = await fetch(`${TMDB}${path}?${query}`, { headers: bearer ? { Authorization: `Bearer ${key}`, Accept: 'application/json' } : { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  return { status: response.status, body: response.ok ? ((await response.json()) as Loose) : null };
}

/** Whether a film service key works, asked from the service itself. */
export async function probeTmdb(key: string): Promise<'ok' | 'invalid' | 'unreachable'> {
  try {
    const reply = await tmdb(key, '/configuration', {});
    return reply.status === 200 ? 'ok' : reply.status === 401 || reply.status === 403 ? 'invalid' : 'unreachable';
  } catch { return 'unreachable'; }
}

const FILM_LANG = { ro: 'ro-RO', ru: 'ru-RU', en: 'en-US' } as const;
const OFFER = [['flatrate', 'stream'], ['free', 'free'], ['ads', 'free'], ['rent', 'rent'], ['buy', 'buy']] as const;

/** A film or series with its real poster, facts, cast, trailer and lawful places to watch; 'off' when no key is set. */
export async function findLiveFilm(asked: { title: string; year: string; lang: 'ro' | 'ru' | 'en'; country: string }): Promise<LiveFilm | null | 'off' | 'unavailable'> {
  const access = await tmdbKey();
  if (!access) return 'off';
  const language = FILM_LANG[asked.lang];
  try {
    const [movies, shows] = await Promise.all([
      tmdb(access.key, '/search/movie', { query: asked.title, year: asked.year, language, include_adult: 'false' }),
      tmdb(access.key, '/search/tv', { query: asked.title, first_air_date_year: asked.year, language, include_adult: 'false' }),
    ]);
    if (!movies.body && !shows.body) return 'unavailable';
    const movie = list(movies.body?.['results'])[0], show = list(shows.body?.['results'])[0];
    const kind: 'movie' | 'tv' = movie && (!show || Number(movie['popularity'] ?? 0) >= Number(show['popularity'] ?? 0)) ? 'movie' : 'tv';
    const hit = kind === 'movie' ? movie : show;
    if (!hit || typeof hit['id'] !== 'number') return null;
    const detail = (await tmdb(access.key, `/${kind}/${hit['id']}`, { language, append_to_response: 'credits,videos,images,recommendations,watch/providers', include_image_language: `${asked.lang},en,null`, include_video_language: `${asked.lang},en` })).body;
    if (!detail) return 'unavailable';
    const videos = list((detail['videos'] as Loose | undefined)?.['results']).filter((video) => video['site'] === 'YouTube' && typeof video['key'] === 'string' && /^[\w-]{11}$/.test(video['key']));
    const trailer = videos.find((video) => video['type'] === 'Trailer' && video['official'] === true) ?? videos.find((video) => video['type'] === 'Trailer') ?? videos.find((video) => video['type'] === 'Teaser');
    const place = ((detail['watch/providers'] as Loose | undefined)?.['results'] as Record<string, Loose> | undefined)?.[asked.country];
    const offers: NonNullable<LiveFilm['watch']>['offers'] = [];
    for (const [field, label] of OFFER) for (const offer of list(place?.[field])) {
      const name = text(offer['provider_name'], 60);
      if (name && !offers.some((old) => old.name === name) && offers.length < 10) offers.push({ name, logo: art(offer['logo_path'], 'w92'), kind: label });
    }
    const link = typeof place?.['link'] === 'string' && place['link'].startsWith('https://www.themoviedb.org/') ? place['link'] : '';
    const date = text(detail[kind === 'movie' ? 'release_date' : 'first_air_date'], 10);
    const minutes = kind === 'movie' ? Number(detail['runtime']) : Number((Array.isArray(detail['episode_run_time']) ? detail['episode_run_time'][0] : 0));
    const votes = Number(detail['vote_count'] ?? 0);
    return {
      kind,
      title: text(detail[kind === 'movie' ? 'title' : 'name']) || asked.title,
      original: text(detail[kind === 'movie' ? 'original_title' : 'original_name']),
      year: date.slice(0, 4) || asked.year,
      overview: text(detail['overview'], 1200),
      poster: art(detail['poster_path'], 'w342'),
      backdrop: art(detail['backdrop_path'], 'w780'),
      stills: list((detail['images'] as Loose | undefined)?.['backdrops']).slice(0, 8).flatMap((image) => art(image['file_path'], 'w780') ?? []),
      genres: list(detail['genres']).map((genre) => text(genre['name'], 40)).filter(Boolean).slice(0, 4),
      minutes: minutes > 0 ? minutes : null,
      seasons: kind === 'tv' && Number(detail['number_of_seasons']) > 0 ? Number(detail['number_of_seasons']) : null,
      rating: votes > 0 && Number(detail['vote_average']) > 0 ? Math.round(Number(detail['vote_average']) * 10) / 10 : null,
      votes,
      cast: list((detail['credits'] as Loose | undefined)?.['cast']).slice(0, 10).map((person) => ({ name: text(person['name'], 80), role: text(person['character'], 80), photo: art(person['profile_path'], 'w185') })).filter((person) => person.name),
      trailer: trailer ? String(trailer['key']) : null,
      similar: list((detail['recommendations'] as Loose | undefined)?.['results']).slice(0, 8).map((other) => ({ title: text(other['title'] ?? other['name'], 100), year: text(other['release_date'] ?? other['first_air_date'], 4), poster: art(other['poster_path'], 'w185') })).filter((other) => other.title),
      watch: offers.length && link ? { country: asked.country, link, offers } : null,
      page: `https://www.themoviedb.org/${kind}/${hit['id']}`,
    };
  } catch (error) { console.error('Film service unreachable', error instanceof Error ? error.message : ''); return 'unavailable'; }
}
