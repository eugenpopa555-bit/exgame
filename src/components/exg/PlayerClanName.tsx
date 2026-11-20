import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { playerGameClan, type PublicPlayer } from "@/lib/players.functions";
import { useI18n } from "@/lib/i18n";

/** Check visible rows only; app membership is never evidence of game affiliation. */
export function PlayerClanName({ player, expectGuild, onLeft }: { expectGuild?: string; onLeft?: (id: string) => void; player: Pick<PublicPlayer, "id" | "clanName" | "guildId" | "clanStatus"> & { uid?: string | null } }) {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const load = useServerFn(playerGameClan);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) { setVisible(true); observer.disconnect(); }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [player.id, player.uid]);
  const query = useQuery({
    queryKey: ["player-game-clan", player.id, player.uid],
    enabled: visible && !!player.id,
    queryFn: () => {
      if (!player.id) throw new Error("Player unavailable");
      return load({ data: { id: player.id } });
    },
    staleTime: 60_000,
    retry: false,
  });
  const result = query.data;
  const name = result?.status === "verified" ? result.clanName : player.guildId ? player.clanName : null;
  const guildId = result?.status === "verified" ? result.guildId : player.guildId;
  const noClan = result ? result.status === "verified" && !result.guildId : player.clanStatus === "none";
  const left = !!expectGuild && result?.status === "verified" && result.guildId !== expectGuild;
  useEffect(() => { if (left && player.id) onLeft?.(player.id); }, [left, player.id, onLeft]);
  const label = name ?? (guildId ? `ID ${guildId}` : noClan ? (ru ? "Без клана" : "Fără clan") : query.isFetching ? (ru ? "Проверяется…" : "Se verifică…") : (ru ? "Клан недоступен" : "Clan indisponibil"));
  return <span ref={ref} className="ff-search-clan">{label}</span>;
}