import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';
import { allowAction } from './rate-limit.server';
import { accountFromRequest } from './exai-account.server';
import { MAP_DAILY, MAP_PLACE_MAX, MAP_TOTAL_DAILY, type TripResult } from './ex-map';

const place = z.string().trim().min(2).max(MAP_PLACE_MAX);

/** A trip on the map for a signed-in EX AI account: where it starts, where it ends, the road, how far and how long. */
export const exaiTrip = createServerFn({ method: 'POST' })
  .validator((data) => z.object({
    to: place,
    from: place.optional(),
    here: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).optional(),
    hereLabel: z.string().trim().max(40).optional(),
    lang: z.enum(['ro', 'ru', 'en']),
  }).refine((value) => value.from !== undefined || value.here !== undefined).parse(data))
  .handler(async ({ data }): Promise<{ trip: TripResult } | { error: 'limit' | 'unavailable' | 'closed' | 'no-start' | 'no-end' }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { error: 'closed' };
    if (!(await allowAction(`exai-map:${account.id}`, MAP_DAILY, 86400)) || !(await allowAction('exai-map:all', MAP_TOTAL_DAILY, 86400))) return { error: 'limit' };
    const { findPlace, findTrip } = await import('./ex-map.server');
    const to = await findPlace(data.to, data.lang);
    if (to === 'unavailable') return { error: 'unavailable' };
    if (!to) return { error: 'no-end' };
    // The person's own position is used for this answer only; it is not stored.
    const from = data.here ? { ...data.here, label: data.hereLabel || '' } : await findPlace(data.from ?? '', data.lang);
    if (from === 'unavailable') return { error: 'unavailable' };
    if (!from) return { error: 'no-start' };
    try { return { trip: await findTrip(from, to) }; } catch { return { error: 'unavailable' }; }
  });
