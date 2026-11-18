import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';

export const activityStatus = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  const r = await context.supabase.rpc('activity_status');
  if(r.error) throw new Error('Activitatea nu este disponibilă');
  return r.data;
});
export const activityTick = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  const r = await context.supabase.rpc('activity_tick');
  if(r.error) throw new Error('Activitatea nu este disponibilă');
  return r.data;
});
export const claimActivity = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  const r = await context.supabase.rpc('activity_claim');
  if(r.error) throw new Error('Revendicarea nu este disponibilă');
  return r.data;
});
export const adminActivity = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  const role = await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'superadmin'});
  if(role.error || !role.data) throw new Error('Forbidden');
  const r = await context.supabase.from('activity_claims').select('*').order('requested_at',{ascending:false}).limit(200);
  if(r.error) throw new Error('Cererile nu sunt disponibile');
  return r.data;
});
export const decideActivity = createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .validator((input:unknown)=>z.object({id:z.uuid(),status:z.enum(['review','delivered','rejected']),reference:z.string().max(200)}).parse(input))
  .handler(async ({data,context})=> {
    const r=await context.supabase.rpc('activity_decide',{_id:data.id,_status:data.status,_reference:data.reference});
    if(r.error) throw new Error('Decizia nu a fost salvată');
    return {ok:true};
  });
