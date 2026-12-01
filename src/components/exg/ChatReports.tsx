import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useI18n } from '@/lib/i18n';

export type ChatReportTarget = { id: string; kind: 'conversation' | 'dm' | 'clan'; message?: string };
export function ChatReportDialog({ target, onClose }: { target: ChatReportTarget | null; onClose: () => void }) {
  const ru = useI18n().lang === 'ru';
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  return <Dialog open={!!target} onOpenChange={v => { if (!v) onClose(); }}><DialogContent className="max-w-[320px]"><DialogTitle>{ru ? 'Пожаловаться' : 'Raportează'}</DialogTitle><textarea aria-label={ru ? 'Причина' : 'Cauza raportului'} placeholder={ru ? 'Укажи причину…' : 'Scrie cauza…'} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} className="min-h-28 w-full rounded-lg border border-border bg-background p-3" /><Button disabled={busy || reason.trim().length < 3} onClick={async () => {
    if (!target) return; setBusy(true);
    const { error } = await supabase.rpc('chat_report', { _target: target.id, _kind: target.kind, _reason: reason, ...(target.message ? { _message: target.message } : {}) });
    setBusy(false); if (error) toast.error(ru ? 'Не удалось отправить' : 'Nu s-a putut trimite'); else { toast.success(ru ? 'Жалоба отправлена' : 'Raport trimis'); setReason(''); onClose(); }
  }}>{ru ? 'Отправить' : 'Trimite raportul'}</Button></DialogContent></Dialog>;
}

export function ChatReportsAdmin() {
  const ru = useI18n().lang === 'ru';
  const q = useQuery({ queryKey: ['chat-reports-admin'], queryFn: async () => { const { data, error } = await supabase.from('chat_reports').select('*,target:profiles!chat_reports_target_id_fkey(ff_nickname,ff_uid),reporter:profiles!chat_reports_reporter_id_fkey(ff_nickname)').eq('status', 'pending').order('created_at').limit(100); if (error) throw error; return data; } });
  const [response, setResponse] = useState<Record<string,string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  return <section className="space-y-3"><h2>{ru ? 'Жалобы чата' : 'Rapoarte chat'}</h2>{q.data?.map(r => <article key={r.id} className="space-y-2 border-b border-border py-3"><p><b>{r.target?.ff_nickname ?? '—'}</b> · ID {r.target?.ff_uid ?? '—'}</p><p className="text-xs text-muted-foreground">{ru?'От':'De la'} {r.reporter?.ff_nickname ?? '—'} · {new Date(r.created_at).toLocaleString()}</p><p className="whitespace-pre-wrap break-words">{r.reason}</p><textarea aria-label={ru ? 'Ответ' : 'Răspuns pentru jucător'} placeholder={ru ? 'Объяснение игроку…' : 'Explicație pentru jucător…'} value={response[r.id] ?? ''} onChange={e => setResponse(v => ({ ...v, [r.id]: e.target.value }))} className="w-full rounded-lg border border-border bg-background p-2" maxLength={1000} /><div className="flex gap-2">{[true,false].map(ban => <Button key={String(ban)} variant={ban ? 'destructive' : 'outline'} disabled={!!busy || (response[r.id] ?? '').trim().length < 3} onClick={async () => { setBusy(r.id); const { error } = await supabase.rpc('chat_report_decide', { _id:r.id, _ban:ban, _response:response[r.id] ?? '' }); setBusy(null); if(error) toast.error(ru?'Ошибка':'Eroare'); else { toast.success(ru?'Ответ отправлен':'Răspuns trimis'); void q.refetch(); } }}>{ban ? (ru?'Заблокировать':'Blochează') : (ru?'Отложить':'Amână')}</Button>)}</div></article>)}</section>;
}