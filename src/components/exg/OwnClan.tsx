import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { myGameClan } from "@/lib/guild.functions";
import { currentGuildId } from "@/lib/clan-rules";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { StoredAvatar } from "./Img";
import { ClanProfileDialog } from "./ClanProfileDialog";

export function OwnClan({ empty }: { empty?: ReactNode }) {
  const { ready, userId, profile, membership, ledClan } = useAuth();
  const { t, lang } = useI18n();
  const load = useServerFn(myGameClan);
  const [open, setOpen] = useState(false);
  const game = useQuery({ queryKey: ["my-current-game-clan", userId], enabled: ready && !!userId, queryFn: () => load(), refetchOnMount: "always", refetchOnWindowFocus: true, staleTime: 0 });
  const verified = game.data?.status === "verified";
  const guildId = currentGuildId(verified, game.data?.clan?.id, profile?.ff_guild_id);
  const app = useQuery({
    queryKey: ["my-current-app-clan", userId, guildId], enabled: !!userId && !!guildId,
    queryFn: async () => {
      const { data, error } = await supabase.from("clans").select("*").eq("guild_id", guildId ?? "").eq("status", "approved").maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const fallback = !verified && !guildId ? membership?.clan ?? (ledClan?.status !== "rejected" && ledClan?.captain_match !== false ? ledClan : null) : null;
  const clan = app.data ?? fallback;
  const live = game.data?.clan;
  const displayGuildId = guildId ?? clan?.guild_id;
  if (!ready || (userId && game.isPending)) return <p className="py-3 text-sm text-muted-foreground">{t("loading")}</p>;
  if (!displayGuildId && empty && (verified || !userId)) return <>{empty}</>;
  return <section className="space-y-2 py-3">
    <h2 className="text-base">{t("myClan")}</h2>
    {displayGuildId ? <Button variant="ghost" aria-haspopup="dialog" className="h-auto w-full justify-start gap-3 whitespace-normal px-0 py-2 text-left" onClick={() => setOpen(true)}>
      <StoredAvatar bucket="clan-logos" path={clan?.logo_url} fallback={live?.name ?? clan?.name ?? "CL"} className="h-12 w-12" />
      <div className="min-w-0 flex-1">
        <p className="break-words font-semibold">{live?.name ?? clan?.name ?? `ID ${displayGuildId}`}</p>
        <p className="text-xs text-muted-foreground">ID {displayGuildId} · {clan?.region ?? profile?.ff_region ?? "—"}</p>
        <p className="text-xs text-muted-foreground">{lang === "ru" ? "Участники" : "Membri"}: {live?.memberNum ?? clan?.member_num ?? "—"}/{live?.capacity ?? clan?.capacity ?? "—"}</p>
        {membership?.clan?.guild_id === displayGuildId && membership.status === "pending" && <p className="text-xs text-muted-foreground">{t("pendingJoin")}</p>}
      </div><span className="text-muted-foreground">›</span>
    </Button> : <p className="text-sm text-muted-foreground">{verified ? t("noClan") : t("ffUnavailable")}</p>}
    {open && displayGuildId && <ClanProfileDialog guildId={displayGuildId} gameClan={live ?? undefined} gameRegion={profile?.ff_region ?? undefined} onClose={() => setOpen(false)} />}
  </section>;
}