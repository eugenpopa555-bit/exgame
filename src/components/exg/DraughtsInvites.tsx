import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useNavigate } from '@tanstack/react-router';
import { Eye, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { myDraughts,draughtsAction } from '@/lib/draughts.functions';
import { isGameVisible, useGameSchedules } from '@/lib/game-schedule';
export function DraughtsInvites(){const {userId}=useAuth(),{lang}=useI18n(),read=useServerFn(myDraughts),action=useServerFn(draughtsAction),nav=useNavigate(),[dismissed,setDismissed]=useState<string[]>([]),[busy,setBusy]=useState(false);const schedules=useGameSchedules();const visible=isGameVisible(schedules.data,'russian-draughts');const q=useQuery({queryKey:['my-draughts',userId],queryFn:()=>read(),enabled:!!userId&&visible,refetchInterval:15000});const invite=q.data?.find(m=>m.status==='invited'&&!dismissed.includes(m.room_id));if(!invite||!visible)return null;return <aside className="fixed inset-x-4 top-24 z-[145] mx-auto grid max-w-sm grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-secondary bg-card p-3"><Button disabled={busy} variant="ghost" className="h-auto min-w-0 justify-start whitespace-normal" onClick={async()=>{setBusy(true);try{await action({data:{action:'accept',room:invite.room_id}});await q.refetch();await nav({to:'/gaming/dame',search:{room:invite.room_id}});}catch{toast.error(lang==='ru'?'Приглашение больше недоступно':'Invitația nu mai este disponibilă');setDismissed(v=>[...v,invite.room_id]);}finally{setBusy(false);}}}><Eye/>{lang==='ru'?'Смотреть шашки · приглашение':'Privește damele · invitație'}</Button><Button variant="ghost" size="icon" aria-label={lang==='ru'?'Позже':'Mai târziu'} onClick={()=>setDismissed(v=>[...v,invite.room_id])}><X/></Button></aside>;}