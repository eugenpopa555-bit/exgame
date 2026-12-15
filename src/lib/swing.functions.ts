import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { SWING_RULES, SWING_MAX_EVENTS, SWING_MAX_TICKS, hardSwingSeed, replaySwing, validSwingEvents, type SwingEvent } from '@/game/swing/sim';

export type SwingStatus = { serverNow: string; closed: boolean; realPrizes: boolean; nextAt: string | null; best: number };
export type SwingStart = { allowed: boolean; closed: boolean; id: string | null; seed: number; rulesVersion: number; realPrizes: boolean; nextAt: string | null };
export type SwingResult = { score: number; verified: boolean; prize: boolean; test: boolean };

const record = (value: unknown) => (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
const text = (value: unknown) => (typeof value === 'string' ? value : null);

export const getSwingStatus = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<SwingStatus> => {
  const { data, error } = await context.supabase.rpc('swing_status');
  if (error) throw new Error('Swing unavailable');
  const v = record(data);
  return { serverNow: text(v['serverNow']) ?? new Date().toISOString(), closed: v['closed'] === true, realPrizes: v['realPrizes'] === true, nextAt: text(v['nextAt']), best: Number(v['best']) || 0 };
});

export const startSwing = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<SwingStart> => {
  const { data, error } = await context.supabase.rpc('start_swing');
  if (error) throw new Error('Swing unavailable');
  const v = record(data);
  const id = text(v['id']);
  let seed = Number(v['seed']) || 0;
  if (v['allowed'] === true && id) {
    // Only the server marks this just-issued, caller-owned attempt as hard.
    // Older clients and in-flight positive-seed attempts retain their exact old replay.
    seed = hardSwingSeed(seed);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const saved = await supabaseAdmin.from('swing_sessions').update({ seed })
      .eq('id', id).eq('user_id', context.userId).is('finished_at', null).select('id').single();
    if (saved.error || !saved.data) throw new Error('Swing unavailable');
  }
  const { markExtremeAttempt } = await import('./game-rules-version.server');
  const rulesVersion = v['allowed'] === true && id ? await markExtremeAttempt('swing_sessions', id, context.userId, SWING_RULES) : 0;
  return { allowed: v['allowed'] === true, closed: v['closed'] === true, id, seed, rulesVersion, realPrizes: v['realPrizes'] === true, nextAt: text(v['nextAt']) };
});

const finishInput = z.object({
  id: z.string().uuid(),
  ticks: z.number().int().min(0).max(SWING_MAX_TICKS),
  events: z.array(z.tuple([z.number().int(), z.union([z.literal(0), z.literal(1)])])).max(SWING_MAX_EVENTS),
});

/** The score is never taken from the browser: the run is replayed here from the server's seed. */
export const finishSwing = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: z.input<typeof finishInput>) => finishInput.parse(value))
  .handler(async ({ data, context }): Promise<SwingResult> => {
    // Caller-owned read (RLS) is the authorization before the privileged settle.
    const session = await context.supabase.from('swing_sessions').select('id,seed,rules_version').eq('id', data.id).eq('user_id', context.userId).maybeSingle();
    if (session.error || !session.data) throw new Error('Swing unavailable');
    const events = data.events as SwingEvent[];
    const run = validSwingEvents(events) ? replaySwing(session.data.seed, events, data.ticks, session.data.rules_version) : null;
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const settled = await supabaseAdmin.rpc('settle_swing', { _caller: context.userId, _session: session.data.id, _score: run ? run.score : -1, _ticks: run ? run.tick : 0 });
    if (settled.error) throw new Error('Swing unavailable');
    const v = record(settled.data);
    return { score: Number(v['score']) || 0, verified: v['verified'] === true, prize: v['prize'] === true, test: v['test'] === true };
  });

export type SwingAutopilot = { ok: true } | { ok: false; error: 'forbidden' | 'wrong_code' | 'unavailable' };

/**
 * Owner's autopilot lock. The code is a convenience lock, never a credential: the superadmin
 * role is checked first. With an attempt id it marks that caller-owned unfinished attempt, so
 * its win stays out of the public winners list.
 */
export const swingAutopilot = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ code: z.string().max(12), id: z.string().uuid().optional() }).strict().parse(value))
  .handler(async ({ data, context }): Promise<SwingAutopilot> => {
    const { swingAutopilotAccess } = await import('./swing-autopilot.server');
    return swingAutopilotAccess(data, {
      hasSuperadmin: async () => {
        const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
        return !role.error && role.data === true;
      },
      mark: async (id) => {
        const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
        const saved = await supabaseAdmin.from('swing_sessions').update({ autopilot: true })
          .eq('id', id).eq('user_id', context.userId).is('finished_at', null).select('id').maybeSingle();
        return !saved.error && !!saved.data;
      },
    });
  });
