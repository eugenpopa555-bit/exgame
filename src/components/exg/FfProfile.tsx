// Full Free Fire player profile: ranks + BR career stats, straight from the provider.
// Narrow centered modal (per design preference) — no invented data: only what the API returns.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { ffProfile } from "@/lib/players.functions";
import { ffNum as n, pct, totals, type ModeStats } from "@/lib/ff-profile-stats";
import { StoredAvatar } from "./Img";
import { btnGhost } from "./ui";

type Profile = Awaited<ReturnType<typeof ffProfile>> & { uid?: string | null };

export type FfProfileTarget = {
  uid?: string | null;
  userId?: string | null;
  friendshipId?: string | null;
  region?: string | null;
  nickname?: string | null;
  level?: number | null;
  avatar?: string | null;
  clanName?: string | null;
  registered?: boolean;
};

/** Shared opener for every player touchpoint: chat, clan member list, search, notifications. */
export function useFfProfile() {
  const [target, setTarget] = useState<FfProfileTarget | null>(null);
  const node = target ? <FfProfileDialog target={target} onClose={() => setTarget(null)} /> : null;
  return { open: setTarget, node };
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string | null }) {
  return (
    <div className="rounded-xl border border-border bg-card/60 px-2.5 py-2 text-center">
      <div className="font-display text-lg leading-tight">{value}</div>
      <div className="text-[10px] leading-tight text-muted-foreground">{label}</div>
      {sub ? <div className="text-[9px] leading-tight text-muted-foreground/70">{sub}</div> : null}
    </div>
  );
}

export function FfProfileDialog({ target, onClose }: { target: FfProfileTarget; onClose: () => void }) {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const L = (r: string, u: string) => (ru ? u : r);
  const fetchProfile = useServerFn(ffProfile);

  const [mode, setMode] = useState<"br" | "cs">("br");
  const [squad, setSquad] = useState<"solo" | "duo" | "squad" | "total">("total");
  const [data, setData] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [down, setDown] = useState(false);

  const load = async () => {
    setLoading(true);
    setDown(false);
    try {
      const r = await fetchProfile({
        data: {
          uid: target.uid ?? null,
          userId: target.userId ?? null,
          friendshipId: target.friendshipId ?? null,
          region: target.region ?? null,
        },
      });
      if (r.status === "unavailable") setDown(true);
      setData(r);
    } catch {
      setDown(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [target.uid, target.userId, target.friendshipId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const acc = data?.account ?? null;
  const shownUid = data?.uid ?? target.uid ?? null;
  const nickname = acc?.nickname ?? target.nickname ?? null;
  const level = acc?.level ?? target.level ?? null;
  const region = acc?.serverRegion ?? target.region ?? null;
  const clanName = acc?.clan?.name ?? target.clanName ?? null;
  const ranks = acc?.ranks ?? null;
  const br = mode === "br" ? (squad === "total" ? (data?.br ? totals([data.br.solo, data.br.duo, data.br.squad]) : null) : data?.br?.[squad] ?? null) : null;

  const winRate = br ? pct(br.wins, br.games) : null;
  const kd = br && br.games ? pct(br.eliminations, br.games) : null;
  const hsRate = br && br.eliminations ? pct(br.headshots, br.eliminations) : null;

  const seg = (active: boolean) =>
    `flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition-all ${active ? "bg-gradient-to-r from-[var(--secondary)] to-[var(--primary)] text-white shadow-[var(--glow)]" : "text-muted-foreground"}`;

  const syncTime = data?.fetchedAt ? new Date(data.fetchedAt).toLocaleTimeString(ru ? "ru-RU" : "ro-RO", { hour: "2-digit", minute: "2-digit" }) : null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-label={L("Profil Free Fire", "Профиль Free Fire")}
        className="glass-card no-scrollbar max-h-[88dvh] w-full max-w-[320px] overflow-y-auto rounded-2xl p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <StoredAvatar bucket="avatars" path={target.avatar} fallback={(nickname ?? "EX").slice(0, 2).toUpperCase()} className="h-12 w-12" />
            <div className="min-w-0">
              <p className="truncate font-display text-base leading-tight">{nickname ?? "—"}</p>
              <p className="text-[10px] text-muted-foreground">
                {target.registered ?? false ? `✅ EX GAMING` : `❌ ${L("neînregistrat", "не зарегистр.")}`}
              </p>
            </div>
          </div>
          <button aria-label="×" onClick={onClose} className="text-xl leading-none text-muted-foreground">×</button>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg bg-card/60 px-1 py-1">
            <div className="font-display text-sm">⭐ {n(level)}</div>
            <div className="text-[9px] text-muted-foreground">{L("Nivel", "Уровень")}</div>
          </div>
          <div className="rounded-lg bg-card/60 px-1 py-1">
            <div className="font-display text-sm">🌍 {region ?? "—"}</div>
            <div className="text-[9px] text-muted-foreground">{L("Regiune", "Регион")}</div>
          </div>
          <div className="rounded-lg bg-card/60 px-1 py-1 truncate" title={clanName ?? ""}>
            <div className="truncate font-display text-sm">🏆 {clanName ?? "—"}</div>
            <div className="text-[9px] text-muted-foreground">{L("Clan", "Клан")}</div>
          </div>
        </div>

        <button
          className="mt-1.5 w-full rounded-lg bg-card/60 px-2 py-1 text-center text-[11px] text-muted-foreground active:bg-accent"
          onClick={async () => {
            if (shownUid) await navigator.clipboard.writeText(shownUid).catch(() => {});
          }}
        >
          🆔 {shownUid ?? "—"} <span aria-hidden>·</span> {L("copiază", "копировать")}
        </button>

        {/* mode selector */}
        <div className="mt-3 flex gap-1 rounded-xl bg-muted/60 p-1">
          <button className={seg(mode === "br")} onClick={() => setMode("br")}>⚔️ {L("Battle Royale", "Королевская битва")}</button>
          <button className={seg(mode === "cs")} onClick={() => setMode("cs")}>🔫 {L("Clash Squad", "Битва отрядов")}</button>
        </div>

        {mode === "br" && (
          <>
            <div className="mt-2 flex gap-1 rounded-xl bg-muted/40 p-1">
              {(["total", "solo", "duo", "squad"] as const).map((s) => (
                <button key={s} className={seg(squad === s)} onClick={() => setSquad(s)}>
                  {s === "total" ? L("TOTAL", "ОБЩО") : s === "solo" ? L("Solo", "Соло") : s === "duo" ? L("Duo", "Дуо") : L("Squad", "Отряд")}
                </button>
              ))}
            </div>

            {ranks && (ranks.brPoints !== null || ranks.brRank !== null) && (
              <div className="mt-2 flex items-center justify-between rounded-xl border border-border bg-gradient-to-r from-[var(--secondary)]/10 to-[var(--primary)]/10 px-3 py-2">
                <div>
                  <div className="font-display text-xl leading-none">{n(ranks.brPoints)}</div>
                  <div className="text-[9px] text-muted-foreground">{L("Puncte rang BR", "Очки ранга BR")}</div>
                </div>
                <div className="text-right">
                  <div className="font-display text-sm leading-none">#{n(ranks.brRank)}</div>
                  <div className="text-[9px] text-muted-foreground">{L("Sezon", "Сезон")} {n(ranks.seasonId)}</div>
                </div>
              </div>
            )}

            {loading ? (
              <p className="py-6 text-center text-sm text-muted-foreground">⏳ {L("Se încarcă…", "Загрузка…")}</p>
            ) : down || !br ? (
              <p className="py-6 text-center text-xs text-muted-foreground">{L("Statisticile Battle Royale nu sunt disponibile momentan.", "Статистика Battle Royale сейчас недоступна.")}</p>
            ) : (
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                <Stat label={L("Kill-uri", "Убийства")} value={n(br.eliminations)} />
                <Stat label={L("Meciuri", "Матчи")} value={n(br.games)} />
                <Stat label={L("Victorii", "Победы")} value={n(br.wins)} />
                <Stat label={L("Victorii %", "Победы %")} value={winRate === null ? "—" : `${winRate}%`} />
                <Stat label={L("Headshot-uri", "Хедшоты")} value={n(br.headshots)} sub={hsRate === null ? null : `${hsRate}%`} />
                <Stat label={L("K/D*", "К/Д*")} value={kd === null ? "—" : String(kd)} sub={L("*killuri / meciuri", "*убийств / матчей")} />
                <Stat label={L("Knockdowns", "Нокдауны")} value={n(br.knockdowns)} />
                <Stat label={L("Ajutor", "Помощь")} value={n(br.helpUps)} />
                <Stat label={L("Record kill", "Рекорд")} value={n(br.highestMatchElims)} sub={L("1 meci", "1 матч")} />
                {squad === "total" ? (
                  <>
                    <Stat label="TOP 3" value={n(br.top3)} />
                    <Stat label="TOP 5" value={n(br.top5)} />
                    <Stat label="TOP 10" value={n(br.top10)} />
                  </>
                ) : squad === "solo" ? (
                  <>
                    <Stat label="TOP 10" value={n(br.top10)} />
                    <Stat label={L("Vehicul", "Транспорт")} value={n(br.elimsByVehicle)} sub={L("killuri", "убийств")} />
                  </>
                ) : squad === "duo" ? (
                  <Stat label="TOP 5" value={n(br.top5)} />
                ) : (
                  <Stat label="TOP 3" value={n(br.top3)} />
                )}
              </div>
            )}
          </>
        )}

        {mode === "cs" && (
          <>
            {ranks && (ranks.csPoints !== null || ranks.csRank !== null) && (
              <div className="mt-2 flex items-center justify-between rounded-xl border border-border bg-gradient-to-r from-[var(--secondary)]/10 to-[var(--primary)]/10 px-3 py-2">
                <div>
                  <div className="font-display text-xl leading-none">{n(ranks.csPoints)}</div>
                  <div className="text-[9px] text-muted-foreground">{L("Puncte rang CS", "Очки ранга CS")}</div>
                </div>
                <div className="text-right">
                  <div className="font-display text-sm leading-none">#{n(ranks.csRank)}</div>
                  <div className="text-[9px] text-muted-foreground">{L("Sezon", "Сезон")} {n(ranks.seasonId)}</div>
                </div>
              </div>
            )}
            <p className="py-6 text-center text-xs text-muted-foreground">
              {L("Statisticile Clash Squad nu sunt disponibile momentan.", "Статистика Clash Squad сейчас недоступна.")}
            </p>
          </>
        )}

        <div className="mt-3 flex items-center justify-between">
          <span className="text-[9px] text-muted-foreground">
            {syncTime ? `${L("Actualizat", "Обновлено")} ${syncTime}` : ""}
          </span>
          <button className={btnGhost} disabled={loading} onClick={load}>🔄 {L("Actualizează", "Обновить")}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
