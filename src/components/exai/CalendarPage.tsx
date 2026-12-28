import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Link } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import { exaiMe } from '@/lib/exai-account.functions';
import { useExaiLang } from './ExaiLegal';
import { AccountAi } from './AccountAi';
import { CalendarPanel,CalendarDue } from './CalendarPanel';
import type { Words } from './GuestAi';
export default function CalendarPage(){const me=useServerFn(exaiMe),{ui}=useExaiLang();const q=useQuery({queryKey:['exai-me'],queryFn:()=>me(),retry:1});const T:Words=(ro,ru,en)=>ui==='ru'?ru:ui==='en'?en:ro;return <main className="exai excal-page" lang={ui}><Link className="excal-back" to="/exai"><ChevronLeft/>{T('Înapoi la EX AI','Назад в EX AI','Back to EX AI')}</Link>{q.isPending?<p role="status">{T('Se deschide…','Открываю…','Opening…')}</p>:q.isError?<p role="alert">{T('Verifică internetul și încearcă iar.','Проверь интернет и повтори.','Check your internet connection and retry.')}<button onClick={()=>void q.refetch()}>{T('Încearcă iar','Повторить','Retry')}</button></p>:q.data?.account?<><CalendarPanel T={T} email={q.data.account.email}/><CalendarDue T={T} email={q.data.account.email}/></>:<AccountAi/>}</main>;}
