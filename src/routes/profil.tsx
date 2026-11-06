import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { linkFfAccount, leaveClan, refreshMyFf } from "@/lib/exg.functions";
import { prepareImage, uploadImage } from "@/lib/storage";
import { PageHeader, SettingsMenu } from "@/components/exg/AppFrame";
import { ChangePassword } from "@/components/exg/ForgotPassword";
import { StoredAvatar } from "@/components/exg/Img";
import { rankLabel, type ClanRank } from "@/components/exg/RoleBadge";
import { KwHistory } from "@/components/exg/KwHistory";
import { GameProfileHeader } from "@/components/exg/GameProfileHeader";
import { FfProfileDialog } from "@/components/exg/FfProfile";
import { ffProfile } from "@/lib/players.functions";
import { SponsorsSection } from "@/components/exg/Sponsors";
import { btn, btnGhost, field } from "@/components/exg/ui";
import { AvatarCatalog } from "@/components/exg/AvatarCatalog";
import { BannerCatalog } from "@/components/exg/BannerCatalog";
import { equipAvatar, equipBanner } from "@/lib/avatar-selection";

const REGIONS = ["EU", "IND", "BR", "SG", "RU", "ID", "TW", "US", "VN", "TH", "ME", "PK", "CIS", "BD", "NA", "SAC"];

export const Route = createFileRoute("/profil")({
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
  const { ready, userId, profile, membership, ledClan, refresh, signOut } = useAuth();
  const navigate = useNavigate();
  const leave = useServerFn(leaveClan);
  const recheck = useServerFn(refreshMyFf);
  const loadGameProfile = useServerFn(ffProfile);
  const [statisticsOpen, setStatisticsOpen] = useState(false);
  const [avatarsOpen, setAvatarsOpen] = useState(false);
  const [bannersOpen, setBannersOpen] = useState(false);
  const gameProfile = useQuery({
    queryKey: ["own-ff-profile", userId, profile?.ff_uid],
    enabled: ready && !!userId && !!profile?.ff_uid,
    queryFn: () => loadGameProfile({ data: { userId } }),
    staleTime: 30 * 60 * 1000,
  });
  const { lang } = useI18n();
  const [checking, setChecking] = useState(false);
  const runCheck = async () => {
    setChecking(true);
    try {
      const r = await recheck({ data: { force: true } });
      const ru = lang === "ru";
      if (!r.ok || r.status !== "verified") toast.error(t("ffUnavailable"));
      else toast.success(`${t("ffVerified")}${r.serverRegion ? ` · ${ru ? "сервер" : "server"} ${r.serverRegion}` : ""}`);
      if (r.ok && r.clan && r.clan.guildApi === "offline")
        toast.message(ru ? "Очки клана недоступны: сервис кланов Free Fire сейчас не работает." : "Punctele clanului nu sunt disponibile: serviciul de clanuri Free Fire nu funcționează acum.");
      await refresh();
    } catch {
      toast.error(t("error"));
    } finally {
      setChecking(false);
    }
  };
  const fileRef = useRef<HTMLInputElement>(null);
  const [notif, setNotif] = useState<string>("default");
  useEffect(() => setNotif(typeof Notification === "undefined" ? "unsupported" : Notification.permission), []);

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
    await supabase.from("profiles").update({ avatar_url: path }).eq("id", userId);
    await refresh();
    toast.success(t("saved"));
  };

  const accountRows = (
    <>
            <ChangePassword uid={profile?.ff_uid} />
            <KwHistory />
            <Link to="/turneu" className="flex justify-between px-5 py-3.5 text-sm">
              {t("prizes")} / {t("winners")} <span className="text-muted-foreground">›</span>
            </Link>
            <div className="flex items-center justify-between px-5 py-3 text-sm">
              {t("notifications")}
              {notif === "unsupported" ? (
                <span className="text-xs text-muted-foreground">{t("notSupported")}</span>
              ) : notif === "granted" ? (
                <span className="text-xs text-secondary">{t("enabled")}</span>
              ) : (
                <button className={btnGhost} onClick={async () => setNotif(await Notification.requestPermission())}>
                  {t("enable")}
                </button>
              )}
            </div>
            <div className="px-5 py-3 text-sm">
              <p>{t("account")}</p>
              {profile?.ff_uid && (
                <button className="mt-2 text-xs text-secondary" disabled={checking} onClick={runCheck}>
                  UID: {profile.ff_uid} · {checking ? t("loading") : t("check")}
                </button>
              )}
            </div>
            {membership && membership.role !== "leader" && (
              <button
                className="w-full px-5 py-3.5 text-left text-sm text-destructive"
                onClick={async () => {
                  await leave();
                  await refresh();
                }}
              >
                {t("leaveClan")}
              </button>
            )}
            <p className="px-5 py-3 text-xs text-muted-foreground">{t("privacy")}: {t("noGarena")}</p>
            <button
              className="w-full px-5 py-3.5 text-left text-sm text-destructive"
              onClick={async () => {
                await signOut();
                navigate({ to: "/auth", search: { next: undefined }, replace: true });
              }}
            >
              {t("logout")}
            </button>
    </>
  );

  return (
    <>
      <PageHeader right={<SettingsMenu>{accountRows}</SettingsMenu>} />
      <main className="space-y-5 px-4">
        {profile?.banned && <p className="glass-card p-4 text-sm text-destructive">{t("banned")}</p>}
        <GameProfileHeader userId={userId} nickname={gameProfile.data?.account?.nickname ?? profile?.ff_nickname ?? null} uid={profile?.ff_uid ?? null} clanName={gameProfile.data?.account?.clan?.name ?? clan?.name ?? null} region={gameProfile.data?.account?.serverRegion ?? profile?.ff_region ?? null} level={gameProfile.data?.account?.level ?? profile?.ff_level ?? null} likes={gameProfile.data?.account?.likes ?? null} avatar={profile?.avatar_url} registered={true} clanId={gameProfile.data?.appClan?.id ?? clan?.id} guildId={gameProfile.data?.account?.clan?.id ?? clan?.guild_id} memberCount={gameProfile.data?.account?.clan?.memberNum ?? clan?.member_num} capacity={gameProfile.data?.account?.clan?.capacity ?? clan?.capacity} onPhoto={() => setAvatarsOpen(true)} statisticsOpen={statisticsOpen} onView={profile?.ff_uid ? () => setStatisticsOpen((open) => !open) : undefined} banner={profile?.banner_path} rank={gameProfile.data?.account?.ranks?.brRank} onBanner={() => setBannersOpen(true)} />
        <BannerCatalog open={bannersOpen} onOpenChange={setBannersOpen} current={profile?.banner_path} onEquip={async (path) => { await equipBanner(userId, path); await refresh(); }} />
        <AvatarCatalog open={avatarsOpen} onOpenChange={setAvatarsOpen} current={profile?.avatar_url} onUpload={() => fileRef.current?.click()} onEquip={async (path) => { await equipAvatar(userId, path); await refresh(); }} />
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
        {profile?.ff_uid && profile.ff_status !== "verified" && <p className="text-xs text-gold">{t("ffUnavailable")}</p>}

        {!profile?.ff_uid && <LinkUid />}

        {statisticsOpen && profile?.ff_uid ? <FfProfileDialog inline target={{ userId, uid: profile.ff_uid, nickname: profile.ff_nickname, level: profile.ff_level, region: profile.ff_region, avatar: profile.avatar_url, registered: true }} onClose={() => setStatisticsOpen(false)} /> : <>
        <section className="glass-card space-y-2 p-5">
          <h2 className="text-base">{t("myClan")}</h2>
          {clan && membership ? (
            <div className="flex items-center gap-3">
              <StoredAvatar bucket="clan-logos" path={clan.logo_url} fallback={clan.name ?? "CL"} className="h-12 w-12" />
              <div className="min-w-0 flex-1">
                <Link to="/clan/$id" params={{ id: clan.id }} className="block truncate font-semibold">
                  {clan.name ?? t("unnamed")}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {membership.status === "pending" ? t("pendingJoin") : rankLabel((membership.role === "leader" && clan.captain_match === false ? "member" : membership.role) as ClanRank, lang)} · ID {clan.guild_id}
                </p>
                {clan.captain_id && <p className="text-xs text-muted-foreground">{t("leader")} UID: {clan.captain_id}</p>}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("noClan")}</p>
          )}
          {ledClan && ledClan.status !== "approved" && (
            <p className="text-xs text-muted-foreground">
              {t("myApplication")}: {ledClan.name ?? ledClan.guild_id} — {t(`status_${ledClan.status}` as "status_pending")}
            </p>
          )}
        </section>

        <SponsorsSection />
        </>}

      </main>
    </>
  );
}
