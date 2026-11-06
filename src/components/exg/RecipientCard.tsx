import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ffProfile } from "@/lib/players.functions";
import { useI18n } from "@/lib/i18n";
import { GameProfileHeader } from "./GameProfileHeader";

/** Shop recipient: the same identity card as profiles (no statistics), filled from live Free Fire data. */
export function RecipientCard({ uid, userId, fallback, onVerified }: { uid: string; userId?: string | null; fallback?: { nickname?: string | null; level?: number | null; region?: string | null; avatar?: string | null; clanName?: string | null }; onVerified?: (ok: boolean) => void }) {
  const { lang } = useI18n();
  const load = useServerFn(ffProfile);
  const q = useQuery({
    queryKey: ["recipient", uid, userId],
    queryFn: async () => {
      const r = await load({ data: userId ? { userId } : { uid } });
      onVerified?.(r.status === "verified");
      return r;
    },
    staleTime: 10 * 60 * 1000,
  });
  const a = q.data?.account;
  if (q.isLoading) return <p className="glass-card p-4 text-center text-sm text-muted-foreground">…</p>;
  return (
    <div className="space-y-1">
      <GameProfileHeader
        nickname={a?.nickname ?? fallback?.nickname ?? null}
        uid={uid}
        clanName={a?.clan?.name ?? fallback?.clanName ?? null}
        region={a?.serverRegion ?? fallback?.region ?? null}
        level={a?.level ?? fallback?.level ?? null}
        likes={a?.likes ?? null}
        avatar={q.data?.avatar ?? fallback?.avatar}
        banner={q.data?.banner}
        registered={q.data?.registered}
        clanId={q.data?.appClan?.id}
        guildId={a?.clan?.id}
        memberCount={a?.clan?.memberNum}
        capacity={a?.clan?.capacity}
      />
      {q.data?.status !== "verified" && (
        <p className="text-xs text-gold">{lang === "ru" ? "Данные Free Fire сейчас недоступны — покупка заблокирована до проверки." : "Datele Free Fire nu sunt disponibile acum — cumpărarea e blocată până la verificare."}</p>
      )}
    </div>
  );
}
