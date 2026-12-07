import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/data";
import { closeWar, respondWar } from "@/lib/exg.functions";
import { RosterPicker, RosterView, rosterOf } from "@/components/exg/KwRoster";
import { PageHeader } from "@/components/exg/AppFrame";
import { StoredAvatar } from "@/components/exg/Img";
import { errText } from "@/components/exg/KwSection";
import { btnGhost, btnSm } from "@/components/exg/ui";
import kwBg from "@/assets/kw-bg.jpg";

export const Route = createFileRoute("/kw/$id")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "KW clan vs clan — EX GAMING" },
      { name: "description", content: "Meci KW între două clanuri Free Fire: reguli și chat între lideri." },
      { property: "og:title", content: "KW clan vs clan — EX GAMING" },
      { property: "og:description", content: "Meci KW între două clanuri Free Fire: reguli și chat între lideri." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: KwPage,
});

function KwPage() {
  const { id } = Route.useParams();
  const { t, lang } = useI18n();
  const { ledClan, membership } = useAuth();
  const qc = useQueryClient();
  const close = useServerFn(closeWar);
  const respond = useServerFn(respondWar);
  const [busy, setBusy] = useState(false);
  const [accPlayers, setAccPlayers] = useState<string[]>([]);

  const war = useQuery({
    queryKey: ["war", id],
    queryFn: async () => {
      const { data: w } = await supabase.from("clan_wars").select("*").eq("id", id).maybeSingle();
      if (!w) return null;
      const ids = [w.from_clan_id, w.to_clan_id].filter(Boolean) as string[];
      const { data: cs } = await supabase.from("clans").select("id, name, logo_url, guild_id").in("id", ids);
      const m = new Map((cs ?? []).map((c) => [c.id, c]));
      return { ...w, from: m.get(w.from_clan_id) ?? null, to: w.to_clan_id ? m.get(w.to_clan_id) ?? null : null };
    },
  });
  const w = war.data;
  const isLeader = ledClan?.status === "approved";
  const myClanId = isLeader ? ledClan!.id : membership?.status === "active" ? membership.clan_id : null;
  const side = w && myClanId ? (w.from_clan_id === myClanId ? "from" : w.to_clan_id === myClanId ? "to" : null) : null;

  useEffect(() => {
    const ch = supabase
      .channel(`kw-${id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "clan_wars", filter: `id=eq.${id}` }, () => qc.invalidateQueries({ queryKey: ["war", id] }))
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id, qc]);

  if (war.isLoading) return <PageHeader />;
  if (!w)
    return (
      <>
        <PageHeader />
        <p className="px-4 text-sm text-muted-foreground">{t("error")}</p>
      </>
    );

  const iClosed = side === "from" ? w.from_closed : side === "to" ? w.to_closed : false;
  const otherClosed = side === "from" ? w.to_closed : side === "to" ? w.from_closed : false;

  const doClose = async () => {
    setBusy(true);
    try {
      const r = await close({ data: { warId: id } });
      if (!r.ok) toast.error(errText(t, r.error));
      await war.refetch();
    } finally {
      setBusy(false);
    }
  };

  const Side = ({ c, color }: { c: typeof w.from; color: string }) => (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
      <StoredAvatar bucket="clan-logos" path={c?.logo_url ?? null} fallback={c?.name ?? "?"} className={`h-14 w-14 border-2 ${color}`} />
      <p className="w-full truncate text-sm font-semibold">{c?.name ?? (w.status === "open" ? "?" : t("unnamed"))}</p>
    </div>
  );

  return (
    <>
      <PageHeader />
      <main className="space-y-4 px-4">
        <section className="winter-framed relative overflow-hidden rounded-2xl border border-border">
          <img src={kwBg} alt="" width={1152} height={640} className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-background/70" />
          <div className="relative p-5">
            <div className="flex items-center gap-3">
              <Side c={w.from} color="border-primary" />
              <div className="text-center">
                <p className="font-display text-2xl italic text-glow">VS</p>
                <p className="text-xs font-semibold text-primary">{w.format}</p>
              </div>
              <Side c={w.to} color="border-secondary" />
            </div>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              {w.status === "awaiting_leader" ? t("kwWaiting") : w.status === "open" ? t("kwGlobal") : w.status === "pending" ? t("kwWaiting") : w.status === "active" ? `${t("round_active")} · ${fmtDate(w.accepted_at, lang)}` : t("kwClosed")}
            </p>
          </div>
        </section>

        <section className="glass-card p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-secondary">{t("kwRulesLabel")}</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm">{w.rules}</p>
        </section>

        <section className="glass-card space-y-3 p-4">
          <RosterView players={rosterOf((w as any).roster)} title={`${t("kwRoster")} · ${w.from?.name ?? ""}`} />
          {w.to_clan_id && <RosterView players={rosterOf((w as any).to_roster)} title={`${t("kwRoster")} · ${w.to?.name ?? ""}`} />}
        </section>

        {isLeader && side === "to" && w.status === "pending" && (
          <RosterPicker size={Number(String(w.format).split("v")[0]) || 4} clanId={myClanId} value={accPlayers} onChange={setAccPlayers} />
        )}

        {isLeader && side === "to" && w.status === "pending" && (
          <div className="flex gap-2">
            {[true, false].map((accept) => (
              <button
                key={String(accept)}
                className={accept ? btnSm : btnGhost}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await respond({ data: { warId: id, accept, players: accPlayers } });
                    if (!r.ok) toast.error(errText(t, r.error));
                    await war.refetch();
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {accept ? t("accept") : t("reject")}
              </button>
            ))}
          </div>
        )}

        {isLeader && side === "from" && (w.status === "open" || w.status === "pending" || w.status === "awaiting_leader") && (
          <button className={btnGhost} disabled={busy} onClick={doClose}>{t("kwCancel")}</button>
        )}

        {w.status === "active" && side && (
          <>
            <Link to="/kwroom/$id" params={{ id: w.id }} className={`${btnSm} block w-full py-3 text-center text-base`}>⚔️ {t("kwOpenRoom")}</Link>
            <Link to="/mesaje" search={{ kw: w.id }} className={`${btnGhost} block w-full py-2.5 text-center`}>💬 {t("kwOpenInMessages")}</Link>
          </>
        )}

        {w.status === "active" && !side && <p className="text-sm text-muted-foreground">{t("kwNoAccess")}</p>}

        {w.status === "active" && side && isLeader && (
          <div className="space-y-2 text-center">
            {otherClosed && !iClosed && <p className="text-sm text-gold">{t("kwOtherClosed")}</p>}
            {iClosed ? (
              <p className="text-sm text-muted-foreground">{t("kwWaitOther")}</p>
            ) : (
              <button className={`${btnGhost} w-full py-2.5`} disabled={busy} onClick={doClose}>🏁 {t("kwClose")}</button>
            )}
          </div>
        )}

        <Link to="/" className="block text-center text-sm text-secondary">‹ {t("home")}</Link>
      </main>
    </>
  );
}
