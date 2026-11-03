import { useI18n } from "@/lib/i18n";

export type ClanRank = "leader" | "coleader" | "officer" | "member";

const LABELS: Record<ClanRank, { ro: string; ru: string; icon: string; cls: string }> = {
  leader: { ro: "Lider", ru: "Лидер", icon: "👑", cls: "text-gold" },
  coleader: { ro: "Vice-lider", ru: "Заместитель", icon: "⭐", cls: "text-secondary" },
  officer: { ro: "Ofițer", ru: "Офицер", icon: "🛡", cls: "text-primary" },
  member: { ro: "Membru", ru: "Участник", icon: "", cls: "text-muted-foreground" },
};

export function rankLabel(rank: ClanRank, lang: string) {
  return LABELS[rank][lang === "ru" ? "ru" : "ro"];
}

export function RoleBadge({ rank, className = "" }: { rank: ClanRank; className?: string }) {
  const { lang } = useI18n();
  if (rank === "member") return null;
  const l = LABELS[rank];
  return (
    <span className={`text-[10px] font-semibold uppercase tracking-wide ${l.cls} ${className}`}>
      {l.icon} {rankLabel(rank, lang)}
    </span>
  );
}
