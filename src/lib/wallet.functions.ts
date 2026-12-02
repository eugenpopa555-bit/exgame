import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
export const readWalletPlayers = createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({query:z.string().trim().max(40).default(''),offset:z.number().int().nonnegative().default(0)}).parse(input))
  .handler(async({data,context})=>{
    const result=await context.supabase.rpc('wallet_players',{_query:data.query,_offset:data.offset});
    if(result.error) throw Error('Lista jucătorilor nu este disponibilă / Список игроков недоступен');
    return z.object({total:z.number().int().nonnegative(),nextOffset:z.number().int().nonnegative().nullable(),players:z.array(z.object({id:z.string().uuid(),uid:z.string().nullable(),nickname:z.string().nullable(),level:z.number().nullable(),region:z.string().nullable(),avatar:z.string().nullable(),totalWon:z.number().int().nonnegative()}))}).parse(result.data);
  });
export const readWallet = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  // Every eligible win goes straight into the wallet; a failed sweep leaves prizes listed for the next read.
  const swept=await context.supabase.rpc('wallet_bank_all');
  const [wallet,withdrawals,ledger]=await Promise.all([
    context.supabase.rpc('wallet_summary'),
    context.supabase.from('prize_withdrawals').select('*').eq('user_id',context.userId).order('created_at',{ascending:false}).limit(50),
    context.supabase.from('prize_wallet_ledger').select('id,amount,kind,created_at').eq('user_id',context.userId).order('created_at',{ascending:false}).limit(50),
  ]);
  if(wallet.error||withdrawals.error||ledger.error) throw Error('EX GAMING: portofel indisponibil / кошелёк недоступен');
  const prize=z.object({id:z.string().uuid(),source:z.enum(['game','activity']).default('game'),game:z.string(),diamonds:z.number().int().nonnegative(),prize_label:z.string().nullable(),created_at:z.string()});
  const amount=z.number().int().nonnegative();
  const summary=z.object({balance:amount,totalWon:amount,unbanked:amount,reserved:amount,delivered:amount,managedPending:amount,prizes:z.array(prize),vouchers:z.array(prize)}).parse(wallet.data);
  return {...summary,autoBanked:swept.error?0:Number(swept.data??0),withdrawals:withdrawals.data??[],ledger:ledger.data??[]};
});
export const bankPrize = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).validator((v:unknown)=>z.object({prize:z.string().uuid(),source:z.enum(['game','activity']).default('game')}).parse(v)).handler(async({data,context})=>{
  const {error}=await context.supabase.rpc('wallet_bank_reward',{_prize:data.prize,_source:data.source}); if(error) throw Error('Premiul nu poate fi salvat: este deja trimis sau în verificare / Приз нельзя сохранить: уже отправлен или проверяется'); return {ok:true};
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
/** Puts every eligible caller-owned win into the wallet at once; the database repeats ownership and status checks. */
export const bankAllPrizes = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  const {data,error}=await context.supabase.rpc('wallet_bank_all'); if(error) throw Error('Portofel indisponibil / Кошелёк недоступен'); return {banked:Number(data??0)};
});
export const linkWinPost = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).validator((v:unknown)=>z.object({withdrawal:z.string().uuid(),item:z.string().uuid()}).parse(v)).handler(async({data,context})=>{
  const result=await context.supabase.rpc('wallet_link_win_post',{_withdrawal:data.withdrawal,_item:data.item}); if(result.error) throw Error('Postarea nu a fost legată de extragere / Пост не привязан к заявке'); return {ok:result.data===true};
});
