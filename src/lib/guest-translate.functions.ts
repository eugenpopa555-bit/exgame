import { createServerFn } from '@tanstack/react-start';
import { getRequestIP } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { allowAction } from './rate-limit.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { GUEST_DAILY_MAX, GUEST_PER_VISITOR_DAILY, guestLinkOpen, guestShortKey } from './guest-translate';

const keyInput = (value: unknown) => z.object({ key: z.string().max(60) }).parse(value);
const DAY = 86400;

async function admin() {
  return (await import('@/integrations/supabase/client.server')).supabaseAdmin;
}

/** Tells the link page whether its address is still valid, and nothing else. */
export const guestTranslateOpen = createServerFn({ method: 'POST' }).validator(keyInput)
  .handler(async ({ data }): Promise<{ open: boolean }> => {
    const db = await admin();
    const { data: row } = await db.from('guest_translate_link').select('key, enabled, owner_id').eq('id', 1).maybeSingle();
    return { open: guestLinkOpen(row, data.key) };
  });

/**
 * The owner publishes the account-free EX AI page at exgame.app/AI, so this hands the current
 * key to anyone while the link is switched on. The Admin switch and the daily caps still bound it.
 */
export const guestAiShortLink = createServerFn({ method: 'GET' })
  .handler(async (): Promise<{ key: string | null }> => {
    const db = await admin();
    const { data: row } = await db.from('guest_translate_link').select('key, enabled, owner_id').eq('id', 1).maybeSingle();
    return { key: guestShortKey(row) };
  });

/**
 * Issues a 60-second single-use ticket to a visitor without an account. The ticket is marked
 * as a guest one, so the relay only ever translates with it, and the owner's daily number of
 * starts bounds what the link can spend.
 */
export const prepareGuestTranslate = createServerFn({ method: 'POST' }).validator(keyInput)
  .handler(async ({ data }): Promise<{ token: string } | { error: 'closed' | 'credits' | 'limit' | 'failed' }> => {
    const db = await admin();
    const { data: row } = await db.from('guest_translate_link').select('key, enabled, owner_id, daily_limit').eq('id', 1).maybeSingle();
    if (!guestLinkOpen(row, data.key)) return { error: 'closed' };
    if (await aiCreditsPaused()) return { error: 'credits' };
    const ip = getRequestIP({ xForwardedFor: true }) ?? 'unknown';
    if (!(await allowAction(`ai-translate-guest:ip:${ip}`, GUEST_PER_VISITOR_DAILY, DAY))) return { error: 'limit' };
    if (!(await allowAction('ai-translate-guest:all', row.daily_limit, DAY))) return { error: 'limit' };
    const { data: ticket, error } = await db.from('ai_voice_tickets')
      .insert({ user_id: row.owner_id, guest: true, expires_at: new Date(Date.now() + 60000).toISOString() }).select('token').single();
    if (error || !ticket) return { error: 'failed' };
    return { token: ticket.token };
  });

type AdminLink = { enabled: boolean; key: string | null; dailyLimit: number };

async function requireAdmin(ctx: { supabase: { rpc: (name: 'has_role', args: { _user_id: string; _role: 'superadmin' }) => PromiseLike<{ data: unknown }> }; userId: string }) {
  const { data } = await ctx.supabase.rpc('has_role', { _user_id: ctx.userId, _role: 'superadmin' });
  if (!data) throw new Error('forbidden');
}

function newKey() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  // Values above the largest multiple of the alphabet are skipped so every letter is equally likely.
  const limit = 256 - (256 % alphabet.length);
  let key = '';
  while (key.length < 24) {
    for (const byte of crypto.getRandomValues(new Uint8Array(32))) {
      if (byte < limit && key.length < 24) key += alphabet[byte % alphabet.length] ?? '';
    }
  }
  return key;
}

export const adminGuestTranslateGet = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminLink> => {
    await requireAdmin(context);
    const db = await admin();
    const { data: row, error } = await db.from('guest_translate_link').select('key, enabled, daily_limit').eq('id', 1).maybeSingle();
    if (error || !row) throw new Error('Setarea nu a putut fi citită');
    return { enabled: row.enabled, key: row.key, dailyLimit: row.daily_limit };
  });

/** Only the superadmin switches the link, changes its daily allowance or replaces its key. */
export const adminGuestTranslateSave = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({
    enabled: z.boolean().optional(),
    dailyLimit: z.number().int().min(1).max(GUEST_DAILY_MAX).optional(),
    renew: z.boolean().optional(),
  }).parse(value))
  .handler(async ({ data, context }): Promise<AdminLink> => {
    await requireAdmin(context);
    const db = await admin();
    const { data: old } = await db.from('guest_translate_link').select('key, enabled').eq('id', 1).maybeSingle();
    const enabled = data.enabled ?? old?.enabled ?? false;
    const key = data.renew || (enabled && !old?.key) ? newKey() : old?.key ?? null;
    const { data: row, error } = await db.from('guest_translate_link')
      .update({ enabled, key, owner_id: context.userId, updated_at: new Date().toISOString(), ...(data.dailyLimit === undefined ? {} : { daily_limit: data.dailyLimit }) })
      .eq('id', 1).select('key, enabled, daily_limit').single();
    if (error || !row) throw new Error('Setarea nu a fost salvată');
    // The key itself never goes into the audit trail.
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'guest_translate_update', target: null, details: { enabled: row.enabled, daily_limit: row.daily_limit, renewed: key !== (old?.key ?? null) } });
    return { enabled: row.enabled, key: row.key, dailyLimit: row.daily_limit };
  });
