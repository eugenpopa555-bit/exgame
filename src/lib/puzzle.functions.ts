import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { PUZZLE_MAX_EVENTS, PUZZLE_MAX_SLOTS, replayPuzzle, validPuzzleEvents, type PuzzleEvent } from '@/game/puzzle/sim';

export type PuzzleStatus = { serverNow: string; closed: boolean; realPrizes: boolean; nextAt: string | null; best: number };
export type PuzzleStart = { allowed: boolean; closed: boolean; id: string | null; seed: number; realPrizes: boolean; nextAt: string | null };
export type PuzzleResult = { score: number; verified: boolean; prize: boolean; test: boolean };

const record = (value: unknown) => (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
const text = (value: unknown) => (typeof value === 'string' ? value : null);

export const getPuzzleStatus = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<PuzzleStatus> => {
  const { data, error } = await context.supabase.rpc('puzzle_status');
  if (error) throw new Error('Puzzle unavailable');
  const v = record(data);
  return { serverNow: text(v['serverNow']) ?? new Date().toISOString(), closed: v['closed'] === true, realPrizes: v['realPrizes'] === true, nextAt: text(v['nextAt']), best: Number(v['best']) || 0 };
});

export const startPuzzle = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<PuzzleStart> => {
  const { data, error } = await context.supabase.rpc('start_puzzle');
  if (error) throw new Error('Puzzle unavailable');
  const v = record(data);
  return { allowed: v['allowed'] === true, closed: v['closed'] === true, id: text(v['id']), seed: Number(v['seed']) || 0, realPrizes: v['realPrizes'] === true, nextAt: text(v['nextAt']) };
});

const slot = z.number().int().min(0).max(PUZZLE_MAX_SLOTS - 1);
const finishInput = z.object({ id: z.string().uuid(), events: z.array(z.tuple([slot, slot])).max(PUZZLE_MAX_EVENTS) });

/** The score is never taken from the browser: the moves are replayed here on the server's own shuffle, and the database checks the real time. */
export const finishPuzzle = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: z.input<typeof finishInput>) => finishInput.parse(value))
  .handler(async ({ data, context }): Promise<PuzzleResult> => {
    // Caller-owned read (RLS) is the authorization before the privileged settle.
    const session = await context.supabase.from('puzzle_sessions').select('id,seed').eq('id', data.id).eq('user_id', context.userId).maybeSingle();
    if (session.error || !session.data) throw new Error('Puzzle unavailable');
    const events = data.events as PuzzleEvent[];
    const run = validPuzzleEvents(events) ? replayPuzzle(session.data.seed, events) : null;
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const settled = await supabaseAdmin.rpc('settle_puzzle', { _caller: context.userId, _session: session.data.id, _score: run ? run.score : -1, _moves: run ? run.moves : 0 });
    if (settled.error) throw new Error('Puzzle unavailable');
    const v = record(settled.data);
    return { score: Number(v['score']) || 0, verified: v['verified'] === true, prize: v['prize'] === true, test: v['test'] === true };
  });
