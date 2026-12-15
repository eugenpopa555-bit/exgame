import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Diamond, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { activityStatus, activityTick, claimActivity, adminActivity, decideActivity } from '@/lib/activity.functions';
import { guideDone, markGuideDone } from '@/lib/guide-seen';
import { ACTIVITY_OPEN, FLAME_OPEN } from './HomeRadialMenu';
import artwork from '@/assets/activity-calendar.asset.json';
import { toast } from 'sonner';
import { FlameScreen } from './ActivityJourney';
import { MissionsPage } from './Missions';
import { PrizeActions } from './PrizeActions';
import { PrizeWallet } from './PrizeWallet';
import { refreshPrizeQueries } from '@/lib/prize-rewards';

type Claim={id:string;status:string;ff_uid:string;diamonds:number;wallet_banked:boolean};
type Status={today:string;streak:number;seconds:number;days:{day:string;seconds:number}[];claim:Claim|null;cycle?:{start:string;rewarded:boolean}|null};
const empty:Status={today:'2026-11-18',streak:0,seconds:0,days:[],claim:null};
export function useActivityTracker() {
 const {userId,profile}=useAuth(); const tick=useServerFn(activityTick); const client=useQueryClient();
 useEffect(()=>{
  if(!userId || !profile?.ff_uid) return;
  let busy=false; let stopped=false;
  const run=async()=>{if(document.visibilityState!=='visible'||busy)return;busy=true;try{await tick();if(!stopped)void client.invalidateQueries({queryKey:['activity',userId]});}catch{}finally{busy=false;}};
  void run(); const timer=setInterval(run,15000); document.addEventListener('visibilitychange',run);
  return()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',run);};
 },[userId,profile?.ff_uid,tick,client]);
}
/** Host on Home for the two pages opened from the semicircular menu: the missions (calendar button) and the flame. */
export function ActivityEntry() {
 const {userId,profile}=useAuth(); const {lang}=useI18n();
 const [open,setOpen]=useState<'missions'|'flame'|null>(null);const [guide,setGuide]=useState(false);
 const key=`ex-activity-guide:${userId}`; const L=(a:string,b:string)=>lang==='ru'?b:a;
 useEffect(()=>{if(!userId)return;
  const missions=()=>setOpen('missions');
  const flame=()=>{if(profile?.ff_uid&&!guideDone(key))setGuide(true);else setOpen('flame');};
  window.addEventListener(ACTIVITY_OPEN,missions);window.addEventListener(FLAME_OPEN,flame);
  return()=>{window.removeEventListener(ACTIVITY_OPEN,missions);window.removeEventListener(FLAME_OPEN,flame);};},[userId,profile?.ff_uid,key]);
 if(!userId)return null;
 const understood=()=>{markGuideDone(key);setGuide(false);setOpen('flame');};
 return <>
 {guide&&createPortal(<div className="fixed inset-0 z-[60]" role="dialog" aria-label={L('Ghid flacără','Подсказка пламени')}><div className="gaming-guide-shade absolute inset-0" aria-hidden="true" onClick={understood}/><div className="activity-guide-panel mx-auto max-w-sm space-y-5 rounded-lg border border-border bg-background p-5 text-center"><img src={artwork.url} alt="" className="mx-auto h-16 w-16 object-contain"/><h2 className="text-lg text-gold">{L('Fii activ în aplicație pentru a revendica 💎','Будь активен в приложении, чтобы получить 💎')}</h2><Button onClick={understood}>{L('Am înțeles','Понятно')}</Button></div></div>,document.body)}
 {open==='missions'&&createPortal(<MissionsPage onBack={()=>setOpen(null)}/>,document.body)}
 {open==='flame'&&createPortal(<FlamePanel onBack={()=>setOpen(null)}/>,document.body)}</>;
}
/** The flame with the real streak; the seventh day still pays the 110 diamonds by itself. */
function FlamePanel({onBack}:{onBack:()=>void}) {
 const {userId}=useAuth();const {lang}=useI18n();const load=useServerFn(activityStatus),claim=useServerFn(claimActivity);const client=useQueryClient();
 const q=useQuery({queryKey:['activity',userId],queryFn:()=>load(),refetchInterval:15000});
 const data=(q.data as unknown as Status|undefined)??empty;const [busy,setBusy]=useState(false);
 const L=(a:string,b:string)=>lang==='ru'?b:a;
 const due=q.isSuccess&&!data.claim&&data.streak>=7;
 // The seventh day pays by itself: no request button, the reward is recorded and credited to the wallet at once.
 useEffect(()=>{if(!due)return;let live=true;setBusy(true);claim().then(()=>refreshPrizeQueries(client,userId)).catch(()=>undefined).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[due,claim,client,userId]);
 const labels:Record<string,string>={pending:L('110 💎 intră în portofel','110 💎 поступают в кошелёк'),review:L('În verificare','На проверке'),delivered:L('Livrat · Confirmat de administrator','Доставлено · Подтверждено администратором'),rejected:L('Cerere respinsă','Запрос отклонён')};
 const rewardControls=data.claim?<div className="space-y-3"><p className="text-gold">{data.claim.wallet_banked?L('110 💎 salvate în portofel','110 💎 сохранены в кошельке'):labels[data.claim.status]}</p>{data.cycle?<p className="text-sm text-muted-foreground">{data.cycle.rewarded?L('Încă 110 💎 au intrat în portofel după echipare','Ещё 110 💎 зачислены в кошелёк после экипировки'):L('Focul a pornit din nou după echipare: 7 zile la rând = încă 110 💎','Пламя запущено заново после экипировки: 7 дней подряд = ещё 110 💎')}</p>:null}{data.claim.status==='pending'&&!data.claim.wallet_banked?<PrizeActions reward={{id:data.claim.id,source:'activity',diamonds:data.claim.diamonds}}/>:<PrizeWallet label/>}</div>:data.streak>=7?<div className="activity-celebration space-y-3 text-center"><Diamond className="mx-auto h-12 w-12 text-gold"/><h2 className="text-xl">{L('Felicitări! Ai ajuns la a 7-a zi!','Поздравляем! Ты достиг 7-го дня!')}</h2><p className="text-gold">{busy?L('110 💎 intră acum în portofelul tău…','110 💎 зачисляются в твой кошелёк…'):L('110 💎 intră automat în portofelul tău','110 💎 автоматически поступят в твой кошелёк')}</p></div>:undefined;
 return <FlameScreen streak={data.streak} loaded={q.isSuccess} failed={q.isError} onBack={onBack} rewardControls={rewardControls}/>;
}
export function ActivityAdmin() {
 const {lang}=useI18n();const load=useServerFn(adminActivity),decide=useServerFn(decideActivity);const q=useQuery({queryKey:['admin-activity'],queryFn:()=>load(),refetchInterval:15000});const client=useQueryClient();const [reference,setReference]=useState<Record<string,string>>({});const [busy,setBusy]=useState(false);const L=(a:string,b:string)=>lang==='ru'?b:a;
 return <section className="space-y-4"><h2>{L('Revendicări calendar · 110 💎','Запросы календаря · 110 💎')}</h2>{q.isError&&<p className="text-destructive">{L('Cererile nu sunt disponibile','Запросы недоступны')}</p>}{q.isSuccess&&!q.data.length&&<p className="text-muted-foreground">{L('Nicio cerere','Нет запросов')}</p>}{q.data?.map(c=><article key={c.id} className="space-y-3 rounded-lg border border-border p-4"><div className="flex items-center justify-between gap-2"><strong>ID: {c.ff_uid}</strong><Button variant="ghost" size="icon" aria-label={L('Copiază ID','Копировать ID')} onClick={async()=>{try{await navigator.clipboard.writeText(c.ff_uid);toast.success(L('ID copiat','ID скопирован'));}catch{toast.error(L('Copiere indisponibilă','Копирование недоступно'));}}}><Copy/></Button></div><p className="text-sm">{L('7 zile consecutive · 110 💎','7 дней подряд · 110 💎')}</p><p className="text-xs text-muted-foreground">{new Date(c.requested_at).toLocaleString(lang==='ru'?'ru-RU':'ro-RO')} · {c.wallet_banked?L('Salvat în portofel','Сохранено в кошельке'):c.status}</p>{!c.wallet_banked&&!['delivered','rejected'].includes(c.status)&&<><input aria-label={L('Referința livrării','Подтверждение доставки')} value={reference[c.id]??''} onChange={e=>setReference(v=>({...v,[c.id]:e.target.value}))} placeholder={L('Referința donației manuale','Номер ручной отправки')} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"/><div className="flex flex-wrap gap-2">{(['review','delivered','rejected'] as const).map(status=><Button key={status} variant={status==='delivered'?'default':'outline'} disabled={busy||(status==='delivered'&&(reference[c.id]??'').trim().length<3)} onClick={async()=>{if(status==='delivered'&&!window.confirm(L('Confirmi că ai donat deja cele 110 diamante acestui ID?','Подтверждаешь, что уже отправил 110 алмазов на этот ID?')))return;setBusy(true);try{await decide({data:{id:c.id,status,reference:reference[c.id]??''}});await client.invalidateQueries({queryKey:['admin-activity']});}catch{toast.error(L('Decizia nu a fost salvată','Решение не сохранено'));}finally{setBusy(false);}}}>{status==='review'?L('În verificare','На проверке'):status==='delivered'?L('Confirmă livrarea','Подтвердить доставку'):L('Respinge','Отклонить')}</Button>)}</div></>}{c.delivery_reference&&<p className="text-sm">{c.delivery_reference}</p>}</article>)}</section>;
}
