import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { KeyRound } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { adminCardChest, adminSaveCardChest } from '@/lib/card-chest.functions';
import { validChestChances } from '@/lib/card-chest';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

type Draft = { enabled: boolean; rare: string; epic: string; legend: string; albumEnabled: boolean; albumDiamonds: string; albumStock: string };

/** The owner chooses how often rarer cards drop and whether the complete album pays diamonds, how many and to how many players. */
export function CardChestAdmin() {
  const { lang } = useI18n();
  const { userId } = useAuth();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const read = useServerFn(adminCardChest);
  const save = useServerFn(adminSaveCardChest);
  const client = useQueryClient();
  const key = ['admin-card-chest', userId] as const;
  const { data, isError } = useQuery({ queryKey: key, queryFn: () => read(), enabled: !!userId, refetchInterval: 30_000 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data && !draft) setDraft({ enabled: data.enabled, rare: String(data.rare), epic: String(data.epic), legend: String(data.legend), albumEnabled: data.albumEnabled, albumDiamonds: String(data.albumDiamonds), albumStock: String(data.albumStock) }); }, [data, draft]);
  const num = (text: string) => (text.trim() === '' ? Number.NaN : Number(text.replace(',', '.')));
  const chances = draft ? { rare: num(draft.rare), epic: num(draft.epic), legend: num(draft.legend) } : null;
  const diamonds = draft ? num(draft.albumDiamonds) : Number.NaN, stock = draft ? num(draft.albumStock) : Number.NaN;
  const ok = !!chances && validChestChances(chances) && Number.isInteger(diamonds) && diamonds >= 1 && diamonds <= 5000 && Number.isInteger(stock) && stock >= 0;
  const common = chances && validChestChances(chances) ? Math.round((100 - chances.rare - chances.epic - chances.legend) * 100) / 100 : null;

  return <section className="glass-card mb-6 space-y-4 p-4">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><KeyRound className="size-6" /></span>
      <div><h2 className="text-xl">{L('Cufărul cu cheie și albumul', 'Сундук с ключом и альбом')}</h2><p className="text-sm text-muted-foreground">{L('O dată pe zi fiecare jucător deschide un cufăr și primește o carte de colecție. Cărțile și seturile dau doar monede; diamante dă numai albumul complet, cât îl ții pornit aici.', 'Раз в день каждый игрок открывает сундук и получает коллекционную карту. Карты и наборы дают только монеты; алмазы даёт только весь альбом, пока он включён здесь.')}</p></div>
    </div>
    {isError && <p role="alert" className="text-sm text-destructive">{L('Setările nu au putut fi citite.', 'Не удалось прочитать настройки.')}</p>}
    {draft && data && <>
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/45 p-3">
        <label htmlFor="admin-card-chest-on" className="font-semibold">{L('Cufărul apare la intrare', 'Сундук показывается при входе')}</label>
        <Switch id="admin-card-chest-on" checked={draft.enabled} onCheckedChange={(enabled) => setDraft({ ...draft, enabled })} />
      </div>
      <div className="grid grid-cols-3 gap-3">
        {([['rare', L('Rare', 'Редкие')], ['epic', L('Epice', 'Эпические')], ['legend', L('Legendară', 'Легендарная')]] as const).map(([field, label]) => <label key={field} className="space-y-1 text-sm font-semibold">{label} <span className="font-normal text-muted-foreground">%</span>
          <Input inputMode="decimal" value={draft[field]} aria-label={`${label} %`} onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} />
        </label>)}
      </div>
      {common !== null
        ? <p className="rounded-2xl border border-border p-3 text-sm">{L('Carte comună', 'Обычная карта')}: <b>{common}%</b> · {L(`Azi: ${data.today.openings} cufere deschise, ${data.today.paid} pe monede.`, `Сегодня: открыто ${data.today.openings} сундуков, ${data.today.paid} за монеты.`)}</p>
        : <p role="alert" className="text-sm text-destructive">{L('Procentele trebuie să fie numere de la 0 și să nu depășească împreună 100%.', 'Проценты должны быть числами от 0 и вместе не превышать 100%.')}</p>}

      <div className="space-y-3 rounded-2xl border border-border bg-secondary/45 p-3">
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="admin-card-album-on" className="font-semibold">{L('Albumul complet dă diamante', 'Весь альбом даёт алмазы')}</label>
          <Switch id="admin-card-album-on" checked={draft.albumEnabled} onCheckedChange={(albumEnabled) => setDraft({ ...draft, albumEnabled })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-sm font-semibold">{L('Câte diamante', 'Сколько алмазов')}
            <Input inputMode="numeric" value={draft.albumDiamonds} aria-label={L('Câte diamante', 'Сколько алмазов')} onChange={(event) => setDraft({ ...draft, albumDiamonds: event.target.value })} />
          </label>
          <label className="space-y-1 text-sm font-semibold">{L('Câte premii mai sunt', 'Сколько призов осталось')}
            <Input inputMode="numeric" value={draft.albumStock} aria-label={L('Câte premii mai sunt', 'Сколько призов осталось')} onChange={(event) => setDraft({ ...draft, albumStock: event.target.value })} />
          </label>
        </div>
        <p className="text-sm text-muted-foreground">{L(`Premiul se plătește doar cât comutatorul e pornit și mai sunt premii; fiecare jucător îl ia o singură dată. Plătite până acum: ${data.albumsPaid}.`, `Приз выплачивается только пока переключатель включён и призы остались; каждый игрок получает его один раз. Уже выплачено: ${data.albumsPaid}.`)}</p>
      </div>
      <Button className="h-12 w-full rounded-full" disabled={busy || !ok} onClick={async () => {
        if (!chances || !ok) return;
        setBusy(true);
        try {
          const saved = await save({ data: { enabled: draft.enabled, ...chances, albumEnabled: draft.albumEnabled, albumDiamonds: diamonds, albumStock: stock } });
          client.setQueryData(key, saved);
          toast.success(L('Salvat', 'Сохранено'));
        } catch { toast.error(L('Nu s-a putut salva', 'Не удалось сохранить')); }
        finally { setBusy(false); }
      }}>{L('Salvează', 'Сохранить')}</Button>
    </>}
  </section>;
}
