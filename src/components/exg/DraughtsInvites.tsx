import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useNavigate } from '@tanstack/react-router';
import { Check, Eye, LoaderCircle, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { draughtsAction } from '@/lib/draughts.functions';
import { isGameVisible, useGameSchedules } from '@/lib/game-schedule';
import { useDraughtsRooms } from '@/lib/use-draughts-rooms';
import cover from '@/assets/draughts-cover.png.asset.json';

/** One non-modal host across the app; refusal updates membership, not device state. */
export function DraughtsInvites() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const action = useServerFn(draughtsAction);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useDraughtsRooms();
  const schedules = useGameSchedules();
  const [pending, setPending] = useState<'accept' | 'refuse' | null>(null);
  const answering = useRef(false);
  const invite = q.data?.find(m => m.status === 'invited' &&
    (m.draughts_rooms.status === 'waiting' || m.draughts_rooms.status === 'playing'));
  if (!userId || !invite || !isGameVisible(schedules.data, 'russian-draughts')) return null;
  const spectator = invite.role === 'spectator';

  const answer = async (accept: boolean) => {
    if (answering.current) return;
    answering.current = true;
    setPending(accept ? 'accept' : 'refuse');
    try {
      await action({ data: { action: accept ? 'accept' : 'leave', room: invite.room_id } });
      await qc.invalidateQueries({ queryKey: ['my-draughts', userId] });
      if (accept) await navigate({ to: '/gaming/dame', search: { room: invite.room_id } });
      else toast.success(L('Invitație refuzată', 'Приглашение отклонено'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : L('Răspunsul nu s-a confirmat. Reîncearcă.', 'Ответ не подтверждён. Попробуй ещё раз.'));
      await q.refetch();
    } finally {
      answering.current = false;
      setPending(null);
    }
  };

  return <aside role="alertdialog" aria-modal="false" aria-labelledby="draughts-invite-title" aria-describedby="draughts-invite-description"
    className="fixed inset-x-3 top-[max(12px,env(safe-area-inset-top))] z-[145] mx-auto max-h-[calc(100dvh-24px)] w-auto max-w-[340px] overflow-y-auto rounded-lg border border-secondary bg-card p-4 text-card-foreground shadow-lg">
    <div className="flex items-center gap-3">
      <img src={cover.url} alt="" width={60} height={60} className="h-[60px] w-[60px] shrink-0 rounded-md object-cover"/>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-secondary">EX · {L('DAME', 'ШАШКИ')} · DEMO</p>
        <h2 id="draughts-invite-title" className="mt-1 flex items-center gap-2 text-base font-semibold">
          {spectator ? <Eye className="h-4 w-4 shrink-0"/> : <Users className="h-4 w-4 shrink-0"/>}
          {spectator ? L('Invitație spectator', 'Приглашение зрителя') : L('Invitație la meci', 'Приглашение на матч')}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">{L('Camera', 'Комната')} {invite.room_id.slice(0, 8).toUpperCase()}</p>
      </div>
    </div>
    <p id="draughts-invite-description" className="mt-3 text-sm">
      {spectator ? L('Ești invitat să privești partida, doar ca spectator.', 'Тебя пригласили смотреть партию, только зрителем.') : L('Ești invitat să joci 1 la 1, ca adversar.', 'Тебя пригласили сыграть 1 на 1, соперником.')}
    </p>
    <div className="mt-4 grid grid-cols-2 gap-2">
      <Button variant="outline" disabled={pending !== null} onClick={() => void answer(false)}>
        {pending === 'refuse' ? <LoaderCircle className="animate-spin motion-reduce:animate-none"/> : <X/>}{L('Refuză', 'Отклонить')}
      </Button>
      <Button disabled={pending !== null} className="bg-secondary text-secondary-foreground hover:bg-secondary/90" onClick={() => void answer(true)}>
        {pending === 'accept' ? <LoaderCircle className="animate-spin motion-reduce:animate-none"/> : <Check/>}{L('Acceptă', 'Принять')}
      </Button>
    </div>
  </aside>;
}