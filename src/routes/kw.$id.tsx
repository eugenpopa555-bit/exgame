import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/data";
import { closeWar, respondWar, sendKwMessage } from "@/lib/exg.functions";
import { PageHeader } from "@/components/exg/AppFrame";
import { StoredAvatar } from "@/components/exg/Img";
import { errText } from "@/components/exg/KwSection";
import { btnGhost, btnSm, field } from "@/components/exg/ui";
import kwBg from "@/assets/kw-bg.jpg";

export const Route = createFileRoute("/kw/$id")({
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
  const { ledClan, userId } = useAuth();
  const qc = useQueryClient();
  const close = useServerFn(closeWar);
  const respond = useServerFn(respondWar);
  const send = useServerFn(sendKwMessage);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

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
  const myClanId = ledClan?.status === "approved" ? ledClan.id : null;
  const side = w && myClanId ? (w.from_clan_id === myClanId ? "from" : w.to_clan_id === myClanId ? "to" : null) : null;

  const msgs = useQuery({
    queryKey: ["kw-msgs", id],
    enabled: !!side,
    queryFn: async () => (await supabase.from("kw_messages").select("*").eq("war_id", id).order("created_at").limit(300)).data ?? [],
  });

  useEffect(() => {
    const ch = supabase
      .channel(`kw-${id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "clan_wars", filter: `id=eq.${id}` }, () => qc.invalidateQueries({ queryKey: ["war", id] }))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "kw_messages", filter: `war_id=eq.${id}` }, () => qc.invalidateQueries({ queryKey: ["kw-msgs", id] }))
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id, qc]);
  useEffect(() => endRef.current?.scrollIntoView({ block: "end" }), [msgs.data?.length]);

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
        <section className="relative overflow-hidden rounded-2xl border border-border">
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
              {w.status === "open" ? t("kwGlobal") : w.status === "pending" ? t("kwWaiting") : w.status === "active" ? `${t("round_active")} · ${fmtDate(w.accepted_at, lang)}` : t("kwClosed")}
            </p>
          </div>
        </section>

        <section className="glass-card p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-secondary">{t("kwRulesLabel")}</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm">{w.rules}</p>
        </section>

        {side === "to" && w.status === "pending" && (
          <div className="flex gap-2">
            {[true, false].map((accept) => (
              <button
                key={String(accept)}
                className={accept ? btnSm : btnGhost}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await respond({ data: { warId: id, accept } });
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

        {side === "from" && (w.status === "open" || w.status === "pending") && (
          <button className={btnGhost} disabled={busy} onClick={doClose}>{t("kwCancel")}</button>
        )}

        {w.status === "active" && side && (
          <section className="glass-card flex flex-col p-3">
            <h2 className="mb-2 text-sm font-semibold">{t("kwChat")}</h2>
            <div className="max-h-[50dvh] min-h-40 space-y-2 overflow-y-auto">
              {(msgs.data ?? []).map((m) => {
                const mine = m.user_id === userId;
                return (
                  <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                      {!mine && <p className="text-[11px] font-semibold opacity-80">{m.author_name}</p>}
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>
            <form
              className="mt-2 flex gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                const body = text.trim();
                if (!body) return;
                setText("");
                const r = await send({ data: { warId: id, body } });
                if (!r.ok) toast.error(t("error"));
                else qc.invalidateQueries({ queryKey: ["kw-msgs", id] });
              }}
            >
              <input className={field} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="…" />
              <button className={btnSm}>{t("send")}</button>
            </form>
          </section>
        )}

        {w.status === "active" && !side && <p className="text-sm text-muted-foreground">{t("kwNoAccess")}</p>}

        {w.status === "active" && side && (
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
