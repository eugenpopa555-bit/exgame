import { useCallback, useEffect } from "react";
import { QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";
import { checkedRead } from './checked-read';

type NotificationRow = { id: string; read: boolean };

export function setNotificationsReadCache<T extends NotificationRow>(qc: QueryClient, userId: string, ids?: string[]) {
  const selected = ids ? new Set(ids) : null;
  qc.setQueryData<T[]>(["notifications", userId], (current) =>
    (current ?? []).map((notification) => !notification.read && (!selected || selected.has(notification.id)) ? { ...notification, read: true } : notification),
  );
}

/** Clear the bell only after the caller-owned write is confirmed. */
export async function markNotificationsRead(qc: QueryClient, userId: string, ids?: string[]) {
  if (ids && ids.length === 0) return true;
  let statement = supabase.from("notifications").update({ read: true }).eq("user_id", userId).eq("read", false);
  if (ids?.length) statement = statement.in("id", ids);
  const { error } = await statement;
  if (!error) setNotificationsReadCache(qc, userId, ids);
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
    queryFn: async () => userId ? readNotifications(userId) : [],
  });
  useEffect(() => {
    if (!userId) return;
    const ch = supabase
      .channel(`notif-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => {
        void qc.invalidateQueries({ queryKey: ["notifications", userId] });
        void qc.invalidateQueries({ queryKey: ["my-draughts", userId] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [userId, qc]);
  const markRead = useCallback((ids?: string[]) => userId ? markNotificationsRead(qc, userId, ids) : Promise.resolve(false), [qc, userId]);
  const unread = (q.data ?? []).filter((n) => !n.read).length;
  return { ...q, unread, markRead };
}

export async function readNotifications(userId: string) {
  return (await checkedRead(supabase.from('notifications').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50))) ?? [];
}
