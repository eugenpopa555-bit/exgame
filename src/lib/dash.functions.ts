import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { DASH_MAX_EVENTS, DASH_MAX_TICKS, replayDash, validDashEvents, type DashEvent } from '@/game/dash/sim';

export type DashStatus = { serverNow: string; closed: boolean; realPrizes: boolean; nextAt: string | null; best: number };
export type DashStart = { allowed: boolean; closed: boolean; id: string | null; seed: number; rulesVersion: number; realPrizes: boolean; nextAt: string | null };
export type DashResult = { score: number; verified: boolean; prize: boolean; test: boolean };

const record = (value: unknown) => (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
const text = (value: unknown) => (typeof value === 'string' ? value : null);

export const getDashStatus = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<DashStatus> => {
  const { data, error } = await context.supabase.rpc('dash_status');
  if (error) throw new Error('Dash unavailable');
  const v = record(data);
  return { serverNow: text(v['serverNow']) ?? new Date().toISOString(), closed: v['closed'] === true, realPrizes: v['realPrizes'] === true, nextAt: text(v['nextAt']), best: Number(v['best']) || 0 };
});

export const startDash = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<DashStart> => {
  const { data, error } = await context.supabase.rpc('start_dash');
  if (error) throw new Error('Dash unavailable');
  const v = record(data);
  const id = text(v['id']);
  const { markExtremeAttempt } = await import('./game-rules-version.server');
  const rulesVersion = v['allowed'] === true && id ? await markExtremeAttempt('dash_sessions', id, context.userId) : 0;
  return { allowed: v['allowed'] === true, closed: v['closed'] === true, id, seed: Number(v['seed']) || 0, rulesVersion, realPrizes: v['realPrizes'] === true, nextAt: text(v['nextAt']) };
});

const finishInput = z.object({
  id: z.string().uuid(),
  ticks: z.number().int().min(0).max(DASH_MAX_TICKS),
  events: z.array(z.tuple([z.number().int(), z.union([z.literal(1), z.literal(2), z.literal(3)])])).max(DASH_MAX_EVENTS),
});

/** The score is never taken from the browser: the run is replayed here from the server's seed. */
export const finishDash = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: z.input<typeof finishInput>) => finishInput.parse(value))
  .handler(async ({ data, context }): Promise<DashResult> => {
    // Caller-owned read (RLS) is the authorization before the privileged settle.
    const session = await context.supabase.from('dash_sessions').select('id,seed,rules_version').eq('id', data.id).eq('user_id', context.userId).maybeSingle();
    if (session.error || !session.data) throw new Error('Dash unavailable');
    const events = data.events as DashEvent[];
    const run = validDashEvents(events) ? replayDash(session.data.seed, events, data.ticks, session.data.rules_version) : null;
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const settled = await supabaseAdmin.rpc('settle_dash', { _caller: context.userId, _session: session.data.id, _score: run ? run.score : -1, _ticks: run ? run.tick : 0 });
    if (settled.error) throw new Error('Dash unavailable');
    const v = record(settled.data);
    return { score: Number(v['score']) || 0, verified: v['verified'] === true, prize: v['prize'] === true, test: v['test'] === true };
  });
