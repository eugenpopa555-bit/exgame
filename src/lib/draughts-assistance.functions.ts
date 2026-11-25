import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { draughtsPracticeStateSchema } from './draughts-bot-session';

export const requestAdminPracticeHint = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ code: z.string().max(12), state: draughtsPracticeStateSchema }).strict().parse(value))
  .handler(async ({ data, context }) => {
    const { adminPracticeHint } = await import('./draughts-assistance.server');
    return adminPracticeHint(data, {
      hasSuperadmin: async () => {
        const result = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
        return !result.error && result.data === true;
      },
      canPlay: async () => {
        const [profile, game, rewardMatch] = await Promise.all([
          context.supabase.from('profiles').select('banned').eq('id', context.userId).single(),
          context.supabase.from('game_schedules').select('visible').eq('game', 'russian-draughts').single(),
          context.supabase.from('draughts_robot_matches').select('id').eq('user_id',context.userId).eq('status','playing').limit(1),
        ]);
        return !profile.error && profile.data?.banned === false && !game.error && game.data?.visible === true && !rewardMatch.error && rewardMatch.data?.length === 0;
      },
    });
  });