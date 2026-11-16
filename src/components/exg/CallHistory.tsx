import { useQuery } from '@tanstack/react-query';
import { PhoneIncoming, PhoneOutgoing, Video } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { callDuration, callBelongsToConversation } from '@/lib/call-media';

export function CallHistory({ peerId }: { peerId: string }) {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const history = useQuery({
    queryKey: ['call-history', userId, peerId], enabled: !!userId, refetchInterval: 5000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('voice_history', { _peer: peerId });
      if (error) throw error;
      return data;
    },
  });
  const list = history.data?.filter(c => callBelongsToConversation(c, userId, peerId)) ?? [];
  if (!list.length) return null;
  return <section aria-label={ru ? 'История звонков' : 'Istoric apeluri'} className="mb-5 border-b border-border pb-3">
    {list.map(c => {
      const label = c.status === 'missed' ? (ru ? 'Пропущенный звонок' : 'Apel pierdut') : c.status === 'declined' ? (ru ? 'Отклонён' : 'Apel refuzat') : c.connected_at ? (ru ? 'Завершён' : 'Apel încheiat') : (ru ? 'Без соединения' : 'Fără conexiune');
      const duration = c.connected_at && c.ended_at ? callDuration(c.connected_at, Date.parse(c.ended_at)) : null;
      const Icon = c.media_kind === 'video' ? Video : c.caller_id === userId ? PhoneOutgoing : PhoneIncoming;
      return <div key={c.id} className="flex flex-wrap items-center justify-center gap-2 py-2 text-xs text-muted-foreground"><Icon className={`size-4 shrink-0 ${c.status === 'missed' ? 'text-destructive' : 'text-secondary'}`} /><span>{label}{duration !== null ? ` · ${Math.floor(duration / 60)}:${String(duration % 60).padStart(2,'0')}` : ''}</span><time dateTime={c.created_at}>{new Date(c.created_at).toLocaleString(ru ? 'ru-RU' : 'ro-RO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time></div>;
    })}
  </section>;
}