import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listWheelWinners } from "@/lib/players.functions";
import { useAuth } from "@/lib/auth";

const KEY = "exg-wheel-winners-seen";

/** Recent wheel winners plus how many arrived since this device last opened the list. */
export function useWheelWinners() {
  const { userId } = useAuth();
  const load = useServerFn(listWheelWinners);
  const q = useQuery({ queryKey: ["wheel-winners"], enabled: !!userId, queryFn: () => load(), refetchInterval: 60_000 });
  const [seen, setSeen] = useState<number | null>(null);
  useEffect(() => {
    const sync = () => setSeen(Number(localStorage.getItem(KEY) ?? 0));
    sync(); window.addEventListener("exg-wheel-seen", sync);
    return () => window.removeEventListener("exg-wheel-seen", sync);
  }, []);
  const unseen = seen === null ? 0 : (q.data?.winners ?? []).filter((w) => new Date(w.spunAt).getTime() > seen).length;
  const markSeen = () => { localStorage.setItem(KEY, String(Date.now())); window.dispatchEvent(new Event("exg-wheel-seen")); };
  return { q, unseen, markSeen };
}
