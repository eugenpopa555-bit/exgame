import { useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Star, UserPlus, UserCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { setPlayerFollow } from "@/lib/following.functions";
import { mutualFriends, type PublicPlayer, type SearchMeta } from "@/lib/players.functions";
import { StoredAvatar } from "./Img";
import { PrimeBadge } from "./PrimeBadge";

/** Game-style player row shared by search-like lists: square photo, gold name, clan + level, follow and mutual friends. */
export function PlayerGameRow({ p, meta, onMeta, onOpen }: {
  p: PublicPlayer; meta?: SearchMeta | undefined; onMeta: (m: SearchMeta) => void; onOpen: (p: PublicPlayer) => void;
}) {
  const { lang } = useI18n();
  const L = (r: string, u: string) => (lang === "ru" ? u : r);
  const follow = useServerFn(setPlayerFollow);
  const fetchMutual = useServerFn(mutualFriends);
  const qc = useQueryClient();
  const [mutual, setMutual] = useState<PublicPlayer[] | null | undefined>(undefined);

  const toggleFollow = async () => {
    if (!meta) return;
    const next = !meta.following;
    onMeta({ ...meta, following: next });
    try {
      await follow({ data: { userId: p.id!, follow: next } });
      toast.success(next ? L("Îl urmărești acum", "Ты подписался") : L("Nu mai urmărești", "Подписка отменена"));
      qc.invalidateQueries({ queryKey: ["player-follow"] });
    } catch {
      onMeta(meta);
      toast.error(L("Nu s-a putut", "Не удалось"));
    }
  };
  const toggleMutual = async () => {
    if (mutual !== undefined) return setMutual(undefined);
    setMutual(null);
    try { setMutual((await fetchMutual({ data: { id: p.id! } })).players); } catch { setMutual([]); }
  };

  return (
    <li className="ff-search-result">
      <div className="ff-search-game-row">
        <button onClick={() => onOpen(p)} className="ff-search-profile" aria-label={p.nickname ?? "—"}>
          <span className="ff-search-avatar">
            <StoredAvatar bucket="avatars" path={p.avatar} fallback={(p.nickname ?? "EX").slice(0, 2).toUpperCase()} className="ff-search-avatar-image" />
            {meta?.following && <Star className="ff-search-star" fill="currentColor" strokeWidth={1.5} aria-hidden />}
            <PrimeBadge level={p.prime} size={32} className="ff-search-prime" />
          </span>
          <span className="ff-search-copy">
            <b className="ff-search-name">{p.nickname ?? "—"}</b>
            <span className="ff-search-details">
              <span className="ff-search-clan">{p.clanName ?? L("Fără clan", "Без клана")}</span>
              <span className="ff-search-level">{L("Nv.", "Ур.")}{p.level ?? "—"}</span>
            </span>
          </span>
        </button>
        {meta && !meta.self && (
          <button onClick={toggleFollow} className="ff-search-follow" aria-pressed={meta.following} aria-label={meta.following ? L("Urmărești", "Подписан") : L("Urmărește", "Подписаться")}>
            {meta.following ? <UserCheck aria-hidden /> : <UserPlus aria-hidden />}
          </button>
        )}
      </div>
      {meta && !meta.self && (
        <div className="ff-search-extras">
          <button onClick={toggleMutual} className="ff-search-mutual">
            {meta.mutual} {L("prieteni comuni", "общие друзья")} <ChevronRight aria-hidden />
          </button>
          <span className={meta.online ? "ff-search-online" : "ff-search-offline"}>{meta.online ? L("Online", "Онлайн") : L("Offline", "Оффлайн")}</span>
        </div>
      )}
      {mutual !== undefined && (
        <div className="ff-search-extras flex-col !items-stretch">
          {mutual === null ? <span>…</span> : !mutual.length ? <span>{L("Nu aveți prieteni comuni în EX GAMING.", "Нет общих друзей в EX GAMING.")}</span> : mutual.map((x) => (
            <button key={x.id} className="flex items-center gap-2 py-1 text-left text-xs" onClick={() => onOpen(x)}>
              <StoredAvatar bucket="avatars" path={x.avatar} fallback={(x.nickname ?? "EX").slice(0, 2).toUpperCase()} className="h-7 w-7 rounded-none" />
              <span className="truncate">{x.nickname ?? "—"}</span><span className="text-muted-foreground">{L("Nv.", "Ур.")}{x.level ?? "—"}</span>
            </button>
          ))}
        </div>
      )}
    </li>
  );
}
