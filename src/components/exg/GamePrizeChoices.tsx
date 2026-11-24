import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { readWallet } from '@/lib/wallet.functions';
import { PrizeActions } from './PrizeActions';
import { PrizeWallet } from './PrizeWallet';

/** Only server-recorded, caller-owned bankable diamonds receive these actions. */
export function GamePrizeChoices({ game }: { game: 'lucky-wheel' | 'diamond-racing' }) {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const read = useServerFn(readWallet);
  const q = useQuery({ queryKey: ['prize-wallet', userId], queryFn: () => read(), enabled: !!userId, refetchInterval: 15000 });
  if (!userId) return null;
  const rewards = q.data?.prizes.filter(p => p.game === game) ?? [];
  return <section className="w-full space-y-3 border-t border-border pt-4">
    <h3 className="text-sm font-display">{lang === 'ru' ? 'Мои призы' : 'Premiile mele'}</h3>
    {q.isPending ? <p role="status">…</p> : q.isError ? <p role="alert" className="text-sm text-destructive">{lang === 'ru' ? 'Не удалось проверить призы.' : 'Premiile nu pot fi verificate acum.'}</p> : rewards.map(p => <div key={p.id} className="space-y-2 border-b border-border pb-3">
      <p className="text-sm font-semibold text-gold">{p.diamonds} 💎</p><PrizeActions reward={p} />
    </div>)}
    <PrizeWallet label />
  </section>;
}