import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/data';
import { checkedRead } from '@/lib/checked-read';
import { perfAverage, perfErrorRate, perfPercentile } from '@/lib/perf';
import { ReadFailure } from '@/components/exg/ReadFailure';

type Totals = { calls: number; errors: number; total_ms: number; max_ms: number; b: number[] };
type Overview = {
  at: string;
  db: { size_bytes: number; connections: number; max_connections: number; commits: number; rollbacks: number; cache_hit: number | null; deadlocks: number; since: string | null } | null;
  online: { users: number; sessions: number; peak_24h: number; registered: number; series: { t: string; users: number }[] };
  windows: Record<'m15' | 'h1' | 'h24', Totals>;
  functions: (Totals & { name: string })[];
  hours: { t: string; calls: number; errors: number; avg_ms: number | null }[];
  errors: { at: string; name: string; message: string }[];
  provider: Record<string, number>;
  queues: { telegram: number; push: number };
  queries: { query: string; calls: number; mean_ms: number; max_ms: number; total_ms: number }[];
};

const ms = (value: number | null) => (value === null ? '—' : value === Infinity ? '> 3000 ms' : `${value} ms`);
const p95 = (b: number[]) => { const edge = perfPercentile(b, 0.95); return edge === null ? '—' : edge === Infinity ? '> 3000 ms' : `< ${edge} ms`; };
const pct = (value: number | null) => (value === null ? '—' : `${value}%`);

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return <div className="glass-card min-w-0 px-4 py-3"><p className="text-xs text-muted-foreground">{label}</p><p className="break-words font-display text-xl">{value}</p>{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</div>;
}

export function PerformanceAdmin() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const q = useQuery({
    queryKey: ['admin-performance'],
    queryFn: async () => (await checkedRead(supabase.rpc('admin_perf_overview'))) as unknown as Overview,
    refetchInterval: 30_000,
  });
  if (q.isError) return <ReadFailure onRetry={() => q.refetch()} busy={q.isFetching} />;
  const d = q.data;
  if (!d) return <p className="text-sm text-muted-foreground">…</p>;
  const windows: [string, Totals][] = [[ru ? '15 минут' : '15 minute', d.windows.m15], [ru ? '1 час' : '1 oră', d.windows.h1], [ru ? '24 часа' : '24 ore', d.windows.h24]];
  const peakHour = Math.max(1, ...d.hours.map((h) => h.calls));
  return (
    <div className="space-y-5 text-sm">
      <p className="text-xs text-muted-foreground">{ru ? 'Реальные данные, обновление каждые 30 секунд' : 'Date reale, actualizate la 30 de secunde'} · {fmtDate(d.at, lang)}</p>

      <section className="space-y-2">
        <h2 className="font-display text-base">{ru ? 'Игроки онлайн' : 'Jucători conectați'}</h2>
        <div className="grid grid-cols-2 gap-2">
          <Stat label={ru ? 'Сейчас' : 'Acum'} value={String(d.online.users)} hint={ru ? `${d.online.sessions} открытых вкладок` : `${d.online.sessions} ferestre deschise`} />
          <Stat label={ru ? 'Пик за 24 часа' : 'Vârf în 24 ore'} value={String(d.online.peak_24h)} />
          <Stat label={ru ? 'Аккаунтов' : 'Conturi'} value={String(d.online.registered)} />
          <Stat label={ru ? 'Очередь уведомлений' : 'Notificări în așteptare'} value={String(d.queues.telegram + d.queues.push)} hint={`Telegram ${d.queues.telegram} · ${ru ? 'телефон' : 'telefon'} ${d.queues.push}`} />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base">{ru ? 'Время ответа сервера' : 'Timpi de răspuns ai serverului'}</h2>
        <div className="glass-card overflow-x-auto px-1 py-2">
          <table className="w-full min-w-[420px] text-left text-xs">
            <thead className="text-muted-foreground"><tr><th className="px-3 py-2">{ru ? 'Период' : 'Interval'}</th><th className="px-3 py-2">{ru ? 'Запросы' : 'Cereri'}</th><th className="px-3 py-2">{ru ? 'Среднее' : 'Medie'}</th><th className="px-3 py-2">95%</th><th className="px-3 py-2">{ru ? 'Макс.' : 'Maxim'}</th><th className="px-3 py-2">{ru ? 'Ошибки' : 'Erori'}</th></tr></thead>
            <tbody className="divide-y divide-border">
              {windows.map(([label, w]) => (
                <tr key={label}><td className="px-3 py-2">{label}</td><td className="px-3 py-2">{w.calls}</td><td className="px-3 py-2">{ms(perfAverage(w.total_ms, w.calls))}</td><td className="px-3 py-2">{p95(w.b)}</td><td className="px-3 py-2">{w.calls ? ms(w.max_ms) : '—'}</td>
                  <td className={`px-3 py-2 ${w.errors ? 'text-destructive' : ''}`}>{w.errors} ({pct(perfErrorRate(w.errors, w.calls))})</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {d.hours.length > 0 && (
          <div className="glass-card px-4 py-3">
            <p className="mb-2 text-xs text-muted-foreground">{ru ? 'Запросы по часам (красным — с ошибками)' : 'Cereri pe ore (roșu — cu erori)'}</p>
            <div className="flex h-16 items-end gap-0.5">
              {d.hours.map((h) => <div key={h.t} title={`${fmtDate(h.t, lang)} · ${h.calls} · ${ms(h.avg_ms)}`} className={`min-w-0 flex-1 rounded-t ${h.errors ? 'bg-destructive' : 'bg-primary'}`} style={{ height: `${Math.max(4, (h.calls / peakHour) * 100)}%` }} />)}
            </div>
          </div>
        )}
        {d.windows.h24.calls === 0 && <p className="text-xs text-muted-foreground">{ru ? 'Замеры появятся, когда игроки начнут пользоваться обновлённым приложением.' : 'Măsurătorile apar după ce jucătorii folosesc aplicația actualizată.'}</p>}
      </section>

      {d.functions.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display text-base">{ru ? 'Самые нагруженные действия (24 часа)' : 'Cele mai solicitate acțiuni (24 ore)'}</h2>
          <div className="glass-card overflow-x-auto px-1 py-2">
            <table className="w-full min-w-[420px] text-left text-xs">
              <tbody className="divide-y divide-border">
                {d.functions.map((f) => (
                  <tr key={f.name}><td className="max-w-[160px] truncate px-3 py-2">{f.name}</td><td className="px-3 py-2">{f.calls}</td><td className="px-3 py-2">{ms(perfAverage(f.total_ms, f.calls))}</td><td className="px-3 py-2">{p95(f.b)}</td><td className="px-3 py-2">{ms(f.max_ms)}</td><td className={`px-3 py-2 ${f.errors ? 'text-destructive' : ''}`}>{f.errors}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-display text-base">{ru ? 'База данных' : 'Baza de date'}</h2>
        {d.db && (
          <div className="grid grid-cols-2 gap-2">
            <Stat label={ru ? 'Соединения' : 'Conexiuni'} value={`${d.db.connections} / ${d.db.max_connections}`} />
            <Stat label={ru ? 'Размер' : 'Mărime'} value={`${(d.db.size_bytes / 1048576).toFixed(1)} MB`} />
            <Stat label={ru ? 'Чтение из памяти' : 'Citiri din memorie'} value={pct(d.db.cache_hit)} />
            <Stat label={ru ? 'Отменённые операции' : 'Operații anulate'} value={pct(perfErrorRate(d.db.rollbacks, d.db.commits + d.db.rollbacks))} hint={`${ru ? 'блокировки' : 'blocaje'}: ${d.db.deadlocks}`} />
          </div>
        )}
        {d.queries.length > 0 && (
          <div className="glass-card divide-y divide-border px-1 py-2 text-xs">
            <p className="px-3 py-2 font-semibold">{ru ? 'Самые затратные запросы' : 'Cele mai costisitoare interogări'}</p>
            {d.queries.map((row, i) => <p key={i} className="px-3 py-2"><span className="text-secondary">{row.mean_ms} ms</span> · max {row.max_ms} ms · ×{row.calls}<br /><span className="break-all text-muted-foreground">{row.query}</span></p>)}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base">{ru ? 'Ошибки' : 'Erori'}</h2>
        <div className="grid grid-cols-2 gap-2">
          <Stat label={ru ? 'Free Fire API: успешно (24 ч)' : 'API Free Fire: reușite (24 ore)'} value={String(d.provider['ok'] ?? 0)} />
          <Stat label={ru ? 'Free Fire API: сбои (24 ч)' : 'API Free Fire: eșecuri (24 ore)'} value={String(Object.entries(d.provider).filter(([k]) => k !== 'ok' && k !== 'not_found').reduce((n, [, v]) => n + v, 0))} />
        </div>
        <div className="glass-card divide-y divide-border px-1 py-2 text-xs">
          {d.errors.length === 0 && <p className="px-3 py-2 text-muted-foreground">{ru ? 'Ошибок сервера не записано.' : 'Nicio eroare de server înregistrată.'}</p>}
          {d.errors.map((e, i) => <p key={i} className="break-words px-3 py-2"><span className="text-destructive">{e.name}</span> — {e.message} · {fmtDate(e.at, lang)}</p>)}
        </div>
      </section>
    </div>
  );
}
