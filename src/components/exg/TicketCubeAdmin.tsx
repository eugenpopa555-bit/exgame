import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { Ticket } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { adminSaveTicketCube, adminTicketCube, type TicketCubeAdminState } from '@/lib/ticket-cube.functions';
import { averageTickets, cubeChancesTotal, validCubeChances } from '@/lib/ticket-cube';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

const FIELDS = [['two', 'X2'], ['three', 'X3'], ['four', 'X4'], ['five', 'X5']] as const;
type Draft = { enabled: boolean; two: string; three: string; four: string; five: string };

/** The owner chooses how often the daily cube gives more than one ticket, so the exchange stays affordable. */
export function TicketCubeAdmin() {
  const { lang } = useI18n();
  const { userId } = useAuth();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const read = useServerFn(adminTicketCube);
  const save = useServerFn(adminSaveTicketCube);
  const client = useQueryClient();
  const { data, isError } = useQuery({ queryKey: ['admin-ticket-cube', userId], queryFn: () => read(), enabled: !!userId, refetchInterval: 30_000 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data && !draft) setDraft({ enabled: data.enabled, two: String(data.two), three: String(data.three), four: String(data.four), five: String(data.five) }); }, [data, draft]);
  const num = (text: string) => (text.trim() === '' ? Number.NaN : Number(text.replace(',', '.')));
  const chances = draft ? { two: num(draft.two), three: num(draft.three), four: num(draft.four), five: num(draft.five) } : null;
  const ok = !!chances && validCubeChances(chances);
  const single = ok && chances ? Math.round((100 - cubeChancesTotal(chances)) * 100) / 100 : null;
  const perDay = ok && chances && data ? (averageTickets(chances) * data.rateDiamonds) / data.rateTickets : 0;

  return <section className="glass-card mb-6 space-y-4 p-4">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Ticket className="size-6" /></span>
      <div><h2 className="text-xl">{L('Cubul cu cartonașe', 'Куб с билетами')}</h2><p className="text-sm text-muted-foreground">{L('O dată pe zi fiecare jucător primește sigur 1 cartonaș. Alege cât de des cad mai multe.', 'Раз в день каждый игрок точно получает 1 билет. Выбери, как часто выпадает больше.')}</p></div>
    </div>
    {isError && <p role="alert" className="text-sm text-destructive">{L('Setările nu au putut fi citite.', 'Не удалось прочитать настройки.')}</p>}
    {draft && data && <>
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/45 p-3">
        <label htmlFor="admin-ticket-cube-on" className="font-semibold">{L('Cubul apare la intrare', 'Куб показывается при входе')}</label>
        <Switch id="admin-ticket-cube-on" checked={draft.enabled} onCheckedChange={(enabled) => setDraft({ ...draft, enabled })} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {FIELDS.map(([key, label]) => <label key={key} className="space-y-1 text-sm font-semibold">{label} <span className="font-normal text-muted-foreground">%</span>
          <Input inputMode="decimal" value={draft[key]} aria-label={`${label} %`} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
        </label>)}
      </div>
      {ok && chances ? <div className="space-y-1 rounded-2xl border border-border p-3 text-sm">
        <p>{L('Cade un singur cartonaș (X1)', 'Выпадает один билет (X1)')}: <b>{single}%</b></p>
        <p>{L('În medie dai', 'В среднем ты отдаёшь')} <b>{averageTickets(chances).toFixed(2)}</b> {L('cartonașe pe zi unui jucător', 'билета в день одному игроку')} = <b>{perDay.toFixed(2)} 💎</b> · <b>{Math.round(perDay * 100)} 💎</b> {L('la 100 de jucători pe zi', 'на 100 игроков в день')}</p>
        <p className="text-muted-foreground">{L(`Schimb: ${data.rateTickets} cartonașe = ${data.rateDiamonds} 💎 în portofel.`, `Обмен: ${data.rateTickets} билетов = ${data.rateDiamonds} 💎 в кошелёк.`)}</p>
      </div> : <p role="alert" className="text-sm text-destructive">{L('Procentele trebuie să fie numere de la 0 și să nu depășească împreună 100%.', 'Проценты должны быть числами от 0 и вместе не превышать 100%.')}</p>}
      <Button className="h-12 w-full rounded-full" disabled={busy || !ok} onClick={async () => {
        if (!chances || !ok) return;
        setBusy(true);
        try {
          const saved: TicketCubeAdminState = await save({ data: { enabled: draft.enabled, ...chances } });
          client.setQueryData(['admin-ticket-cube', userId], saved);
          toast.success(L('Procentele au fost salvate', 'Проценты сохранены'));
        } catch { toast.error(L('Nu s-a putut salva', 'Не удалось сохранить')); }
        finally { setBusy(false); }
      }}>{L('Salvează procentele', 'Сохранить проценты')}</Button>
      <p className="text-sm text-muted-foreground">{L('Azi', 'Сегодня')}: {data.today.openings} {L('deschideri', 'открытий')} · {data.today.tickets} {L('cartonașe date', 'билетов выдано')} · {L('ultimele 24 h', 'за 24 ч')}: {data.today.exchanged} {L('cartonașe schimbate în', 'билетов обменяно на')} {data.today.diamonds} 💎</p>
    </>}
  </section>;
}
