import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export type RacingLimit = { serverNow: string; nextAt: string | null; realPrizes: boolean; allowed?: boolean | undefined };

function parse(value: unknown): RacingLimit {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    serverNow: String(v['serverNow'] ?? new Date().toISOString()),
    nextAt: typeof v['nextAt'] === 'string' ? v['nextAt'] : null,
    allowed: typeof v['allowed'] === 'boolean' ? v['allowed'] : undefined,
    realPrizes: v['realPrizes'] === true,
  };
}

export const getRacingStatus = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc('racing_status');
  if (error) throw new Error('Racing unavailable');
  return parse(data);
});

export const startRacingAttempt = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc('start_racing_attempt');
  if (error) throw new Error('Racing unavailable');
  return parse(data);
});

export const reportRacingPrize = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((input: { collected: number }) => ({ collected: Math.floor(Number(input.collected)) }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc('report_racing_prize', { _collected: data.collected });
    if (error) throw new Error('Prize unavailable');
    const response = result as { recorded?: boolean; test?: boolean } | null;
    return { recorded: response?.recorded === true, test: response?.test === true };
  });
