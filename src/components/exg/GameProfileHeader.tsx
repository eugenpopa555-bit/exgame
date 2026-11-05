import { Copy, Shield, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StoredAvatar } from "./Img";
import { useI18n } from "@/lib/i18n";

type Props = {
  nickname: string | null;
  uid: string | null;
  clanName: string | null;
  region: string | null;
  level: number | null;
  likes: number | null;
  avatar: string | null | undefined;
  registered?: boolean | undefined;
  onClose?: () => void;
  onPhoto?: () => void;
};

export function GameProfileHeader({ nickname, uid, clanName, region, level, likes, avatar, registered, onClose, onPhoto }: Props) {
  const { lang, t } = useI18n();
  const ru = lang === "ru";
  const photo = <StoredAvatar bucket="avatars" path={avatar} fallback={nickname ?? "EX"} className="ff-id-photo h-[76px] w-[76px]" />;
  return (
    <section className="ff-id-header" aria-label={ru ? "Игровой профиль" : "Profil de joc"}>
      <div className="ff-id-top">
        <span className="ff-id-brand">EX GAMING</span>
        <span className="ff-id-clan"><Shield className="h-4 w-4 shrink-0" aria-hidden /><span>{clanName ?? (ru ? "Без клана" : "Fără clan")}</span></span>
        {onClose && <Button variant="ghost" size="icon" className="ff-id-close h-7 w-7 shrink-0" aria-label={ru ? "Закрыть" : "Închide"} onClick={onClose}><X className="h-4 w-4" /></Button>}
      </div>
      <div className="ff-id-body">
        <div className="ff-id-portrait">
          {onPhoto ? <Button variant="ghost" className="h-auto rounded-none p-0" aria-label={t("changePhoto")} onClick={onPhoto}>{photo}</Button> : photo}
          <span className="ff-id-level">{ru ? "Ур." : "Nv."}{level ?? "—"}</span>
        </div>
        <div className="ff-id-details">
          <h2 className="ff-id-name">{nickname ?? "—"}</h2>
          <p className="ff-id-region">{region ?? "—"}</p>
          <div className="ff-id-meta">
            <span className="ff-id-registered">{registered === true ? "EX GAMING" : registered === false ? (ru ? "Не зарегистр." : "Neînregistrat") : "…"}</span>
            <span className="ff-id-likes"><small>LIKE</small><strong>{likes == null ? "—" : likes.toLocaleString(ru ? "ru-RU" : "ro-RO")}</strong></span>
          </div>
        </div>
      </div>
      <div className="ff-id-bottom">
        <Button variant="ghost" className="ff-id-copy h-8 min-w-0 rounded-none px-2 text-xs" disabled={!uid} aria-label={ru ? "Скопировать UID" : "Copiază UID"} onClick={async () => { if (uid) await navigator.clipboard.writeText(uid).catch(() => {}); }}>
          <span className="truncate">UID: {uid ?? "—"}</span><Copy className="h-3.5 w-3.5 shrink-0" />
        </Button>
      </div>
    </section>
  );
}