import { createServerFn } from '@tanstack/react-start';
import { getRequestIP } from '@tanstack/react-start/server';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import {
  SUPPORT_MAX_AI_REPLIES, SUPPORT_MAX_IMAGES, supportAdminId, supportAdminText, supportCodeSeconds, supportGreeting,
  supportImage, supportKey, supportOpen, supportRecovery, supportText, type SupportStatus,
} from './support';
import { allowAction, callerKey } from './rate-limit.server';
import { addSupportMessage, loadSupportTicket, loadSupportTicketForAdmin, supportAiReply, supportDb, supportHash, supportMessages } from './support.server';

async function requireAdmin(context: { supabase: { rpc: (name: 'has_role', args: { _user_id: string; _role: 'superadmin' }) => PromiseLike<{ data: unknown }> }; userId: string }) {
  const { data } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
  if (!data) throw new Error('forbidden');
}

/** Public: a signed-out player opens a support conversation for a Free Fire ID. */
export const openSupportTicket = createServerFn({ method: 'POST' })
  .validator((input: unknown) => supportOpen.parse(input))
  .handler(async ({ data }) => {
    const db = await supportDb();
    const hourAgo = new Date(Date.now() - 3600_000).toISOString();
    const ip = getRequestIP({ xForwardedFor: true });
    const ipHash = ip ? supportHash(`support:${ip}`) : null;
    const byUid = await db.from('support_tickets').select('id', { count: 'exact', head: true }).eq('ff_uid', data.uid).gte('created_at', hourAgo);
    if (byUid.error) throw new Error('Support unavailable');
    if ((byUid.count ?? 0) >= 3) return { ok: false as const, error: 'limit' as const };
    if (ipHash) {
      const byIp = await db.from('support_tickets').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('created_at', hourAgo);
      if (byIp.error) throw new Error('Support unavailable');
      if ((byIp.count ?? 0) >= 6) return { ok: false as const, error: 'limit' as const };
    }
    const profile = await db.from('profiles').select('id, ff_nickname, banned').eq('ff_uid', data.uid).maybeSingle();
    if (profile.error) throw new Error('Support unavailable');
    const account = profile.data && !profile.data.banned ? profile.data : null;
    const secret = randomBytes(24).toString('hex');
    const created = await db.from('support_tickets')
      .insert({ secret_hash: supportHash(secret), ff_uid: data.uid, user_id: account?.id ?? null, nickname: account?.ff_nickname ?? null, lang: data.lang, ip_hash: ipHash })
      .select('id').single();
    if (created.error) throw new Error('Support unavailable');
    await addSupportMessage(created.data.id, 'ai', 'text', supportGreeting(data.lang === 'ru'));
    // The reply never says whether the ID has an account.
    return { ok: true as const, ticketId: created.data.id, secret };
  });

export const readSupportTicket = createServerFn({ method: 'POST' })
  .validator((input: unknown) => supportKey.parse(input))
  .handler(async ({ data }) => {
    const ticket = await loadSupportTicket(data.ticketId, data.secret);
    if (!ticket) return { status: 'gone' as const, messages: [], code: null };
    const seconds = ticket.code ? supportCodeSeconds(ticket.code_expires_at) : 0;
    return {
      status: ticket.status as SupportStatus,
      messages: await supportMessages(ticket.id),
      code: ticket.code && seconds > 0 ? { value: ticket.code, secondsLeft: seconds } : null,
    };
  });

export const sendSupportMessage = createServerFn({ method: 'POST' })
  .validator((input: unknown) => supportText.parse(input))
  .handler(async ({ data }) => {
    const ticket = await loadSupportTicket(data.ticketId, data.secret);
    if (!ticket || ticket.status === 'closed') return { ok: false as const, error: 'closed' as const };
    const db = await supportDb();
    const recent = await db.from('support_messages').select('id', { count: 'exact', head: true }).eq('ticket_id', ticket.id).eq('sender', 'user').gte('created_at', new Date(Date.now() - 60_000).toISOString());
    if (recent.error) throw new Error('Support unavailable');
    if ((recent.count ?? 0) >= 12) return { ok: false as const, error: 'limit' as const };
    await addSupportMessage(ticket.id, 'user', 'text', data.body);
    if (ticket.status !== 'ai') return { ok: true as const };
    if (ticket.ai_replies >= SUPPORT_MAX_AI_REPLIES) {
      if (ticket.ai_replies === SUPPORT_MAX_AI_REPLIES) {
        await db.from('support_tickets').update({ ai_replies: ticket.ai_replies + 1 }).eq('id', ticket.id);
        await addSupportMessage(ticket.id, 'system', 'event', 'ai_limit');
      }
      return { ok: true as const };
    }
    await db.from('support_tickets').update({ ai_replies: ticket.ai_replies + 1 }).eq('id', ticket.id);
    const reply = await supportAiReply(await supportMessages(ticket.id), ticket.lang);
    if (reply) await addSupportMessage(ticket.id, 'ai', 'text', reply);
    else await addSupportMessage(ticket.id, 'system', 'event', 'ai_unavailable');
    return { ok: true as const };
  });

export const sendSupportImage = createServerFn({ method: 'POST' })
  .validator((input: unknown) => supportImage.parse(input))
  .handler(async ({ data }) => {
    const ticket = await loadSupportTicket(data.ticketId, data.secret);
    if (!ticket || ticket.status === 'closed') return { ok: false as const, error: 'closed' as const };
    if (ticket.images >= SUPPORT_MAX_IMAGES || !(await allowAction(`support-image:${ticket.id}`, 4, 60))) return { ok: false as const, error: 'limit' as const };
    const bytes = Buffer.from(data.image.slice('data:image/jpeg;base64,'.length), 'base64');
    if (bytes.length < 100 || bytes.length > 700_000 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return { ok: false as const, error: 'invalid' as const };
    const db = await supportDb();
    const path = `${ticket.id}/${randomUUID()}.jpg`;
    const uploaded = await db.storage.from('support-chat').upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
    if (uploaded.error) throw new Error('Support unavailable');
    await db.from('support_tickets').update({ images: ticket.images + 1 }).eq('id', ticket.id);
    await addSupportMessage(ticket.id, 'user', 'image', '', path);
    return { ok: true as const };
  });

export const requestSupportHuman = createServerFn({ method: 'POST' })
  .validator((input: unknown) => supportKey.parse(input))
  .handler(async ({ data }) => {
    const ticket = await loadSupportTicket(data.ticketId, data.secret);
    if (!ticket) return { ok: false as const };
    const db = await supportDb();
    const moved = await db.from('support_tickets').update({ status: 'waiting', updated_at: new Date().toISOString() }).eq('id', ticket.id).eq('status', 'ai').select('id');
    if (moved.error) throw new Error('Support unavailable');
    if (moved.data.length) await addSupportMessage(ticket.id, 'system', 'event', 'human_requested');
    return { ok: true as const };
  });

/** Public: the code from the administrator, used once within its minute, sets a new password. */
export const completeSupportRecovery = createServerFn({ method: 'POST' })
  .validator((input: unknown) => supportRecovery.parse(input))
  .handler(async ({ data }) => {
    if (data.password.length < 6) return { ok: false as const, error: 'weak_password' as const };
    if (!/^\d{6}$/.test(data.code)) return { ok: false as const, error: 'bad_code' as const };
    if (!(await allowAction(`support-code:${data.ticketId}`, 8, 600)) || !(await allowAction(`support-code-ip:${callerKey()}`, 20, 600))) return { ok: false as const, error: 'limit' as const };
    const db = await supportDb();
    const consumed = await db.rpc('support_consume_code', { _ticket: data.ticketId, _secret: supportHash(data.secret), _code: data.code });
    if (consumed.error) throw new Error('Support unavailable');
    const result = consumed.data as { userId?: string; uid?: string; expiresAt?: string; error?: string } | null;
    if (!result?.userId || !result.uid) return { ok: false as const, error: result?.error === 'bad_code' ? ('bad_code' as const) : ('expired' as const) };
    const updated = await db.auth.admin.updateUserById(result.userId, { password: data.password });
    if (updated.error) {
      console.error('Support recovery password rejected', updated.error.code ?? updated.error.status);
      // The code stays usable until the end of its own minute so the player can pick another password.
      if (result.expiresAt) await db.from('support_tickets').update({ code: data.code }).eq('id', data.ticketId).is('code', null).eq('code_expires_at', result.expiresAt).neq('status', 'closed');
      return { ok: false as const, error: 'weak_password' as const };
    }
    await db.from('support_tickets').update({ status: 'closed', code_expires_at: null, updated_at: new Date().toISOString() }).eq('id', data.ticketId);
    await addSupportMessage(data.ticketId, 'system', 'event', 'recovered');
    return { ok: true as const, uid: result.uid };
  });

// ---------- Administrator ----------

export const adminListSupport = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const db = await supportDb();
    const dayAgo = new Date(Date.now() - 24 * 3600_000).toISOString();
    const result = await db.from('support_tickets').select('id, ff_uid, nickname, user_id, status, lang, updated_at')
      .or(`status.neq.closed,updated_at.gte.${dayAgo}`).order('updated_at', { ascending: false }).limit(100);
    if (result.error) throw new Error('Support unavailable');
    return result.data.map((row) => ({ id: row.id, ffUid: row.ff_uid, nickname: row.nickname, hasAccount: !!row.user_id, status: row.status as SupportStatus, lang: row.lang, updatedAt: row.updated_at }));
  });

export const adminReadSupport = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => supportAdminId.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const ticket = await loadSupportTicketForAdmin(data.id);
    if (!ticket) return null;
    return {
      id: ticket.id, ffUid: ticket.ff_uid, nickname: ticket.nickname, hasAccount: !!ticket.user_id, status: ticket.status as SupportStatus,
      codeSecondsLeft: ticket.code ? supportCodeSeconds(ticket.code_expires_at) : 0,
      messages: await supportMessages(ticket.id),
    };
  });

async function joinAsHuman(id: string, adminId: string) {
  const db = await supportDb();
  const joined = await db.from('support_tickets').update({ status: 'human', admin_id: adminId, updated_at: new Date().toISOString() }).eq('id', id).in('status', ['ai', 'waiting']).select('id');
  if (joined.error) throw new Error('Support unavailable');
  if (joined.data.length) await addSupportMessage(id, 'system', 'event', 'human_joined');
}

export const adminJoinSupport = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => supportAdminId.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    await joinAsHuman(data.id, context.userId);
    return { ok: true as const };
  });

export const adminSendSupport = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => supportAdminText.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const ticket = await loadSupportTicketForAdmin(data.id);
    if (!ticket || ticket.status === 'closed') return { ok: false as const };
    await joinAsHuman(data.id, context.userId);
    await addSupportMessage(data.id, 'admin', 'text', data.body);
    return { ok: true as const };
  });

/** Sends a 6-digit recovery code into the conversation; it stops working after 60 seconds. */
export const adminSendSupportCode = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => supportAdminId.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await supportDb();
    const issued = await db.rpc('support_issue_code', { _ticket: data.id, _admin: context.userId, _code: String(randomInt(100000, 1000000)) });
    if (issued.error) throw new Error('Support unavailable');
    if (!issued.data) return { ok: false as const };
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'support_code', target: data.id, details: null });
    return { ok: true as const };
  });

export const adminCloseSupport = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => supportAdminId.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await supportDb();
    const closed = await db.from('support_tickets').update({ status: 'closed', code: null, code_expires_at: null, updated_at: new Date().toISOString() }).eq('id', data.id).neq('status', 'closed').select('id');
    if (closed.error) throw new Error('Support unavailable');
    if (closed.data.length) await addSupportMessage(data.id, 'system', 'event', 'closed');
    return { ok: true as const };
  });
