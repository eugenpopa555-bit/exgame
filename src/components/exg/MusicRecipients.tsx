import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { StoredAvatar } from './Img';
import { musicShareUrl } from '@/lib/music-share';
import type { MusicTrack } from '@/lib/music';
import { ReadFailure } from './ReadFailure';

type Target = { id: string; name: string; avatar: string | null; clan: boolean };
export function MusicRecipients({ track, query }: { track: MusicTrack; query: string }) {
  const { userId, membership } = useAuth(); const { lang } = useI18n(); const ru = lang === 'ru';
  const client = useQueryClient();
  const [picked, setPicked] = useState<string[]>([]); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState('');
  const targets = useQuery({ queryKey: ['music-share-targets', userId, membership?.clan_id], enabled: !!userId, queryFn: async (): Promise<Target[]> => {
    if (!userId) return [];
    const { data, error } = await supabase.from('player_follows').select('followed_id').eq('follower_id', userId).order('created_at', { ascending: false }).limit(90);
    if (error) throw error;
    const peers = await Promise.all((data ?? []).map(async f => { const result = await supabase.rpc('dm_peer', { _peer: f.followed_id }); if (result.error) throw result.error; return result.data?.[0]; }));
    const out: Target[] = [];
    const clan = membership?.status === 'active' ? membership.clan : null;
    if (clan) out.push({ id: clan.id, name: clan.name ?? 'Clan', avatar: clan.logo_url, clan: true });
    for (const p of peers) if (p?.allowed) out.push({ id: p.id, name: p.nickname ?? 'EX', avatar: p.avatar, clan: false });
    return out;
  } });
  async function send() {
    if (!userId || busy || targets.isError) return;
    setBusy(true); setNotice('');
    const failed: string[] = [];
    for (const target of (targets.data ?? []).filter(t => picked.includes(t.id))) {
      const body = `🎵 ${track.title}\n${musicShareUrl(track)}`;
      const { error } = target.clan ? await supabase.from('messages').insert({ clan_id: target.id, user_id: userId, body }) : await supabase.rpc('dm_send', { _to: target.id, _body: body });
      if (error) failed.push(target.id);
    }
    setPicked(failed); setBusy(false);
    setNotice(failed.length ? (ru ? 'Некоторые сообщения не отправлены. Повторите.' : 'Unele mesaje nu s-au trimis. Încearcă din nou.') : (ru ? 'Отправлено!' : 'Trimis!'));
    void client.invalidateQueries({ queryKey: ['dm-inbox'] });
  }
  const list = (targets.data ?? []).filter(t => t.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <>
    {targets.isPending && userId && <Loader2 className="mx-auto my-6 animate-spin text-muted-foreground" />}
    {targets.isError && <ReadFailure onRetry={() => targets.refetch()}/>}
    {!targets.isPending && !targets.isError && !list.length && <p className="py-8 text-center text-sm text-muted-foreground">{ru ? 'Нет игроков для отправки' : 'Niciun jucător pentru distribuire'}</p>}
    <div className="grid grid-cols-3 gap-x-3 gap-y-5">{list.map(t => <Button key={t.id} variant="ghost" disabled={busy} aria-pressed={picked.includes(t.id)} aria-label={`${ru ? 'Выбрать' : 'Selectează'} ${t.name}`} className="h-auto min-w-0 flex-col gap-2 p-0" onClick={() => setPicked(p => p.includes(t.id) ? p.filter(id => id !== t.id) : [...p, t.id])}>
      <span className="relative aspect-square w-full overflow-hidden rounded-lg"><StoredAvatar bucket={t.clan ? 'clan-logos' : 'avatars'} path={t.avatar} fallback={t.name.slice(0, 2)} className="h-full w-full rounded-lg" />{picked.includes(t.id) && <span className="absolute bottom-1 right-1 rounded-full bg-primary p-1 text-primary-foreground"><Check size={18} /></span>}</span>
      <span className="w-full truncate text-sm">{t.clan ? `🛡 ${t.name}` : t.name}</span>
    </Button>)}</div>
    {notice && <p role="status" className="mt-4 text-center text-sm">{notice}</p>}
    {picked.length > 0 && <Button className="sticky bottom-0 mt-5 w-full" disabled={busy || targets.isError} onClick={() => void send()}>{busy ? <Loader2 className="animate-spin" /> : null}{ru ? 'Отправить' : 'Trimite'} ({picked.length})</Button>}
  </>;
}