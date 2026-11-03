import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";

/** Unread count for the user's clan chat; resets while the chat is open. */
export function useUnread(chatOpen: boolean) {
  const { membership, userId } = useAuth();
  const clanId = membership?.status === "active" ? membership.clan_id : null;
  const since = membership?.last_read_at;
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!clanId || !since || chatOpen) return setCount(0);
    let live = true;
    supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("clan_id", clanId)
      .gt("created_at", since)
      .neq("user_id", userId ?? "")
      .then(({ count: c }) => live && setCount(c ?? 0));
    const ch = supabase
      .channel(`unread-${clanId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `clan_id=eq.${clanId}` }, (p) => {
        if ((p.new as { user_id: string }).user_id !== userId) setCount((n) => n + 1);
      })
      .subscribe();
    return () => {
      live = false;
      supabase.removeChannel(ch);
    };
  }, [clanId, since, chatOpen, userId]);
  return count;
}
