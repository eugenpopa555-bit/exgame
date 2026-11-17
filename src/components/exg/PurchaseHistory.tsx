import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, Gem, RefreshCw, Receipt } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { listPurchases } from '@/lib/purchases.functions';
import type { PurchaseFilters } from '@/lib/purchases';
import { safeReceipt } from '@/lib/purchases';
import { field } from './ui';

const words = {
  ro: { title: 'Istoric cumpărături', admin: 'Tranzacții Xsolla', test: 'Test', live: 'Live', empty: 'Nu există cumpărături.', search: 'Utilizator, comandă sau UID Free Fire', from: 'De la (UTC)', until: 'Până la (UTC)', payment: 'Plată', delivery: 'Livrare', all: 'Toate', product: 'Produs', date: 'Data cumpărării', total: 'Sumă', order: 'Comandă', user: 'Utilizator', transaction: 'Tranzacție Xsolla', method: 'Metodă de plată', receipt: 'Chitanță', unavailable: 'Indisponibil', back: 'Înapoi', error: 'Istoricul nu a putut fi încărcat.', refresh: 'Reîncarcă', created: 'În așteptare', paid: 'Plătită', failed: 'Eșuată', cancelled: 'Anulată', refunded: 'Rambursată', pending: 'În procesare', delivered: 'Livrată', not_applicable: 'Nu se aplică', details: 'Detalii cumpărătură', loading: 'Se încarcă…' },
  ru: { title: 'История покупок', admin: 'Транзакции Xsolla', test: 'Test', live: 'Live', empty: 'Покупок пока нет.', search: 'Пользователь, заказ или Free Fire UID', from: 'С (UTC)', until: 'До (UTC)', payment: 'Оплата', delivery: 'Доставка', all: 'Все', product: 'Товар', date: 'Дата покупки', total: 'Сумма', order: 'Заказ', user: 'Пользователь', transaction: 'Транзакция Xsolla', method: 'Способ оплаты', receipt: 'Квитанция', unavailable: 'Недоступно', back: 'Назад', error: 'Не удалось загрузить историю.', refresh: 'Обновить', created: 'Ожидает оплаты', paid: 'Оплачен', failed: 'Ошибка', cancelled: 'Отменён', refunded: 'Возвращён', pending: 'В обработке', delivered: 'Доставлен', not_applicable: 'Не применимо', details: 'Детали покупки', loading: 'Загрузка…' },
};
type Order = Awaited<ReturnType<typeof listPurchases>>['rows'][number];

export function PurchaseHistory({ admin = false, onBack }: { admin?: boolean; onBack?: () => void }) {
  const { lang } = useI18n();
  const w = words[lang];
  const { userId } = useAuth();
  const client = useQueryClient();
  const fetchOrders = useServerFn(listPurchases);
  const [filters, setFilters] = useState<PurchaseFilters>({ admin, mode: 'sandbox', search: '', from: '', until: '', status: '', delivery: '', page: 0 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const change = (patch: Partial<PurchaseFilters>) => { setFilters(f => ({ ...f, ...patch, page: patch.page ?? 0 })); setSelectedId(null); };
  const q = useQuery({ queryKey: ['purchases', userId, filters], queryFn: () => fetchOrders({ data: filters }), enabled: !!userId, refetchInterval: 15000, refetchOnWindowFocus: true });
  useEffect(() => {
    if (!userId) return;
    const channel = supabase.channel(`purchases-${crypto.randomUUID()}`).on('postgres_changes', { event: '*', schema: 'public', table: 'xsolla_orders', ...(admin ? {} : { filter: `user_id=eq.${userId}` }) }, () => { void client.invalidateQueries({ queryKey: ['purchases', userId] }); }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [admin, userId, client]);
  const selected = q.data?.rows.find(o => o.id === selectedId);
  const status = (s: string) => w[s as keyof typeof w] ?? w.unavailable;
  const date = (s: string) => new Date(s).toLocaleString(lang === 'ru' ? 'ru-RU' : 'ro-RO');
  const money = (o: Order) => new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'ro-RO', { style: 'currency', currency: o.currency }).format(Number(o.amount));
  const image = (o: Order) => o.imageUrl ? <img src={o.imageUrl} alt={o.product_name ?? 'Free Fire'} className="h-16 w-16 shrink-0 rounded-lg object-contain bg-muted" /> : <Gem aria-hidden className="h-12 w-12 shrink-0 text-primary" />;
  const name = (o: Order) => o.product_name ?? `${o.diamonds} Free Fire ${lang === 'ru' ? 'алмазов' : 'diamante'}`;
  const receipt = safeReceipt(selected?.receipt_url);
  return <section className="min-w-0 space-y-4 px-4 py-4">
    <div className="flex items-center gap-3">
      {(onBack || selected) && <Button variant="outline" size="icon" aria-label={w.back} onClick={() => selected ? setSelectedId(null) : onBack?.()}><ArrowLeft /></Button>}
      <h2 className="min-w-0 flex-1 text-lg">{selected ? w.details : admin ? w.admin : w.title}</h2>
      <Button variant="ghost" size="icon" title={w.refresh} aria-label={w.refresh} disabled={q.isFetching} onClick={() => void q.refetch()}><RefreshCw className={q.isFetching ? 'animate-spin motion-reduce:animate-none' : ''} /></Button>
    </div>
    {!selected && <>
      <div className="flex gap-1 border-b border-border pb-2" role="group" aria-label="Sandbox / Live">
        {(['sandbox', 'live'] as const).map(mode => <Button key={mode} size="sm" variant={filters.mode === mode ? 'default' : 'outline'} aria-pressed={filters.mode === mode} onClick={() => change({ mode })}>{mode === 'sandbox' ? w.test : w.live}</Button>)}
      </div>
      {admin && <form className="grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); change({ search }); }}>
        <label className="text-xs sm:col-span-2">{w.search}<div className="flex gap-2"><input className={field} value={search} maxLength={100} onChange={e => setSearch(e.target.value)} /><Button type="submit" size="icon" aria-label={w.search}><Receipt /></Button></div></label>
        <label className="min-w-0 text-xs">{w.from}<input className={field} type="date" value={filters.from} onChange={e => change({ from: e.target.value })} /></label>
        <label className="min-w-0 text-xs">{w.until}<input className={field} type="date" value={filters.until} onChange={e => change({ until: e.target.value })} /></label>
        <label className="text-xs">{w.payment}<select className={field} value={filters.status} onChange={e => change({ status: e.target.value as PurchaseFilters['status'] })}><option value="">{w.all}</option>{['created','paid','failed','cancelled','refunded'].map(s => <option key={s} value={s}>{status(s)}</option>)}</select></label>
        <label className="text-xs">{w.delivery}<select className={field} value={filters.delivery} onChange={e => change({ delivery: e.target.value as PurchaseFilters['delivery'] })}><option value="">{w.all}</option>{['pending','delivered','failed','not_applicable'].map(s => <option key={s} value={s}>{status(s)}</option>)}</select></label>
      </form>}
    </>}
    {q.isPending && <p role="status" className="text-sm text-muted-foreground">{w.loading}</p>}
    {q.isError && <p role="alert" className="text-sm text-destructive">{w.error}</p>}
    {selected ? <>
      <div className="flex items-center gap-3">{image(selected)}<div className="min-w-0"><h3 className="break-words text-base">{name(selected)}</h3><p className="text-sm text-primary">{selected.sandbox ? w.test : w.live} · {money(selected)}</p></div></div>
      <dl className="divide-y divide-border text-sm">{[
        [w.date, date(selected.created_at)], [w.total, money(selected)], ['Free Fire UID', selected.recipient_uid], ['Free Fire region', selected.recipient_region ?? w.unavailable], [w.order, selected.id], [w.transaction, selected.xsolla_transaction_id?.toString() ?? w.unavailable], [w.method, selected.payment_method ?? w.unavailable], [w.payment, status(selected.status)], [w.delivery, status(selected.delivery_status)], ...(admin ? [[w.user, selected.user_id]] : []),
      ].map(([label, value]) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3 py-3"><dt className="text-muted-foreground">{label}</dt><dd className="break-all text-right">{value}</dd></div>)}</dl>
      {receipt ? <Button asChild variant="outline"><a href={receipt} target="_blank" rel="noopener noreferrer">{w.receipt}<ExternalLink /></a></Button> : <p className="text-xs text-muted-foreground">{w.receipt}: {w.unavailable}</p>}
    </> : <>
      <div className="divide-y divide-border">{q.data?.rows.map(o => <Button key={o.id} variant="ghost" className="h-auto w-full justify-start gap-3 whitespace-normal rounded-none px-0 py-4 text-left" onClick={() => setSelectedId(o.id)}>
        {image(o)}<span className="min-w-0 flex-1 space-y-1"><span className="block break-words font-semibold">{name(o)}</span><span className="block text-xs text-muted-foreground">{date(o.created_at)}</span><span className="block text-xs">{status(o.status)} · {status(o.delivery_status)}</span><span className="block break-all text-xs text-muted-foreground">UID {o.recipient_uid} · {o.recipient_region ?? '—'}</span><span className="block break-all text-[10px] text-muted-foreground">{o.id}</span></span><span className="shrink-0 text-right text-xs"><span className="block">{money(o)}</span><span className="mt-1 block text-primary">{o.sandbox ? w.test : w.live}</span></span>
      </Button>)}</div>
      {!q.isPending && !q.isError && q.data?.count === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{w.empty}</p>}
      {!!q.data?.count && <div className="flex items-center justify-center gap-4"><Button size="icon" variant="outline" aria-label={w.back} disabled={filters.page === 0} onClick={() => change({ page: filters.page - 1 })}><ChevronLeft /></Button><span className="text-xs">{filters.page + 1} / {Math.ceil(q.data.count / 30)}</span><Button size="icon" variant="outline" aria-label={lang === 'ru' ? 'Далее' : 'Înainte'} disabled={(filters.page + 1) * 30 >= q.data.count} onClick={() => change({ page: filters.page + 1 })}><ChevronRight /></Button></div>}
    </>}
  </section>;
}