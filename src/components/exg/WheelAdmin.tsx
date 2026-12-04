import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useI18n } from '@/lib/i18n';
import { resetWheelSpins, setWheelGift } from '@/lib/wheel-admin.functions';
import { WHEEL_GIFT_PRIZES, filterWheelPlayers } from '@/lib/wheel-admin';
import { StoredAvatar } from './Img';

/** Lucky wheel control: reset spins and choose the prize a picked player wins next. */
export function WheelAdmin() {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const reset = useServerFn(resetWheelSpins);
  const gift = useServerFn(setWheelGift);
  const [busy, setBusy] = useState(false);
  const [notify, setNotify] = useState(true);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [prize, setPrize] = useState<number>(572);
  const players = useQuery({
    queryKey: ['admin-wheel-players'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id,ff_uid,ff_nickname,avatar_url,ff_level').eq('banned', false).not('ff_uid', 'is', null).order('ff_nickname').limit(1000);
      if (error) throw error;
      return data;
    },
  });
  const gifts = useQuery({
    queryKey: ['admin-wheel-gifts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('wheel_gifts').select('ff_uid,diamonds,created_at,claimed_at').order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return data;
    },
  });
  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    try { toast.success(await work()); await gifts.refetch(); }
    catch { toast.error(L('Nu s-a putut salva.', 'Не удалось сохранить.')); }
    finally { setBusy(false); }
  };
  const list = filterWheelPlayers(players.data ?? [], text);
  const player = players.data?.find(p => p.id === picked) ?? null;
  const name = (uid: string) => players.data?.find(p => p.ff_uid === uid)?.ff_nickname ?? uid;
  const pending = player ? gifts.data?.find(g => g.ff_uid === player.ff_uid && !g.claimed_at) : undefined;
  return <section className="space-y-4 border-b border-border pb-5">
    <h2 className="text-xl">{L('Roata norocului · control', 'Колесо удачи · управление')}</h2>
    <div className="flex items-center justify-between gap-4">
      <label htmlFor="wheel-notify">{L('Anunță pe Telegram și pe telefon', 'Сообщить в Telegram и на телефон')}</label>
      <Switch id="wheel-notify" checked={notify} onCheckedChange={setNotify} />
    </div>
    <Button disabled={busy} onClick={() => {
      if (!window.confirm(L('Resetezi roata pentru toți jucătorii?', 'Сбросить колесо для всех игроков?'))) return;
      void run(async () => { const r = await reset({ data: { target: null, notify } }); return L(`Roata a fost resetată (${r.reset} jucători așteptau).`, `Колесо сброшено (ждали: ${r.reset}).`); });
    }}>{L('Resetează învârtirile tuturor', 'Сбросить вращения всем')}</Button>

    <h3 className="pt-2 text-lg">{L('Alege un jucător', 'Выбери игрока')}</h3>
    <Input value={text} onChange={e => setText(e.target.value)} placeholder={L('Caută după nume sau ID', 'Поиск по имени или ID')} aria-label={L('Caută jucător', 'Поиск игрока')} />
    {players.isError && <p role="alert" className="text-destructive">{L('Lista jucătorilor nu este disponibilă.', 'Список игроков недоступен.')}</p>}
    <ul className="space-y-2">
      {list.map(p => <li key={p.id}>
        <button type="button" onClick={() => setPicked(p.id)} aria-pressed={picked === p.id} className={`grid w-full grid-cols-[40px_minmax(0,1fr)] items-center gap-3 rounded-lg border p-2 text-left ${picked === p.id ? 'border-primary bg-primary/10' : 'border-border'}`}>
          <StoredAvatar bucket="avatars" path={p.avatar_url} fallback={p.ff_nickname ?? 'EX'} className="h-10 w-10" />
          <span className="min-w-0"><strong className="block truncate">{p.ff_nickname ?? '—'}{p.ff_level ? ` · Lv. ${p.ff_level}` : ''}</strong><span className="block text-sm text-muted-foreground">ID: {p.ff_uid}</span></span>
        </button>
      </li>)}
      {players.isSuccess && !list.length && <li className="text-muted-foreground">{L('Niciun jucător găsit', 'Игрок не найден')}</li>}
    </ul>

    {player && <div className="space-y-3 rounded-lg border border-primary/50 p-3">
      <p className="truncate"><strong>{player.ff_nickname ?? '—'}</strong> · ID {player.ff_uid}</p>
      <p className="text-sm text-muted-foreground">{pending ? L(`Premiu ales: ${pending.diamonds} 💎 la următoarea învârtire`, `Выбран приз: ${pending.diamonds} 💎 при следующем вращении`) : L('Niciun premiu ales', 'Приз не выбран')}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={L('Premiu', 'Приз')}>
        {WHEEL_GIFT_PRIZES.map(d => <Button key={d} size="sm" variant={prize === d ? 'default' : 'outline'} aria-pressed={prize === d} onClick={() => setPrize(d)}>{d} 💎</Button>)}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={() => void run(async () => { await gift({ data: { target: player.id, diamonds: prize } }); return L(`Îi vor cădea ${prize} 💎 la următoarea învârtire.`, `При следующем вращении выпадет ${prize} 💎.`); })}>{L('Setează câștigul', 'Назначить приз')}</Button>
        {pending && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { await gift({ data: { target: player.id, diamonds: 0 } }); return L('Premiul ales a fost anulat.', 'Выбранный приз отменён.'); })}>{L('Anulează premiul', 'Отменить приз')}</Button>}
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { await reset({ data: { target: player.id, notify } }); return L('Poate învârti din nou.', 'Может крутить снова.'); })}>{L('Resetează învârtirea lui', 'Сбросить его вращение')}</Button>
      </div>
    </div>}

    <h3 className="pt-2 text-lg">{L('Premii alese', 'Назначенные призы')}</h3>
    {gifts.isError && <p role="alert" className="text-destructive">{L('Lista nu este disponibilă.', 'Список недоступен.')}</p>}
    {gifts.isSuccess && !gifts.data.length && <p className="text-muted-foreground">{L('Niciun premiu ales încă', 'Пока нет назначенных призов')}</p>}
    <ul className="space-y-1 text-sm">
      {gifts.data?.map(g => <li key={g.ff_uid} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <span className="truncate">{name(g.ff_uid)} · {g.ff_uid}</span>
        <span className={g.claimed_at ? 'text-muted-foreground' : 'text-gold'}>{g.diamonds} 💎 · {g.claimed_at ? L('câștigat', 'выигран') : L('așteaptă', 'ожидает')}</span>
      </li>)}
    </ul>
  </section>;
}
