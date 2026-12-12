import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Copy, MessageSquareText, RefreshCw, Star } from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { adminAskFeedbackAgain, adminFeedback, type AdminFeedback } from '@/lib/feedback.functions';
import { Button } from '@/components/ui/button';

async function copyText(text: string): Promise<boolean> {
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; } } catch { /* Some Android webviews refuse the clipboard; use the fallback. */ }
  const field = document.createElement('textarea');
  field.value = text; field.setAttribute('readonly', ''); field.style.position = 'fixed'; field.style.opacity = '0';
  document.body.appendChild(field); field.select();
  let done = false;
  try { done = document.execCommand('copy'); } catch { done = false; }
  field.remove();
  return done;
}

const line = (row: AdminFeedback) => `${row.name} (ID ${row.uid}) · ${new Date(row.createdAt).toLocaleString()}${row.stars ? ` · ${row.stars}★` : ''}\n${row.body}`.trim();

export function FeedbackAdmin() {
  const { lang } = useI18n();
  const { userId } = useAuth();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const read = useServerFn(adminFeedback);
  const again = useServerFn(adminAskFeedbackAgain);
  const client = useQueryClient();
  const { data, isLoading, isError, isFetching, refetch } = useQuery({ queryKey: ['admin-feedback', userId], queryFn: () => read(), enabled: !!userId, staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: 'always', refetchInterval: 10_000 });
  const [busy, setBusy] = useState(false);
  const rows = data?.rows ?? [];
  const rated = rows.filter((row) => row.stars);
  const average = rated.length ? rated.reduce((sum, row) => sum + (row.stars ?? 0), 0) / rated.length : 0;
  const copy = async (text: string) => { if (await copyText(text)) toast.success(L('Copiat', 'Скопировано')); else toast.error(L('Nu s-a putut copia', 'Не удалось скопировать')); };
  const kind = (value: string) => value === 'update' ? L('La intrare', 'При входе') : value === 'review' ? L('Recenzie', 'Отзыв') : L('Din Setări', 'Из настроек');

  return <section className="glass-card mb-6 space-y-4 p-4">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><MessageSquareText className="size-6" /></span>
      <div className="min-w-0"><h2 className="text-xl">{L('Păreri și recenzii', 'Отзывы игроков')}</h2>
        <p className="text-sm text-muted-foreground">{rows.length} {L('mesaje', 'сообщений')}{rated.length > 0 && <> · <Star className="inline size-4 -translate-y-px fill-current text-gold" /> {average.toFixed(1)} ({rated.length})</>}</p></div>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" className="rounded-full" disabled={isFetching} onClick={() => void refetch()}><RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />{L('Actualizează mesajele', 'Обновить сообщения')}</Button>
      <Button variant="outline" size="sm" className="rounded-full" disabled={!rows.length} onClick={() => copy(rows.map(line).join('\n\n'))}><Copy className="size-4" />{L('Copiază tot', 'Скопировать всё')}</Button>
      <Button variant="outline" size="sm" className="rounded-full" disabled={busy} onClick={async () => {
        if (!window.confirm(L('Toți jucătorii vor primi din nou întrebarea la următoarea intrare. Continui?', 'Все игроки снова получат вопрос при следующем входе. Продолжить?'))) return;
        setBusy(true);
        try { await again(); await client.invalidateQueries({ queryKey: ['admin-feedback'] }); toast.success(L('Întrebarea va apărea din nou la toți', 'Вопрос снова появится у всех')); }
        catch { toast.error(L('Nu s-a putut salva', 'Не удалось сохранить')); }
        finally { setBusy(false); }
      }}><RefreshCw className="size-4" />{L('Întreabă din nou pe toți', 'Спросить всех снова')}</Button>
    </div>
    {isLoading ? <p className="text-sm text-muted-foreground">{L('Se încarcă…', 'Загрузка…')}</p>
      : isError ? <p className="text-sm text-destructive">{L('Mesajele nu au putut fi citite', 'Не удалось загрузить сообщения')}</p>
      : !rows.length ? <p className="text-sm text-muted-foreground">{L('Încă nu a scris nimeni.', 'Пока никто не написал.')}</p>
      : <ul className="max-h-[28rem] space-y-2 overflow-y-auto pr-1">{rows.map((row) => <li key={row.id} className="rounded-2xl border border-border bg-secondary/45 p-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{row.name} <span className="font-normal text-muted-foreground">· ID {row.uid}</span></p>
            <p className="text-xs text-muted-foreground">{kind(row.kind)} · {new Date(row.createdAt).toLocaleString()}{row.stars ? ` · ${'★'.repeat(row.stars)}` : ''}</p>
          </div>
          <Button variant="ghost" size="icon" className="size-9 shrink-0 rounded-full" aria-label={L('Copiază mesajul', 'Скопировать сообщение')} onClick={() => copy(line(row))}><Copy className="size-4" /></Button>
        </div>
        {row.body && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{row.body}</p>}
        {row.device && <p className="mt-1 truncate text-[11px] text-muted-foreground">{row.device}</p>}
      </li>)}</ul>}
  </section>;
}
