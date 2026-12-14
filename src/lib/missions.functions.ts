import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { claimMissions, readMissions } from './missions.server';

/** Today's missions and the caller's real progress. */
export const missionsStatus = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => readMissions(context.userId));

/** Claims the coins of one finished group; the server checks the missions itself. */
export const claimMission = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ group: z.enum(['ff', 'ex']) }).parse(input))
  .handler(async ({ data, context }) => claimMissions(context.userId, data.group));
