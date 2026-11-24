import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { bankPrize } from '@/lib/wallet.functions';
import { refreshPrizeQueries, type WalletReward } from '@/lib/prize-rewards';
import { PrizeWallet } from './PrizeWallet';

export function PrizeActions({ reward }: { reward: WalletReward }) {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const bank = useServerFn(bankPrize);
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const save = async () => {
    if (busy || saved) return;
    setBusy(true);
    try {
      await bank({ data: { prize: reward.id, source: reward.source } });
      setSaved(true);
      await refreshPrizeQueries(client, userId);
      toast.success(L('Premiu pus în portofel', 'Приз добавлен в кошелёк'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : L('Verifică premiul', 'Проверь приз'));
      await refreshPrizeQueries(client, userId);
    } finally { setBusy(false); }
  };
  return <div className="w-full space-y-2">
    <div className="grid grid-cols-2 gap-2">
      <Button variant="secondary" disabled={busy || saved} onClick={() => void save()} className="min-w-0"><Wallet className="h-5 w-5" />{saved ? L('Salvat ✓', 'Сохранено ✓') : L('În portofel', 'В кошелёк')}</Button>
      <PrizeWallet label withdrawTrigger reward={reward} />
    </div>
    {reward.diamonds < 500 && <p className="text-xs leading-relaxed text-muted-foreground">{L('Extragerea începe de la 500 💎. Premiul se adaugă la diamantele strânse.', 'Вывод от 500 💎. Приз добавляется к накопленным алмазам.')}</p>}
  </div>;
}