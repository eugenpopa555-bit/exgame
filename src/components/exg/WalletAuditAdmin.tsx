import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { AlertTriangle, CheckCircle2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import { auditWallet, repairWallet } from '@/lib/wallet-admin.functions';
import { isWalletError, walletIssueText, type WalletAudit } from '@/lib/wallet-admin';
import { StoredAvatar } from './Img';

/** Superadmin check of one player's prizes and wallet by Free Fire ID. */
export function WalletAuditAdmin() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const L = (a: string, b: string) => (ru ? b : a);
  const [uid, setUid] = useState('');
  const [result, setResult] = useState<WalletAudit | null | undefined>(undefined);
  const audit = useServerFn(auditWallet);
  const repair = useServerFn(repairWallet);
  const check = useMutation({
    mutationFn: (id: string) => audit({ data: { uid: id } }),
    onSuccess: setResult,
    onError: () => toast.error(L('Verificarea nu a reușit', 'Проверка не удалась')),
  });
  const fix = useMutation({
    mutationFn: (target: string) => repair({ data: { target } }),
    onSuccess: (r) => {
      toast.success(r.credited > 0 ? L(`${r.credited} 💎 au intrat în portofel`, `${r.credited} 💎 зачислено в кошелёк`) : L('Nu era nimic de pus în portofel', 'Зачислять было нечего'));
      if (result?.player.uid) check.mutate(result.player.uid);
    },
    onError: () => toast.error(L('Repararea nu a reușit', 'Исправление не удалось')),
  });
  const valid = /^\d{5,20}$/.test(uid.trim());
  const errors = result?.issues.filter(i => isWalletError(i.code)) ?? [];
  const notes = result?.issues.filter(i => !isWalletError(i.code)) ?? [];
  const gameName = (g: string) => g === 'lucky-wheel' ? L('Roata norocului', 'Колесо удачи') : g === 'activity-calendar' ? L('Calendar activitate', 'Календарь активности') : g === 'russian-draughts' ? L('Dame · robot', 'Шашки · робот') : g === 'piano-tiles' ? 'EX PIANO TILES' : g === 'ex-runner' ? 'EX RUNNER' : g === 'ex-jump' ? 'EX FLAME JUMP' : g === 'ex-dash' ? 'EX PENGUIN DASH' : g === 'ex-swing' ? 'EX DRAGON SWING' : g === 'ex-puzzle' ? 'EX PUZZLE' : 'EX Diamond Racing';
  const prizeState = (p: WalletAudit['prizes'][number]) => p.banked ? L('În portofel ✓', 'В кошельке ✓') : p.status === 'delivered' ? L('Trimis direct ✓', 'Отправлено напрямую ✓') : p.status === 'rejected' ? L('Respins', 'Отклонено') : p.label ? L('Voucher de trimis', 'Ваучер к отправке') : L('Nu este în portofel', 'Не в кошельке');
  const wState = (s: string) => s === 'delivered' ? L('Trimis ✓', 'Отправлено ✓') : s === 'rejected' ? L('Respins · returnat', 'Отклонено · возвращено') : s === 'processing' ? L('În lucru', 'В работе') : L('În așteptare', 'Ожидает');
  const date = (s: string) => new Date(s).toLocaleString(ru ? 'ru-RU' : 'ro-RO');
  const stat = (label: string, value: number, strong = false) => <div className="rounded-lg border border-border p-3">
    <span className="block text-xs text-muted-foreground">{label}</span>
    <strong className={`font-display text-lg ${strong ? 'text-gold' : ''}`}>{value} 💎</strong>
  </div>;

  return <section className="space-y-3 rounded-lg border border-border p-3">
    <h2>{L('Verifică un jucător după ID', 'Проверка игрока по ID')}</h2>
    <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={(e) => { e.preventDefault(); if (valid) check.mutate(uid.trim()); }}>
      <Input inputMode="numeric" value={uid} onChange={(e) => setUid(e.target.value.replace(/\D/g, ''))} placeholder={L('ID Free Fire', 'ID Free Fire')} aria-label="ID Free Fire" />
      <Button type="submit" disabled={!valid || check.isPending}><Search />{check.isPending ? L('Verific…', 'Проверяю…') : L('Verifică', 'Проверить')}</Button>
    </form>
    {result === null && <p className="text-muted-foreground">{L('Niciun jucător EX GAMING cu acest ID', 'Игрок EX GAMING с таким ID не найден')}</p>}
    {result && <div className="space-y-3">
      <div className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-3">
        <StoredAvatar bucket="avatars" path={result.player.avatar} fallback={result.player.nickname ?? 'EX'} className="h-12 w-12" />
        <div className="min-w-0">
          <strong className="block truncate">{result.player.nickname ?? '—'}{result.player.level ? ` · Lv. ${result.player.level}` : ''}</strong>
          <span className="block text-sm">ID: {result.player.uid ?? '—'}</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {stat(L('Are în portofel acum', 'Сейчас в кошельке'), result.balance, true)}
        {stat(L('Mai ai să-i trimiți (retrageri cerute)', 'Осталось отправить (заявки на вывод)'), result.toSend, true)}
        {stat(L('A câștigat în total', 'Всего выиграл'), result.totalWon)}
        {stat(L('I-ai trimis deja', 'Уже отправлено'), result.sent)}
      </div>
      {result.vouchersPending > 0 && <p className="text-sm">{L(`Vouchere de trimis: ${result.vouchersPending}`, `Ваучеров к отправке: ${result.vouchersPending}`)}</p>}
      {result.giftPending !== null && <p className="text-sm">{L(`Premiu ales pentru următoarea rotire: ${result.giftPending} 💎`, `Выбранный приз на следующее вращение: ${result.giftPending} 💎`)}</p>}
      {errors.length === 0
        ? <p className="flex items-center gap-2 text-sm text-primary"><CheckCircle2 className="h-4 w-4 shrink-0" />{L('Nicio eroare: toate câștigurile sunt la locul lor.', 'Ошибок нет: все выигрыши на месте.')}</p>
        : <div className="space-y-1 rounded-lg border border-destructive p-3">
          {errors.map(i => <p key={i.code} className="flex items-start gap-2 text-sm text-destructive"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{walletIssueText(i.code, i.count, i.amount, ru)}</p>)}
          {errors.some(i => i.code === 'not_banked') && !result.player.banned && <Button size="sm" disabled={fix.isPending} onClick={() => fix.mutate(result.player.id)}>{L('Pune premiile în portofel', 'Зачислить призы в кошелёк')}</Button>}
        </div>}
      {notes.map(i => <p key={i.code} className="text-sm text-muted-foreground">{walletIssueText(i.code, i.count, i.amount, ru)}</p>)}
      <h3 className="text-sm">{L('Premii primite', 'Полученные призы')}</h3>
      {!result.prizes.length && <p className="text-sm text-muted-foreground">{L('Niciun premiu încă', 'Призов пока нет')}</p>}
      <ul className="space-y-1">
        {result.prizes.map(p => <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-md border border-border px-3 py-2 text-sm">
          <span className="min-w-0"><span className="block truncate">{gameName(p.game)} · {prizeState(p)}</span><span className="block text-xs text-muted-foreground">{date(p.created_at)}</span></span>
          <strong className="shrink-0 text-gold">{p.label ? L('Voucher', 'Ваучер') : `${p.diamonds} 💎`}</strong>
        </li>)}
      </ul>
      {result.withdrawals.length > 0 && <>
        <h3 className="text-sm">{L('Retrageri', 'Выводы')}</h3>
        <ul className="space-y-1">
          {result.withdrawals.map(w => <li key={w.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-md border border-border px-3 py-2 text-sm">
            <span className="min-w-0"><span className="block truncate">{wState(w.status)}</span><span className="block text-xs text-muted-foreground">{date(w.created_at)}</span></span>
            <strong className="shrink-0">{w.amount} 💎</strong>
          </li>)}
        </ul>
      </>}
    </div>}
  </section>;
}
