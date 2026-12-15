import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { Shirt } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { adminOutfitSpin, adminSaveOutfitSpin, type OutfitSpinAdminState } from '@/lib/outfit-spin.functions';
import { averageOutfitDiamonds, outfitChancesTotal, validOutfitChances } from '@/lib/outfit-spin';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

type Draft = { enabled: boolean; clothes: string; d110: string; d572: string };

/** The owner chooses how often the wardrobe wheel gives clothes and diamonds. 999 has no setting: it can never be won. */
export function OutfitSpinAdmin() {
  const { lang } = useI18n();
  const { userId } = useAuth();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const read = useServerFn(adminOutfitSpin);
  const save = useServerFn(adminSaveOutfitSpin);
  const client = useQueryClient();
  const { data, isError } = useQuery({ queryKey: ['admin-outfit-spin', userId], queryFn: () => read(), enabled: !!userId, refetchInterval: 30_000 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data && !draft) setDraft({ enabled: data.enabled, clothes: String(data.clothes), d110: String(data.d110), d572: String(data.d572) }); }, [data, draft]);
  const num = (text: string) => (text.trim() === '' ? Number.NaN : Number(text.replace(',', '.')));
  const chances = draft ? { clothes: num(draft.clothes), d110: num(draft.d110), d572: num(draft.d572) } : null;
  const ok = !!chances && validOutfitChances(chances);
  const fields = [['clothes', L('Haine', 'Одежда')], ['d110', '110 💎'], ['d572', '572 💎']] as const;

  return <section className="glass-card mb-6 space-y-4 p-4">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Shirt className="size-6" /></span>
      <div><h2 className="text-xl">{L('Roata cu haine pentru foc', 'Колесо с одеждой для пламени')}</h2><p className="text-sm text-muted-foreground">{L('O rotire gratuită pe zi la intrare. Alege cât de des cad hainele și diamantele; restul sunt monede. 999 💎 nu cade niciodată.', 'Одно бесплатное вращение в день при входе. Выбери, как часто выпадают одежда и алмазы; остальное — монеты. 999 💎 не выпадает никогда.')}</p></div>
    </div>
    {isError && <p role="alert" className="text-sm text-destructive">{L('Setările nu au putut fi citite.', 'Не удалось прочитать настройки.')}</p>}
    {draft && data && <>
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/45 p-3">
        <label htmlFor="admin-outfit-spin-on" className="font-semibold">{L('Roata apare la intrare', 'Колесо показывается при входе')}</label>
        <Switch id="admin-outfit-spin-on" checked={draft.enabled} onCheckedChange={(enabled) => setDraft({ ...draft, enabled })} />
      </div>
      <div className="grid grid-cols-3 gap-3">
        {fields.map(([key, label]) => <label key={key} className="space-y-1 text-sm font-semibold">{label} <span className="font-normal text-muted-foreground">%</span>
          <Input inputMode="decimal" value={draft[key]} aria-label={`${label} %`} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
        </label>)}
      </div>
      {ok && chances ? <div className="space-y-1 rounded-2xl border border-border p-3 text-sm">
        <p>{L('Cad monede', 'Выпадают монеты')}: <b>{Math.round((100 - outfitChancesTotal(chances)) * 100) / 100}%</b></p>
        <p>{L('În medie dai', 'В среднем ты отдаёшь')} <b>{averageOutfitDiamonds(chances).toFixed(2)} 💎</b> {L('la o rotire', 'за одно вращение')} · <b>{Math.round(averageOutfitDiamonds(chances) * 100)} 💎</b> {L('la 100 de rotiri', 'на 100 вращений')}</p>
        <p className="text-muted-foreground">{L(`A doua rotire costă jucătorul ${data.costs[0]} 💎, a treia ${data.costs[1]} 💎.`, `Второе вращение стоит игроку ${data.costs[0]} 💎, третье ${data.costs[1]} 💎.`)}</p>
      </div> : <p role="alert" className="text-sm text-destructive">{L('Procentele trebuie să fie numere de la 0 și să nu depășească împreună 100%.', 'Проценты должны быть числами от 0 и вместе не превышать 100%.')}</p>}
      <Button className="h-12 w-full rounded-full" disabled={busy || !ok} onClick={async () => {
        if (!chances || !ok) return;
        setBusy(true);
        try {
          const saved: OutfitSpinAdminState = await save({ data: { enabled: draft.enabled, ...chances } });
          client.setQueryData(['admin-outfit-spin', userId], saved);
          toast.success(L('Procentele au fost salvate', 'Проценты сохранены'));
        } catch { toast.error(L('Nu s-a putut salva', 'Не удалось сохранить')); }
        finally { setBusy(false); }
      }}>{L('Salvează procentele', 'Сохранить проценты')}</Button>
      <p className="text-sm text-muted-foreground">{L('Azi', 'Сегодня')}: {data.today.spins} {L('rotiri', 'вращений')} ({data.today.paid} {L('plătite', 'платных')}) · {data.today.clothes} {L('haine', 'вещей')} · {L('date', 'выдано')} {data.today.diamonds} 💎 · {L('încasate', 'получено')} {data.today.income} 💎 · {data.today.coins} {L('monede', 'монет')}</p>
    </>}
  </section>;
}
