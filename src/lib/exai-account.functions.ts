import { createServerFn } from '@tanstack/react-start';
import { getRequest, setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import { allowAction } from './rate-limit.server';
import { allowUsage } from './ex-ai-limits.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { accountFromRequest, appCookie, appProof, endSession, sessionCookie } from './exai-account.server';
import { readCookie, ACCOUNT_CHATS_SHOWN, ACCOUNT_TEXT_MAX, ACCOUNT_VOICE_DAILY, ACCOUNT_VOICE_TOTAL_DAILY, ACCOUNT_VOICE_TURNS, chatTitle, type AccountChat, type AccountInfo, type AccountLine } from './exai-account';
import { guestShortKey } from './guest-translate';
import { videoMessagePath } from './ex-video';
import { filmMessagePaths } from './ex-film';
import { AI_BUCKET, ownsPath, parseAttachments, type AiAttachment } from './ex-ai';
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
    const request=getRequest(),account=await accountFromRequest(request);
    const device=readCookie(request.headers.get('cookie'),'exai_calendar_device');
    if(account&&device&&/^[0-9a-f-]{36}$/.test(device)){const db=await admin();const {error}=await db.from('exai_calendar_devices').delete().eq('id',device).eq('account_id',account.id);if(error)throw new Error('Could not disable reminders');}
    await endSession(request);
    setResponseHeader('Set-Cookie', sessionCookie(null));
    return { ok: true };
  });

/** Removes the EX AI account with its conversations. Game accounts are a different thing and stay untouched. */
export const exaiDeleteAccount = createServerFn({ method: 'POST' })
  .handler(async (): Promise<{ ok: boolean }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { ok: false };
    const db = await admin();
    // Delete catalog originals in bounded batches before the account cascade.
    for (;;) {
      const { data: media, error: listed } = await db.from('exai_media_files').select('id,path').eq('account_id', account.id).limit(100);
      if (listed) return { ok: false };
      if (!media?.length) break;
      const { error: removed } = await db.storage.from(AI_BUCKET).remove(media.map((m) => m.path));
      if (removed) return { ok: false };
      const { error: cleared } = await db.from('exai_media_files').delete().eq('account_id', account.id).in('id', media.map((m) => m.id));
      if (cleared) return { ok: false };
    }
    const { error } = await db.from('exai_accounts').delete().eq('id', account.id);
    if (error) return { ok: false };
    // The account's photos, files and pictures go with it.
    const { data: files } = await db.storage.from(AI_BUCKET).list(account.id, { limit: 1000 });
    if (files?.length) await db.storage.from(AI_BUCKET).remove(files.map((file) => `${account.id}/${file.name}`));
    setResponseHeader('Set-Cookie', sessionCookie(null));
    return { ok: true };
  });

export const exaiChats = createServerFn({ method: 'GET' })
  .handler(async (): Promise<{ chats: AccountChat[] }> => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const account = await accountFromRequest(getRequest());
    if (!account) return { chats: [] };
    const db = await admin();
    const { data } = await db.from('exai_chats').select('id, title, updated_at, pinned, archived').eq('account_id', account.id).order('updated_at', { ascending: false }).order('id', { ascending: true }).limit(ACCOUNT_CHATS_SHOWN);
    return { chats: (data ?? []).map((row) => ({ id: row.id, title: row.title, updatedAt: row.updated_at, pinned: row.pinned, archived: row.archived })) };
  });

export const exaiChat = createServerFn({ method: 'POST' }).validator(idInput)
  .handler(async ({ data }): Promise<{ lines: AccountLine[] } | { error: 'missing' }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { error: 'missing' };
    const db = await admin();
    const { data: chat } = await db.from('exai_chats').select('id').eq('id', data.id).eq('account_id', account.id).maybeSingle();
    if (!chat) return { error: 'missing' };
    const { data: rows } = await db.from('exai_messages').select('id, role, body, attachments, liked').eq('chat_id', chat.id).order('created_at', { ascending: false }).order('id', { ascending: true }).limit(200);
    return { lines: (rows ?? []).reverse().map((row) => ({ id: row.id, role: row.role === 'assistant' ? 'assistant' : 'user', text: row.body, attachments: parseAttachments(row.attachments, account.id), liked: row.liked })) };
  });

export const exaiDeleteChat = createServerFn({ method: 'POST' }).validator(idInput)
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { ok: false };
    const db = await admin();
    const { data: chat } = await db.from('exai_chats').select('id').eq('id', data.id).eq('account_id', account.id).maybeSingle();
    if (!chat) return { ok: false };
    const { data: rows } = await db.from('exai_messages').select('id, body, attachments').eq('chat_id', chat.id);
    const { error } = await db.from('exai_chats').delete().eq('id', chat.id).eq('account_id', account.id);
    if (error) return { ok: false };
    const paths = (rows ?? []).flatMap((row) => { const video = videoMessagePath(account.id, row); return [...parseAttachments(row.attachments, account.id).map((file) => file.path), ...(video ? [video] : [])]; });
    // Film sequences are never catalogued, so they are removed directly, in small batches.
    const scenes = (rows ?? []).flatMap((row) => filmMessagePaths(account.id, row));
    for (let i = 0; i < scenes.length; i += 60) await db.storage.from(AI_BUCKET).remove(scenes.slice(i, i + 60));
    // Catalog files survive deletion of their originating chat; the catalog FK becomes null.
    if (paths.length) {
      const { data: kept } = await db.from('exai_media_files').select('path').eq('account_id', account.id).in('path', paths).is('deleted_at', null);
      const retained = new Set((kept ?? []).map((f) => f.path));
      const unused = paths.filter((p) => !retained.has(p));
      if (unused.length) await db.storage.from(AI_BUCKET).remove(unused);
    }
    return { ok: true };
  });

/** Pin, archive or rename one of the account's own conversations. */
export const exaiUpdateChat = createServerFn({ method: 'POST' })
  .validator((value: unknown) => z.object({ id: z.string().uuid(), pinned: z.boolean().optional(), archived: z.boolean().optional(), title: z.string().trim().min(1).max(120).optional() }).parse(value))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { ok: false };
    const patch = { ...(data.pinned === undefined ? {} : { pinned: data.pinned }), ...(data.archived === undefined ? {} : { archived: data.archived }), ...(data.title === undefined ? {} : { title: data.title }) };
    if (!Object.keys(patch).length) return { ok: false };
    const db = await admin();
    const { data: rows, error } = await db.from('exai_chats').update(patch).eq('id', data.id).eq('account_id', account.id).select('id');
    return { ok: !error && !!rows?.length };
  });

/** The heart under an answer, kept only for an answer in one of the account's own conversations. */
export const exaiLike = createServerFn({ method: 'POST' })
  .validator((value: unknown) => z.object({ id: z.string().uuid(), liked: z.boolean() }).parse(value))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { ok: false };
    const db = await admin();
    const { data: message } = await db.from('exai_messages').select('id, chat_id').eq('id', data.id).eq('role', 'assistant').maybeSingle();
    if (!message) return { ok: false };
    const { data: chat } = await db.from('exai_chats').select('id').eq('id', message.chat_id).eq('account_id', account.id).maybeSingle();
    if (!chat) return { ok: false };
    const { error } = await db.from('exai_messages').update({ liked: data.liked }).eq('id', message.id);
    return { ok: !error };
  });

/** A one-hour address for a photo, file or picture in the account's own folder; other folders are refused. */
export const exaiFileUrl = createServerFn({ method: 'POST' })
  .validator((value: unknown) => z.object({ path: z.string().min(1).max(200) }).parse(value))
  .handler(async ({ data }): Promise<{ url: string | null }> => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const account = await accountFromRequest(getRequest());
    if (!account || !ownsPath(account.id, data.path)) return { url: null };
    const db = await admin();
    // An unsaved generated picture is never readable past its 24-hour term.
    const { imageLinkSeconds } = await import('./exai-image-expiry.server');
    let seconds = 0;
    try { seconds = await imageLinkSeconds(account.id, data.path, 3600); } catch { return { url: null }; }
    if (!seconds) return { url: null };
    const { data: link } = await db.storage.from(AI_BUCKET).createSignedUrl(data.path, seconds);
    return { url: link?.signedUrl ?? null };
  });

/** The 24-hour term of the account's own generated pictures shown in a conversation. */
export const exaiImageState = createServerFn({ method: 'POST' })
  .validator((value: unknown) => z.object({ paths: z.array(z.string().min(1).max(200)).min(1).max(40) }).parse(value))
  .handler(async ({ data }): Promise<{ images: import('./exai-image-expiry').ImageState[] }> => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const account = await accountFromRequest(getRequest());
    if (!account) return { images: [] };
    const { imageStates } = await import('./exai-image-expiry.server');
    return { images: await imageStates(account.id, data.paths) };
  });

/** "Save": keeps the account's own generated picture permanently in its media library, as the same file. */
export const exaiImageKeep = createServerFn({ method: 'POST' })
  .validator((value: unknown) => z.object({ path: z.string().min(1).max(200) }).parse(value))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { ok: false };
    const { keepImage } = await import('./exai-image-expiry.server');
    return { ok: await keepImage(account.id, data.path) };
  });

/** Pictures EX AI made in the account's conversations, newest first. */
export const exaiGallery = createServerFn({ method: 'GET' })
  .handler(async (): Promise<{ images: AiAttachment[] }> => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const account = await accountFromRequest(getRequest());
    if (!account) return { images: [] };
    const db = await admin();
    const { data: chats } = await db.from('exai_chats').select('id').eq('account_id', account.id).order('updated_at', { ascending: false }).limit(ACCOUNT_CHATS_SHOWN);
    const ids = (chats ?? []).map((chat) => chat.id);
    if (!ids.length) return { images: [] };
    const { data: rows } = await db.from('exai_messages').select('attachments').in('chat_id', ids).eq('role', 'assistant').neq('attachments', '[]').order('created_at', { ascending: false }).limit(200);
    return { images: (rows ?? []).flatMap((row) => parseAttachments(row.attachments, account.id).filter((file) => file.generated)) };
  });

/** Keeps what was said in a voice conversation in the account's own chat; nothing is spent here. */
export const exaiSaveVoice = createServerFn({ method: 'POST' })
  .validator((value: unknown) => z.object({
    chatId: z.string().uuid().nullable(),
    timezone:z.string().max(80).optional(), lang:z.enum(['ro','ru','en']).default('ro'),
    turns: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().trim().min(1).max(ACCOUNT_TEXT_MAX * 2) })).min(1).max(ACCOUNT_VOICE_TURNS),
  }).parse(value))
  .handler(async ({ data }): Promise<{ chatId: string; calendarMessages?:{id:string;body:string}[] } | { error: 'failed' }> => {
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
    const { data:savedTurns, error } = await db.from('exai_messages').insert(data.turns.map((turn, index) => ({ chat_id: chatId, role: turn.role, body: turn.text, created_at: new Date(start + index).toISOString() }))).select('id,role,body,created_at');
    if (error) return { error: 'failed' };
    await db.from('exai_chats').update({ updated_at: new Date().toISOString() }).eq('id', chatId);
    const calendarMessages:{id:string;body:string}[]=[];
    const {reminderRequest,validTimezone}=await import('./exai-calendar');
    if(data.timezone && validTimezone(data.timezone) && !(await aiCreditsPaused())) {
      const turns=(savedTurns??[]).sort((a,b)=>a.created_at.localeCompare(b.created_at));
      for(const turn of turns.filter(t=>t.role==='user'&&reminderRequest(t.body)).slice(0,3)) {
        try {const {interpretCalendar}=await import('./exai-calendar.server');const body=await interpretCalendar(account.id,turn.body,[],data.timezone,data.lang,turn.id);const r=await db.from('exai_messages').insert({chat_id:chatId,role:'assistant',body}).select('id').single();if(r.data)calendarMessages.push({id:r.data.id,body});}catch{console.error('EX AI spoken reminder not saved');}
      }
    }
    return { chatId, calendarMessages };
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
    if (!(await allowUsage(`exai-account-voice:${account.id}`, ACCOUNT_VOICE_DAILY, DAY))) return { error: 'limit' };
    if (!(await allowUsage('exai-account-voice:all', ACCOUNT_VOICE_TOTAL_DAILY, DAY))) return { error: 'limit' };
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
