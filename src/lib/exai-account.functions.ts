import { createServerFn } from '@tanstack/react-start';
import { getRequest, setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import { allowAction } from './rate-limit.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { accountFromRequest, appCookie, appProof, endSession, sessionCookie } from './exai-account.server';
import { ACCOUNT_CHATS_SHOWN, ACCOUNT_TEXT_MAX, ACCOUNT_VOICE_DAILY, ACCOUNT_VOICE_TOTAL_DAILY, ACCOUNT_VOICE_TURNS, chatTitle, type AccountChat, type AccountInfo, type AccountLine } from './exai-account';
import { guestShortKey } from './guest-translate';
import { isTranslateLang, type TranslateLang } from './ex-ai-translate';
import { ROOM_CREATE_DAILY, ROOM_WAIT_MS } from './translate-room';

const DAY = 86400;
const idInput = (value: unknown) => z.object({ id: z.string().uuid() }).parse(value);
const lang = z.custom<TranslateLang>(isTranslateLang);

async function admin() {
  return (await import('@/integrations/supabase/client.server')).supabaseAdmin;
}

/** Who is signed in to EX AI on this phone, if anyone. */
export const exaiMe = createServerFn({ method: 'GET' })
  .handler(async (): Promise<{ account: AccountInfo | null }> => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const account = await accountFromRequest(getRequest());
    return { account: account ? { email: account.email, name: account.name, picture: account.picture } : null };
  });

/**
 * Called by the page inside the EX AI app before it offers Google sign-in: leaves a secret in
 * that page only and returns its fingerprint, which the sign-in carries so the returned code
 * works on this phone alone.
 */
export const exaiAppStart = createServerFn({ method: 'POST' })
  .handler(async (): Promise<{ proof: string }> => {
    const made = await appProof();
    setResponseHeader('Set-Cookie', appCookie(made.verifier));
    return { proof: made.challenge };
  });

export const exaiSignOut = createServerFn({ method: 'POST' })
  .handler(async (): Promise<{ ok: true }> => {
    await endSession(getRequest());
    setResponseHeader('Set-Cookie', sessionCookie(null));
    return { ok: true };
  });

/** Removes the EX AI account with its conversations. Game accounts are a different thing and stay untouched. */
export const exaiDeleteAccount = createServerFn({ method: 'POST' })
  .handler(async (): Promise<{ ok: boolean }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { ok: false };
    const db = await admin();
    const { error } = await db.from('exai_accounts').delete().eq('id', account.id);
    if (error) return { ok: false };
    setResponseHeader('Set-Cookie', sessionCookie(null));
    return { ok: true };
  });

export const exaiChats = createServerFn({ method: 'GET' })
  .handler(async (): Promise<{ chats: AccountChat[] }> => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const account = await accountFromRequest(getRequest());
    if (!account) return { chats: [] };
    const db = await admin();
    const { data } = await db.from('exai_chats').select('id, title, updated_at').eq('account_id', account.id).order('updated_at', { ascending: false }).order('id', { ascending: true }).limit(ACCOUNT_CHATS_SHOWN);
    return { chats: (data ?? []).map((row) => ({ id: row.id, title: row.title, updatedAt: row.updated_at })) };
  });

export const exaiChat = createServerFn({ method: 'POST' }).validator(idInput)
  .handler(async ({ data }): Promise<{ lines: AccountLine[] } | { error: 'missing' }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { error: 'missing' };
    const db = await admin();
    const { data: chat } = await db.from('exai_chats').select('id').eq('id', data.id).eq('account_id', account.id).maybeSingle();
    if (!chat) return { error: 'missing' };
    const { data: rows } = await db.from('exai_messages').select('id, role, body').eq('chat_id', chat.id).order('created_at', { ascending: false }).order('id', { ascending: true }).limit(200);
    return { lines: (rows ?? []).reverse().map((row) => ({ id: row.id, role: row.role === 'assistant' ? 'assistant' : 'user', text: row.body })) };
  });

export const exaiDeleteChat = createServerFn({ method: 'POST' }).validator(idInput)
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { ok: false };
    const db = await admin();
    const { error } = await db.from('exai_chats').delete().eq('id', data.id).eq('account_id', account.id);
    return { ok: !error };
  });

/** Keeps what was said in a voice conversation in the account's own chat; nothing is spent here. */
export const exaiSaveVoice = createServerFn({ method: 'POST' })
  .validator((value: unknown) => z.object({
    chatId: z.string().uuid().nullable(),
    turns: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().trim().min(1).max(ACCOUNT_TEXT_MAX * 2) })).min(1).max(ACCOUNT_VOICE_TURNS),
  }).parse(value))
  .handler(async ({ data }): Promise<{ chatId: string } | { error: 'failed' }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { error: 'failed' };
    if (!(await allowAction(`exai-account-save:${account.id}`, 60, DAY))) return { error: 'failed' };
    const db = await admin();
    let chatId = data.chatId;
    if (chatId) {
      const { data: chat } = await db.from('exai_chats').select('id').eq('id', chatId).eq('account_id', account.id).maybeSingle();
      if (!chat) return { error: 'failed' };
    } else {
      const { data: chat } = await db.from('exai_chats').insert({ account_id: account.id, title: chatTitle(data.turns[0]?.text ?? '') }).select('id').single();
      if (!chat) return { error: 'failed' };
      chatId = chat.id;
    }
    const start = Date.now();
    // Each line gets its own moment so the conversation reads back in the order it was spoken.
    const { error } = await db.from('exai_messages').insert(data.turns.map((turn, index) => ({ chat_id: chatId, role: turn.role, body: turn.text, created_at: new Date(start + index).toISOString() })));
    if (error) return { error: 'failed' };
    await db.from('exai_chats').update({ updated_at: new Date().toISOString() }).eq('id', chatId);
    return { chatId };
  });

type Ticket = { token: string } | { error: 'closed' | 'credits' | 'limit' | 'failed' };

/**
 * A 60-second single-use ticket for the spoken conversation or the translator. It is a guest
 * ticket: the call never reads a game account's chats and never runs the tools that save into one.
 */
export const prepareExaiVoice = createServerFn({ method: 'POST' })
  .handler(async (): Promise<Ticket> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { error: 'closed' };
    if (await aiCreditsPaused()) return { error: 'credits' };
    if (!(await allowAction(`exai-account-voice:${account.id}`, ACCOUNT_VOICE_DAILY, DAY))) return { error: 'limit' };
    if (!(await allowAction('exai-account-voice:all', ACCOUNT_VOICE_TOTAL_DAILY, DAY))) return { error: 'limit' };
    const db = await admin();
    // Voice tickets are booked on the owner's account, the same one the account-free link uses.
    const { data: link } = await db.from('guest_translate_link').select('owner_id').eq('id', 1).maybeSingle();
    if (!link?.owner_id) return { error: 'failed' };
    const { data: ticket, error } = await db.from('ai_voice_tickets')
      .insert({ user_id: link.owner_id, guest: true, expires_at: new Date(Date.now() + 60000).toISOString() }).select('token').single();
    if (error || !ticket) return { error: 'failed' };
    return { token: ticket.token };
  });

/** A code for the person the account holder wants to talk with; entering it stays bound by the owner's link switch. */
export const createExaiTranslateRoom = createServerFn({ method: 'POST' })
  .validator((value: unknown) => z.object({ mine: lang, theirs: lang }).refine((pair) => pair.mine !== pair.theirs).parse(value))
  .handler(async ({ data }): Promise<{ code: string; secret: string } | { error: 'closed' | 'limit' | 'failed' }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { error: 'closed' };
    const db = await admin();
    const { data: link } = await db.from('guest_translate_link').select('key, enabled, owner_id').eq('id', 1).maybeSingle();
    if (!guestShortKey(link)) return { error: 'closed' };
    if (!(await allowAction(`translate-room:exai:${account.id}`, ROOM_CREATE_DAILY, DAY))) return { error: 'limit' };
    await db.from('translate_rooms').delete().lt('expires_at', new Date().toISOString());
    const span = 900000, limit = Math.floor(0x100000000 / span) * span;
    for (let attempt = 0; attempt < 5; attempt++) {
      let value = 0;
      do { value = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0; } while (value >= limit);
      const { data: room, error } = await db.from('translate_rooms')
        .insert({ code: String(100000 + (value % span)), host_id: null, host_lang: data.mine, guest_lang: data.theirs, expires_at: new Date(Date.now() + ROOM_WAIT_MS).toISOString() })
        .select('code, secret').single();
      if (room) return { code: room.code, secret: room.secret };
      if (error?.code !== '23505') break;
    }
    return { error: 'failed' };
  });
