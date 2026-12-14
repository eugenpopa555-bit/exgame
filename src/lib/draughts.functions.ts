import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { applyDraughtsMove, initialDraughts, type DraughtsState } from './draughts-rules';
import type { Json } from '@/integrations/supabase/types';
const roomInput = z.object({ room: z.string().uuid() });
export const draughtsAction = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((v: unknown) => z.object({ action: z.enum(['match','accept','invite','invite-player','ready','chat','draw','leave']), room: z.string().uuid().optional(), target: z.string().uuid().optional(), body: z.string().max(1000).optional() }).parse(v))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc('draughts_action', { _action: data.action, ...(data.room ? {_room:data.room}:{}), ...(data.target ? {_target:data.target}:{}), ...(data.body !== undefined ? {_body:data.body}:{}) });
    if (error || !id) {
      console.error('draughts action failed',error?.code,error?.message);
      const messages: Record<string, string> = {
        'Players full': 'Locul adversarului nu mai este disponibil / Место соперника уже занято',
        'Spectators full': 'Sunt deja 30 de spectatori / Уже 30 зрителей',
        'No invitation': 'Invitația sau camera nu mai este disponibilă / Приглашение или комната уже недоступны',
        'Already playing': 'Părăsește meciul tău înainte de a accepta / Сначала выйди из своего матча',
        'Already joined': 'Jucătorul este deja în cameră; trebuie să iasă înainte de schimbarea rolului / Игрок уже в комнате; для смены роли нужно выйти',
        'Not connected': 'Invită un prieten, urmăritor sau coleg de clan / Пригласи друга, подписчика или соклановца',
      };
      throw new Error(messages[error?.message ?? ''] ?? 'EX GAMING: acțiunea nu este disponibilă / действие недоступно');
    }
    return id;
  });
export const coinMatchDraughts = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((v: unknown) => z.object({ stake: z.number().int().min(1).max(100000) }).parse(v))
  .handler(async ({ data, context }) => {
    // The database checks the caller's own coins; the stake is taken only when the game starts.
    const { data: id, error } = await context.supabase.rpc('draughts_coin_match', { _stake: data.stake });
    if (error || !id) {
      console.error('draughts coin match failed', error?.code, error?.message);
      throw new Error(error?.message === 'Not enough coins' ? 'Nu ai destule monede / Недостаточно монет' : 'EX GAMING: acțiunea nu este disponibilă / действие недоступно');
    }
    return id;
  });
export const readDraughts = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).validator((v: unknown) => roomInput.parse(v)).handler(async ({ data, context }) => {
  // Finished history is still readable to the former participant; only live rooms need a heartbeat.
  const current=await context.supabase.from('draughts_rooms').select('status').eq('id',data.room).single();
  if(current.error||!current.data) throw new Error('EX GAMING: camera nu este disponibilă / комната недоступна');
  if(current.data.status!=='finished') {
    const { error: tickError } = await context.supabase.rpc('draughts_action', { _action: 'tick', _room: data.room });
    if (tickError) throw new Error('EX GAMING: camera nu este disponibilă / комната недоступна');
  }
  const [room, members, messages] = await Promise.all([
    context.supabase.from('draughts_rooms').select('*').eq('id', data.room).single(),
    context.supabase.from('draughts_members').select('*').eq('room_id', data.room).eq('status','accepted'),
    context.supabase.from('draughts_messages').select('*').eq('room_id',data.room).order('created_at',{ascending:false}).limit(100),
  ]);
  if (room.error || !room.data || members.error || messages.error) throw new Error('EX GAMING: camera nu poate fi citită / комната недоступна');
  return { room: room.data, members: members.data ?? [], messages: (messages.data ?? []).reverse(), serverNow: Date.now() };
});
export const commitDraughts = createServerFn({ method:'POST' }).middleware([requireSupabaseAuth])
  .validator((v: unknown) => roomInput.extend({ version: z.number().int().nonnegative(), start: z.boolean().default(false), from: z.number().int().min(0).max(63).optional(), to: z.number().int().min(0).max(63).optional() }).parse(v))
  .handler(async ({ data, context }): Promise<{ ok: boolean; coins?: boolean }> => {
    const { data: room, error } = await context.supabase.from('draughts_rooms').select('*').eq('id',data.room).single();
    if (error || !room || room.version !== data.version) return { ok:false };
    let state: DraughtsState;
    if (data.start) { if (room.host_id !== context.userId || room.status !== 'waiting') return {ok:false}; state=initialDraughts(); }
    else {
      const old=room.state as unknown as DraughtsState;
      if (room.status !== 'playing' || (old.turn === 'white' ? room.host_id : room.black_id) !== context.userId || data.from === undefined || data.to === undefined) return {ok:false};
      state=applyDraughtsMove(old,data.from,data.to);
    }
    // Member/turn verified above; database repeats these checks while holding the revision lock.
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const result=await supabaseAdmin.rpc('draughts_commit',{_room:data.room,_caller:context.userId,_version:data.version,_state:state as unknown as Json,_start:data.start});
    if(result.error && /Not enough coins/.test(result.error.message)) return {ok:false,coins:true};
    if(result.error) throw new Error('EX GAMING: mutarea nu s-a confirmat / ход не подтверждён');
    return {ok:result.data === true};
  });
export const myDraughts = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  // This caller-only projection includes invitation status without granting board/chat access.
  const {data,error}=await context.supabase.rpc('draughts_my_rooms');
  if(error) throw Error('EX GAMING: istoricul nu este disponibil / история недоступна');
  return z.array(z.object({room_id:z.string().uuid(),role:z.enum(['white','black','spectator']),status:z.enum(['accepted','invited','left']),draughts_rooms:z.object({id:z.string().uuid(),status:z.enum(['waiting','playing','finished','closed']),winner_id:z.string().uuid().nullable(),result:z.string().nullable(),created_at:z.string()})})).parse(data ?? []);
});