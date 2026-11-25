import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";

/** Unread count for the user's clan chat; resets while the chat is open. */
export function useUnread(chatOpen: boolean) {
  const { membership, userId } = useAuth();
  const clanId = membership?.status === "active" ? membership.clan_id : null;
  const since = membership?.last_read_at;
  const key = `${userId ?? ''}:${clanId ?? ''}:${since ?? ''}`;
  const [snapshot, setSnapshot] = useState<{ key: string; count: number } | null>(null);

  useEffect(() => {
    if (!clanId || !since || chatOpen) return;
    let live = true;
    const load = () => { void readClanUnread(clanId, since, userId ?? '').then(count => { if (live) setSnapshot({ key, count }); }).catch(() => { /* An interrupted count is not zero. */ }); };
    const recover = () => { if (document.visibilityState !== 'hidden') load(); };
    load();
    window.addEventListener('online', recover);
    document.addEventListener('visibilitychange', recover);
    const ch = supabase
      .channel(`unread-${clanId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `clan_id=eq.${clanId}` }, (p) => {
        if (live && (p.new as { user_id: string }).user_id !== userId) setSnapshot(current => ({ key, count: (current?.key === key ? current.count : 0) + 1 }));
      })
      .subscribe();
    return () => {
      live = false;
      window.removeEventListener('online', recover);
      document.removeEventListener('visibilitychange', recover);
      supabase.removeChannel(ch);
    };
  }, [clanId, since, chatOpen, userId, key]);
  return !chatOpen && snapshot?.key === key ? snapshot.count : 0;
}

export async function readClanUnread(clanId: string, since: string, userId: string) {
  const { count, error } = await supabase.from('messages').select('id', { count: 'exact', head: true }).eq('clan_id', clanId).gt('created_at', since).neq('user_id', userId);
  if (error) throw error;
  return count ?? 0;
}
