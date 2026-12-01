import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Refreshes home/tournament data for every visitor when an admin changes it. */
export function useLiveSiteData() {
  const qc = useQueryClient();
  useEffect(() => {
    let dropped = false;
    const refresh = () => {
      for (const key of ["settings", "round", "winners"]) void qc.invalidateQueries({ queryKey: [key] });
    };
    const ch = supabase
      .channel("site-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "site_settings" }, () => qc.invalidateQueries({ queryKey: ["settings"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "rounds" }, () => {
        qc.invalidateQueries({ queryKey: ["round"] });
        qc.invalidateQueries({ queryKey: ["admin-rounds"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "winners" }, () => qc.invalidateQueries({ queryKey: ["winners"] }))
      .subscribe((status) => {
        // Changes made while the connection was down are not replayed: reload them once it is back.
        if (status === "SUBSCRIBED") { if (dropped) refresh(); dropped = false; }
        else dropped = true;
      });
    return () => {
      supabase.removeChannel(ch);
    };
  }, [qc]);
}
