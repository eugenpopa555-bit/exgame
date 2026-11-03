import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Refreshes home/tournament data for every visitor when an admin changes it. */
export function useLiveSiteData() {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase
      .channel("site-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "site_settings" }, () => qc.invalidateQueries({ queryKey: ["settings"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "rounds" }, () => {
        qc.invalidateQueries({ queryKey: ["round"] });
        qc.invalidateQueries({ queryKey: ["admin-rounds"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "winners" }, () => qc.invalidateQueries({ queryKey: ["winners"] }))
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [qc]);
}
