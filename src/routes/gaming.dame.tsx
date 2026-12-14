import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Crown, House, DoorOpen, Undo2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ReadFailure } from '@/components/exg/ReadFailure';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useWinter } from '@/lib/season-provider';
import { useGameOpen, useGameSchedules, isGameVisible } from '@/lib/game-schedule';
import { supabase } from '@/integrations/supabase/client';
import { draughtsAction, readDraughts, commitDraughts, coinMatchDraughts } from '@/lib/draughts.functions';
import { useDraughtsRooms } from '@/lib/use-draughts-rooms';
import { resumableDraughtsRoom } from '@/lib/draughts-return';
import { legalDraughtsMoves, initialDraughts, type DraughtsState } from '@/lib/draughts-rules';
import { DraughtsLobby, DraughtsModeChoice } from '@/components/exg/DraughtsLobby';
import { DraughtsSpectators } from '@/components/exg/DraughtsSpectators';
import { draughtsEntryMode } from '@/lib/draughts-entry';
import { DraughtsRobotGame } from '@/components/exg/DraughtsRobotGame';
import { DraughtsMatchBoard } from '@/components/exg/DraughtsMatchBoard';
import { DraughtsControlToggle } from '@/components/exg/DraughtsControlToggle';
import { DraughtsExitDialog } from '@/components/exg/DraughtsExitDialog';
import { draughtsExitPolicy } from '@/lib/draughts-exit';
import { StoredAvatar } from '@/components/exg/Img';
import { useFfProfile } from '@/components/exg/FfProfile';
import { ChatComposer } from '@/components/exg/ChatComposer';
import { coinBankKey, useCoinBalance } from '@/lib/use-coin-bank';
import { isAhead, nextPending, shownDraughts, type PendingMove } from '@/lib/draughts-optimistic';
import { DraughtsCoinWin } from '@/components/exg/DraughtsCoinWin';
import { coinImage } from '@/components/exg/CoinBank';
import cover from '@/assets/draughts-cover.png.asset.json';
import '@/game/draughts/draughts.css';
import '@/game/diamond-racing/racing.css';

export const Route=createFileRoute('/gaming/dame')({
  staticData: { sitemap: false },
  validateSearch:(s:Record<string,unknown>):{room:string|undefined;opponent?:'robot'|undefined}=>({room:typeof s['room']==='string'&&/^[0-9a-f-]{36}$/i.test(s['room'])?s['room']:undefined,...(s['opponent']==='robot'?{opponent:'robot' as const}:{})}),
  head:()=>({meta:[{title:'Dame rusești 1 VS 1 | EX GAMING'},{name:'description',content:'Joacă dame rusești gratuit cu un robot expert sau în lobby 1 VS 1, cu spectatori și chat privat.'},{property:'og:title',content:'Dame rusești 1 VS 1 | EX GAMING'},{property:'og:description',content:'Dame rusești pe tot ecranul: robot foarte greu sau adversar real, fără miză.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'},{property:'og:image',content:cover.url},{name:'twitter:image',content:cover.url}]}),
  component:DraughtsPage,
});
function useLandscape(){const [value,setValue]=useState<boolean|null>(null);useEffect(()=>{const q=matchMedia('(orientation: landscape)');const update=()=>setValue(q.matches);update();q.addEventListener('change',update);return()=>q.removeEventListener('change',update);},[]);return value;}
type Snapshot=Awaited<ReturnType<typeof readDraughts>>;
function DraughtsPage(){
  const {room:id,opponent}=Route.useSearch(),nav=useNavigate(),qc=useQueryClient(); const {lang}=useI18n(),{userId,ready,profile}=useAuth(),winter=useWinter();const L=(a:string,b:string)=>lang==='ru'?b:a;
  const landscape=useLandscape(),schedules=useGameSchedules(),opened=useGameOpen('russian-draughts');
  const action=useServerFn(draughtsAction),read=useServerFn(readDraughts),commit=useServerFn(commitDraughts),coinMatch=useServerFn(coinMatchDraughts);
  const [busy,setBusy]=useState(false),[chat,setChat]=useState(false),[invite,setInvite]=useState(false),[text,setText]=useState(''),[selected,setSelected]=useState<number|null>(null),[now,setNow]=useState(0),[connected,setConnected]=useState(true);
  const q=useQuery({queryKey:['draughts',id,userId],queryFn:()=>read({data:{room:id??''}}),enabled:!!userId&&!!id,refetchInterval:15000,retry:1});
  const h=useDraughtsRooms();
  const existingRoom=resumableDraughtsRoom(h.data);
  const resumeId=existingRoom?.room_id;
  const ffp=useFfProfile({landscape:true});
  const [entry,setEntry]=useState<'demo'|'coins'|null>(null);
  const [exitOpen,setExitOpen]=useState(false);
  const chatScroller=useRef<HTMLDivElement>(null);
  // The player's own move is drawn at once; commits are sent in order behind it and a refusal restores the server position.
  const [pending,setPending]=useState<PendingMove|null>(null);const pendingRef=useRef<PendingMove|null>(null),commitQueue=useRef<Promise<void>>(Promise.resolve()),commitRun=useRef(0);
  const bank=useCoinBalance();const [win,setWin]=useState<{room:string;coins:number;before:number}|null>(null);const liveGame=useRef<{room:string;balance:number|undefined}|null>(null);
  useEffect(()=>{if(!id&&!opponent&&resumeId&&h.isFetchedAfterMount&&!h.isError&&!h.isFetching)void nav({to:'/gaming/dame',search:{room:resumeId},replace:true});},[id,opponent,resumeId,h.isFetchedAfterMount,h.isError,h.isFetching,nav]);
  useEffect(()=>{if(chat&&chatScroller.current)chatScroller.current.scrollTop=chatScroller.current.scrollHeight;},[chat,q.data?.messages.length]);
  useEffect(()=>{setSelected(null);},[q.data?.room.version]);
  useEffect(()=>{if(!id||!userId)return;let timer:ReturnType<typeof setTimeout>|undefined;let subscribed=false;const refresh=()=>{clearTimeout(timer);timer=setTimeout(()=>void qc.invalidateQueries({queryKey:['draughts',id,userId]}),30);};const channel=supabase.channel(`draughts:${id}`,{config:{private:true}}).on('broadcast',{event:'changed'},refresh).subscribe(status=>{setConnected(status==='SUBSCRIBED');if(status==='SUBSCRIBED'){if(subscribed||Date.now()-(qc.getQueryState(['draughts',id,userId])?.dataUpdatedAt??0)>10000)refresh();subscribed=true;}});return()=>{clearTimeout(timer);void supabase.removeChannel(channel);};},[id,userId,qc]);
  useEffect(()=>{if(q.data?.room.stake)void qc.invalidateQueries({queryKey:coinBankKey(userId)});},[q.data?.room.status,q.data?.room.stake,userId,qc]);
  useEffect(()=>{if(q.data?.room.status!=='playing')return;const update=()=>setNow(Date.now());update();const t=setInterval(update,250);return()=>clearInterval(t);},[q.data?.room.status]);
  useEffect(()=>{const release=()=>{if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});try{screen.orientation.unlock();}catch{/* optional browser API */}};release();return release;},[]);
  useEffect(()=>{pendingRef.current=null;setPending(null);commitRun.current+=1;},[id]);
  // A win is celebrated only when this visit saw the game being played; the database has already paid it.
  useEffect(()=>{const r=q.data?.room;if(!r||!userId)return;if(r.status==='playing')liveGame.current={room:r.id,balance:bank.data};else if(r.status==='finished'&&liveGame.current?.room===r.id){const seen=liveGame.current;liveGame.current=null;if(r.stake>0&&r.winner_id===userId)setWin({room:r.id,coins:r.stake*2,before:seen.balance??0});}},[q.data?.room,userId,bank.data]);
  const confirmed=q.data?.room.state as unknown as DraughtsState|undefined;
  const state=q.data?.room.status==='waiting'?initialDraughts():shownDraughts(q.data?.room,confirmed,pending);
  const moves=useMemo(()=>state?.pieces?legalDraughtsMoves(state):[],[state]);
  const run=useCallback(async(fn:()=>Promise<unknown>)=>{setBusy(true);try{await fn();await q.refetch();}catch(e){toast.error(e instanceof Error?e.message:lang==='ru'?'Действие не подтверждено':'Acțiunea nu s-a confirmat');await q.refetch();}finally{setBusy(false);}},[q.refetch,lang]);
  const playCoins=async(stake:number)=>{if(draughtsEntryMode('coins')!=='coins'||busy)return;setEntry('coins');setBusy(true);try{const rid=await coinMatch({data:{stake}});await qc.invalidateQueries({queryKey:['my-draughts',userId]});await nav({to:'/gaming/dame',search:{room:rid}});}catch(e){setEntry(null);toast.error(e instanceof Error?e.message:L('Nu s-a găsit camera','Комната недоступна'));}finally{setBusy(false);}};
  const match=async(choice:unknown=entry)=>{if(draughtsEntryMode(choice)!=='demo'||busy)return;setBusy(true);try{const rid=await action({data:{action:'match'}});await qc.invalidateQueries({queryKey:['my-draughts',userId]});await nav({to:'/gaming/dame',search:{room:rid}});}catch(e){toast.error(e instanceof Error?e.message:L('Nu s-a găsit camera','Комната недоступна'));}finally{setBusy(false);}};
  const leave=async()=>{if(busy)return;setBusy(true);try{if(id){await action({data:{action:'leave',room:id}});void qc.invalidateQueries({queryKey:['my-draughts',userId]});}setExitOpen(false);setChat(false);setInvite(false);await nav({to:'/gaming'});if(id)qc.removeQueries({queryKey:['draughts',id,userId],exact:true});}catch(e){toast.error(e instanceof Error?e.message:L('Ieșirea nu s-a confirmat','Выход не подтверждён'));}finally{setBusy(false);}};
  const requestExit=()=>{if(draughtsExitPolicy('player',q.data?.room.status==='playing',q.data?.members.find(m=>m.user_id===userId)?.role==='spectator').confirm)setExitOpen(true);else void leave();};
  const openProfile=(p:Snapshot['members'][number])=>ffp.open({userId:p.user_id,nickname:p.nickname,avatar:p.avatar});
  const play=useCallback((m:{from:number;to:number})=>{const snapshot=q.data;if(!snapshot||busy||q.isError||snapshot.room.status!=='playing')return;const base=snapshot.room.state as unknown as DraughtsState;let next:PendingMove;try{next=nextPending(snapshot.room,base,pendingRef.current,m.from,m.to);}catch{return;}
    const roomId=snapshot.room.id,version=next.version-1,runId=commitRun.current;pendingRef.current=next;setPending(next);setSelected(null);
    commitQueue.current=commitQueue.current.then(async()=>{if(commitRun.current!==runId)return;try{const result=await commit({data:{room:roomId,version,from:m.from,to:m.to}});if(!result.ok)throw new Error(lang==='ru'?'Доска изменилась. Проверь ход.':'Tabla s-a schimbat. Verifică mutarea.');void qc.invalidateQueries({queryKey:['draughts',roomId,userId]});}catch(e){if(commitRun.current!==runId)return;commitRun.current+=1;pendingRef.current=null;setPending(null);toast.error(e instanceof Error?e.message:lang==='ru'?'Действие не подтверждено':'Acțiunea nu s-a confirmat');await qc.invalidateQueries({queryKey:['draughts',roomId,userId]});}});},[q.data,q.isError,busy,commit,lang,qc,userId]);
  const clickSquare=useCallback((n:number)=>{if(!state||!q.data||busy||q.isError)return;const m=moves.find(m=>m.from===selected&&m.to===n);if(m)play(m);else if(moves.some(m=>m.from===n))setSelected(n);else setSelected(null);},[q.data,q.isError,state,busy,moves,selected,play]);
  const swipeMove=useCallback((m:{from:number;to:number})=>{if(!state||busy||q.isError||!moves.some(o=>o.from===m.from&&o.to===m.to))return;play(m);},[q.isError,state,busy,moves,play]);
  const rematch=async()=>{const r=q.data?.room;if(busy||!r||r.status!=='finished')return;setBusy(true);try{
    // An opponent who already asked for the rematch has reserved a seat: take it instead of opening a second room.
    const waiting=(await h.refetch()).data?.find(v=>v.status==='invited'&&v.role==='black'&&v.draughts_rooms.status==='waiting');let rid:string;
    if(waiting)rid=await action({data:{action:'accept',room:waiting.room_id}});
    else{rid=r.stake>0?await coinMatch({data:{stake:r.stake}}):await action({data:{action:'match'}});const other=q.data?.members.find(p=>p.role!=='spectator'&&p.user_id!==userId);if(other)await action({data:{action:'invite-player',room:rid,target:other.user_id}}).catch(()=>undefined);}
    await qc.invalidateQueries({queryKey:['my-draughts',userId]});setWin(null);await nav({to:'/gaming/dame',search:{room:rid}});}catch(e){toast.error(e instanceof Error?e.message:L('Revanșa nu s-a putut deschide','Реванш не удалось открыть'));}finally{setBusy(false);}};
  if(landscape===null||!ready)return <main className="draughts-screen"/>;
  if(!landscape)return <main className={`racing-game ${winter?'is-winter':''}`}><section className="race-rotate-screen" role="alert"><div className="race-phone-stage" aria-hidden><div className="race-phone"><span/></div></div><h1>{L('ÎNTOARCE TELEFONUL','ПОВЕРНИ ТЕЛЕФОН')}</h1><p>{L('Damele se joacă doar cu telefonul culcat.','В шашки играют только с телефоном горизонтально.')}</p><Button asChild variant="ghost"><Link to="/gaming">{L('Înapoi la jocuri','Назад к играм')}</Link></Button></section></main>;
  if(!userId)return <main className="draughts-screen items-center justify-center gap-4"><h1 className="font-display">EX · {L('DAME RUSEȘTI','РУССКИЕ ШАШКИ')}</h1><Button asChild><Link to="/auth" search={{next:'/gaming/dame'}}>{L('Autentifică-te pentru a juca','Войди, чтобы играть')}</Link></Button></main>;
  if(!id&&opponent==='robot')return <DraughtsRobotGame onBack={()=>void nav({to:'/gaming/dame',search:{room:undefined,opponent:undefined}})} onHome={()=>void nav({to:'/'})}/>;
  const room=q.data?.room,members=q.data?.members??[],players=members.filter(p=>p.role!=='spectator'),spectators=members.filter(p=>p.role==='spectator'),me=members.find(m=>m.user_id===userId),playing=room?.status==='playing',finished=room?.status==='finished',stake=room?.stake??0;
  const myTurn=!q.isError&&playing&&me?.role===state?.turn; const clockTurn=isAhead(room,pending)?confirmed?.turn:state?.turn; const clocks=(side:'white'|'black')=>{if(!room)return '10:00';const elapsed=playing&&clockTurn===side&&room.turn_at?Math.max(0,now-Date.parse(room.turn_at)):0;const ms=Math.max(0,(side==='white'?room.white_ms:room.black_ms)-elapsed);return `${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;};
  const closed=!isGameVisible(schedules.data,'russian-draughts')||opened.data===false;
  if(!id&&(h.isPending||!h.isFetchedAfterMount||(!h.isError&&resumeId)))return <main className="draughts-screen items-center justify-center"><p role="status">{L('Se deschide camera…','Открываем комнату…')}</p></main>;
  if(!id&&h.isError)return <main className="draughts-screen items-center justify-center gap-4"><p>{L('Nu s-a putut verifica camera ta.','Не удалось проверить твою комнату.')}</p><Button onClick={()=>void h.refetch()}><RotateCcw/>{L('Reîncearcă','Повторить')}</Button><Button asChild variant="ghost"><Link to="/gaming">{L('Jocuri','Игры')}</Link></Button></main>;
  if(!id&&!entry)return <main className={`draughts-screen kw-room ${winter?'winter-app':''}`}><DraughtsModeChoice onBack={()=>void nav({to:'/gaming'})} onRobot={()=>void nav({to:'/gaming/dame',search:{room:undefined,opponent:'robot'}})} onDemo={()=>{setEntry('demo');void match('demo');}} onCoins={stake=>void playCoins(stake)} busy={busy}/></main>;
  return <main className={`draughts-screen kw-room ${winter?'winter-app':''} ${playing||finished?'draughts-match':''}`}>
    {playing||finished?<Button variant="ghost" size="icon" className="draughts-match-close" aria-label={L('Ieși din dame','Выйти из шашек')} title={L('Ieși din dame','Выйти из шашек')} onClick={requestExit}><DoorOpen/><span>{L('Ieși','Выйти')}</span></Button>:<header className="draughts-top relative"><div className="kw-room-me flex min-w-0 items-center gap-2"><StoredAvatar bucket="avatars" path={profile?.avatar_url} fallback={profile?.ff_nickname??'EX'} className="h-9 w-9 shrink-0 rounded-sm"/><b className="min-w-0 truncate text-xs">{profile?.ff_nickname??'EX'}</b>{profile?.ff_level&&<span className="shrink-0 bg-background/60 px-1.5 text-[10px]">Lv.{profile.ff_level}</span>}</div><div className="draughts-header-tools"><h1 className="font-display">{L('DAME','ШАШКИ')} {stake>0?<sup className="draughts-stake-tag"><img src={coinImage} alt="" width={32} height={32}/>{stake}</sup>:<sup className="text-secondary">DEMO</sup>}</h1><Button asChild variant="ghost" className="kw-room-iconbtn"><Link to="/" aria-label={L('Acasă','Главная')} title={L('Acasă','Главная')}><House/></Link></Button><Button variant="ghost" className="kw-room-iconbtn" aria-label={L('Ieși din dame','Выйти из шашек')} onClick={requestExit}><DoorOpen/></Button></div></header>}
    {id&&q.isError&&q.data&&<ReadFailure busy={q.isFetching} onRetry={()=>q.refetch()}/>}
    {id&&room?.status==='closed'?<section className="grid flex-1 place-content-center gap-4 p-6 text-center"><p>{L('Gazda a închis camera.','Хост закрыл комнату.')}</p><Button disabled={busy} onClick={()=>void leave()}>{L('Înapoi la jocuri','Назад к играм')}</Button></section>:id&&q.isError&&!q.data?<section className="grid flex-1 place-content-center gap-4 p-6 text-center"><p>{L('Camera nu mai este disponibilă sau conexiunea s-a întrerupt.','Комната недоступна или соединение прервано.')}</p><Button onClick={()=>q.refetch()}><RotateCcw/>{L('Reconectează','Переподключиться')}</Button><Button asChild variant="ghost"><Link to="/gaming">{L('Jocuri','Игры')}</Link></Button></section>:id&&q.isPending?<div className="grid flex-1 place-items-center">{L('Se încarcă lobby-ul…','Загрузка лобби…')}</div>:playing||finished?<>
      <DraughtsControlToggle/>
      <section className="draughts-board-stage">
        {(['white','board','black'] as const).map(side=>side==='board'?<DraughtsMatchBoard key="board" state={state} moves={moves} selected={selected} enabled={!!myTurn&&!busy} reversed={me?.role==='black'} label={L('Tabla de dame','Шашечная доска')} onSelect={clickSquare} onMove={swipeMove}/>:<aside key={side} className={`checker-player ${playing&&state?.turn===side?'active':''}`}>{(()=>{const p=players.find(p=>p.role===side);return <><StoredAvatar bucket="avatars" path={p?.avatar} fallback={p?.nickname??'EX'} className="h-14 w-14 rounded-md"/><b>{p?.nickname??'—'}</b><span className="text-xs text-muted-foreground">{side==='white'?L('ALBE','БЕЛЫЕ'):L('NEGRE','ЧЁРНЫЕ')}</span><span className="checker-clock">{clocks(side)}</span>{finished&&room?.winner_id===p?.user_id&&<Crown className="text-gold"/>}{side==='black'&&stake>0&&<span className="draughts-pot" title={L('Miza partidei','Ставка партии')}><img src={coinImage} alt="" width={32} height={32}/>{finished?room?.result==='draw'||!room?.winner_id?L('Miza înapoi','Ставки возвращены'):`+${stake*2}`:stake*2}</span>}{side==='white'&&<p role="status" className="checker-match-status">{finished?room?.result==='draw'?L('REMIZĂ','НИЧЬЯ'):room?.winner_id===userId?L('AI CÂȘTIGAT!','ТЫ ПОБЕДИЛ!'):me?.role==='spectator'?L('Partidă încheiată','Партия завершена'):L('AI PIERDUT','ТЫ ПРОИГРАЛ'):!connected?L('Reconectare…','Переподключение…'):myTurn?state?.forced!==null?L('Continuă captura','Продолжай взятие'):moves.some(m=>m.capture!==null)?L('Captură obligatorie','Взятие обязательно'):L('Rândul tău','Твой ход'):L('Așteaptă adversarul','Жди соперника')}</p>}{side==='white'&&finished&&me&&me.role!=='spectator'&&<Button size="sm" className="draughts-rematch" disabled={busy} onClick={()=>void rematch()}><RotateCcw/>{L('REVANȘĂ','РЕВАНШ')}</Button>}</>;})()}</aside>)}
      </section>
    </>:<DraughtsLobby id={id} userId={userId} players={players} spectators={spectators} me={me} busy={busy||q.isError} closed={closed} loading={schedules.isPending||opened.isPending} host={room?.host_id===userId} stake={stake}
      onMatch={()=>void match()} onRobot={()=>void nav({to:'/gaming/dame',search:{room:undefined,opponent:'robot'}})} onChat={()=>setChat(true)} onInvite={()=>setInvite(true)} onProfile={openProfile}
      onReady={()=>{if(id)void run(()=>action({data:{action:'ready',room:id}}));}}
      onStart={()=>{if(!id||!room)return;void run(async()=>{const result=await commit({data:{room:id,version:room.version,start:true}});if(!result.ok)throw Error(result.coins?L('Un jucător nu are destule monede pentru miză','У одного из игроков не хватает монет на ставку'):L('Ambii jucători trebuie să fie gata','Оба игрока должны быть готовы'));});}}
    />}
    {!id&&entry&&h.data?.some(v=>v.status==='invited')&&<div className="draughts-history-invites">{h.data.filter(v=>v.status==='invited').map(v=><Button key={v.room_id} variant="outline" onClick={()=>void run(async()=>{await action({data:{action:'accept',room:v.room_id}});await h.refetch();await nav({to:'/gaming/dame',search:{room:v.room_id}});})}>{v.role==='spectator'?L('Privește partida','Смотреть партию'):L('Joacă partida','Играть партию')} {v.room_id.slice(0,8)}</Button>)}</div>}
    {chat&&id&&<><Button variant="ghost" className="draughts-backdrop" aria-label={L('Închide chatul','Закрыть чат')} onClick={()=>setChat(false)}/><section className="kw-room-chat draughts-drawer" role="dialog" aria-modal="true" aria-label={L('Chat cameră','Чат комнаты')}><header className="draughts-drawer-header"><b className="draughts-chat-label">EX VERSUS DEMO</b><span className="text-xs text-muted-foreground">{L('Chatul camerei','Чат комнаты')}</span><Button variant="ghost" size="icon" className="text-gold" aria-label={L('Închide chatul','Закрыть чат')} onClick={()=>setChat(false)}><Undo2/></Button></header><div ref={chatScroller} className="draughts-drawer-body">{!q.data?.messages.length&&<p className="draughts-chat-empty text-muted-foreground">{L('Niciun mesaj încă. Scrie primul!','Сообщений пока нет. Напиши первым!')}</p>}{q.data?.messages.map(m=><article key={m.id} className={`draughts-chat-message ${m.user_id===userId?'mine':''}`}><Button variant="ghost" className="h-auto p-0 text-xs text-secondary" onClick={()=>ffp.open({userId:m.user_id,nickname:m.nickname})}>{m.nickname??'EX'} · {new Date(m.created_at).toLocaleTimeString(lang==='ru'?'ru-RU':'ro-RO',{hour:'2-digit',minute:'2-digit'})}</Button><p className="whitespace-pre-wrap break-words text-sm">{m.body}</p></article>)}</div><ChatComposer sendLabel={L('TRIMITE','ОТПРАВИТЬ')} value={text} onChange={setText} maxLength={1000} disabled={busy||q.isError} onSend={()=>void run(async()=>{if(!text.trim())return;await action({data:{action:'chat',room:id,body:text.trim()}});setText('');})}/></section></>}
    {invite&&id&&room?.status!=='closed'&&<DraughtsSpectators id={id} allowPlayer={room?.host_id===userId&&room?.status==='waiting'&&players.length<2} onClose={()=>setInvite(false)} onInvited={()=>q.refetch()} onProfile={p=>ffp.open({userId:p.id,uid:p.uid,nickname:p.nickname,avatar:p.avatar,level:p.level,region:p.region,clanName:p.clanName})}/> }
    {win&&win.room===id&&<DraughtsCoinWin coins={win.coins} before={win.before} busy={busy} onRematch={()=>void rematch()} onClose={()=>setWin(null)}/>}
    {ffp.node}
    <DraughtsExitDialog open={exitOpen} onOpenChange={setExitOpen} opponent="player" active={playing} spectator={me?.role==='spectator'} busy={busy} onConfirm={()=>void leave()}/>
  </main>;
}
