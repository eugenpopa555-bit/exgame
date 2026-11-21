import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { leaveClan, refreshMyFf } from '@/lib/exg.functions';
import { Button } from '@/components/ui/button';
import { ChangePassword } from './ForgotPassword';

export function AccountSettings() {
  const { t, lang } = useI18n();
  const { userId, profile, membership, refresh } = useAuth();
  const leave = useServerFn(leaveClan);
  const recheck = useServerFn(refreshMyFf);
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
  const [notif, setNotif] = useState('default');
  useEffect(() => setNotif(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission), []);
  if (!userId) return null;
  return <><ChangePassword uid={profile?.ff_uid} />
            <div className="flex items-center justify-between px-5 py-3 text-sm">
              {t("notifications")}
              {notif === "unsupported" ? (
                <span className="text-xs text-muted-foreground">{t("notSupported")}</span>
              ) : notif === "granted" ? (
                <span className="text-xs text-secondary">{t("enabled")}</span>
              ) : (
                <Button variant="outline" size="sm" onClick={async () => setNotif(await Notification.requestPermission())}>
                  {t("enable")}
                </Button>
              )}
            </div>
            <div className="px-5 py-3 text-sm">
              <p>{t("account")}</p>
              {profile?.ff_uid && (
                <Button variant="ghost" className="mt-2 h-auto px-0 text-xs text-secondary" disabled={checking} onClick={runCheck}>
                  UID: {profile.ff_uid} · {checking ? t("loading") : t("check")}
                </Button>
              )}
            </div>
            {membership && membership.role !== "leader" && (
              <Button variant="ghost"
                className="h-auto w-full justify-start rounded-none px-5 py-3.5 text-sm text-destructive"
                onClick={async () => {
                  await leave();
                  await refresh();
                }}
              >
                {t("leaveClan")}
              </Button>
            )}
            <p className="px-5 py-3 text-xs text-muted-foreground">{t("privacy")}: {t("noGarena")}</p>
  </>;
}

export function SettingsLogout() {
  const { t } = useI18n();
  const { userId, signOut } = useAuth();
  const navigate = useNavigate();
  if (!userId) return null;
  return <Button variant="ghost" className="h-12 w-full justify-start rounded-none px-5 text-destructive" onClick={async () => {
    await signOut();
    await navigate({ to: '/auth', search: { next: undefined }, replace: true });
  }}>{t('logout')}</Button>;
}
