import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { applyDraughtsMove, initialDraughts, type DraughtsState } from './draughts-rules';
import type { Json } from '@/integrations/supabase/types';
const roomInput = z.object({ room: z.string().uuid() });
export const draughtsAction = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((v: unknown) => z.object({ action: z.enum(['match','accept','invite','ready','chat','draw','leave']), room: z.string().uuid().optional(), target: z.string().uuid().optional(), body: z.string().max(1000).optional() }).parse(v))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc('draughts_action', { _action: data.action, ...(data.room ? {_room:data.room}:{}), ...(data.target ? {_target:data.target}:{}), ...(data.body !== undefined ? {_body:data.body}:{}) });
    if (error || !id) { console.error('draughts action failed',error?.code,error?.message); throw new Error('EX GAMING: acțiunea nu este disponibilă / действие недоступно'); }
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
  .handler(async ({ data, context }) => {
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
    if(result.error) throw new Error('EX GAMING: mutarea nu s-a confirmat / ход не подтверждён');
    return {ok:result.data === true};
  });
export const myDraughts = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  const {data,error}=await context.supabase.from('draughts_members').select('room_id,role,status,draughts_rooms(id,status,winner_id,result,created_at)').eq('user_id',context.userId).order('joined_at',{ascending:false}).limit(30);
  if(error) throw Error('EX GAMING: istoricul nu este disponibil / история недоступна');
  return data ?? [];
});