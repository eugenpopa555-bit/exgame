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

type DiamondTier = 'd110' | 'd572' | 'd999';
type Draft = {
  enabled: boolean; clothes: string; d110: string; d572: string; d999: string;
  d110Enabled: boolean; d572Enabled: boolean; d999Enabled: boolean; d110Stock: string; d572Stock: string; d999Stock: string;
};

/** Each diamond tier needs both the owner's switch and a remaining prize count. */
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
  useEffect(() => {
    if (data && !draft) setDraft({
      enabled: data.enabled, clothes: String(data.clothes), d110: String(data.d110), d572: String(data.d572), d999: String(data.d999),
      d110Enabled: data.d110Enabled, d572Enabled: data.d572Enabled, d999Enabled: data.d999Enabled,
      d110Stock: String(data.d110Stock), d572Stock: String(data.d572Stock), d999Stock: String(data.d999Stock),
    });
  }, [data, draft]);
  const num = (text: string) => (text.trim() === '' ? Number.NaN : Number(text.replace(',', '.')));
  const chances = draft ? { clothes: num(draft.clothes), d110: num(draft.d110), d572: num(draft.d572), d999: num(draft.d999) } : null;
  const stocks = draft ? { d110: num(draft.d110Stock), d572: num(draft.d572Stock), d999: num(draft.d999Stock) } : null;
  const validStock = (value: number) => Number.isInteger(value) && value >= 0 && value <= 1000000;
  const ok = !!chances && !!stocks && validOutfitChances(chances) && Object.values(stocks).every(validStock);
  const activeChances = chances && draft && stocks ? {
    ...chances,
    d110: draft.d110Enabled && stocks.d110 > 0 ? chances.d110 : 0,
    d572: draft.d572Enabled && stocks.d572 > 0 ? chances.d572 : 0,
    d999: draft.d999Enabled && stocks.d999 > 0 ? chances.d999 : 0,
  } : null;

  const diamondEditor = (tier: DiamondTier) => {
    if (!draft) return null;
    const amount = { d110: 110, d572: 572, d999: 999 }[tier];
    const enabledKey = `${tier}Enabled` as const, stockKey = `${tier}Stock` as const;
    return <div className="space-y-3 rounded-2xl border border-border bg-secondary/45 p-3">
      <div className="flex items-center justify-between gap-4">
        <label htmlFor={`admin-outfit-${tier}-on`} className="font-semibold">{L('Poate cădea', 'Может выпадать')} {amount} 💎</label>
        <Switch id={`admin-outfit-${tier}-on`} checked={draft[enabledKey]} onCheckedChange={(value) => setDraft({ ...draft, [enabledKey]: value })} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1 text-sm font-semibold">{L('Premii disponibile', 'Доступно призов')}
          <Input inputMode="numeric" value={draft[stockKey]} aria-label={`${L('Premii disponibile', 'Доступно призов')} ${amount}`} onChange={(event) => setDraft({ ...draft, [stockKey]: event.target.value })} />
        </label>
        <label className="space-y-1 text-sm font-semibold">{L('Șansă', 'Шанс')} (%)
          <Input inputMode="decimal" value={draft[tier]} aria-label={`${amount} 💎 %`} onChange={(event) => setDraft({ ...draft, [tier]: event.target.value })} />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">{L('La fiecare câștig scade cu unul. La zero se oprește automat.', 'Каждый выигрыш уменьшает число на один. При нуле приз останавливается автоматически.')}</p>
    </div>;
  };

  return <section className="glass-card mb-6 space-y-4 p-4">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Shirt className="size-6" /></span>
      <div><h2 className="text-xl">{L('Roata cu haine pentru foc', 'Колесо с одеждой для пламени')}</h2><p className="text-sm text-muted-foreground">{L('Niciun diamant nu cade până nu activezi premiul și numărul disponibil. Alege separat 110, 572 sau 999 și șansa fiecăruia; restul sunt haine sau monede.', 'Ни один алмаз не выпадает, пока ты не включишь приз и его доступное количество. Выбери отдельно 110, 572 или 999 и шанс каждого; остальное — одежда или монеты.')}</p></div>
    </div>
    {isError && <p role="alert" className="text-sm text-destructive">{L('Setările nu au putut fi citite.', 'Не удалось прочитать настройки.')}</p>}
    {draft && data && <>
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/45 p-3">
        <label htmlFor="admin-outfit-spin-on" className="font-semibold">{L('Roata apare la intrare', 'Колесо показывается при входе')}</label>
        <Switch id="admin-outfit-spin-on" checked={draft.enabled} onCheckedChange={(enabled) => setDraft({ ...draft, enabled })} />
      </div>
      <label className="block space-y-1 text-sm font-semibold">{L('Haine', 'Одежда')} (%)
        <Input inputMode="decimal" value={draft.clothes} aria-label={`${L('Haine', 'Одежда')} %`} onChange={(event) => setDraft({ ...draft, clothes: event.target.value })} />
      </label>
      {diamondEditor('d110')}
      {diamondEditor('d572')}
      {diamondEditor('d999')}
      {ok && activeChances ? <div className="space-y-1 rounded-2xl border border-border p-3 text-sm">
        <p>{L('Cad monede', 'Выпадают монеты')}: <b>{Math.round((100 - outfitChancesTotal(activeChances)) * 100) / 100}%</b></p>
        <p>{L('În medie dai', 'В среднем ты отдаёшь')} <b>{averageOutfitDiamonds(activeChances).toFixed(2)} 💎</b> {L('la o rotire', 'за одно вращение')} · <b>{Math.round(averageOutfitDiamonds(activeChances) * 100)} 💎</b> {L('la 100 de rotiri', 'на 100 вращений')}</p>
        <p className="text-muted-foreground">{L(`A doua rotire costă jucătorul ${data.costs[0]} 💎, a treia ${data.costs[1]} 💎.`, `Второе вращение стоит игроку ${data.costs[0]} 💎, третье ${data.costs[1]} 💎.`)}</p>
      </div> : <p role="alert" className="text-sm text-destructive">{L('Folosește procente valide și numere întregi de premii de la 0; procentele împreună nu pot depăși 100%.', 'Используй допустимые проценты и целые числа призов от 0; вместе проценты не могут превышать 100%.')}</p>}
      <Button className="h-12 w-full rounded-full" disabled={busy || !ok} onClick={async () => {
        if (!chances || !ok || !draft || !stocks) return;
        setBusy(true);
        try {
          const saved: OutfitSpinAdminState = await save({ data: {
            enabled: draft.enabled, ...chances,
            d110Enabled: draft.d110Enabled, d572Enabled: draft.d572Enabled, d999Enabled: draft.d999Enabled,
            d110Stock: stocks.d110, d572Stock: stocks.d572, d999Stock: stocks.d999,
          } });
          client.setQueryData(['admin-outfit-spin', userId], saved);
          toast.success(L('Premiile au fost salvate', 'Призы сохранены'));
        } catch { toast.error(L('Nu s-a putut salva', 'Не удалось сохранить')); }
        finally { setBusy(false); }
      }}>{L('Salvează premiile', 'Сохранить призы')}</Button>
      <p className="text-sm text-muted-foreground">{L('Azi', 'Сегодня')}: {data.today.spins} {L('rotiri', 'вращений')} ({data.today.paid} {L('plătite', 'платных')}) · {data.today.clothes} {L('haine', 'вещей')} · {L('date', 'выдано')} {data.today.diamonds} 💎 · {L('încasate', 'получено')} {data.today.income} 💎 · {data.today.coins} {L('monede', 'монет')}</p>
    </>}
  </section>;
}
