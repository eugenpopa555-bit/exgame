import { useCallback, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { listClanPlayers } from "@/lib/players.functions";
import { Button } from "@/components/ui/button";
import { StoredAvatar } from "./Img";
import { PrimeBadge } from "./PrimeBadge";
import { useFfProfile } from "./FfProfile";
import { RoleBadge } from "./RoleBadge";
import { PlayerClanName } from "./PlayerClanName";
import { ClanLeader } from './ClanLeader';

export function ClanMembers({ clanId, clanName, action }: {
  clanId: string; clanName: string | null;
  action?: ((userId: string) => ReactNode) | undefined;
}) {
  const { userId } = useAuth();
  const { t, lang } = useI18n();
  const load = useServerFn(listClanPlayers);
  const profile = useFfProfile();
  const [selected, setSelected] = useState(false);
  const [left, setLeft] = useState<Set<string>>(() => new Set());
  const queryClient = useQueryClient();
  const onLeft = useCallback((id: string) => {
    setLeft((s) => s.has(id) ? s : new Set(s).add(id));
    void queryClient.invalidateQueries({ queryKey: ["clan-counts"] });
  }, [queryClient]);
  const q = useQuery({ queryKey: ["clan-players", clanId, userId], enabled: !!userId,
    queryFn: () => load({ data: { clanId } }), refetchInterval: 60_000 });
  const players = (q.data?.players ?? []).filter((p) => !p.id || !left.has(p.id));
  if (!userId) return <Link to="/auth" search={{ next: "/clanuri" }}>{t("signInFirst")}</Link>;
  return <>
    {q.data?.guildId && <ClanLeader guildId={q.data.guildId} />}
    <h2 className="mb-3 text-base">{t("members")}{q.data ? ` (${players.length})` : ""}</h2>
    {q.isPending ? <p className="text-sm text-muted-foreground">{t("loading")}</p>
      : q.isError ? <div className="space-y-2"><p className="text-sm text-muted-foreground">{t("error")}</p><Button variant="outline" onClick={() => q.refetch()}>{lang === "ru" ? "Повторить" : "Reîncearcă"}</Button></div>
      : !players.length ? <p className="text-sm text-muted-foreground">{lang === "ru" ? "Нет участников в EX GAMING." : "Nu sunt membri în EX GAMING."}</p>
      : <ul className="space-y-2">{players.map((p) => <li key={p.id} className="ff-search-result [content-visibility:auto] [contain-intrinsic-size:auto_120px]">
        <div className="ff-search-game-row">
          <Button variant="ghost" className="ff-search-profile h-auto justify-start whitespace-normal rounded-none" aria-label={p.nickname ?? p.uid ?? "EX"}
            onClick={() => { setSelected(true); profile.open({ userId: p.id, uid: p.uid, nickname: p.nickname, level: p.level, region: p.region, avatar: p.avatar, clanName, registered: true }); }}>
            <span className="ff-search-avatar"><StoredAvatar bucket="avatars" path={p.avatar} fallback={(p.nickname ?? "EX").slice(0, 2)} className="ff-search-avatar-image" /><PrimeBadge level={p.prime} className="ff-search-prime" /></span>
            <span className="ff-search-copy"><b className="ff-search-name">{p.nickname ?? "—"}</b>
              <span className="ff-search-details"><PlayerClanName player={p} expectGuild={q.data.guildId} onLeft={onLeft} /><span className="ff-search-level">{lang === "ru" ? "Ур." : "Nv."}{p.level ?? "—"}</span></span>
            </span>
          </Button>
        </div>
        <div className="ff-search-extras"><span className="min-w-0 truncate">ID {p.uid ?? "—"}</span>{p.id === q.data.leaderId && <RoleBadge rank="leader" />}{p.id && action?.(p.id)}</div>
      </li>)}</ul>}
    {selected && profile.node}
  </>;
}