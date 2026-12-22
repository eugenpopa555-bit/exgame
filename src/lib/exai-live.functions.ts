import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';
import { allowAction } from './rate-limit.server';
import { accountFromRequest } from './exai-account.server';
import { LIVE_QUERY_MAX, type LiveFilm, type LiveImage, type LiveVideo } from './ex-live';

const DAY = 86400;
/** New photo and film searches per account and day, and photo searches for all accounts together; results already kept cost nothing. */
const IMAGES_DAILY = 30, IMAGES_TOTAL_DAILY = 400, FILMS_DAILY = 80, VIDEOS_DAILY = 150;
const COUNTRY = { ro: 'RO', ru: 'RU', en: 'US' } as const;

/** Real photographs from the internet for a signed-in EX AI account. */
export const exaiLiveImages = createServerFn({ method: 'POST' })
  .validator((data) => z.object({ query: z.string().trim().min(2).max(LIVE_QUERY_MAX) }).parse(data))
  .handler(async ({ data }): Promise<{ images: LiveImage[] } | { error: 'limit' | 'unavailable' }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { error: 'unavailable' };
    const { cached, keep, findLiveImages } = await import('./ex-live.server');
    const key = `img:${data.query.toLowerCase()}`;
    const old = await cached<LiveImage[]>(key);
    if (old) return { images: old };
    if (!(await allowAction(`exai-live-img:${account.id}`, IMAGES_DAILY, DAY)) || !(await allowAction('exai-live-img:all', IMAGES_TOTAL_DAILY, DAY))) return { error: 'limit' };
    const found = await findLiveImages(data.query);
    if (found === 'unavailable') return { error: 'unavailable' };
    if (found.length) await keep(key, found, 7);
    return { images: found };
  });

/** Title, author and length for the YouTube videos an answer shows. */
export const exaiLiveVideos = createServerFn({ method: 'POST' })
  .validator((data) => z.object({ ids: z.array(z.string().regex(/^[\w-]{11}$/)).min(1).max(4) }).parse(data))
  .handler(async ({ data }): Promise<{ videos: Record<string, LiveVideo> }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { videos: {} };
    const { cached, keep, findLiveVideos } = await import('./ex-live.server');
    const videos: Record<string, LiveVideo> = {};
    const missing: string[] = [];
    for (const id of data.ids) { const old = await cached<LiveVideo>(`yt:${id}`); if (old) videos[id] = old; else missing.push(id); }
    if (missing.length && (await allowAction(`exai-live-yt:${account.id}`, VIDEOS_DAILY, DAY))) {
      const found = await findLiveVideos(missing);
      for (const [id, video] of Object.entries(found ?? {})) { videos[id] = video; await keep(`yt:${id}`, video, 30); }
    }
    return { videos };
  });

/** Whether the film service is switched on, so the chat knows which film cards to draw. */
export const exaiLiveStatus = createServerFn({ method: 'GET' }).handler(async (): Promise<{ films: boolean }> => {
  const account = await accountFromRequest(getRequest());
  if (!account) return { films: false };
  const { tmdbKey } = await import('./ex-live.server');
  return { films: !!(await tmdbKey()) };
});

/** One film or series with its real facts for a signed-in EX AI account. */
export const exaiLiveFilm = createServerFn({ method: 'POST' })
  .validator((data) => z.object({ title: z.string().trim().min(1).max(80), year: z.string().regex(/^\d{4}$/), lang: z.enum(['ro', 'ru', 'en']) }).parse(data))
  .handler(async ({ data }): Promise<{ film: LiveFilm | null } | { error: 'limit' | 'unavailable' | 'off' }> => {
    const request = getRequest();
    const account = await accountFromRequest(request);
    if (!account) return { error: 'unavailable' };
    const seen = request.headers.get('cf-ipcountry') ?? '';
    const country = /^[A-Z]{2}$/.test(seen) && seen !== 'XX' ? seen : COUNTRY[data.lang];
    const { cached, keep, findLiveFilm } = await import('./ex-live.server');
    const key = `film:${data.lang}:${country}:${data.year}:${data.title.toLowerCase()}`;
    const old = await cached<LiveFilm>(key);
    if (old) return { film: old };
    if (!(await allowAction(`exai-live-film:${account.id}`, FILMS_DAILY, DAY))) return { error: 'limit' };
    const found = await findLiveFilm({ ...data, country });
    if (found === 'off' || found === 'unavailable') return { error: found };
    if (found) await keep(key, found, 14);
    return { film: found };
  });
