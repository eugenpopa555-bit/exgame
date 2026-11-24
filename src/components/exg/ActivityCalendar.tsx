import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Check, Diamond, Copy } from 'lucide-react';
import { addMonths, eachDayOfInterval, endOfMonth, format, startOfMonth, getISODay } from 'date-fns';
import { ro, ru } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { activityStatus, activityTick, claimActivity, adminActivity, decideActivity } from '@/lib/activity.functions';
import { useHomeButtons } from '@/lib/home-buttons';
import artwork from '@/assets/activity-calendar.asset.json';
import socialArtwork from '@/assets/social-entry.png.asset.json';
import { toast } from 'sonner';
import { ActivityJourney } from './ActivityJourney';
import { PrizeActions } from './PrizeActions';
import { PrizeWallet } from './PrizeWallet';
import { refreshPrizeQueries } from '@/lib/prize-rewards';

type Claim={id:string;status:string;ff_uid:string;diamonds:number;wallet_banked:boolean};
type Status={today:string;streak:number;seconds:number;days:{day:string;seconds:number}[];claim:Claim|null};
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
export function HomeButtonSettings() {
 const {lang}=useI18n();const {hidden,save}=useHomeButtons();const L=(a:string,b:string)=>lang==='ru'?b:a;
 return <section className="space-y-4 px-5 py-4"><h3 className="text-sm">{L('Butoane pe Acasă','Кнопки на главной')}</h3>{(['social','calendar'] as const).map((kind)=><label key={kind} className="flex items-center gap-3 text-sm"><img src={kind==='calendar'?artwork.url:socialArtwork.url} alt="" className="h-10 w-10 shrink-0 object-contain"/><span className="flex-1">{L('Ascunde','Скрыть')} {kind==='calendar'?L('calendarul','календарь'):L('Știri','Новости')}</span><Switch aria-label={kind==='calendar'?L('Ascunde calendarul','Скрыть календарь'):L('Ascunde Știri','Скрыть Новости')} checked={hidden[kind]} onCheckedChange={v=>save({...hidden,[kind]:v})}/></label>)}<p className="text-sm text-destructive">{L('La activare, apasă de două ori repede pe Acasă pentru a afișa butoanele ascunse. Repetă pentru a le ascunde.','После включения дважды быстро нажми на главной, чтобы показать скрытые кнопки. Повтори, чтобы скрыть.')}</p></section>;
}
export function ActivityEntry() {
 const {userId,profile}=useAuth(); const {lang}=useI18n(); const {hidden,revealed}=useHomeButtons();
 const [open,setOpen]=useState(false);const [guide,setGuide]=useState(false);const [skip,setSkip]=useState(false);
 const [pos,setPos]=useState<{x:number;y:number}|null>(null); const button=useRef<HTMLButtonElement>(null);
 const drag=useRef<{x:number;y:number;ox:number;oy:number;moved:boolean}|null>(null);
 const key=`ex-activity-guide:${userId}`; const L=(a:string,b:string)=>lang==='ru'?b:a;
 useEffect(()=>{if(!userId||!profile?.ff_uid)return;try{setGuide(localStorage.getItem(key)!=='done');const p=JSON.parse(localStorage.getItem('ex-activity-position')??'null');if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))setPos({x:Math.max(0,Math.min(innerWidth-64,p.x)),y:Math.max(0,Math.min(innerHeight-100,p.y))});}catch{}},[userId,profile?.ff_uid,key]);
 useEffect(()=>{const resize=()=>setPos(p=>p?{x:Math.max(0,Math.min(innerWidth-64,p.x)),y:Math.max(0,Math.min(innerHeight-100,p.y))}:null);window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);},[]);
 if(!userId)return null;
 const visible=!hidden.calendar||revealed||guide;
 return <>{visible&&<Button ref={button} variant="ghost" size="icon" aria-label={L('Calendar de activitate','Календарь активности')} className={`social-floating activity-floating ${guide?'activity-guide-button':''}`} style={pos?{left:pos.x,top:pos.y,right:'auto',bottom:'auto'}:{right:94}} onClick={()=>{if(drag.current?.moved)return;if(guide){if(skip){try{localStorage.setItem(key,'done');}catch{}}setGuide(false);}setOpen(true);}} onPointerDown={e=>{const r=e.currentTarget.getBoundingClientRect();drag.current={x:e.clientX,y:e.clientY,ox:r.x,oy:r.y,moved:false};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{const g=drag.current;if(!g||guide)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.abs(dx)+Math.abs(dy)>8)g.moved=true;if(g.moved)setPos({x:Math.max(0,Math.min(innerWidth-64,g.ox+dx)),y:Math.max(0,Math.min(innerHeight-100,g.oy+dy))});}} onPointerUp={()=>{if(drag.current?.moved&&pos){try{localStorage.setItem('ex-activity-position',JSON.stringify(pos));}catch{}}}} onPointerCancel={()=>{drag.current=null;}}><img src={artwork.url} alt="" draggable={false}/></Button>}
 {guide&&createPortal(<div className="fixed inset-0 z-[60]" role="dialog" aria-label={L('Ghid calendar','Подсказка календаря')}><div className="gaming-guide-shade absolute inset-0"/><div className="activity-guide-panel mx-auto max-w-sm space-y-5 rounded-lg border border-border bg-background p-5 text-center"><h2 className="text-lg text-gold">{L('Fii activ în aplicație pentru a revendica 💎','Будь активен в приложении, чтобы получить 💎')}</h2><label className="flex items-center justify-center gap-2 text-sm"><Checkbox checked={skip} onCheckedChange={v=>setSkip(v===true)}/>{L('Nu-mi mai arăta acest ghid','Больше не показывать')}</label><Button onClick={()=>{if(skip){try{localStorage.setItem(key,'done');}catch{}}setGuide(false);setOpen(true);}}>{L('Am înțeles','Понятно')}</Button></div></div>,document.body)}
 {open&&createPortal(<ActivityCalendar onBack={()=>setOpen(false)}/>,document.body)}</>;
}
export function ActivityCalendar({onBack}:{onBack:()=>void}) {
 const {userId}=useAuth();const {lang}=useI18n();const load=useServerFn(activityStatus),claim=useServerFn(claimActivity);const client=useQueryClient();
 const q=useQuery({queryKey:['activity',userId],queryFn:()=>load(),refetchInterval:15000});
 const data=(q.data as unknown as Status|undefined)??empty;const [busy,setBusy]=useState(false);const [months,setMonths]=useState(4); const current=useRef<HTMLElement>(null);
 const L=(a:string,b:string)=>lang==='ru'?b:a; const locale=lang==='ru'?ru:ro;
 const begin=new Date(2026,10,1);const today=new Date(`${data.today}T12:00:00`);const needed=(today.getFullYear()-2026)*12+today.getMonth()-10+2;
 useEffect(()=>{if(q.data){setMonths(m=>Math.max(m,needed));}},[q.data,needed]);
 useEffect(()=>{current.current?.scrollIntoView({block:'center'});},[q.isSuccess]);
 const labels:Record<string,string>={pending:L('Cerere trimisă · În așteptare','Запрос отправлен · Ожидание'),review:L('În verificare','На проверке'),delivered:L('Livrat · Confirmat de administrator','Доставлено · Подтверждено администратором'),rejected:L('Cerere respinsă','Запрос отклонён')};
 const rewardControls=data.claim?<div className="space-y-3"><p className="text-gold">{data.claim.wallet_banked?L('110 💎 salvate în portofel','110 💎 сохранены в кошельке'):labels[data.claim.status]}</p>{data.claim.status==='pending'&&!data.claim.wallet_banked?<PrizeActions reward={{id:data.claim.id,source:'activity',diamonds:data.claim.diamonds}}/>:<PrizeWallet label/>}</div>:data.streak>=7?<div className="activity-celebration space-y-3 text-center"><Diamond className="mx-auto h-12 w-12 text-gold"/><h2 className="text-xl">{L('Felicitări! Ai ajuns la a 7-a zi!','Поздравляем! Ты достиг 7-го дня!')}</h2><Button disabled={busy} onClick={async()=>{setBusy(true);try{await claim();await refreshPrizeQueries(client,userId);}catch{toast.error(L('Cererea nu a fost trimisă','Запрос не отправлен'));}finally{setBusy(false);}}}>{L('Revendică 110 💎','Получить 110 💎')}</Button></div>:null;
 return <ActivityJourney userId={userId} streak={data.streak} loaded={q.isSuccess} onBack={onBack} rewardControls={rewardControls}><div className="h-full overflow-y-auto"><div className="mx-auto max-w-lg space-y-6 p-4 pb-12"><section className="space-y-3 border-b border-border pb-5"><div className="flex items-end justify-between"><strong className="font-display text-3xl text-gold">{data.streak}/7</strong><span className="text-sm text-muted-foreground">{L('zile consecutive','дней подряд')}</span></div><div className="flex gap-2">{Array.from({length:7},(_,i)=><span key={i} className={`grid h-9 flex-1 place-items-center rounded-md border ${i<data.streak?'border-primary bg-primary/15 text-primary':'border-border text-muted-foreground'}`}>{i<data.streak?<Check className="h-4 w-4"/>:i+1}</span>)}</div><p className="text-sm text-muted-foreground">{L('Astăzi','Сегодня')}: {Math.floor(data.seconds/60)}:{String(data.seconds%60).padStart(2,'0')} / 5:00</p>{q.isError&&<p className="text-destructive">{L('Calendarul nu este disponibil. Încearcă din nou.','Календарь недоступен. Попробуй снова.')}</p>}{rewardControls??<p className="text-sm">{L('110 💎 după 7 zile consecutive · Livrare manuală','110 💎 за 7 дней подряд · Ручная доставка')}</p>}</section>
 {Array.from({length:months},(_,i)=>{const m=addMonths(begin,i);const days=eachDayOfInterval({start:startOfMonth(m),end:endOfMonth(m)});return <section key={i} ref={format(m,'yyyy-MM')===data.today.slice(0,7)?current:undefined} className="space-y-3"><h2 className="capitalize">{format(m,'LLLL yyyy',{locale})}</h2><div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">{(lang==='ru'?['Пн','Вт','Ср','Чт','Пт','Сб','Вс']:['Lu','Ma','Mi','Jo','Vi','Sâ','Du']).map(d=><span key={d}>{d}</span>)}</div><div className="grid grid-cols-7 gap-1">{Array.from({length:getISODay(m)-1},(_,j)=><span key={`e${j}`}/>)}{days.map(day=>{const date=format(day,'yyyy-MM-dd'),done=data.days.some(d=>d.day===date&&d.seconds===300);return <span key={date} aria-label={`${date}${done?' ✓':''}`} className={`grid aspect-square place-items-center rounded-full text-sm ${done?'border-2 border-primary bg-primary/15 text-primary':date===data.today?'border border-gold text-gold':date<'2026-11-18'||date>data.today?'text-muted-foreground/40':'text-muted-foreground'}`}>{format(day,'d')}</span>;})}</div></section>;})}<Button variant="outline" className="w-full" onClick={()=>setMonths(m=>m+3)}>{L('Mai multe luni','Больше месяцев')}</Button></div></div></ActivityJourney>;
}
export function ActivityAdmin() {
 const {lang}=useI18n();const load=useServerFn(adminActivity),decide=useServerFn(decideActivity);const q=useQuery({queryKey:['admin-activity'],queryFn:()=>load(),refetchInterval:15000});const client=useQueryClient();const [reference,setReference]=useState<Record<string,string>>({});const [busy,setBusy]=useState(false);const L=(a:string,b:string)=>lang==='ru'?b:a;
 return <section className="space-y-4"><h2>{L('Revendicări calendar · 110 💎','Запросы календаря · 110 💎')}</h2>{q.isError&&<p className="text-destructive">{L('Cererile nu sunt disponibile','Запросы недоступны')}</p>}{q.isSuccess&&!q.data.length&&<p className="text-muted-foreground">{L('Nicio cerere','Нет запросов')}</p>}{q.data?.map(c=><article key={c.id} className="space-y-3 rounded-lg border border-border p-4"><div className="flex items-center justify-between gap-2"><strong>ID: {c.ff_uid}</strong><Button variant="ghost" size="icon" aria-label={L('Copiază ID','Копировать ID')} onClick={async()=>{try{await navigator.clipboard.writeText(c.ff_uid);toast.success(L('ID copiat','ID скопирован'));}catch{toast.error(L('Copiere indisponibilă','Копирование недоступно'));}}}><Copy/></Button></div><p className="text-sm">{L('7 zile consecutive · 110 💎','7 дней подряд · 110 💎')}</p><p className="text-xs text-muted-foreground">{new Date(c.requested_at).toLocaleString(lang==='ru'?'ru-RU':'ro-RO')} · {c.wallet_banked?L('Salvat în portofel','Сохранено в кошельке'):c.status}</p>{!c.wallet_banked&&!['delivered','rejected'].includes(c.status)&&<><input aria-label={L('Referința livrării','Подтверждение доставки')} value={reference[c.id]??''} onChange={e=>setReference(v=>({...v,[c.id]:e.target.value}))} placeholder={L('Referința donației manuale','Номер ручной отправки')} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"/><div className="flex flex-wrap gap-2">{(['review','delivered','rejected'] as const).map(status=><Button key={status} variant={status==='delivered'?'default':'outline'} disabled={busy||(status==='delivered'&&(reference[c.id]??'').trim().length<3)} onClick={async()=>{if(status==='delivered'&&!window.confirm(L('Confirmi că ai donat deja cele 110 diamante acestui ID?','Подтверждаешь, что уже отправил 110 алмазов на этот ID?')))return;setBusy(true);try{await decide({data:{id:c.id,status,reference:reference[c.id]??''}});await client.invalidateQueries({queryKey:['admin-activity']});}catch{toast.error(L('Decizia nu a fost salvată','Решение не сохранено'));}finally{setBusy(false);}}}>{status==='review'?L('În verificare','На проверке'):status==='delivered'?L('Confirmă livrarea','Подтвердить доставку'):L('Respinge','Отклонить')}</Button>)}</div></>}{c.delivery_reference&&<p className="text-sm">{c.delivery_reference}</p>}</article>)}</section>;
}
