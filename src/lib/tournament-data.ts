import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { aheadFilter, nextPositionProgress, RANK_PAGE_SIZE } from "./ranking";

const columns = "id,name,logo_url,guild_id,points,points_status,status" as const;
const verified = () => supabase.from("clans").select(columns).eq("status", "approved").eq("points_status", "verified").not("points", "is", null).gte("points", 0);

export function useTournamentRanking() {
  return useInfiniteQuery({
    queryKey: ["clans-ranked", "pages"],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await verified().order("points", { ascending: false }).order("id", { ascending: true }).range(pageParam, pageParam + RANK_PAGE_SIZE);
      if (error) throw error;
      const rows = data ?? [];
      return { rows: rows.slice(0, RANK_PAGE_SIZE), next: rows.length > RANK_PAGE_SIZE ? pageParam + RANK_PAGE_SIZE : undefined };
    },
    getNextPageParam: (page) => page.next,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useClanStanding(clanId: string | undefined) {
  return useQuery({
    queryKey: ["clans-ranked", "standing", clanId],
    enabled: !!clanId,
    queryFn: async () => {
      if (!clanId) return null;
      const { data: clan, error } = await verified().eq("id", clanId).maybeSingle();
      if (error) throw error;
      if (!clan || clan.points === null) return null;
      const filter = aheadFilter({ id: clan.id, points: clan.points });
      const [countResult, aboveResult] = await Promise.all([
        supabase.from("clans").select("id", { count: "exact", head: true }).eq("status", "approved").eq("points_status", "verified").gte("points", 0).or(filter),
        verified().or(filter).order("points", { ascending: true }).order("id", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (countResult.error) throw countResult.error;
      if (aboveResult.error) throw aboveResult.error;
      return { clan, place: (countResult.count ?? 0) + 1, ...nextPositionProgress(clan.points, aboveResult.data?.points ?? null) };
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}