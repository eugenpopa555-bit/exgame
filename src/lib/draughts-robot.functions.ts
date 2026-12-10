import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Json } from '@/integrations/supabase/types';
import { initialDraughts } from './draughts-rules';
import { robotClockExpired, robotMatchSchema, robotPlayerMove, robotVoucherKind, robotVoucherWaits, ROBOT_MONTHLY_DAYS, type RobotMatch, type RobotTransition, type RobotVoucherKind, type RobotVoucherWaits } from './draughts-robot-match';

const id = z.string().uuid();
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('read') }).strict(),
  z.object({ action: z.literal('start'), level: z.enum(['easy', 'hard']).default('hard') }).strict(),
  z.object({ action: z.literal('close'), id }).strict(),
  z.object({ action: z.literal('move'), id, version: z.number().int().nonnegative(), from: z.number().int().min(0).max(63), to: z.number().int().min(0).max(63) }).strict(),
]);

export const verifiedRobotAction = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((value: z.input<typeof input>) => input.parse(value))
  .handler(async ({ data, context }) => {
    const read = async (matchId?: string): Promise<RobotMatch | null> => {
      let query = context.supabase.from('draughts_robot_matches').select('*').eq('user_id', context.userId);
      if (matchId) query = query.eq('id', matchId);
      else query = query.neq('status', 'closed');
      const result = await query.order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (result.error) throw new Error('Partida nu este disponibilă / Матч недоступен');
      return result.data ? robotMatchSchema.parse(result.data) : null;
    };
    const commit = async (match: RobotMatch, next: RobotTransition): Promise<RobotMatch> => {
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const result = await supabaseAdmin.rpc('commit_verified_robot', {
        _caller: context.userId, _match: match.id, _version: match.version,
        _state: next.state as unknown as Json, _white_ms: Math.floor(next.whiteMs), _black_ms: Math.floor(next.blackMs),
      });
      if (result.error) throw new Error('Mutarea nu s-a confirmat / Ход не подтверждён');
      return robotMatchSchema.parse(result.data);
    };
    let match: RobotMatch | null;
    if (data.action === 'start') {
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const result = await supabaseAdmin.rpc('start_verified_robot', { _caller: context.userId, _initial: initialDraughts() as unknown as Json, _level: data.level });
      if (result.error) throw new Error(result.error.message === 'Daily limit' ? 'Ai jucat deja astăzi / Сегодня ты уже играл' : 'Jocul nu este disponibil / Игра недоступна');
      match = robotMatchSchema.parse(result.data);
    } else if (data.action === 'close') {
      // The caller-owned read is authorization before privileged writes.
      const owned = await read(data.id);
      if (!owned) throw new Error('Partida nu este disponibilă / Матч недоступен');
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const result = await supabaseAdmin.rpc('close_verified_robot', { _caller: context.userId, _match: owned.id });
      if (result.error) throw new Error('Ieșirea nu s-a confirmat / Выход не подтверждён');
      match = robotMatchSchema.parse(result.data);
    } else if (data.action === 'move') {
      match = await read(data.id);
      if (!match) throw new Error('Partida nu este disponibilă / Матч недоступен');
      if (match.status === 'playing' && match.version === data.version) {
        const next = robotPlayerMove(match, data.from, data.to, Date.now());
        match = await commit(match, next);
      }
    } else {
      match = await read();
      if (match) {
        const expired = robotClockExpired(match, Date.now());
        if (expired) match = await commit(match, expired);
      }
    }
    // Display only: the caller's own recent vouchers say what a win can still earn; the database decides the prize.
    let waits: RobotVoucherWaits | null = null, prizeKind: RobotVoucherKind | null = null;
    if (data.action !== 'move' || match?.status !== 'playing') {
      const since = new Date(Date.now() - ROBOT_MONTHLY_DAYS * 86_400_000).toISOString();
      const recent = await context.supabase.from('game_prizes').select('id,prize_label,created_at')
        .eq('user_id', context.userId).eq('game', 'russian-draughts').not('prize_label', 'is', null).gte('created_at', since);
      if (!recent.error) {
        waits = robotVoucherWaits(recent.data, Date.now());
        prizeKind = robotVoucherKind(recent.data.find(p => p.id === match?.prize_id)?.prize_label);
      }
    }
    return { match, serverNow: Date.now(), waits, prizeKind };
  });