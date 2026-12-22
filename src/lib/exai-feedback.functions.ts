import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { allowAction } from './rate-limit.server';
import { accountFromRequest } from './exai-account.server';
import { FEEDBACK_DAILY, FEEDBACK_KINDS, FEEDBACK_MAX, FEEDBACK_MIN, FEEDBACK_PAGE, FEEDBACK_TOTAL_DAILY, feedbackText, isFeedbackKind, type ExaiAccountRow, type ExaiOverview, type FeedbackRow } from './exai-feedback';

const DAY = 86400;
const admin = async () => (await import('@/integrations/supabase/client.server')).supabaseAdmin;

async function requireAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc('has_role', { _user_id: ctx.userId, _role: 'superadmin' });
  if (!data) throw new Error('forbidden');
}

const SUBJECT = { like: 'EX AI: cuiva îi place ceva', wish: 'EX AI: o idee de adăugat', problem: 'EX AI: problemă raportată' } as const;

/**
 * A message from the signed-in EX AI account to the owner. The sender is read from the session
 * cookie, never from the browser; the message is stored first and the owner's e-mail is only a copy.
 */
export const exaiSendFeedback = createServerFn({ method: 'POST' })
  .validator((value: unknown) => z.object({
    kind: z.enum(FEEDBACK_KINDS),
    text: z.string().max(FEEDBACK_MAX * 2),
    device: z.string().max(400).default(''),
    lang: z.enum(['ro', 'ru', 'en']).default('ro'),
  }).parse(value))
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: 'closed' | 'short' | 'limit' | 'failed' }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { ok: false, error: 'closed' };
    const body = feedbackText(data.text);
    if (body.length < FEEDBACK_MIN) return { ok: false, error: 'short' };
    if (!(await allowAction(`exai-feedback:${account.id}`, FEEDBACK_DAILY, DAY))) return { ok: false, error: 'limit' };
    if (!(await allowAction('exai-feedback:all', FEEDBACK_TOTAL_DAILY, DAY))) return { ok: false, error: 'limit' };
    const db = await admin();
    const id = crypto.randomUUID();
    const device = feedbackText(data.device).slice(0, 300);
    const { error } = await db.from('exai_feedback').insert({ id, account_id: account.id, email: account.email, name: account.name, kind: data.kind, body, device, lang: data.lang });
    if (error) { console.error('EX AI feedback could not be saved', error.code); return { ok: false, error: 'failed' }; }
    const { notifyOwner } = await import('@lovable.dev/email-js');
    await notifyOwner(
      { subject: SUBJECT[data.kind], text: `De la: ${account.name ? `${account.name} · ` : ''}${account.email}\nLimbă: ${data.lang}\nTelefon: ${device || '—'}\n\n${body}\n\nToate mesajele: https://exgame.app/admin/exai`, replyTo: account.email },
      { apiKey: process.env['LOVABLE_API_KEY'], idempotencyKey: `exai-feedback-${id}` },
    );
    return { ok: true };
  });

export const adminExaiOverview = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ExaiOverview> => {
    await requireAdmin(context);
    const db = await admin();
    const since = new Date(Date.now() - DAY * 1000).toISOString();
    const count = { count: 'exact' as const, head: true };
    const [accounts, active, chats, messages, fresh] = await Promise.all([
      db.from('exai_accounts').select('id', count),
      db.from('exai_accounts').select('id', count).gte('last_seen_at', since),
      db.from('exai_chats').select('id', count),
      db.from('exai_messages').select('id', count).eq('role', 'user').gte('created_at', since),
      db.from('exai_feedback').select('id', count).eq('status', 'new'),
    ]);
    if (accounts.error || active.error || chats.error || messages.error || fresh.error) throw new Error('read_failed');
    return { accounts: accounts.count ?? 0, activeToday: active.count ?? 0, chats: chats.count ?? 0, messagesToday: messages.count ?? 0, feedbackNew: fresh.count ?? 0 };
  });

/** Messages from EX AI accounts, newest first; `before` continues after the last one shown. */
export const adminExaiFeedback = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ kind: z.enum(FEEDBACK_KINDS).nullable(), before: z.string().datetime({ offset: true }).nullable() }).parse(value))
  .handler(async ({ data, context }): Promise<{ rows: FeedbackRow[]; more: boolean }> => {
    await requireAdmin(context);
    const db = await admin();
    let query = db.from('exai_feedback').select('id, email, name, kind, body, device, lang, status, created_at').order('created_at', { ascending: false }).order('id', { ascending: true }).limit(FEEDBACK_PAGE + 1);
    if (data.kind) query = query.eq('kind', data.kind);
    if (data.before) query = query.lt('created_at', data.before);
    const { data: rows, error } = await query;
    if (error) throw new Error('read_failed');
    const list = (rows ?? []).flatMap((row): FeedbackRow[] => (isFeedbackKind(row.kind) ? [{ id: row.id, email: row.email, name: row.name, kind: row.kind, body: row.body, device: row.device, lang: row.lang, status: row.status === 'done' ? 'done' : 'new', createdAt: row.created_at }] : []));
    return { rows: list.slice(0, FEEDBACK_PAGE), more: list.length > FEEDBACK_PAGE };
  });

export const adminExaiFeedbackMark = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ id: z.string().uuid(), done: z.boolean() }).parse(value))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    await requireAdmin(context);
    const db = await admin();
    const { data: rows, error } = await db.from('exai_feedback').update({ status: data.done ? 'done' : 'new' }).eq('id', data.id).select('id');
    return { ok: !error && !!rows?.length };
  });

/** EX AI accounts, most recently seen first, optionally narrowed by a part of the e-mail address. */
export const adminExaiAccounts = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ find: z.string().trim().max(80).default('') }).parse(value))
  .handler(async ({ data, context }): Promise<{ rows: ExaiAccountRow[] }> => {
    await requireAdmin(context);
    const db = await admin();
    let query = db.from('exai_accounts').select('id, email, name, blocked, created_at, last_seen_at').order('last_seen_at', { ascending: false, nullsFirst: false }).order('id', { ascending: true }).limit(60);
    const find = data.find.replace(/[%_\\,()]/g, '');
    if (find) query = query.ilike('email', `%${find}%`);
    const { data: rows, error } = await query;
    if (error) throw new Error('read_failed');
    return { rows: (rows ?? []).map((row) => ({ id: row.id, email: row.email, name: row.name, blocked: row.blocked, createdAt: row.created_at, lastSeenAt: row.last_seen_at })) };
  });

/** Blocks or reopens an EX AI account; a blocked account is signed out on its next request. */
export const adminExaiBlock = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ id: z.string().uuid(), blocked: z.boolean() }).parse(value))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    await requireAdmin(context);
    const db = await admin();
    const { data: rows, error } = await db.from('exai_accounts').update({ blocked: data.blocked }).eq('id', data.id).select('id');
    if (error || !rows?.length) return { ok: false };
    await db.from('audit_logs').insert({ admin_id: context.userId, action: data.blocked ? 'exai_account_block' : 'exai_account_unblock', target: data.id, details: {} });
    return { ok: true };
  });
