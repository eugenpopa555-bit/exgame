import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Check, ChevronRight, Eye, Globe, Search, Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/integrations/supabase/client';
import { listExPlayers, mutualFriends, searchPlayers, type PublicPlayer } from '@/lib/players.functions';
import { draughtsAction } from '@/lib/draughts.functions';
import { StoredAvatar } from './Img';

export function DraughtsSpectators({ id, allowPlayer, onClose, onInvited, onProfile }: { id: string; allowPlayer: boolean; onClose: () => void; onInvited: () => Promise<unknown>; onProfile: (p: PublicPlayer) => void }) {
  const { lang } = useI18n(); const L = (a: string, b: string) => lang === 'ru' ? b : a;
  const { userId, profile } = useAuth();
  const list = useServerFn(listExPlayers), friends = useServerFn(mutualFriends), search = useServerFn(searchPlayers), action = useServerFn(draughtsAction);
  const [tab, setTab] = useState<'related' | 'global'>('related'), [query, setQuery] = useState(''), [busy, setBusy] = useState<string | null>(null), [invited, setInvited] = useState<Record<string, 'player' | 'spectator'>>({});
  const all = useQuery({ queryKey: ['draughts-public-players', userId], queryFn: () => list(), staleTime: 60000 });
  const related = useQuery({ queryKey: ['draughts-related', userId], enabled: !!userId, staleTime: 60000, queryFn: async () => {
    if (!userId) return { ids: [] as string[], players: [] as PublicPlayer[] };
    const [f, follows] = await Promise.all([friends({ data: { id: userId } }), supabase.from('player_follows').select('followed_id').eq('follower_id', userId).limit(90)]);
    if (follows.error) throw follows.error;
    return { ids: [...f.players.flatMap(p => p.id ? [p.id] : []), ...(follows.data ?? []).map(p => p.followed_id)], players: f.players };
  } });
  const found = useQuery({ queryKey: ['draughts-global-search', query.trim()], enabled: tab === 'global' && query.trim().length >= 2, queryFn: () => search({ data: { q: query.trim() } }) });
  const byId = new Map([...all.data?.players ?? [], ...related.data?.players ?? []].flatMap(p => p.id ? [[p.id, p] as const] : []));
  const rows = (tab === 'global' ? query.trim().length >= 2 ? found.data?.results ?? [] : [...byId.values()] : [...byId.values()].filter(p => !!p.id && (related.data?.ids.includes(p.id) || (!!profile?.ff_guild_id && p.guildId === profile.ff_guild_id)))).filter(p => p.id && p.id !== userId);
  const loading = all.isPending || (tab === 'related' ? related.isPending : query.trim().length >= 2 && found.isFetching);
  const failed = all.isError || (tab === 'related' ? related.isError : found.isError);
  const send = async (p: PublicPlayer, role: 'player' | 'spectator') => {
    if (!p.id || busy) return;
    setBusy(p.id);
    try { const target=p.id; await action({ data: { action: role === 'player' ? 'invite-player' : 'invite', room: id, target } }); setInvited(v => ({...v,[target]:role})); await onInvited(); toast.success(role === 'player' ? L('Invitație de joc trimisă', 'Приглашение сыграть отправлено') : L('Invitație de spectator trimisă', 'Приглашение зрителю отправлено')); }
    catch (e) { toast.error(e instanceof Error ? e.message : L('Invitația nu s-a confirmat.', 'Приглашение не подтверждено.')); }
    finally { setBusy(null); }
  };
  return <>
    <Button variant="ghost" className="draughts-backdrop" aria-label={L('Închide invitațiile', 'Закрыть приглашения')} onClick={onClose}/>
    <section className="kw-room-invite-panel draughts-invite-panel" role="dialog" aria-modal="true" aria-label={L('Invită la dame', 'Пригласить в шашки')}>
      <header className="draughts-invite-tabs"><div role="tablist" aria-label={L('Jucători', 'Игроки')}><Button variant="ghost" role="tab" aria-selected={tab === 'related'} onClick={() => setTab('related')}><Users/>{L('Clan și prieteni', 'Клан и друзья')}</Button><Button variant="ghost" role="tab" aria-selected={tab === 'global'} onClick={() => setTab('global')}><Globe/>Global</Button></div><Button variant="ghost" size="icon" aria-label={L('Închide invitațiile', 'Закрыть приглашения')} onClick={onClose}><ChevronRight/></Button></header>
      {tab === 'global' && <label className="draughts-invite-search"><Search/><input aria-label={L('Nume sau ID Free Fire', 'Ник или ID Free Fire')} placeholder={L('Nume sau ID Free Fire', 'Ник или ID Free Fire')} value={query} onChange={e => setQuery(e.target.value)}/></label>}
      <div className="draughts-invite-list">{loading && <p role="status">{L('Se încarcă…', 'Загрузка…')}</p>}{failed && <p role="alert">{L('Lista nu este disponibilă acum.', 'Список сейчас недоступен.')}</p>}{!loading && !failed && !rows.length && <p className="text-xs text-muted-foreground">{tab === 'related' ? L('Niciun prieten sau coleg de clan disponibil.', 'Нет доступных друзей или соклановцев.') : L('Niciun jucător găsit.', 'Игроки не найдены.')}</p>}
        {rows.map(p => <article key={p.id} className="draughts-candidate"><Button variant="ghost" className="kw-room-friend draughts-candidate-info h-auto justify-start text-left" aria-label={L(`Vezi profilul ${p.nickname ?? 'jucător'}`, `Профиль ${p.nickname ?? 'игрока'}`)} onClick={()=>onProfile(p)}><StoredAvatar bucket="avatars" path={p.avatar} fallback={p.nickname ?? 'EX'} className="h-10 w-10 shrink-0 rounded-md"/><span className="min-w-0"><b className="block truncate">{p.nickname ?? p.uid}</b><span className="block truncate text-secondary">{p.guildId === profile?.ff_guild_id && profile?.ff_guild_id ? L('În clan', 'В клане') : related.data?.ids.includes(p.id ?? '') ? L('Prieten / urmărit', 'Друг / подписка') : 'EX GAMING'} · Lv.{p.level ?? '—'}</span></span></Button><Button variant="ghost" className="kw-room-iconbtn" disabled={!!busy || !allowPlayer || invited[p.id ?? '']==='player'} aria-label={L(`Invită ${p.nickname ?? 'jucător'} să joace`, `Пригласить ${p.nickname ?? 'игрока'} сыграть`)} title={L('Invită adversar', 'Пригласить соперника')} onClick={() => void send(p,'player')}>{invited[p.id ?? '']==='player' ? <Check/> : <Plus/>}</Button><Button variant="ghost" className="kw-room-iconbtn" disabled={!!busy || invited[p.id ?? '']==='spectator'} aria-label={L(`Invită ${p.nickname ?? 'jucător'} spectator`, `Пригласить ${p.nickname ?? 'игрока'} зрителем`)} title={L('Invită spectator', 'Пригласить зрителя')} onClick={() => void send(p,'spectator')}>{invited[p.id ?? '']==='spectator' ? <Check/> : <Eye/>}</Button></article>)}
      </div><footer className="draughts-invite-footer"><Users/>{L('EX · 1 VS 1', 'EX · 1 VS 1')}<Eye/>{L('Spectatori', 'Зрители')}</footer>
    </section>
  </>;
}