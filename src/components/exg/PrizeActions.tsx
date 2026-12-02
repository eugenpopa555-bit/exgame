import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { bankPrize } from '@/lib/wallet.functions';
import { refreshPrizeQueries, type WalletReward } from '@/lib/prize-rewards';
import { PrizeWallet } from './PrizeWallet';

/** A win is never left waiting for a choice: it goes into the wallet as soon as it is shown. */
export function PrizeActions({ reward }: { reward: WalletReward }) {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const bank = useServerFn(bankPrize);
  const client = useQueryClient();
  const sent = useRef<string | null>(null);
  const [state, setState] = useState<'saving' | 'saved' | 'failed'>('saving');
  useEffect(() => {
    if (!userId || sent.current === reward.id) return;
    sent.current = reward.id;
    setState('saving');
    void bank({ data: { prize: reward.id, source: reward.source } })
      .then(() => setState('saved'), () => setState('failed'))
      .then(() => refreshPrizeQueries(client, userId));
  }, [userId, reward.id, reward.source]);
  return <div className="w-full space-y-2">
    <p role="status" className="text-sm text-secondary">{state === 'saved' ? L(`${reward.diamonds} 💎 sunt în portofel ✓`, `${reward.diamonds} 💎 в кошельке ✓`) : state === 'failed' ? L('Premiul se verifică. Îl găsești în portofel.', 'Приз проверяется. Он будет в кошельке.') : L('Se adaugă în portofel…', 'Добавляем в кошелёк…')}</p>
    <PrizeWallet label />
    {reward.diamonds < 500 && <p className="text-xs leading-relaxed text-muted-foreground">{L('Extragerea începe de la 500 💎. Premiul se adaugă la diamantele strânse.', 'Вывод от 500 💎. Приз добавляется к накопленным алмазам.')}</p>}
  </div>;
}
