import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { allowAction, callerKey } from './rate-limit.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { GUEST_PER_VISITOR_DAILY, guestLinkOpen, guestShortKey } from './guest-translate';
import { isTranslateLang, type TranslateLang } from './ex-ai-translate';
import { ROOM_CODE_PATTERN, ROOM_CREATE_DAILY, ROOM_JOIN_TRIES, ROOM_LIVE_MS, ROOM_WAIT_MS, normalizeRoomCode, roomJoinable } from './translate-room';

const DAY = 86400;
const lang = z.custom<TranslateLang>(isTranslateLang);
const pairInput = z.object({ mine: lang, theirs: lang }).refine((pair) => pair.mine !== pair.theirs);

type Created = { code: string; secret: string } | { error: 'closed' | 'limit' | 'failed' };

async function admin() {
  return (await import('@/integrations/supabase/client.server')).supabaseAdmin;
}

function randomCode() {
  const span = 900000;
  const limit = Math.floor(0x100000000 / span) * span;
  for (;;) {
    const value = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
    if (value < limit) return String(100000 + (value % span));
  }
}

async function createRoom(hostId: string | null, mine: TranslateLang, theirs: TranslateLang): Promise<Created> {
  const db = await admin();
  await db.from('translate_rooms').delete().lt('expires_at', new Date().toISOString());
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await db.from('translate_rooms')
      .insert({ code: randomCode(), host_id: hostId, host_lang: mine, guest_lang: theirs, expires_at: new Date(Date.now() + ROOM_WAIT_MS).toISOString() })
      .select('code, secret').single();
    if (data) return { code: data.code, secret: data.secret };
    if (error?.code !== '23505') break;
  }
  return { error: 'failed' };
}

/** A signed-in player asks for a code to give to the person they want to talk with. */
export const createTranslateRoom = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => pairInput.parse(value))
  .handler(async ({ data, context }): Promise<Created> => {
    const db = await admin();
    const { data: profile } = await db.from('profiles').select('banned').eq('id', context.userId).maybeSingle();
    if (!profile || profile.banned) return { error: 'failed' };
    // The person who enters has no account, so the code works only while the owner allows account-free use.
    const { data: link } = await db.from('guest_translate_link').select('key, enabled, owner_id').eq('id', 1).maybeSingle();
    if (!guestShortKey(link)) return { error: 'closed' };
    if (!(await allowAction(`translate-room:${context.userId}`, ROOM_CREATE_DAILY, DAY))) return { error: 'limit' };
    return createRoom(context.userId, data.mine, data.theirs);
  });

/** The same from the account-free translator page, which proves itself with the link key. */
export const createGuestTranslateRoom = createServerFn({ method: 'POST' })
  .validator((value: unknown) => z.object({ key: z.string().max(60), pair: pairInput }).parse(value))
  .handler(async ({ data }): Promise<Created> => {
    const db = await admin();
    const { data: link } = await db.from('guest_translate_link').select('key, enabled, owner_id').eq('id', 1).maybeSingle();
    if (!guestLinkOpen(link, data.key)) return { error: 'closed' };
    if (!(await allowAction(`translate-room:ip:${callerKey()}`, ROOM_CREATE_DAILY, DAY))) return { error: 'limit' };
    return createRoom(null, data.pair.mine, data.pair.theirs);
  });

/** Only the phone that created the code can ask whether the other person has entered. */
export const translateRoomStatus = createServerFn({ method: 'POST' })
  .validator((value: unknown) => z.object({ code: z.string().regex(ROOM_CODE_PATTERN), secret: z.string().uuid() }).parse(value))
  .handler(async ({ data }): Promise<{ alive: boolean; joined: boolean }> => {
    const db = await admin();
    const { data: row } = await db.from('translate_rooms').select('joined_at, expires_at').eq('code', data.code).eq('secret', data.secret).maybeSingle();
    if (!roomJoinable(row, Date.now())) return { alive: false, joined: false };
    return { alive: true, joined: row.joined_at !== null };
  });

type Joined = { token: string; mine: TranslateLang; theirs: TranslateLang } | { error: 'code' | 'tries' | 'closed' | 'credits' | 'limit' | 'failed' };

/**
 * A person without an account enters with the code. Guessing is bounded per network, and the
 * call it starts is a guest one: it counts against the owner's daily number of starts.
 */
export const joinTranslateRoom = createServerFn({ method: 'POST' })
  .validator((value: unknown) => z.object({ code: z.string().max(20) }).parse(value))
  .handler(async ({ data }): Promise<Joined> => {
    const visitor = callerKey();
    if (!(await allowAction(`translate-room-join:${visitor}`, ROOM_JOIN_TRIES, 600))) return { error: 'tries' };
    const code = normalizeRoomCode(data.code);
    if (!code) return { error: 'code' };
    const db = await admin();
    const { data: room } = await db.from('translate_rooms').select('host_lang, guest_lang, expires_at').eq('code', code).maybeSingle();
    if (!roomJoinable(room, Date.now()) || !isTranslateLang(room.host_lang) || !isTranslateLang(room.guest_lang)) return { error: 'code' };
    const { data: link } = await db.from('guest_translate_link').select('key, enabled, owner_id, daily_limit').eq('id', 1).maybeSingle();
    if (!link || !guestShortKey(link) || !link.owner_id) return { error: 'closed' };
    if (await aiCreditsPaused()) return { error: 'credits' };
    if (!(await allowAction(`translate-room-start:${visitor}`, GUEST_PER_VISITOR_DAILY, DAY))) return { error: 'limit' };
    if (!(await allowAction('ai-translate-guest:all', link.daily_limit, DAY))) return { error: 'limit' };
    const { data: ticket, error } = await db.from('ai_voice_tickets')
      .insert({ user_id: link.owner_id, guest: true, expires_at: new Date(Date.now() + 60000).toISOString() }).select('token').single();
    if (error || !ticket) return { error: 'failed' };
    await db.from('translate_rooms').update({ joined_at: new Date().toISOString(), expires_at: new Date(Date.now() + ROOM_LIVE_MS).toISOString() }).eq('code', code);
    // The visitor's own language is the one the host chose for "their language".
    return { token: ticket.token, mine: room.guest_lang, theirs: room.host_lang };
  });
