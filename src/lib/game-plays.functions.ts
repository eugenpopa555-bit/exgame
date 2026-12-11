import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export const GAME_IDS = ['lucky-wheel', 'diamond-racing', 'piano-tiles', 'ex-runner', 'ex-jump', 'ex-dash', 'ex-swing', 'ex-puzzle'] as const;
const gameInput = z.object({ game: z.enum(GAME_IDS) });

/** Records that the caller opened a game; the database broadcasts at most once per 24h per game. */
export const recordGamePlay = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => gameInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: sent, error } = await context.supabase.rpc('record_game_play', { _game: data.game });
    if (error) throw new Error('Game play could not be recorded');
    return { broadcast: !!sent };
  });

export const getGamePlayCounts = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc('game_play_counts');
    if (error) throw new Error('Counts unavailable');
    return Object.fromEntries((data ?? []).map(r => [r.game_id, Number(r.players)])) as Record<string, number>;
  });
