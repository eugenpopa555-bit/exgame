import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { RACE_MAX_FRAMES, replayRace, validRaceFrames } from '@/game/diamond-racing/replay';

export type RacingLimit = { serverNow: string; nextAt: string | null; realPrizes: boolean; allowed?: boolean | undefined; id: string | null; seed: number; rulesVersion: number };
/** `collected` is what the server counted in its own replay: 0 below the prize minimum or without a finish. */
export type RacingResult = { collected: number; verified: boolean; prize: boolean; test: boolean };

function parse(value: unknown): RacingLimit {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    serverNow: String(v['serverNow'] ?? new Date().toISOString()),
    nextAt: typeof v['nextAt'] === 'string' ? v['nextAt'] : null,
    allowed: typeof v['allowed'] === 'boolean' ? v['allowed'] : undefined,
    realPrizes: v['realPrizes'] === true,
    id: typeof v['id'] === 'string' ? v['id'] : null,
    seed: Number(v['seed']) || 0,
    rulesVersion: Number(v['rulesVersion']) || 0,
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
  const attempt = parse(data);
  if (attempt.allowed && attempt.id) {
    const { markExtremeAttempt } = await import('./game-rules-version.server');
    attempt.rulesVersion = await markExtremeAttempt('racing_sessions', attempt.id, context.userId);
  }
  return attempt;
});

const finishInput = z.object({ id: z.string().uuid(), frames: z.array(z.number().int().min(0).max(2147483647)).max(RACE_MAX_FRAMES) });

/** The diamonds are never taken from the browser: the race is replayed here from the server's seed. */
export const finishRacing = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: z.input<typeof finishInput>) => finishInput.parse(value))
  .handler(async ({ data, context }): Promise<RacingResult> => {
    // Caller-owned read (RLS) is the authorization before the privileged settle.
    const session = await context.supabase.from('racing_sessions').select('id,seed,rules_version').eq('id', data.id).eq('user_id', context.userId).maybeSingle();
    if (session.error || !session.data) throw new Error('Racing unavailable');
    const run = validRaceFrames(data.frames) ? replayRace(session.data.seed, data.frames, session.data.rules_version) : null;
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const settled = await supabaseAdmin.rpc('settle_racing', { _caller: context.userId, _session: session.data.id, _collected: run ? run.prize : -1, _ms: run ? run.ms : 0 });
    if (settled.error) throw new Error('Racing unavailable');
    const v = (settled.data ?? {}) as Record<string, unknown>;
    return { collected: Number(v['collected']) || 0, verified: v['verified'] === true, prize: v['prize'] === true, test: v['test'] === true };
  });
