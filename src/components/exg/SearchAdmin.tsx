import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { Check, Globe, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/data';
import { searchKey } from '@/lib/ex-live';
import { adminDeleteFilmKey, adminSaveFilmKey, adminSearchProviders, adminTestFilmKey } from '@/lib/search-keys.functions';
import { ReadFailure } from '@/components/exg/ReadFailure';
import { btnGhost, btnSm, field } from '@/components/exg/ui';

/** Admin: which search services EX AI can use, and the key of the film service. */
export function SearchAdmin() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const client = useQueryClient();
  const list = useServerFn(adminSearchProviders), save = useServerFn(adminSaveFilmKey), remove = useServerFn(adminDeleteFilmKey), test = useServerFn(adminTestFilmKey);
  const q = useQuery({ queryKey: ['admin-search-providers'], queryFn: () => list() });
  const [key, setKey] = useState('');
  const refresh = () => client.invalidateQueries({ queryKey: ['admin-search-providers'] });
  const failed = () => toast.error(ru ? 'Не удалось сохранить, попробуйте ещё раз' : 'Nu s-a putut salva, încearcă din nou');
  const bad = () => toast.error(ru ? 'Сервис фильмов не принял этот ключ' : 'Serviciul de filme nu a acceptat cheia');
  const away = () => toast.error(ru ? 'Сервис фильмов не ответил. Попробуйте позже.' : 'Serviciul de filme nu a răspuns. Încearcă mai târziu.');
  const saveKey = useMutation({ mutationFn: () => save({ data: { key } }), onError: failed, onSuccess: async (reply) => { if (!reply.ok) { if (reply.error === 'invalid') bad(); else away(); return; } setKey(''); await refresh(); toast.success(ru ? 'Ключ проверен и сохранён' : 'Cheia a fost verificată și salvată'); } });
  const removeKey = useMutation({ mutationFn: () => remove(), onError: failed, onSuccess: refresh });
  const testKey = useMutation({ mutationFn: () => test(), onError: away, onSuccess: (reply) => { if (reply.result === 'ok') toast.success(ru ? 'Ключ работает' : 'Cheia funcționează'); else if (reply.result === 'unreachable') away(); else bad(); } });
  const row = (name: string, note: string, ready: boolean) => <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
    <span className="min-w-0"><strong className="block text-sm">{name}</strong><small className="block text-xs text-muted-foreground">{note}</small></span>
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${ready ? 'bg-secondary/20 text-secondary' : 'bg-destructive/10 text-destructive'}`}>{ready ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}{ready ? (ru ? 'Работает' : 'Legat') : ru ? 'Нет' : 'Lipsește'}</span>
  </li>;
  if (q.isPending) return null;
  if (q.isError) return <ReadFailure onRetry={() => q.refetch()} />;
  const state = q.data;
  return <div className="space-y-3">
    <section className="glass-card space-y-3 p-4">
      <h2 className="flex items-center gap-2 text-lg"><Globe className="h-5 w-5 text-primary" />{ru ? 'Поиск EX AI в интернете' : 'Căutarea EX AI pe internet'}</h2>
      <ul className="space-y-3">
        {row(ru ? 'Страницы и фотографии' : 'Pagini și fotografii', ru ? 'Exa — подключается в Connectors, оплата за каждый поиск' : 'Exa — se leagă din Connectors, se plătește fiecare căutare', state.web)}
        {row(ru ? 'Видео' : 'Videoclipuri', ru ? 'YouTube — подключается в Connectors' : 'YouTube — se leagă din Connectors', state.videos)}
        {row(ru ? 'Фильмы и сериалы' : 'Filme și seriale', state.films === 'admin' ? `TMDB — ${ru ? 'ключ сохранён' : 'cheie salvată'}${state.filmsSavedAt ? ` ${fmtDate(state.filmsSavedAt, lang)}` : ''}` : state.films === 'secret' ? (ru ? 'TMDB — резервный ключ проекта' : 'TMDB — cheia de rezervă a proiectului') : ru ? 'TMDB — нужен ключ ниже; пока показываются только постеры' : 'TMDB — pune cheia mai jos; până atunci apar doar afișele', state.films !== 'none')}
        {row(ru ? 'Карты, товары и цены' : 'Hărți, produse și prețuri', ru ? 'Ещё не сделано' : 'Încă nu sunt făcute', false)}
      </ul>
    </section>
    <form className="glass-card space-y-2 p-4" onSubmit={(event) => { event.preventDefault(); if (!searchKey(key)) { bad(); return; } saveKey.mutate(); }}>
      <h2 className="text-lg">{ru ? 'Ключ сервиса фильмов (TMDB)' : 'Cheia serviciului de filme (TMDB)'}</h2>
      <p className="text-xs text-muted-foreground">{ru ? 'Бесплатный ключ: themoviedb.org → Настройки → API. Подходит «API Key» или «API Read Access Token». Ключ проверяется перед сохранением и больше не показывается.' : 'Cheie gratuită: themoviedb.org → Settings → API. Merge „API Key” sau „API Read Access Token”. Cheia este verificată înainte de salvare și nu mai este afișată.'}</p>
      <input className={field} type="password" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={ru ? 'Ключ TMDB' : 'Cheia TMDB'} placeholder={ru ? 'Вставьте ключ' : 'Lipește cheia'} value={key} onChange={(event) => setKey(event.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={btnSm} disabled={saveKey.isPending || !key.trim()}>{saveKey.isPending ? '…' : ru ? 'Проверить и сохранить' : 'Verifică și salvează'}</button>
        {state.films !== 'none' && <button type="button" className={btnGhost} disabled={testKey.isPending} onClick={() => testKey.mutate()}>{testKey.isPending ? '…' : ru ? 'Проверить' : 'Verifică'}</button>}
        {state.films === 'admin' && <button type="button" className={`${btnGhost} ml-auto text-destructive`} disabled={removeKey.isPending} onClick={() => { if (confirm(ru ? 'Удалить ключ фильмов?' : 'Ștergi cheia de filme?')) removeKey.mutate(); }}>{ru ? 'Удалить' : 'Șterge'}</button>}
      </div>
    </form>
  </div>;
}
