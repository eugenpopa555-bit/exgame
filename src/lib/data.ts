import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getServerTime } from "./exg.functions";

export async function readCurrentRound() {
  const { data, error } = await supabase.from('rounds').select('*').neq('status', 'stopped').order('starts_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data;
}
export async function readRankedClans() {
  const { data, error } = await supabase.from('clans').select('*').eq('status', 'approved').order('points', { ascending: false, nullsFirst: false }).order('created_at').limit(200);
  if (error) throw error;
  return data ?? [];
}
export async function readWinners() {
  const { data, error } = await supabase.from('winners').select('*, clan:clans(id, name, logo_url, guild_id)').order('confirmed_at', { ascending: false }).limit(30);
  if (error) throw error;
  return data ?? [];
}
export async function readSettings() {
  const { data, error } = await supabase.from('site_settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw error;
  return data;
}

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
    queryFn: readCurrentRound,
    staleTime: 15_000,
  });
}

export function useRankedClans() {
  return useQuery({
    queryKey: ["clans-ranked"],
    queryFn: readRankedClans,
  });
}

export function useWinners() {
  return useQuery({
    queryKey: ["winners"],
    queryFn: readWinners,
    staleTime: 15_000,
  });
}

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: readSettings,
    staleTime: 15_000,
    // Live updates arrive through the site channel; this is only the fallback.
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

export const fmtDate = (s: string | null | undefined, lang: string) =>
  s ? new Date(s).toLocaleString(lang === "ru" ? "ru-RU" : "ro-RO", { dateStyle: "medium", timeStyle: "short" }) : "—";
