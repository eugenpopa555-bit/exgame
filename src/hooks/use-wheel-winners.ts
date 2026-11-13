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
  const q = useQuery({ queryKey: ["wheel-winners", userId], enabled: !!userId, queryFn: () => load(), refetchInterval: 60_000 });
  const [seen, setSeen] = useState<number | null>(null);
  useEffect(() => {
    const sync = () => { try { setSeen(Number(localStorage.getItem(`${KEY}:${userId}`) ?? 0)); } catch { setSeen(0); } };
    sync(); window.addEventListener("exg-wheel-seen", sync);
    return () => window.removeEventListener("exg-wheel-seen", sync);
  }, [userId]);
  const unseen = seen === null ? 0 : (q.data?.winners ?? []).filter((w) => new Date(w.spunAt).getTime() > seen).length;
  const markSeen = () => { setSeen(Date.now()); try { localStorage.setItem(`${KEY}:${userId}`, String(Date.now())); } catch { /* Storage may be disabled. */ } window.dispatchEvent(new Event("exg-wheel-seen")); };
  return { q, unseen, markSeen };
}
