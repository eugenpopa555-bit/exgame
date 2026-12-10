import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { useRankedClans } from "@/lib/data";
import { respondWar } from "@/lib/exg.functions";
import { StoredAvatar } from "./Img";
import { RosterPicker, RosterView, rosterOf } from "./KwRoster";
import { btnSm } from "./ui";
import kwBg from "@/assets/kw-bg.jpg";
import { Button } from "@/components/ui/button";
import { ScanSearch, Swords } from "lucide-react";
import { kwPlusAction } from "@/lib/kw-entry";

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
          .in("status", ["awaiting_leader", "open", "pending", "active"])
          .order("created_at", { ascending: false })
          .limit(50)
      ).data ?? [],
  });
}

export type KwWar = NonNullable<ReturnType<typeof useWars>["data"]>[number];

export function errText(t: (k: any) => string, e: string) {
  return e === "not_member" ? t("kwMemberOnly") : e === "busy" ? t("kwBusy") : e === "not_leader" ? t("kwLeaderOnly") : e === "taken" ? t("kwTaken") : e === "roster" ? t("kwRosterErr") : e === "roster_ff" ? t("kwRosterFfErr") : t("error");
}

/** The caller's clans plus the live KW list; shared by Home and the two KW pages. */
export function useKw() {
  const { userId, ledClan, membership } = useAuth();
  const myClan = ledClan?.status === "approved" ? ledClan : null;
  const memberClan = myClan ?? (membership?.status === "active" && membership.clan?.status === "approved" ? membership.clan : null);
  const { data: clans } = useRankedClans();
  const { data: wars } = useWars();
  const clanById = useMemo(() => new Map((clans ?? []).map((c) => [c.id, c])), [clans]);
  const open = useMemo(() => (wars ?? []).filter((w) => w.status === "open"), [wars]);
  const mine = memberClan ? wars?.find((w) => (w.from_clan_id === memberClan.id) || (w.status === "active" && w.to_clan_id === memberClan.id)) ?? null : null;
  return { userId, myClan, memberClan, clanById, open, mine };
}

/** One open KW request: clan, chat link, accept (leaders) and the team/rules disclosures. */
export function KwOpenCard({ war: w }: { war: KwWar }) {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const { myClan, memberClan, clanById } = useKw();
  const respond = useServerFn(respondWar);
  const [picking, setPicking] = useState(false);
  const [accPlayers, setAccPlayers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const c = clanById.get(w.from_clan_id);
  const own = w.from_clan_id === memberClan?.id;

  const acceptOpen = async () => {
    setBusy(true);
    try {
      const r = await respond({ data: { warId: w.id, accept: true, players: accPlayers } });
      if (!r.ok) toast.error(errText(t, r.error));
      else nav({ to: "/mesaje", search: { kw: w.id } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="kw-request-card soft-card p-5">
      <div className="flex items-center gap-3">
        <StoredAvatar bucket="clan-logos" path={c?.logo_url ?? null} fallback={c?.name ?? "CL"} className="h-10 w-10 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{c?.name ?? t("unnamed")}</p>
          <p className="text-[11px] text-muted-foreground">{w.format}{c?.guild_id ? ` · ID ${c.guild_id}` : ""}</p>
        </div>
        <Link to="/kwchat/$id" params={{ id: w.id }} className="shrink-0 text-xs font-semibold text-secondary">{lang === "ru" ? "Открыть чат" : "Deschide chat"} ›</Link>
        {own ? null : kwPlusAction(!!myClan) === "accept" ? (
          <button aria-label={t("accept")} disabled={busy} onClick={() => { setPicking((v) => !v); setAccPlayers([]); }} className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-2xl font-bold shadow-glow transition-transform active:scale-90 ${picking ? "bg-secondary text-secondary-foreground" : "bg-primary text-primary-foreground"}`}>{picking ? "×" : "+"}</button>
        ) : (
          <Button variant="outline" size="icon" aria-label={lang === "ru" ? "Войти в чат KW" : "Intră în chatul KW"} onClick={() => void nav({ to: "/kwchat/$id", params: { id: w.id } })} className="h-10 w-10 shrink-0 rounded-full border-primary/60 bg-primary/20 text-2xl font-bold text-primary transition-transform active:scale-90">+</Button>
        )}
      </div>
      <details className="group mt-3">
        <summary className="kw-request-summary flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl bg-background/50 px-5 py-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          {own ? t("kwRoster") : t("kwTheirTeam")} <span aria-hidden="true" className="shrink-0 text-2xl text-secondary transition-transform group-open:rotate-90">›</span>
        </summary>
        <div className="mt-2"><RosterView players={rosterOf(w.roster)} title=" " /></div>
      </details>
      <details className="group">
        <summary className="kw-request-summary flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl bg-background/50 px-5 py-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          {t("kwRulesLabel")} <span aria-hidden="true" className="shrink-0 text-2xl text-secondary transition-transform group-open:rotate-90">›</span>
        </summary>
        <p className="mt-1 whitespace-pre-wrap px-1 text-sm">{w.rules}</p>
      </details>
      {picking && myClan && (
        <div className="mt-2 space-y-2 rounded-2xl border border-primary/50 bg-primary/10 p-2.5">
          <RosterPicker size={Number(String(w.format).split("v")[0]) || 4} clanId={myClan.id} value={accPlayers} onChange={setAccPlayers} />
          <button className={`${btnSm} w-full py-2.5`} disabled={busy} onClick={acceptOpen}>{busy ? t("loading") : t("kwConfirmAccept")}</button>
        </div>
      )}
    </div>
  );
}

/** Home KW block: the banner with the two entry buttons and the open requests. */
export function KwSection() {
  const { t } = useI18n();
  const { memberClan, clanById, open, mine } = useKw();

  return (
    <>
    <section className="kw-normal theme-dark soft-in relative overflow-hidden rounded-[28px] border border-border bg-card" style={{ ["--i" as string]: 1 }}>
      <img src={kwBg} alt="" loading="lazy" width={1280} height={720} className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-b from-background/60 via-background/75 to-background/90" />
      <div className="relative space-y-4 px-6 py-8">
        <div className="text-center">
          <p className="font-display text-3xl italic tracking-wider text-glow">
            <span className="text-primary">4</span> VS <span className="text-secondary">4</span>
          </p>
          <h2 className="mt-1 text-lg uppercase">{t("kwTitle")}</h2>
          <p className="text-xs text-muted-foreground">{t("kwHint")}</p>
        </div>

        {mine && (
          <Link to="/kwroom/$id" params={{ id: mine.id }} className="block rounded-full border border-primary/60 bg-primary/15 px-5 py-3 text-sm backdrop-blur-sm">
            <span className="font-semibold">{t("kwMine")}</span> · {mine.status === "active" ? clanById.get(mine.from_clan_id === memberClan?.id ? mine.to_clan_id! : mine.from_clan_id)?.name : t("kwWaiting")} ›
          </Link>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Link to="/kw-cerere" className="soft-pill soft-pill-primary">
            <Swords className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">{t("kwRequest")}</span>
          </Link>
          <Link to="/kw-cauta" className="soft-pill">
            <ScanSearch className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">{t("kwSearch")}</span>
          </Link>
        </div>
      </div>
    </section>
    <section className="soft-in space-y-2" style={{ ["--i" as string]: 2 }}>
      <h3 className="px-1 text-sm font-semibold uppercase tracking-wider text-secondary">{t("kwOpen")}</h3>
      {open.length ? (
        <ul className="space-y-3">{open.map((w) => <li key={w.id}><KwOpenCard war={w} /></li>)}</ul>
      ) : (
        <p className="px-1 text-sm text-muted-foreground">{t("kwNoOpen")}</p>
      )}
    </section>
    </>
  );
}
