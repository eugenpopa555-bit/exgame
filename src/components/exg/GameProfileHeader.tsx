import { Check, ChevronDown, Copy, HelpCircle, Image as ImageIcon, Shield, X } from "lucide-react";
import { catalogBannerUrl } from "@/lib/banner-catalog";
import { useState } from "react";
import { ClanProfileDialog } from "./ClanProfileDialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StoredAvatar } from "./Img";
import { PrimeBadge } from "./PrimeBadge";
import { useI18n } from "@/lib/i18n";
import { PlayerFollowing } from "./PlayerFollowing";
import { PlayerSocial } from "./PlayerSocial";
import { ProfileShare } from "./ProfileShare";
import { RankBadge } from "./RankBadge";
import { ProfileBadges, type PlayerBadges } from "./PlayerBadges";

type Props = {
  nickname: string | null;
  uid: string | null;
  userId?: string | null | undefined;
  clanName: string | null;
  clanVerified?: boolean;
  gameClan?: { id: string; name: string; level: number | null; memberNum: number | null; capacity: number | null; captainId: string | null } | undefined;
  region: string | null;
  level: number | null;
  likes: number | null;
  avatar: string | null | undefined;
  registered?: boolean | undefined;
  clanId?: string | null | undefined;
  guildId?: string | null | undefined;
  memberCount?: number | null | undefined;
  capacity?: number | null | undefined;
  onClose?: () => void;
  onPhoto?: () => void;
  onView?: (() => void) | undefined;
  statisticsOpen?: boolean;
  banner?: string | null | undefined;
  onBanner?: () => void;
  onGuide?: () => void;
  rank?: number | null | undefined;
  prime?: number | null | undefined;
  badges?: PlayerBadges | null | undefined;
};

export function GameProfileHeader({ nickname, uid, userId, clanName, clanVerified, gameClan, region, level, likes, avatar, registered, clanId, guildId, memberCount, capacity, onClose, onPhoto, onView, statisticsOpen, banner, onBanner, onGuide, rank, prime, badges }: Props) {
  const bannerUrl = catalogBannerUrl(banner);
  const { lang, t } = useI18n();
  const ru = lang === "ru";
  const [clanOpen, setClanOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyUid = async () => {
    if (!uid) return;
    try {
      try { await navigator.clipboard.writeText(uid); }
      catch {
        const input = document.createElement("textarea");
        input.value = uid;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        const success = document.execCommand("copy");
        input.remove();
        if (!success) throw new Error("copy_failed");
      }
      setCopied(true);
      toast.success(ru ? "UID скопирован" : "UID copiat");
    } catch { toast.error(ru ? "Не удалось скопировать UID" : "Nu s-a putut copia UID-ul"); }
  };
  const photo = <StoredAvatar bucket="avatars" path={avatar} fallback={nickname ?? "EX"} className="ff-id-photo h-[76px] w-[76px]" />;
  return (
    <section className="ff-id-header" aria-label={ru ? "Игровой профиль" : "Profil de joc"}>
      <div className="ff-id-top">
        <span className="ff-id-brand">FREE FIRE</span>
        <ProfileBadges badges={badges} ru={ru} />
        <Button variant="ghost" className="ff-id-clan h-auto rounded-none p-0 text-left" disabled={!guildId} aria-expanded={clanOpen} aria-label={ru ? "Посмотреть клан" : "Vezi clanul"} onClick={() => setClanOpen(!clanOpen)}><Shield className="h-4 w-4 shrink-0" aria-hidden /><span>{clanName ?? (guildId ? `ID ${guildId}` : clanVerified ? (ru ? "Без клана" : "Fără clan") : (ru ? "Клан недоступен" : "Clan indisponibil"))}</span><ChevronDown className="h-3 w-3 shrink-0" /></Button>
        {onClose && <Button variant="ghost" size="icon" className="ff-id-close h-7 w-7 shrink-0" aria-label={ru ? "Закрыть" : "Închide"} onClick={onClose}><X className="h-4 w-4" /></Button>}
        {onGuide && <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 rounded-full text-secondary [&_svg]:size-6" aria-label={ru ? 'Гид по оформлению профиля' : 'Ghid de personalizare a profilului'} title={ru ? 'Гид по оформлению профиля' : 'Ghid de personalizare a profilului'} onClick={onGuide}><HelpCircle /></Button>}
      </div>
      {clanOpen && guildId && <ClanProfileDialog guildId={guildId} gameClan={gameClan} gameRegion={region ?? undefined} onClose={() => setClanOpen(false)} />}
      <div className="ff-id-body">
        <div className="ff-id-portrait relative">
          <PrimeBadge level={prime} size={30} className="absolute -right-2 -top-2 z-10 drop-shadow" />
          {onPhoto ? <Button variant="ghost" data-profile-guide={onGuide ? 'avatar' : undefined} className="h-auto rounded-none p-0" aria-label={t("changePhoto")} onClick={onPhoto}>{photo}</Button> : photo}
          <span className="ff-id-level">{ru ? "Ур." : "Nv."}{level ?? "—"}</span>
          {onView && <Button variant="ghost" className="ff-id-view" aria-label={ru ? "Просмотр статистики" : "Vezi statisticile"} aria-haspopup={statisticsOpen === undefined ? "dialog" : undefined} aria-expanded={statisticsOpen} aria-controls={statisticsOpen === undefined ? undefined : "own-ff-statistics"} onClick={onView}><span>{ru ? "ПРОСМОТР" : "VEZI"}</span><ChevronDown className={statisticsOpen ? "rotate-180" : undefined} aria-hidden /></Button>}
        </div>
        <div className={`ff-id-details${bannerUrl ? " has-banner" : ""}`} style={bannerUrl ? { backgroundImage: `linear-gradient(90deg, rgb(0 0 0 / .55), rgb(0 0 0 / .25)), url("${bannerUrl}")` } : undefined}>
          {onBanner && <Button variant="ghost" size="icon" data-profile-guide={onGuide ? 'banner' : undefined} className="ff-id-banner-edit" aria-label={ru ? "Сменить фон" : "Schimbă fundalul"} onClick={onBanner}><ImageIcon className="h-3.5 w-3.5" /></Button>}
          <div className="flex items-center gap-1.5 min-w-0"><h2 className="ff-id-name min-w-0">{nickname ?? "—"}</h2><RankBadge code={rank} size={34} /></div>
          <p className="ff-id-region">{region ?? "—"}</p>
          <div className="ff-id-social-center"><PlayerSocial uid={uid} userId={userId} /><ProfileShare uid={uid} nickname={nickname} /></div>
          <div className="ff-id-meta">
            <span className="ff-id-registered">{registered === true ? "EX GAMING" : registered === false ? (ru ? "Не зарегистр." : "Neînregistrat") : "…"}</span>
            <div className="ff-id-social"><PlayerFollowing uid={uid} userId={userId} /><span className="ff-id-likes"><small>LIKE</small><strong>{likes == null ? "—" : likes.toLocaleString(ru ? "ru-RU" : "ro-RO")}</strong></span></div>
          </div>
        </div>
      </div>
      <div className="ff-id-bottom">
        <Button variant="ghost" className="ff-id-copy h-8 min-w-0 rounded-none px-2 text-xs" disabled={!uid} aria-label={ru ? "Скопировать UID" : "Copiază UID"} onClick={copyUid}>
          <span className="truncate">UID: {uid ?? "—"}</span>{copied ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Copy className="h-3.5 w-3.5 shrink-0" />}
        </Button>
      </div>
    </section>
  );
}