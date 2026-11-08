import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getServerTime } from "./exg.functions";

export function useServerOffset() {
  const q = useQuery({
    queryKey: ["server-time"],
    queryFn: async () => {
      const t0 = Date.now();
      const { now } = await getServerTime();
      const t1 = Date.now();
      return new Date(now).getTime() - (t0 + t1) / 2;
    },
    staleTime: 10 * 60_000,
  });
  return q.data ?? 0;
}

export function useCurrentRound() {
  return useQuery({
    queryKey: ["round"],
    queryFn: async () => {
      const { data } = await supabase.from("rounds").select("*").neq("status", "stopped").order("starts_at", { ascending: false }).limit(1).maybeSingle();
      return data;
    },
  });
}

export function useRankedClans() {
  return useQuery({
    queryKey: ["clans-ranked"],
    queryFn: async () => {
      const { data } = await supabase.from("clans").select("*").eq("status", "approved").order("points", { ascending: false, nullsFirst: false }).order("created_at");
      return data ?? [];
    },
  });
}

export function useWinners() {
  return useQuery({
    queryKey: ["winners"],
    queryFn: async () => {
      const { data } = await supabase.from("winners").select("*, clan:clans(id, name, logo_url, guild_id)").order("confirmed_at", { ascending: false }).limit(30);
      return data ?? [];
    },
  });
}

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: async () => (await supabase.from("site_settings").select("*").eq("id", 1).maybeSingle()).data,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
}

export const fmtDate = (s: string | null | undefined, lang: string) =>
  s ? new Date(s).toLocaleString(lang === "ru" ? "ru-RU" : "ro-RO", { dateStyle: "medium", timeStyle: "short" }) : "—";
