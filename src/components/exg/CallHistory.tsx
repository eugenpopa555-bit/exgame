import { useQuery } from '@tanstack/react-query';
import { PhoneIncoming, PhoneOutgoing, Video } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { callDuration, callBelongsToConversation } from '@/lib/call-media';

/** Finished calls of this conversation, each placed in the chat at the moment it ended. */
export function useCallHistory(peerId: string) {
  const { userId } = useAuth();
  const history = useQuery({
    queryKey: ['call-history', userId, peerId], enabled: !!userId, refetchInterval: 5000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('voice_history', { _peer: peerId });
      if (error) throw error;
      return data;
    },
  });
  return (history.data ?? [])
    .filter(c => callBelongsToConversation(c, userId, peerId))
    .filter(c => !!c.ended_at || c.status === 'missed' || c.status === 'declined')
    .map(c => ({ ...c, at: c.ended_at ?? c.created_at }));
}

export type CallEntry = ReturnType<typeof useCallHistory>[number];

export function CallRow({ c }: { c: CallEntry }) {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const label = c.status === 'missed' ? (ru ? 'Пропущенный звонок' : 'Apel pierdut') : c.status === 'declined' ? (ru ? 'Отклонён' : 'Apel refuzat') : c.connected_at ? (ru ? 'Завершён' : 'Apel încheiat') : (ru ? 'Без соединения' : 'Fără conexiune');
  const duration = c.connected_at && c.ended_at ? callDuration(c.connected_at, Date.parse(c.ended_at)) : null;
  const Icon = c.media_kind === 'video' ? Video : c.caller_id === userId ? PhoneOutgoing : PhoneIncoming;
  return <div className="flex justify-center py-1"><div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground"><Icon className={`size-4 shrink-0 ${c.status === 'missed' ? 'text-destructive' : 'text-secondary'}`} /><span>{label}{duration !== null ? ` · ${Math.floor(duration / 60)}:${String(duration % 60).padStart(2,'0')}` : ''}</span><time dateTime={c.at}>{new Date(c.at).toLocaleTimeString(ru ? 'ru-RU' : 'ro-RO', { hour: '2-digit', minute: '2-digit' })}</time></div></div>;
}
