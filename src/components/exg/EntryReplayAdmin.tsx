import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { RotateCcw } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { adminReplayEntry, type EntryReplayResult } from '@/lib/entry-spin.functions';
import { Button } from '@/components/ui/button';

/** The owner gives every player today's entry screens again; a second press confirms, because each send can pay prizes once more. */
export function EntryReplayAdmin() {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const replay = useServerFn(adminReplayEntry);
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<EntryReplayResult | null>(null);

  return <section className="glass-card mb-6 space-y-4 p-4">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><RotateCcw className="size-6" /></span>
      <div><h2 className="text-xl">{L('Trimite din nou tuturor', 'Отправить всем заново')}</h2><p className="text-sm text-muted-foreground">{L('Toți jucătorii primesc azi încă o dată roata de la intrare, cubul cu cartonașe, antrenamentul cu monede, roata cu haine pentru foc și cufărul cu cheie, de la zero. Ce au câștigat deja rămâne la ei.', 'Все игроки сегодня ещё раз получают вращение при входе, куб с билетами, тренировку с монетами, колесо с одеждой для пламени и сундук с ключом, с нуля. Уже выигранное остаётся у них.')}</p></div>
    </div>
    {!asking
      ? <Button type="button" className="h-12 w-full rounded-full" disabled={busy} onClick={() => setAsking(true)}>{L('Trimite din nou tuturor', 'Отправить всем заново')}</Button>
      : <div className="space-y-3 rounded-2xl border border-border bg-secondary/45 p-3">
        <p className="text-sm font-semibold">{L('Sigur? Fiecare jucător va putea câștiga încă o dată diamante, cartonașe, monede și haine azi.', 'Точно? Каждый игрок сможет сегодня ещё раз выиграть алмазы, билеты, монеты и одежду.')}</p>
        <div className="grid grid-cols-2 gap-3">
          <Button type="button" variant="outline" className="h-12 rounded-full" disabled={busy} onClick={() => setAsking(false)}>{L('Nu', 'Нет')}</Button>
          <Button type="button" className="h-12 rounded-full" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const done = await replay();
              setLast(done);
              setAsking(false);
              // The owner's own prepared turns appear without a reload.
              void client.invalidateQueries({ queryKey: ['entry-gifts'] });
              void client.invalidateQueries({ queryKey: ['admin-entry-spin'] });
              toast.success(L('Trimis tuturor', 'Отправлено всем'));
            } catch { toast.error(L('Nu s-a putut trimite', 'Не удалось отправить')); }
            finally { setBusy(false); }
          }}>{L('Da, trimite', 'Да, отправить')}</Button>
        </div>
      </div>}
    {last && <p className="text-sm text-muted-foreground" role="status">{L(`Reluat pentru cei care jucaseră azi: ${last.spins} la roată, ${last.cubes} la cub, ${last.trainings} la antrenament, ${last.outfits} la roata cu haine, ${last.chests} la cufăr. Trimiteri azi: ${last.sentToday}.`, `Сброшено для тех, кто уже играл сегодня: ${last.spins} вращение, ${last.cubes} куб, ${last.trainings} тренировка, ${last.outfits} колесо с одеждой, ${last.chests} сундук. Отправок сегодня: ${last.sentToday}.`)}</p>}
  </section>;
}
