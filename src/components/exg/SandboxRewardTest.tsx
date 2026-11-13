import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Copy, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { readSandboxReward, trySandboxReward } from '@/lib/sandbox-reward.functions';

export function SandboxRewardTest({ userId }: { userId: string }) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const read = useServerFn(readSandboxReward);
  const play = useServerFn(trySandboxReward);
  const client = useQueryClient();
  const key = ['sandbox-reward', userId];
  const query = useQuery({ queryKey: key, queryFn: () => read(), refetchInterval: q => ['sending', 'submitted'].includes(q.state.data?.status ?? '') ? 10000 : false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  const attempt = query.data;
  const start = async () => {
    if (busy) return;
    setBusy(true); setError(false);
    try { client.setQueryData(key, await play()); }
    catch { setError(true); }
    finally { setBusy(false); }
  };
  return <section className="mt-6 border-t border-border py-5">
    <h3 className="flex items-center gap-2 font-display"><FlaskConical className="h-5 w-5 text-secondary" />{L('ÎNCERCARE DE TEST', 'ТЕСТОВАЯ ПОПЫТКА')}</h3>
    <p className="my-3 text-sm text-muted-foreground">{L('1 încercare pe cont · 110 diamante fictive · Nu se trimit diamante în Free Fire.', '1 попытка на аккаунт · 110 тестовых алмазов · Алмазы в Free Fire не начисляются.')}</p>
    {!attempt ? <Button disabled={busy || query.isPending || query.isError} onClick={start}><FlaskConical className="h-4 w-4" />{busy ? L('Se verifică…', 'Проверяем…') : L('Încearcă testul', 'Пройти тест')}</Button> : <div aria-live="polite">
      <p className="font-display text-gold">{attempt.status === 'confirmed' ? L('CÂȘTIG DE TEST CONFIRMAT: 110 💎', 'ТЕСТОВЫЙ ВЫИГРЫШ ПОДТВЕРЖДЁН: 110 💎') : attempt.status === 'failed' ? L('Test nereușit', 'Тест не удался') : L('Test în verificare EX GAMING', 'Тест проверяется EX GAMING')}</p>
      <p className="mt-3 text-xs text-muted-foreground">{L('Cod de verificare', 'Код проверки')}</p>
      <div className="mt-1 flex min-w-0 items-center gap-2"><code className="min-w-0 flex-1 break-all text-sm text-foreground">{attempt.code}</code><Button variant="outline" size="icon" aria-label={L('Copiază codul', 'Скопировать код')} title={L('Copiază codul', 'Скопировать код')} onClick={async () => { try { await navigator.clipboard.writeText(attempt.code); setCopied(true); } catch { setError(true); } }}><Copy className="h-4 w-4" /></Button></div>
      {copied && <p role="status" className="mt-2 text-sm text-secondary">{L('Cod copiat', 'Код скопирован')}</p>}
    </div>}
    {(error || query.isError) && <p role="alert" className="mt-3 text-sm text-destructive">{L('Testul nu este disponibil momentan.', 'Тест временно недоступен.')}</p>}
  </section>;
}