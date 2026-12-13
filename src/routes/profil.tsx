import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { linkFfAccount } from "@/lib/exg.functions";
import { prepareImage, uploadImage } from "@/lib/storage";
import { PageHeader } from "@/components/exg/AppFrame";
import { StoredAvatar } from "@/components/exg/Img";
import { OwnClan } from "@/components/exg/OwnClan";
import { GameProfileHeader } from "@/components/exg/GameProfileHeader";
import { FfProfileDialog } from "@/components/exg/FfProfile";
import { ffProfile } from "@/lib/players.functions";
import { SponsorsSection } from "@/components/exg/Sponsors";
import { btn, field } from "@/components/exg/ui";
import { AvatarCatalog } from "@/components/exg/AvatarCatalog";
import { BannerCatalog } from "@/components/exg/BannerCatalog";
import { equipAvatar, equipBanner } from "@/lib/avatar-selection";
import { ProfileGuide, useProfileGuide } from "@/components/exg/ProfileGuide";

const REGIONS = ["EU", "IND", "BR", "SG", "RU", "ID", "TW", "US", "VN", "TH", "ME", "PK", "CIS", "BD", "NA", "SAC"];

export const Route = createFileRoute("/profil")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Profilul meu — EX GAMING" },
      { name: "description", content: "Profilul tău EX GAMING: UID Free Fire, clan, setări și limbă." },
      { property: "og:title", content: "Profilul meu — EX GAMING" },
      { property: "og:description", content: "Profilul tău EX GAMING: UID Free Fire, clan, setări și limbă." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Profile,
});

function LinkUid() {
  const { t } = useI18n();
  const { profile, refresh } = useAuth();
  const link = useServerFn(linkFfAccount);
  const [region, setRegion] = useState(profile?.ff_region ?? "EU");
  const [uid, setUid] = useState(profile?.ff_uid ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="glass-card space-y-3 p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const r = await link({ data: { region, uid } });
          if (!r.ok) toast.error(r.error === "uid_taken" ? t("uidTaken") : t("invalid"));
          else {
            if (r.status === "verified") toast.success(`${t("ffVerified")}: ${r.data?.nickname}`);
            else toast.message(t("ffUnavailable"));
            await refresh();
          }
        } catch {
          toast.error(t("error"));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="text-lg">{t("linkUid")}</h2>
      <p className="text-xs text-muted-foreground">{t("linkUidHint")}</p>
      <div className="grid grid-cols-3 gap-2">
        <select className={field} value={region} onChange={(e) => setRegion(e.target.value)} aria-label={t("region")}>
          {REGIONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <input className={`${field} col-span-2`} inputMode="numeric" placeholder="UID" value={uid} onChange={(e) => setUid(e.target.value)} required />
      </div>
      <button className={btn} disabled={busy}>
        {busy ? t("loading") : t("check")}
      </button>
    </form>
  );
}

function Profile() {
  const { t } = useI18n();
  const { ready, userId, profile, membership, refresh } = useAuth();
  const loadGameProfile = useServerFn(ffProfile);
  const [statisticsOpen, setStatisticsOpen] = useState(false);
  const [avatarsOpen, setAvatarsOpen] = useState(false);
  const [bannersOpen, setBannersOpen] = useState(false);
  const gameProfile = useQuery({
    queryKey: ["own-ff-profile", userId, profile?.ff_uid],
    enabled: ready && !!userId && !!profile?.ff_uid,
    queryFn: () => loadGameProfile({ data: { userId } }),
    staleTime: 60_000,
    refetchOnMount: "always",
  });
  const fileRef = useRef<HTMLInputElement>(null);
  const guide = useProfileGuide(userId);

  if (!ready) return <PageHeader />;
  if (!userId)
    return (
      <>
        <PageHeader />
        <main className="space-y-5 px-4">
          <section className="glass-card flex flex-col items-center p-6 text-center">
            <div className="grid h-24 w-24 place-items-center rounded-full border-2 border-primary bg-muted font-display text-2xl shadow-glow">EX</div>
            <h1 className="mt-3 text-xl">{t("guest")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t("guestHint")}</p>
            <Link to="/auth" search={{ next: undefined }} className="mt-4 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-glow">
              {t("signIn")}
            </Link>
          </section>
        </main>
      </>
    );

  const clan = membership?.clan ?? null;
  const onPhoto = async (f: File | undefined) => {
    if (!f || !userId) return;
    const blob = await prepareImage(f, 3, 512);
    if (!blob) { toast.error(t("photoTooBig")); return; }
    const path = await uploadImage("avatars", userId, blob);
    if (!path) { toast.error(t("error")); return; }
    const result = await supabase.from("profiles").update({ avatar_url: path }).eq("id", userId).select("avatar_url").single();
    if (result.error || result.data?.avatar_url !== path) { toast.error(t("error")); return; }
    await refresh();
    guide.confirm("avatar");
    toast.success(t("saved"));
  };


  return (
    <>
      <PageHeader />
      <main className="profile-main space-y-5 px-4">
        {profile?.banned && <p className="glass-card p-4 text-sm text-destructive">{t("banned")}</p>}
        <GameProfileHeader clanVerified={gameProfile.data?.status === "verified"} gameClan={gameProfile.data?.account?.clan ?? undefined} userId={userId} nickname={gameProfile.data?.account?.nickname ?? profile?.ff_nickname ?? null} uid={profile?.ff_uid ?? null} clanName={gameProfile.data?.account?.clan?.name ?? null} region={gameProfile.data?.account?.serverRegion ?? profile?.ff_region ?? null} level={gameProfile.data?.account?.level ?? profile?.ff_level ?? null} likes={gameProfile.data?.account?.likes ?? null} avatar={profile?.avatar_url} registered={true} clanId={gameProfile.data?.appClan?.id} guildId={gameProfile.data?.account?.guildId} memberCount={gameProfile.data?.account?.clan?.memberNum} capacity={gameProfile.data?.account?.clan?.capacity} onPhoto={() => setAvatarsOpen(true)} statisticsOpen={statisticsOpen} onView={profile?.ff_uid ? () => setStatisticsOpen((open) => !open) : undefined} banner={profile?.banner_path} rank={gameProfile.data?.account?.ranks?.brRank} onBanner={() => setBannersOpen(true)} onGuide={guide.restart} badges={gameProfile.data?.badges} />
        <ProfileGuide step={guide.step} pickerOpen={avatarsOpen || bannersOpen} />
        <BannerCatalog onConfirmed={() => guide.confirm("banner")} open={bannersOpen} onOpenChange={setBannersOpen} current={profile?.banner_path} onEquip={async (path) => { await equipBanner(userId, path); await refresh(); }} />
        <AvatarCatalog onConfirmed={() => guide.confirm("avatar")} open={avatarsOpen} onOpenChange={setAvatarsOpen} current={profile?.avatar_url} onUpload={() => fileRef.current?.click()} onEquip={async (path) => { await equipAvatar(userId, path); await refresh(); }} />
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
        {profile?.ff_uid && profile.ff_status !== "verified" && <p className="text-xs text-gold">{t("ffUnavailable")}</p>}

        {!profile?.ff_uid && <LinkUid />}

        {statisticsOpen && profile?.ff_uid ? <FfProfileDialog inline target={{ userId, uid: profile.ff_uid, nickname: profile.ff_nickname, level: profile.ff_level, region: profile.ff_region, avatar: profile.avatar_url, registered: true }} onClose={() => setStatisticsOpen(false)} /> : <>
        <OwnClan />

        <SponsorsSection />
        </>}

      </main>
    </>
  );
}
