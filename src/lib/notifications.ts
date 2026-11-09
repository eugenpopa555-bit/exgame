import { useCallback, useEffect } from "react";
import { QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";

type NotificationRow = { id: string; read: boolean };

export function setNotificationsReadCache<T extends NotificationRow>(qc: QueryClient, userId: string, ids?: string[]) {
  const selected = ids ? new Set(ids) : null;
  qc.setQueryData<T[]>(["notifications", userId], (current) =>
    (current ?? []).map((notification) => !notification.read && (!selected || selected.has(notification.id)) ? { ...notification, read: true } : notification),
  );
}

/** Optimistically clears the bell, then persists only the caller's own notifications. */
export async function markNotificationsRead(qc: QueryClient, userId: string, ids?: string[]) {
  if (ids && ids.length === 0) return true;
  setNotificationsReadCache(qc, userId, ids);
  let statement = supabase.from("notifications").update({ read: true }).eq("user_id", userId).eq("read", false);
  if (ids?.length) statement = statement.in("id", ids);
  const { error } = await statement;
  await qc.invalidateQueries({ queryKey: ["notifications", userId] });
  return !error;
}

export function markRaceInvitationRead(qc: QueryClient, userId: string, roomId: string) {
  const rows = qc.getQueryData<Array<NotificationRow & { race_room_id: string | null }>>(["notifications", userId]) ?? [];
  return markNotificationsRead(qc, userId, rows.filter(row => row.race_room_id === roomId).map(row => row.id));
}

export function useNotifications() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["notifications", userId],
    enabled: !!userId,
    queryFn: async () =>
      (await supabase.from("notifications").select("*").eq("user_id", userId!).order("created_at", { ascending: false }).limit(50)).data ?? [],
  });
  useEffect(() => {
    if (!userId) return;
    const ch = supabase
      .channel(`notif-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () =>
        qc.invalidateQueries({ queryKey: ["notifications", userId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [userId, qc]);
  const markRead = useCallback((ids?: string[]) => userId ? markNotificationsRead(qc, userId, ids) : Promise.resolve(false), [qc, userId]);
  const unread = (q.data ?? []).filter((n) => !n.read).length;
  return { ...q, unread, markRead };
}
