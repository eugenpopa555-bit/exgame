import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { StoredAvatar } from './Img';
import { WalletWithdrawalsAdmin } from './WalletWithdrawalsAdmin';

/** Superadmin list of real game wins (wheel + racing) for manual diamond delivery. RLS limits rows to superadmin. */
export function GamePrizesAdmin() {
  const { lang } = useI18n();
  const L = (a: string, b: string) => (lang === 'ru' ? b : a);
  const client = useQueryClient();
  const q = useQuery({
    queryKey: ['admin-game-prizes'],
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase.from('game_prizes').select('id,user_id,game,diamonds,ff_uid,nickname,status,created_at,profiles:user_id(avatar_url,ff_level)').eq('wallet_banked',false).order('created_at', { ascending: false }).limit(200);
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => {
    const ch = supabase.channel('admin-game-prizes').on('postgres_changes', { event: '*', schema: 'public', table: 'game_prizes' }, () => client.invalidateQueries({ queryKey: ['admin-game-prizes'] })).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [client]);
  const copy = async (uid: string) => {
    try { await navigator.clipboard.writeText(uid); toast.success(L('ID copiat', 'ID скопирован')); } catch { toast.error(L('Copiere indisponibilă', 'Копирование недоступно')); }
  };
  const deliver = async (id: string, diamonds: number, uid: string | null) => {
    if (!window.confirm(L(`Confirmi că ai trimis ${diamonds} 💎 pe ID ${uid}?`, `Подтверждаешь, что отправил ${diamonds} 💎 на ID ${uid}?`))) return;
    const { error } = await supabase.rpc('mark_game_prize_delivered', { _id: id });
    if (error) toast.error(L('Nu s-a salvat', 'Не сохранено'));
    await client.invalidateQueries({ queryKey: ['admin-game-prizes'] });
  };
  return <section className="space-y-4">
    <WalletWithdrawalsAdmin />
    <h2>{L('Câștigători jocuri · de trimis diamante', 'Победители игр · отправить алмазы')}</h2>
    {q.isError && <p className="text-destructive">{L('Lista nu este disponibilă', 'Список недоступен')}</p>}
    {q.isSuccess && !q.data.length && <p className="text-muted-foreground">{L('Niciun câștigător încă', 'Пока нет победителей')}</p>}
    {q.data?.map(p => {
      const prof = Array.isArray(p.profiles) ? p.profiles[0] : p.profiles;
      return <article key={p.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
        <StoredAvatar bucket="avatars" path={prof?.avatar_url} fallback={p.nickname ?? 'EX'} className="h-12 w-12" />
        <div className="min-w-0 flex-1">
          <strong className="block truncate">{p.nickname ?? '—'}{prof?.ff_level ? ` · Lv. ${prof.ff_level}` : ''}</strong>
          <span className="block text-sm">ID: {p.ff_uid ?? '—'}</span>
          <span className="block text-xs text-muted-foreground">{p.game === 'lucky-wheel' ? L('Roata norocului', 'Колесо удачи') : 'EX Diamond Racing'} · {new Date(p.created_at).toLocaleString(lang === 'ru' ? 'ru-RU' : 'ro-RO')}</span>
        </div>
        <strong className="font-display text-gold">{p.diamonds} 💎</strong>
        {p.ff_uid && <Button variant="ghost" size="icon" aria-label={L('Copiază ID', 'Копировать ID')} onClick={() => { if(p.ff_uid) void copy(p.ff_uid); }}><Copy /></Button>}
        {p.status === 'delivered'
          ? <span className="text-sm text-primary">{L('Trimis ✓', 'Отправлено ✓')}</span>
          : <Button size="sm" onClick={() => deliver(p.id, p.diamonds, p.ff_uid)}>{L('Am trimis', 'Отправил')}</Button>}
      </article>;
    })}
  </section>;
}
