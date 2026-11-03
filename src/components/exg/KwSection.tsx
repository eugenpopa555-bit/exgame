import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { useRankedClans } from "@/lib/data";
import { createWar, respondWar } from "@/lib/exg.functions";
import { StoredAvatar } from "./Img";
import { btnGhost, btnSm, field } from "./ui";
import kwBg from "@/assets/kw-bg.jpg";

const FORMATS = ["1v1", "2v2", "4v4", "6v6"] as const;

export function useWars() {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase
      .channel(`wars-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "clan_wars" }, () => qc.invalidateQueries({ queryKey: ["wars"] }))
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [qc]);
  return useQuery({
    queryKey: ["wars"],
    queryFn: async () =>
      (
        await supabase
          .from("clan_wars")
          .select("*")
          .in("status", ["open", "pending", "active"])
          .order("created_at", { ascending: false })
          .limit(50)
      ).data ?? [],
  });
}

export function errText(t: (k: any) => string, e: string) {
  return e === "busy" ? t("kwBusy") : e === "not_leader" ? t("kwLeaderOnly") : e === "taken" ? t("kwTaken") : t("error");
}

export function KwSection() {
  const { t } = useI18n();
  const nav = useNavigate();
  const { userId, ledClan } = useAuth();
  const myClan = ledClan?.status === "approved" ? ledClan : null;
  const { data: clans } = useRankedClans();
  const { data: wars } = useWars();
  const create = useServerFn(createWar);
  const respond = useServerFn(respondWar);
  const [mode, setMode] = useState<null | "request" | "search">(null);
  const [q, setQ] = useState("");
  const [target, setTarget] = useState<string | null>(null);
  const [rules, setRules] = useState("");
  const [format, setFormat] = useState<string>("4v4");
  const [busy, setBusy] = useState(false);

  const clanById = useMemo(() => new Map((clans ?? []).map((c) => [c.id, c])), [clans]);
  const mine = myClan ? wars?.find((w) => (w.from_clan_id === myClan.id && w.status !== "pending") || (w.status === "active" && w.to_clan_id === myClan.id) || (w.status === "pending" && w.from_clan_id === myClan.id)) : null;
  const open = (wars ?? []).filter((w) => w.status === "open");
  const results = (clans ?? []).filter((c) => c.id !== myClan?.id && (!q || (c.name ?? "").toLowerCase().includes(q.toLowerCase()) || c.guild_id.includes(q))).slice(0, 8);

  const submit = async () => {
    setBusy(true);
    try {
      const r = await create({ data: { toClanId: mode === "search" ? target : null, rules, format } });
      if (!r.ok) toast.error(r.error === "rules" ? t("kwRules") : errText(t, r.error));
      else {
        toast.success(t("inviteSent"));
        setMode(null);
        setTarget(null);
        setRules("");
      }
    } catch {
      toast.error(t("error"));
    } finally {
      setBusy(false);
    }
  };

  const rulesForm = (
    <div className="space-y-2">
      <div className="flex gap-1.5">
        {FORMATS.map((f) => (
          <button key={f} type="button" onClick={() => setFormat(f)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${format === f ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background/60"}`}>
            {f}
          </button>
        ))}
      </div>
      <textarea className={`${field} min-h-24 bg-background/70`} maxLength={1500} placeholder={t("kwRules")} value={rules} onChange={(e) => setRules(e.target.value)} />
    </div>
  );

  return (
    <section className="relative overflow-hidden rounded-2xl border border-border bg-card">
      <img src={kwBg} alt="" loading="lazy" width={1152} height={640} className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-b from-background/70 via-background/85 to-background/95" />
      <div className="relative space-y-4 p-5">
        <div className="text-center">
          <p className="font-display text-3xl italic tracking-wider text-glow">
            <span className="text-primary">{format.split("v")[0]}</span> VS <span className="text-secondary">{format.split("v")[1]}</span>
          </p>
          <h2 className="mt-1 text-lg uppercase">{t("kwTitle")}</h2>
          <p className="text-xs text-muted-foreground">{t("kwHint")}</p>
        </div>

        {mine && (
          <Link to="/kw/$id" params={{ id: mine.id }} className="block rounded-xl border border-primary/60 bg-primary/15 px-4 py-3 text-sm backdrop-blur-sm">
            <span className="font-semibold">{t("kwMine")}</span> · {mine.status === "active" ? clanById.get(mine.from_clan_id === myClan?.id ? mine.to_clan_id! : mine.from_clan_id)?.name : t("kwWaiting")} ›
          </Link>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => setMode(mode === "request" ? null : "request")} className={`rounded-full py-2.5 text-sm font-semibold transition-transform active:scale-95 ${mode === "request" ? "bg-primary text-primary-foreground shadow-glow" : "bg-primary/90 text-primary-foreground"}`}>
            ⚔️ {t("kwRequest")}
          </button>
          <button onClick={() => setMode(mode === "search" ? null : "search")} className={`rounded-full border py-2.5 text-sm font-semibold backdrop-blur-sm transition-transform active:scale-95 ${mode === "search" ? "border-secondary bg-secondary/20" : "border-border bg-background/60"}`}>
            🔍 {t("kwSearch")}
          </button>
        </div>

        {mode && !userId && (
          <Link to="/auth" search={{ next: "/" }} className="block text-center text-sm text-primary">{t("signInFirst")}</Link>
        )}
        {mode && userId && !myClan && <p className="text-center text-sm text-muted-foreground">{t("kwLeaderOnly")}</p>}

        {mode === "request" && myClan && (
          <div className="space-y-2 rounded-xl border border-border bg-background/60 p-3 backdrop-blur-sm">
            {rulesForm}
            <button className={`${btnSm} w-full py-2.5`} disabled={busy} onClick={submit}>{busy ? t("loading") : t("kwSendGlobal")}</button>
          </div>
        )}

        {mode === "search" && (
          <div className="space-y-2 rounded-xl border border-border bg-background/60 p-3 backdrop-blur-sm">
            <input className={`${field} bg-background/70`} placeholder={t("kwSearchPh")} value={q} onChange={(e) => setQ(e.target.value)} />
            <ul className="divide-y divide-border">
              {results.map((c) => (
                <li key={c.id} className="py-2">
                  <div className="flex items-center gap-3">
                    <StoredAvatar bucket="clan-logos" path={c.logo_url} fallback={c.name ?? "CL"} className="h-9 w-9" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{c.name ?? t("unnamed")}</p>
                      <p className="text-[11px] text-muted-foreground">ID {c.guild_id}</p>
                    </div>
                    {myClan && (
                      <button className={target === c.id ? btnGhost : btnSm} onClick={() => setTarget(target === c.id ? null : c.id)}>
                        {target === c.id ? "✕" : t("kwChallenge")}
                      </button>
                    )}
                  </div>
                  {target === c.id && myClan && (
                    <div className="mt-2 space-y-2">
                      {rulesForm}
                      <button className={`${btnSm} w-full py-2.5`} disabled={busy} onClick={submit}>
                        {busy ? t("loading") : `${t("kwSendTo")} ${c.name ?? ""}`}
                      </button>
                    </div>
                  )}
                </li>
              ))}
              {!results.length && <li className="py-2 text-sm text-muted-foreground">{t("noClans")}</li>}
            </ul>
          </div>
        )}

        <div>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-secondary">{t("kwOpen")}</h3>
          {open.length ? (
            <ul className="space-y-2">
              {open.map((w) => {
                const c = clanById.get(w.from_clan_id);
                const own = w.from_clan_id === myClan?.id;
                return (
                  <li key={w.id} className="rounded-xl border border-border bg-background/60 p-3 backdrop-blur-sm">
                    <div className="flex items-center gap-3">
                      <StoredAvatar bucket="clan-logos" path={c?.logo_url ?? null} fallback={c?.name ?? "CL"} className="h-9 w-9" />
                      <p className="min-w-0 flex-1 truncate text-sm font-semibold">{c?.name ?? t("unnamed")}</p>
                      <span className="rounded-full border border-primary/50 px-2 py-0.5 text-[11px] font-semibold text-primary">{w.format}</span>
                    </div>
                    <details className="mt-2 text-sm">
                      <summary className="cursor-pointer text-xs text-muted-foreground">{t("kwRulesLabel")}</summary>
                      <p className="mt-1 whitespace-pre-wrap text-sm">{w.rules}</p>
                    </details>
                    {own ? (
                      <Link to="/kw/$id" params={{ id: w.id }} className="mt-2 inline-block text-xs text-secondary">{t("kwOpenChat")} ›</Link>
                    ) : (
                      myClan && (
                        <button
                          className={`${btnSm} mt-2`}
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              const r = await respond({ data: { warId: w.id, accept: true } });
                              if (!r.ok) toast.error(errText(t, r.error));
                              else nav({ to: "/kw/$id", params: { id: w.id } });
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          {t("accept")}
                        </button>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t("kwNoOpen")}</p>
          )}
        </div>
      </div>
    </section>
  );
}
