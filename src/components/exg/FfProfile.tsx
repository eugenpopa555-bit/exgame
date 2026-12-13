// Full Free Fire player profile: ranks + BR career stats, straight from the provider.
// Narrow centered modal (per design preference) — no invented data: only what the API returns.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { ffProfile } from "@/lib/players.functions";
import { ffNum as n, pct, totals, type ModeStats } from "@/lib/ff-profile-stats";
import { GameProfileHeader } from "./GameProfileHeader";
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
export function useFfProfile(opts: { landscape?: boolean } = {}) {
  const [target, setTarget] = useState<FfProfileTarget | null>(null);
  const node = target ? <FfProfileDialog target={target} landscape={!!opts.landscape} onClose={() => setTarget(null)} /> : null;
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

/** Neutral emblem: no rank name/tier is implied because the provider gives only unmapped numeric codes. */
function RankEmblem() {
  return (
    <svg viewBox="0 0 40 46" className="ff-emblem h-11 w-10 shrink-0" aria-hidden>
      <defs><linearGradient id="ffEm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--gold)" /><stop offset="1" stopColor="var(--primary)" /></linearGradient></defs>
      <path d="M20 2 37 9v14c0 11-8 18-17 21C11 41 3 34 3 23V9z" fill="url(#ffEm)" opacity=".9" />
      <path d="M20 10l3 7h7l-5.5 4.5 2 7.5L20 25l-6.5 4 2-7.5L10 17h7z" fill="var(--background)" opacity=".85" />
    </svg>
  );
}

export function FfProfileDialog({ target, onClose, onBack, elevated = false, inline = false, landscape = false }: { target: FfProfileTarget; onClose: () => void; onBack?: () => void; elevated?: boolean; inline?: boolean; landscape?: boolean }) {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const L = (r: string, u: string) => (ru ? u : r);
  const fetchProfile = useServerFn(ffProfile);

  const [mode, setMode] = useState<"br" | "cs">("br");
  const [squad, setSquad] = useState<"solo" | "duo" | "squad" | "total">("total");
  const [data, setData] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [down, setDown] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const showStats = inline || landscape || statsOpen;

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
  const clanName = acc?.clan?.name ?? null;
  const ranks = acc?.ranks ?? null;
  const br = mode === "br" ? (squad === "total" ? (data?.br ? totals([data.br.solo, data.br.duo, data.br.squad]) : null) : data?.br?.[squad] ?? null) : null;

  const winRate = br ? pct(br.wins, br.games) : null;
  const kd = br && br.games && br.eliminations !== null ? Math.round((br.eliminations / br.games) * 100) / 100 : null;
  const hsRate = br && br.eliminations ? pct(br.headshots, br.eliminations) : null;

  const seg = (active: boolean) =>
    `flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition-all ${active ? "bg-gradient-to-r from-[var(--secondary)] to-[var(--primary)] text-white shadow-[var(--glow)]" : "text-muted-foreground"}`;

  const syncTime = data?.fetchedAt ? new Date(data.fetchedAt).toLocaleTimeString(ru ? "ru-RU" : "ro-RO", { hour: "2-digit", minute: "2-digit" }) : null;

  const content = (
    <div className={inline ? "w-full" : `ff-player-overlay fixed inset-0 ${elevated ? "z-[70]" : "z-[60]"} flex items-center justify-center bg-scrim ${landscape ? "p-4" : "p-0"} backdrop-blur-sm`} onClick={inline ? undefined : onClose}>
      <div
        role={inline ? "region" : "dialog"}
        id={inline ? "own-ff-statistics" : undefined}
        aria-label={L("Profil Free Fire", "Профиль Free Fire")}
        className={inline ? "w-full pb-4" : landscape ? "theme-dark glass-card no-scrollbar flex max-h-[94dvh] w-full max-w-[720px] text-foreground flex-row-reverse gap-3 overflow-hidden rounded-2xl p-3 shadow-xl" : "theme-dark no-scrollbar h-[100dvh] w-full overflow-y-auto bg-background p-4 text-foreground pb-[calc(env(safe-area-inset-bottom)+1rem)]"}
        onClick={(e) => e.stopPropagation()}
      >
        {onBack && !inline && !landscape && <header className="sticky -top-4 z-10 -mx-4 -mt-4 mb-4 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border bg-background px-4 py-3"><Button variant="ghost" size="icon" aria-label={L("Înapoi la jucători", "Назад к игрокам")} onClick={onBack}><ArrowLeft /></Button><h2 className="truncate font-display">{L("PROFIL JUCĂTOR", "ПРОФИЛЬ ИГРОКА")}</h2><Button variant="ghost" size="icon" aria-label={L("Închide profilul", "Закрыть профиль")} onClick={onClose}><X /></Button></header>}
        {inline ? <div className="flex items-center justify-between border-b border-border pb-2"><h2 className="text-sm">{L("Statistici Free Fire", "Статистика Free Fire")}</h2><Button variant="ghost" size="icon" aria-label={L("Închide statisticile", "Закрыть статистику")} onClick={onClose}><X className="h-4 w-4" /></Button></div> : <div className={landscape ? "w-[46%] shrink-0 self-start overflow-hidden rounded-xl" : onBack ? "-mx-4 overflow-hidden" : "-mx-4 -mt-4 overflow-hidden"}>
          <GameProfileHeader clanVerified={data?.status === "verified"} gameClan={acc?.clan ?? undefined} userId={target.userId} nickname={nickname} uid={shownUid} clanName={clanName} region={region} level={level} likes={acc?.likes ?? null} avatar={data?.avatar ?? target.avatar} banner={data?.banner} badges={data?.badges} rank={acc?.ranks?.brRank} prime={(acc as any)?.prime ?? null} registered={data?.registered} clanId={data?.appClan?.id} guildId={acc?.guildId} memberCount={acc?.clan?.memberNum ?? data?.appClan?.member_num} capacity={acc?.clan?.capacity ?? data?.appClan?.capacity} onClose={onClose} {...(landscape ? {} : { onView: () => setStatsOpen((o) => !o), statisticsOpen: statsOpen })} />
        </div>}

        <div className={landscape ? "no-scrollbar min-w-0 flex-1 overflow-y-auto" : showStats ? undefined : "hidden"}>
        {/* mode selector */}
        <div className={landscape ? "flex gap-1 rounded-xl bg-muted/60 p-1" : "mt-3 flex gap-1 rounded-xl bg-muted/60 p-1"}>
          <button className={seg(mode === "br")} onClick={() => setMode("br")}>{L("Battle Royale", "Королевская битва")}</button>
          <button className={seg(mode === "cs")} onClick={() => setMode("cs")}>{L("Clash Squad", "Битва отрядов")}</button>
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
              <div className="ff-rank mt-2 flex items-center gap-3 rounded-xl border border-border px-3 py-2">
                <RankEmblem />
                <div className="flex-1">
                  <div className="font-display text-2xl leading-none text-[var(--gold)]">{n(ranks.brPoints)}</div>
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
              <div className="ff-rank mt-2 flex items-center gap-3 rounded-xl border border-border px-3 py-2">
                <RankEmblem />
                <div className="flex-1">
                  <div className="font-display text-2xl leading-none text-[var(--gold)]">{n(ranks.csPoints)}</div>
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
      </div>
    </div>
  );
  return inline ? content : createPortal(content, document.body);
}
