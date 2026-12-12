import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { allowAction } from './rate-limit.server';
import { cleanFeedback, feedbackState, type FeedbackState } from './feedback';

/** Read failures never ask: a broken check must not lock players behind the question. */
const QUIET: FeedbackState = { ask: false, rated: true };

/** Whether the caller still owes the entry question for the current round, and whether they already rated the app. */
export const feedbackStatus = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<FeedbackState> => {
    try {
      const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
      const [settings, mine] = await Promise.all([
        db.from('site_settings').select('feedback_round').eq('id', 1).maybeSingle(),
        db.from('app_feedback').select('kind, round').eq('user_id', context.userId).in('kind', ['update', 'review']).order('created_at', { ascending: false }).limit(50),
      ]);
      if (settings.error || mine.error || !settings.data) return QUIET;
      return feedbackState(settings.data.feedback_round, mine.data ?? []);
    } catch { return QUIET; }
  });

/** Saves the caller's own message; `gate` marks the answer to the entry question of the current round. */
export const sendFeedback = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ body: z.string().max(4000), gate: z.boolean(), device: z.string().max(400).optional() }).parse(value))
  .handler(async ({ data, context }): Promise<{ ok: true } | { ok: false; error: 'short' | 'limit' }> => {
    const body = cleanFeedback(data.body);
    if (!body) return { ok: false, error: 'short' };
    if (!data.gate && !(await allowAction(`feedback:${context.userId}`, 20, 86_400))) return { ok: false, error: 'limit' };
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: settings } = await db.from('site_settings').select('feedback_round').eq('id', 1).maybeSingle();
    const { error } = await db.from('app_feedback').insert({
      user_id: context.userId, kind: data.gate ? 'update' : 'settings', round: settings?.feedback_round ?? 1,
      body, device: data.device?.slice(0, 200) ?? null,
    });
    if (error) throw new Error('Feedback could not be saved');
    return { ok: true };
  });

/** Saves the caller's own star review of the app. */
export const sendAppReview = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ stars: z.number().int().min(1).max(5), body: z.string().max(4000), device: z.string().max(400).optional() }).parse(value))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    if (!(await allowAction(`review:${context.userId}`, 5, 86_400))) return { ok: false };
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error } = await db.from('app_feedback').insert({
      user_id: context.userId, kind: 'review', stars: data.stars, body: data.body.trim().slice(0, 1000), device: data.device?.slice(0, 200) ?? null,
    });
    if (error) throw new Error('Review could not be saved');
    return { ok: true };
  });

export type AdminFeedback = { id: string; kind: string; stars: number | null; body: string; device: string | null; createdAt: string; name: string; uid: string };

/** Only a verified superadmin reads what players wrote. */
export const adminFeedback = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ round: number; rows: AdminFeedback[] }> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const [settings, list] = await Promise.all([
      db.from('site_settings').select('feedback_round').eq('id', 1).maybeSingle(),
      db.from('app_feedback').select('id, user_id, kind, stars, body, device, created_at').order('created_at', { ascending: false }).limit(300),
    ]);
    if (list.error) throw new Error('Feedback could not be read');
    const ids = [...new Set((list.data ?? []).map((row) => row.user_id))];
    const { data: players } = ids.length ? await db.from('profiles').select('id, ff_nickname, ff_uid').in('id', ids) : { data: [] };
    const byId = new Map((players ?? []).map((player) => [player.id, player]));
    return {
      round: settings.data?.feedback_round ?? 1,
      rows: (list.data ?? []).map((row) => ({
        id: row.id, kind: row.kind, stars: row.stars, body: row.body, device: row.device, createdAt: row.created_at,
        name: byId.get(row.user_id)?.ff_nickname ?? '—', uid: byId.get(row.user_id)?.ff_uid ?? '',
      })),
    };
  });

/** Starts a new round: every player is asked the entry question once more. */
export const adminAskFeedbackAgain = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ round: number }> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: now } = await db.from('site_settings').select('feedback_round').eq('id', 1).maybeSingle();
    if (!now) throw new Error('Setting could not be read');
    const { data: saved, error } = await db.from('site_settings').update({ feedback_round: now.feedback_round + 1 }).eq('id', 1).select('feedback_round').single();
    if (error || !saved) throw new Error('Setting could not be saved');
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'feedback_round', target: null, details: { feedback_round: saved.feedback_round } });
    return { round: saved.feedback_round };
  });
