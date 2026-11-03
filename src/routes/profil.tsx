import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { linkFfAccount, leaveClan } from "@/lib/exg.functions";
import { prepareImage, uploadImage } from "@/lib/storage";
import { useSettings } from "@/lib/data";
import { useNotifications } from "@/lib/notifications";
import { LangSwitch, PageHeader } from "@/components/exg/AppFrame";
import { GearIcon } from "@/components/exg/icons";
import { StoredAvatar } from "@/components/exg/Img";
import { btn, btnGhost, field } from "@/components/exg/ui";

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
  const { t, lang } = useI18n();
  const { ready, userId, profile, membership, ledClan, isAdmin, refresh, signOut } = useAuth();
  const { data: settings } = useSettings();
  const { unread } = useNotifications();
  const navigate = useNavigate();
  const leave = useServerFn(leaveClan);
  const fileRef = useRef<HTMLInputElement>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showRules, setShowRules] = useState(false);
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

  return (
    <>
      <PageHeader
        right={
          <div className="flex items-center gap-4">
            <Link to="/notificari" aria-label={t("notificationsTitle")} className="relative text-muted-foreground">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              {unread > 0 && (
                <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                  {unread}
                </span>
              )}
            </Link>
            <button aria-label={t("settings")} onClick={() => setShowSettings((v) => !v)}>
              <GearIcon className={`h-6 w-6 ${showSettings ? "text-primary" : "text-muted-foreground"}`} />
            </button>
          </div>
        }
      />
      <main className="space-y-5 px-4">
        {profile?.banned && <p className="glass-card p-4 text-sm text-destructive">{t("banned")}</p>}
        <section className="glass-card flex flex-col items-center p-6 text-center">
          <button onClick={() => fileRef.current?.click()} aria-label={t("changePhoto")}>
            <StoredAvatar bucket="avatars" path={profile?.avatar_url} fallback={profile?.ff_nickname ?? "EX"} className="h-24 w-24 border-2 border-primary text-2xl shadow-glow" />
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
          <h1 className="mt-3 break-all text-xl">{profile?.ff_nickname ?? "—"}</h1>
          {profile?.ff_uid && (
            <p className="mt-1 text-sm text-muted-foreground">
              UID {profile.ff_uid} · {profile.ff_region}
              {profile.ff_level != null && ` · ${t("level")} ${profile.ff_level}`}
            </p>
          )}
          {profile?.ff_uid && profile.ff_status !== "verified" && <p className="mt-2 text-xs text-gold">{t("ffUnavailable")}</p>}
        </section>

        {!profile?.ff_uid && <LinkUid />}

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
                  {membership.status === "pending" ? t("pendingJoin") : membership.role === "leader" ? t("leader") : t("member")} · ID {clan.guild_id}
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

        {isAdmin && (
          <Link to="/admin" className="glass-card block p-4 text-center font-semibold text-primary">
            {t("adminPanel")}
          </Link>
        )}

        {showSettings && (
          <section className="glass-card divide-y divide-border">
            <h2 className="px-5 py-3 text-base">{t("settings")}</h2>
            <button className="flex w-full justify-between px-5 py-3.5 text-sm" onClick={() => fileRef.current?.click()}>
              {t("changePhoto")} <span className="text-muted-foreground">›</span>
            </button>
            <div className="flex items-center justify-between px-5 py-3 text-sm">
              {t("language")} <LangSwitch />
            </div>
            <button className="flex w-full justify-between px-5 py-3.5 text-sm" onClick={() => setShowRules((v) => !v)}>
              {t("rules")} <span className="text-muted-foreground">{showRules ? "⌄" : "›"}</span>
            </button>
            {showRules && (
              <p className="whitespace-pre-wrap px-5 py-3 text-sm text-muted-foreground">
                {(lang === "ru" ? settings?.rules_ru : settings?.rules_ro) || t("noRulesYet")}
              </p>
            )}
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
                <button className="mt-2 text-xs text-secondary" onClick={() => refresh().then(() => toast.message(t("linkUidHint")))}>
                  UID: {profile.ff_uid}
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
          </section>
        )}
      </main>
    </>
  );
}
