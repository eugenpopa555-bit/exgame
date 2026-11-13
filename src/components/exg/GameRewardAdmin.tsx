import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { getGameRewardControls, setWheelRewardDelivery } from '@/lib/game-rewards.functions';
import { useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/lib/i18n';
import { Switch } from '@/components/ui/switch';

export function GameRewardAdmin() {
  const { lang } = useI18n();
  const read = useServerFn(getGameRewardControls);
  const save = useServerFn(setWheelRewardDelivery);
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['game-reward-controls'], queryFn: () => read() });
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  return <section className="space-y-4 border-y border-border py-5">
    <h2 className="text-xl">{L('Premii reale · EX GAMING', 'Реальные призы · EX GAMING')}</h2>
    <p>{L('Buget zilnic', 'Дневной бюджет')}: {q.data?.daily_limit_usd ?? 10} USD</p>
    <p>{L('Premiu DIAMOND', 'Приз DIAMOND')}: 110 💎</p>
    <div className="flex items-center justify-between gap-4"><label htmlFor="reward-wheel">{L('Livrare roată', 'Доставка призов колеса')}</label><Switch id="reward-wheel" checked={q.data?.wheel_enabled ?? false} disabled={busy || !q.data} onCheckedChange={async enabled => {
      setBusy(true);
      try { await save({ data: { enabled } }); await q.refetch(); }
      catch { toast.error(L('Nu s-a putut salva.', 'Не удалось сохранить.')); }
      finally { setBusy(false); }
    }} /></div>
    <div className="flex items-center justify-between gap-4"><label htmlFor="reward-diamond">{L('Livrare DIAMOND', 'Доставка DIAMOND')}</label><Switch id="reward-diamond" checked={false} disabled /></div>
    <p role="status" className="text-sm text-muted-foreground">{L('DIAMOND: livrarea rămâne oprită până la verificarea independentă a câștigătorului. DEMO nu livrează diamante.', 'DIAMOND: доставка отключена до независимой проверки победителя. DEMO не выдаёт алмазы.')}</p>
    {q.isError && <p role="alert" className="text-destructive">{L('Setările nu sunt disponibile.', 'Настройки недоступны.')}</p>}
  </section>;
}