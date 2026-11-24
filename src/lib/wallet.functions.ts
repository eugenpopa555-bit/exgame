import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
export const readWallet = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  const [wallet,prizes,withdrawals,ledger]=await Promise.all([
    context.supabase.from('prize_wallets').select('balance').eq('user_id',context.userId).maybeSingle(),
    context.supabase.from('game_prizes').select('id,game,diamonds,prize_label,created_at').eq('user_id',context.userId).eq('status','pending').eq('wallet_banked',false).order('created_at',{ascending:false}).limit(100),
    context.supabase.from('prize_withdrawals').select('*').eq('user_id',context.userId).order('created_at',{ascending:false}).limit(50),
    context.supabase.from('prize_wallet_ledger').select('id,amount,kind,created_at').eq('user_id',context.userId).order('created_at',{ascending:false}).limit(50),
  ]);
  if(wallet.error||prizes.error||withdrawals.error||ledger.error) throw Error('EX GAMING: portofel indisponibil / кошелёк недоступен');
  return {balance:wallet.data?.balance ?? 0,prizes:(prizes.data ?? []).filter(p=>!p.prize_label&&p.game!=='piano-tiles'),vouchers:(prizes.data ?? []).filter(p=>!!p.prize_label),withdrawals:withdrawals.data??[],ledger:ledger.data??[]};
});
export const bankPrize = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).validator((v:unknown)=>z.object({prize:z.string().uuid()}).parse(v)).handler(async({data,context})=>{
  const {error}=await context.supabase.rpc('wallet_bank',{_prize:data.prize}); if(error) throw Error('Premiul a fost deja trimis sau este în livrare / Приз уже отправлен или доставляется'); return {ok:true};
});
export const withdrawWallet = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).validator((v:unknown)=>z.object({amount:z.union([z.literal(500),z.literal(1000),z.literal(1500),z.literal(2000),z.literal(2500),z.literal(6000)]),uid:z.string().min(1),key:z.string().uuid()}).parse(v)).handler(async({data,context})=>{
  const {data:id,error}=await context.supabase.rpc('wallet_withdraw',{_amount:data.amount,_uid:data.uid,_key:data.key}); if(error||!id) throw Error('Verifică soldul și contul Free Fire / Проверь баланс и аккаунт Free Fire'); return {id};
});
export const adminWithdrawals = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  const role=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'superadmin'}); if(role.data!==true) throw Error('Forbidden');
  const {data,error}=await context.supabase.from('prize_withdrawals').select('*').order('created_at',{ascending:false}).limit(200); if(error) throw Error('Cererile nu sunt disponibile / Заявки недоступны');return data??[];
});
export const decideWithdrawal = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).validator((v:unknown)=>z.object({id:z.string().uuid(),action:z.enum(['claim','complete','reject']),reference:z.string().max(200).default('')}).parse(v)).handler(async({data,context})=>{
  const result=await context.supabase.rpc('wallet_decide',{_id:data.id,_action:data.action,_reference:data.reference}); if(result.error||!result.data) throw Error('Cererea s-a schimbat; verifică lista / Заявка изменилась');return {ok:true};
});