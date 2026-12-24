import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { AI_TOPIC_IDS, aiTopicAnswer, aiTopicAsk, aiTopicMark, aiTopicName } from './ex-ai-topics';
import { allowAction } from './rate-limit.server';
import { allowUsage } from './ex-ai-limits.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { saveVoiceTurns, type VoiceSaveResult } from './ex-ai-voice.server';
import { VOICE_TURN_MAX, VOICE_TURNS_MAX } from './ex-ai-voice';
import { isUuid } from './ex-ai';

/** Only a verified superadmin may enable or pause spending on EX AI. */
export const adminSetAiCreditPause = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ paused: z.boolean() }).parse(value))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: saved, error } = await db.from('site_settings').update({ ai_credit_pause: data.paused, updated_at: new Date().toISOString() }).eq('id', 1).select('ai_credit_pause').single();
    if (error || !saved) throw new Error('Setting could not be saved');
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'ai_credit_pause', target: null, details: { ai_credit_pause: saved.ai_credit_pause } });
    return saved;
  });

/** Only a verified superadmin may switch the daily EX AI caps on or off; the credit pause stays a separate setting. */
export const adminSetAiDailyLimits = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ on: z.boolean() }).parse(value))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: saved, error } = await db.from('site_settings').update({ ai_daily_limits: data.on, updated_at: new Date().toISOString() }).eq('id', 1).select('ai_daily_limits').single();
    if (error || !saved) throw new Error('Setting could not be saved');
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'ai_daily_limits', target: null, details: { ai_daily_limits: saved.ai_daily_limits } });
    return saved;
  });

/**
 * Opens an EX AI conversation that explains the game or menu button the player held a finger on.
 * Question and answer are fixed app text written by the server for the verified caller; no AI call is made.
 */
export const explainAiTopic = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ topic: z.enum(AI_TOPIC_IDS), ru: z.boolean() }).parse(value))
  .handler(async ({ data, context }): Promise<{ threadId: string } | { error: 'limit' | 'failed' }> => {
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const userId = context.userId;
    const { data: profile } = await db.from('profiles').select('banned').eq('id', userId).maybeSingle();
    if (!profile || profile.banned) return { error: 'failed' };
    const ask = aiTopicAsk(data.topic, data.ru);

    // The same explanation is reopened instead of filling the chat list with copies.
    const { data: earlier } = await db.from('ai_messages').select('thread_id').eq('user_id', userId).eq('role', 'user').eq('body', ask).order('created_at', { ascending: false }).limit(5);
    const ids = [...new Set((earlier ?? []).map((row) => row.thread_id))];
    if (ids.length) {
      const { data: open } = await db.from('ai_threads').select('id').in('id', ids).eq('user_id', userId).eq('locked', false).eq('archived', false).order('updated_at', { ascending: false }).limit(1);
      const found = open?.[0]?.id;
      if (found) { await db.from('ai_threads').update({ updated_at: new Date().toISOString() }).eq('id', found); return { threadId: found }; }
    }

    if (!(await allowAction(`ai-explain:${userId}`, 60, 86400))) return { error: 'limit' };
    const { data: thread, error } = await db.from('ai_threads').insert({ user_id: userId, title: aiTopicName(data.topic, data.ru) }).select('id').single();
    if (error || !thread) return { error: 'failed' };
    const now = Date.now();
    const { error: saveError } = await db.from('ai_messages').insert([
      { thread_id: thread.id, user_id: userId, role: 'user', body: ask, attachments: [aiTopicMark(data.topic)], created_at: new Date(now).toISOString() },
      { thread_id: thread.id, user_id: userId, role: 'assistant', body: aiTopicAnswer(data.topic, data.ru), attachments: [], created_at: new Date(now + 1000).toISOString() },
    ]);
    if (saveError) { await db.from('ai_threads').delete().eq('id', thread.id); return { error: 'failed' }; }
    return { threadId: thread.id };
  });

/** Issues a 60-second, single-use ticket for a voice call; the WebSocket consumes it before billing starts. */
export const prepareAiVoice = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ token: string } | { error: 'credits' | 'failed' }> => {
    if (await aiCreditsPaused()) return { error: 'credits' };
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const userId = context.userId;
    const { data: profile } = await db.from('profiles').select('banned').eq('id', userId).maybeSingle();
    if (!profile || profile.banned) return { error: 'failed' };
    await db.from('ai_voice_tickets').delete().lt('expires_at', new Date(Date.now() - 86400000).toISOString());
    const { data: ticket, error } = await db.from('ai_voice_tickets').insert({ user_id: userId, expires_at: new Date(Date.now() + 60000).toISOString() }).select('token').single();
    if (error || !ticket) return { error: 'failed' };
    return { token: ticket.token };
  });

/**
 * Issues the same kind of 60-second single-use ticket for the translator, which listens to the
 * speech around the player. It gets its own daily allowance so a long session cannot run unbounded.
 */
export const prepareAiTranslate = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ token: string } | { error: 'credits' | 'limit' | 'failed' }> => {
    if (await aiCreditsPaused()) return { error: 'credits' };
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const userId = context.userId;
    const { data: profile } = await db.from('profiles').select('banned').eq('id', userId).maybeSingle();
    if (!profile || profile.banned) return { error: 'failed' };
    if (!(await allowUsage(`ai-translate:${userId}`, 12, 86400))) return { error: 'limit' };
    await db.from('ai_voice_tickets').delete().lt('expires_at', new Date(Date.now() - 86400000).toISOString());
    const { data: ticket, error } = await db.from('ai_voice_tickets').insert({ user_id: userId, expires_at: new Date(Date.now() + 60000).toISOString() }).select('token').single();
    if (error || !ticket) return { error: 'failed' };
    return { token: ticket.token };
  });

/** Adds the turns of a spoken conversation to the caller's own chat, so a voice call becomes chat history. */
export const saveAiVoiceTurns = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({
    threadId: z.string().refine(isUuid).nullable(),
    ru: z.boolean(),
    turns: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().trim().min(1).max(VOICE_TURN_MAX) })).min(1).max(VOICE_TURNS_MAX),
  }).parse(value))
  .handler(async ({ data, context }): Promise<VoiceSaveResult> => {
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    let threadId = data.threadId;
    if (threadId) {
      // Locked or foreign conversations are never written to: the spoken turns start a new one instead.
      const { data: allowed, error } = await context.supabase.rpc('ai_thread_can_read', { p_thread: threadId });
      if (error || allowed !== true) threadId = null;
    }
    return saveVoiceTurns(db, context.userId, threadId, data.turns, data.ru);
  });
