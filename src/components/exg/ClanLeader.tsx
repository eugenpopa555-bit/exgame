import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { clanProfile } from '@/lib/guild.functions';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { StoredAvatar } from './Img';
import { useFfProfile } from './FfProfile';
import { RoleBadge } from './RoleBadge';

export function ClanLeader({ guildId }: { guildId: string }) {
  const { lang } = useI18n();
  const load = useServerFn(clanProfile);
  const profile = useFfProfile();
  const query = useQuery({ queryKey: ['clan-profile', guildId], queryFn: () => load({ data: { guildId } }), staleTime: 60_000 });
  const clan = query.data;
  if (query.isPending) return <p className="mb-4 text-sm text-muted-foreground">{lang === 'ru' ? 'Проверка лидера…' : 'Se verifică liderul…'}</p>;
  if (!clan?.captain_id || clan.api_status !== 'verified') return <p className="mb-4 border-b border-border pb-4 text-sm text-muted-foreground">{lang === 'ru' ? 'Текущий лидер: данные Free Fire недоступны.' : 'Liderul actual: datele Free Fire sunt indisponibile.'}</p>;
  const captain = clan.captain;
  return <div className="mb-5 border-b border-border pb-4">
    <Button variant="ghost" className="h-auto w-full justify-start gap-3 whitespace-normal px-0 text-left" aria-label={lang === 'ru' ? 'Профиль лидера' : 'Profilul liderului'}
      onClick={() => profile.open({ uid: clan.captain_id, nickname: captain?.ff_nickname ?? null, avatar: captain?.avatar_url ?? null, region: captain?.ff_region ?? clan.region, clanName: clan.name, registered: captain?.registered ?? false })}>
      <StoredAvatar bucket="avatars" path={captain?.avatar_url} fallback={captain?.ff_nickname ?? '?'} className="h-14 w-14 shrink-0" />
      <span className="min-w-0 flex-1"><span className="block break-words font-display text-gold">{captain?.ff_nickname ?? clan.captain_id}</span><span className="block text-xs text-muted-foreground">ID {clan.captain_id}</span><span className="block text-xs text-muted-foreground">{captain?.registered ? 'EX GAMING' : lang === 'ru' ? 'Не зарегистрирован в EX GAMING' : 'Neînregistrat în EX GAMING'}</span></span>
      <RoleBadge rank="leader" />
    </Button>
    {profile.node}
  </div>;
}