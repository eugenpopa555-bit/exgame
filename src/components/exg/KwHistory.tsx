import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/data";

export function KwHistory() {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const { ledClan, membership } = useAuth();
  const clanId = ledClan?.status === "approved" ? ledClan.id : membership?.status === "active" ? membership.clan_id : null;
  const [open, setOpen] = useState(false);
  const q = useQuery({
    queryKey: ["kw-history", clanId],
    enabled: open && !!clanId,
    queryFn: async () => {
      const { data: ws } = await supabase
        .from("clan_wars")
        .select("id, format, status, from_clan_id, to_clan_id, accepted_at, closed_at, created_at")
        .or(`from_clan_id.eq.${clanId},to_clan_id.eq.${clanId}`)
        .in("status", ["active", "closed"])
        .order("created_at", { ascending: false })
        .limit(30);
      const ids = [...new Set((ws ?? []).map((w) => (w.from_clan_id === clanId ? w.to_clan_id : w.from_clan_id)).filter(Boolean))] as string[];
      const { data: cs } = ids.length ? await supabase.from("clans").select("id, name").in("id", ids) : { data: [] };
      const m = new Map((cs ?? []).map((c) => [c.id, c.name]));
      return (ws ?? []).map((w) => ({ ...w, other: m.get((w.from_clan_id === clanId ? w.to_clan_id : w.from_clan_id) ?? "") ?? "?" }));
    },
  });
  return (
    <div className="px-5 py-3.5 text-sm">
      <button className="flex w-full justify-between" onClick={() => setOpen(!open)}>
        ⚔️ {ru ? "История KW" : "Istoric KW"} <span className={`text-primary transition-transform ${open ? "rotate-90" : ""}`}>›</span>
      </button>
      {open && (
        <ul className="mt-2 space-y-1.5">
          {!clanId && <li className="text-xs text-muted-foreground">{ru ? "Нет клана" : "Nu ești într-un clan"}</li>}
          {clanId && q.isLoading && <li className="text-xs text-muted-foreground">…</li>}
          {clanId && q.data?.length === 0 && <li className="text-xs text-muted-foreground">{ru ? "Пока нет игр" : "Niciun KW jucat încă"}</li>}
          {q.data?.map((w) => (
            <li key={w.id}>
              <Link to="/kw/$id" params={{ id: w.id }} className="flex items-center justify-between rounded-lg bg-background/50 px-3 py-2 text-xs">
                <span className="min-w-0 truncate">VS <b>{w.other}</b> · {w.format}</span>
                <span className="shrink-0 text-muted-foreground">{w.status === "active" ? (ru ? "идёт" : "activ") : fmtDate(w.closed_at ?? w.created_at, lang)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
