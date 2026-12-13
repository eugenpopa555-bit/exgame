import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { Gem } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { adminEntrySpin, adminSaveEntrySpin, type EntrySpinAdminState } from '@/lib/entry-spin.functions';
import { averageDiamonds, chancesTotal, validChances } from '@/lib/entry-spin';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

const FIELDS = [['one', '1 💎'], ['five', '5 💎'], ['ten', '10 💎'], ['box', '📦']] as const;
type Draft = { enabled: boolean; one: string; five: string; ten: string; box: string };

/** The owner chooses how often the entry spin pays, so the daily cost stays under control. */
export function EntrySpinAdmin() {
  const { lang } = useI18n();
  const { userId } = useAuth();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const read = useServerFn(adminEntrySpin);
  const save = useServerFn(adminSaveEntrySpin);
  const client = useQueryClient();
  const { data, isError } = useQuery({ queryKey: ['admin-entry-spin', userId], queryFn: () => read(), enabled: !!userId, refetchInterval: 30_000 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data && !draft) setDraft({ enabled: data.enabled, one: String(data.one), five: String(data.five), ten: String(data.ten), box: String(data.box) }); }, [data, draft]);
  const num = (text: string) => (text.trim() === '' ? Number.NaN : Number(text.replace(',', '.')));
  const chances = draft ? { one: num(draft.one), five: num(draft.five), ten: num(draft.ten), box: num(draft.box) } : null;
  const ok = !!chances && validChances(chances);
  const nothing = ok && chances ? Math.round((100 - chancesTotal(chances)) * 100) / 100 : null;

  return <section className="glass-card mb-6 space-y-4 p-4">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Gem className="size-6" /></span>
      <div><h2 className="text-xl">{L('Roata de la intrare', 'Вращение при входе')}</h2><p className="text-sm text-muted-foreground">{L('O învârtire gratuită pe zi pentru fiecare jucător. Alege cât de des cade fiecare premiu.', 'Одно бесплатное вращение в день для каждого игрока. Выбери, как часто выпадает каждый приз.')}</p></div>
    </div>
    {isError && <p role="alert" className="text-sm text-destructive">{L('Setările nu au putut fi citite.', 'Не удалось прочитать настройки.')}</p>}
    {draft && data && <>
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/45 p-3">
        <label htmlFor="admin-entry-spin-on" className="font-semibold">{L('Roata apare la intrare', 'Вращение показывается при входе')}</label>
        <Switch id="admin-entry-spin-on" checked={draft.enabled} onCheckedChange={(enabled) => setDraft({ ...draft, enabled })} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {FIELDS.map(([key, label]) => <label key={key} className="space-y-1 text-sm font-semibold">{label} <span className="font-normal text-muted-foreground">%</span>
          <Input inputMode="decimal" value={draft[key]} aria-label={`${label} %`} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
        </label>)}
      </div>
      {ok && chances ? <div className="space-y-1 rounded-2xl border border-border p-3 text-sm">
        <p>{L('Nu cade nimic', 'Ничего не выпадает')}: <b>{nothing}%</b></p>
        <p>{L('În medie dai', 'В среднем ты отдаёшь')} <b>{averageDiamonds(chances).toFixed(2)} 💎</b> {L('la o învârtire', 'за одно вращение')} · <b>{Math.round(averageDiamonds(chances) * 100)} 💎</b> {L('la 100 de jucători', 'на 100 игроков')}</p>
        <p className="text-muted-foreground">{L(`A doua învârtire costă jucătorul ${data.cost} 💎 și folosește aceleași procente.`, `Второе вращение стоит игроку ${data.cost} 💎 и использует те же проценты.`)}</p>
      </div> : <p role="alert" className="text-sm text-destructive">{L('Procentele trebuie să fie numere de la 0 și să nu depășească împreună 100%.', 'Проценты должны быть числами от 0 и вместе не превышать 100%.')}</p>}
      <Button className="h-12 w-full rounded-full" disabled={busy || !ok} onClick={async () => {
        if (!chances || !ok) return;
        setBusy(true);
        try {
          const saved: EntrySpinAdminState = await save({ data: { enabled: draft.enabled, ...chances } });
          client.setQueryData(['admin-entry-spin', userId], saved);
          toast.success(L('Procentele au fost salvate', 'Проценты сохранены'));
        } catch { toast.error(L('Nu s-a putut salva', 'Не удалось сохранить')); }
        finally { setBusy(false); }
      }}>{L('Salvează procentele', 'Сохранить проценты')}</Button>
      <p className="text-sm text-muted-foreground">{L('Azi', 'Сегодня')}: {data.today.spins} {L('învârtiri', 'вращений')} ({data.today.paid} {L('plătite', 'платных')}) · {L('date', 'выдано')} {data.today.diamonds} 💎 · {L('încasate', 'получено')} {data.today.income} 💎 · {data.today.boxes} 📦</p>
    </>}
  </section>;
}
