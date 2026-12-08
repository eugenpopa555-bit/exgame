import { ArrowLeft } from "lucide-react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useSettings } from "@/lib/data";
import { useI18n, type Key } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { useUnread } from "@/lib/unread";
import { StoredAvatar } from "./Img";
import { useLiveSiteData } from "@/lib/live";
import { CrownGroupIcon, GearIcon, PlaneBadgeIcon, TrophyGemIcon } from "./icons";
import { GlobalSearch } from "./GlobalSearch";
import bellIce from "@/assets/winter-bell-icon.png";
import brandWordmark from "@/assets/brand-winter-wordmark.png";
import { NewYearGarland } from "./NewYearDecor";
import { useNotifications } from "@/lib/notifications";
import { PhonePushControl } from "./PhonePush";
import { TelegramConnect } from "./TelegramConnect";
import { Button } from "@/components/ui/button";
import { Bell } from 'lucide-react';
import { useWinter } from '@/lib/season-provider';
import { useAppOnline } from '@/lib/app-online';
import { usePerfReporter } from '@/lib/perf-reporter';
import { SocialEntry } from './SocialEntry';
import { CallPermissionSettings } from './CallPermissions';
import { PurchaseHistory } from './PurchaseHistory';
import { ActivityEntry, HomeButtonSettings, useActivityTracker } from './ActivityCalendar';
import { useRef } from 'react';
import { AccountSettings, SettingsLogout } from './AccountSettings';
import { SensyBoosterButton } from '@/components/sensi/SensyBooster';
import { KwHistory } from './KwHistory';
import { GameVisibilityGate } from './GameVisibilityGate';
import { SensiEntry } from './SensiEntry';

const tabs: { to: "/" | "/turneu" | "/mesaje" | "/clanuri" | "/profil"; key: Key }[] = [
  { to: "/", key: "home" },
  { to: "/turneu", key: "tournament" },
  { to: "/mesaje", key: "messages" },
  { to: "/clanuri", key: "clans" },
  { to: "/profil", key: "profile" },
];

export function LangSwitch({ plain = false }: { plain?: boolean }) {
  const { lang, setLang } = useI18n();
  return (
    <div className={`${plain ? "" : "winter-lang-switch "}flex shrink-0 rounded-full border border-border bg-card p-0.5 text-xs font-semibold`}>
      {(["ro", "ru"] as const).map((l) => (
        <Button variant="ghost" size="sm"
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`h-8 rounded-full px-2.5 py-1 uppercase transition-colors ${lang === l ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
        >
          {l}
        </Button>
      ))}
    </div>
  );
}

function HomeExMark({ className }: { className?: string }) {
  return (
    <span className={`grid h-6 w-6 place-items-center font-display text-[11px] italic tracking-wide ${className ?? ""}`}>
      EX
    </span>
  );
}

export function Brand() {
  const winter = useWinter();
  if (winter) {
    return (
      <img
        src={brandWordmark}
        alt="EX GAMING"
        width={1547}
        height={397}
        className="brand-wordmark"
      />
    );
  }
  return (
    <span className="brand-text font-display text-xl italic">
      <span className="text-primary text-glow">EX</span> GAMING
    </span>
  );
}

function ProfileAvatar() {
  const { profile, membership } = useAuth();
  const clan = membership?.status === "active" ? membership.clan : null;
  if (clan?.logo_url) return <StoredAvatar bucket="clan-logos" path={clan.logo_url} fallback="EX" className="h-6 w-6 border-2 border-current" />;
  if (profile?.avatar_url) return <StoredAvatar bucket="avatars" path={profile.avatar_url} fallback="EX" className="h-6 w-6 border-2 border-current" />;
  return (
    <span className="grid h-6 w-6 place-items-center rounded-full border-2 border-current font-display text-[9px]">
      {(profile?.ff_nickname ?? "EX").slice(0, 2).toUpperCase()}
    </span>
  );
}

export function AppFrame({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { userId } = useAuth();
  const path = useRouterState({ select: (s) => s.location.pathname });
  useAppOnline(userId);
  usePerfReporter(userId);
  useActivityTracker();
  const lastTap = useRef<{time:number;x:number;y:number}|null>(null);
  const unread = useUnread(path.startsWith("/mesaje"));
  useLiveSiteData();
  if (path === "/auth" || (path === "/" && !userId)) return <div className="mx-auto min-h-dvh max-w-md pb-6">{children}</div>;
  if (path.startsWith("/admin")) return <div className="mx-auto min-h-dvh max-w-5xl">{children}</div>;
  const game = path === '/gaming/roata-norocului' ? 'lucky-wheel' : path === '/gaming/diamond-racing' || path.startsWith('/gaming/race-room/') ? 'diamond-racing' : path === '/gaming/piano-tiles' ? 'piano-tiles' : path === '/gaming/last-zone' ? 'last-zone' : path === '/gaming/combat-3d' ? 'combat-3d' : path === '/gaming/dame' ? 'russian-draughts' : null;
  if (game) return <div className={game === 'lucky-wheel' ? 'mx-auto min-h-dvh max-w-md' : 'fixed inset-0 overflow-hidden'}><GameVisibilityGate game={game}>{children}</GameVisibilityGate></div>;
  if (path.startsWith("/mesaje") || path.startsWith("/kwchat/")) return <div className="chat-screen fixed inset-0 overflow-hidden">{children}</div>;
  if (path.startsWith("/turneu")) return <div className="mx-auto min-h-dvh max-w-md overflow-x-clip">{children}</div>;
  if (/^\/stiri\/(story|postare|comentarii)\//.test(path)) return <>{children}</>;
  if (path === '/sensi') return <>{children}</>;
  if (path === '/muzica') return <div className="mx-auto min-h-dvh max-w-md">{children}</div>;
  return (
    <div className="mx-auto min-h-dvh max-w-md pb-[calc(5.5rem+env(safe-area-inset-bottom))]" onPointerUp={(e) => {
      if(path !== '/' || (e.target as HTMLElement).closest('button,a,input,label,[role="dialog"]')) return;
      const now = performance.now(); const previous = lastTap.current;
      if(previous && now-previous.time<350 && Math.hypot(e.clientX-previous.x,e.clientY-previous.y)<30) {
        window.dispatchEvent(new Event('ex-home-doubletap')); lastTap.current=null;
      } else lastTap.current={time:now,x:e.clientX,y:e.clientY};
    }}>
      <TelegramConnect />
      {children}
      <SocialEntry />
      {path === '/' && <ActivityEntry />}
      {path === '/' && <SensiEntry />}
      <nav className="fixed inset-x-0 bottom-0 z-40 px-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <ul className="nav-bar mx-auto grid max-w-sm grid-cols-5 rounded-2xl px-0.5 py-1">
          {tabs.map(({ to, key }) => {
            const active = to === "/" ? path === "/" : path.startsWith(to);
            const Icon = { home: HomeExMark, tournament: TrophyGemIcon, messages: PlaneBadgeIcon, clans: CrownGroupIcon, profile: ProfileAvatar }[key as "home"];
            return (
              <li key={to}>
                <Link
                  to={to}
                  aria-label={t(key)}
                  aria-current={active ? "page" : undefined}
                  className={`group relative flex flex-col items-center gap-0 rounded-2xl py-1 text-[9.5px] font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${active ? "text-foreground" : "text-muted-foreground"}`}
                >
                  <span className={`relative grid h-7 place-items-center ${active ? "text-primary" : ""}`}>
                    <Icon className={key === "messages" ? "h-7 w-7" : "h-6 w-6"} />
                    {key === "messages" && unread > 0 && (
                      <span className="absolute -right-1.5 -top-0.5 min-w-3.5 rounded-full bg-destructive px-1 text-[9px] leading-3.5 text-destructive-foreground ring-2 ring-background">
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </span>
                  <span className={`relative transition-colors ${active ? "text-primary" : ""}`}>{t(key)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

export function PageHeader({ title, right }: { title?: string; right?: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const winter = useWinter();
  return (
    <header
      className="winter-header sticky top-0 z-30 flex items-center justify-between bg-background/80 px-4 py-3 backdrop-blur"
      style={winter ? { paddingBottom: 22 } : undefined}
    >
      <span className="relative shrink-0">
        <Brand />
      </span>
      {winter && <NewYearGarland />}
      {path !== "/auth" && <GlobalSearch />}
      <div className="flex shrink-0 items-center gap-3">
        {path !== "/auth" && <NotificationBell />}
        {right ?? <SettingsMenu />}
      </div>
      {title && <h1 className="sr-only">{title}</h1>}
    </header>
  );
}

function NotificationBell() {
  const winter = useWinter();
  const { t } = useI18n();
  const { userId } = useAuth();
  const { unread } = useNotifications();
  if (!userId) return null;
  return (
    <Link to="/notificari" aria-label={t("notificationsTitle")} className="relative text-muted-foreground transition-colors hover:text-primary">
      {winter ? <img src={bellIce} alt="" width={28} height={32} className="h-8 w-7 object-contain" /> : <Bell className="h-6 w-6" />}
      {unread > 0 && (
        <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
          {unread}
        </span>
      )}
    </Link>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="glass-card px-5 py-8 text-center">
      <p className="font-semibold">{title}</p>
      {hint && <p className="mt-1.5 text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return <section className="border-b border-border py-3">
    <h3 className="px-5 pb-2 text-xs font-semibold uppercase text-muted-foreground">{title}</h3>
    <div className="divide-y divide-border/60">{children}</div>
  </section>;
}

/** All entry points share the same account settings. */
export function SettingsMenu({ children }: { children?: ReactNode }) {
  const { t, lang } = useI18n();
  const { data: settings } = useSettings();
  const [open, setOpen] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showPurchases, setShowPurchases] = useState(false);
  const rules = lang === "ru" ? settings?.rules_ru : settings?.rules_ro;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={t("settings")} onClick={() => setOpen(true)} className="winter-control grid h-9 w-9 place-items-center rounded-full border border-border bg-card/70 text-muted-foreground transition-colors hover:text-primary">
        <GearIcon className="h-5 w-5" />
      </Button>
      {open && createPortal(
        <div className="fixed inset-0 z-50 flex flex-col bg-background">
          <div role="dialog" aria-label={t("settings")} className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-3 border-b border-border px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
              <Button size="icon" variant="outline" className="shrink-0 rounded-full" aria-label={t("back")} onClick={() => setOpen(false)}><ArrowLeft /></Button>
              <h2 className="text-lg">{t("settings")}</h2>
              <SensyBoosterButton className="ml-auto" />
            </div>
            <div className="mx-auto w-full max-w-xl flex-1 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
            {showPurchases ? <PurchaseHistory onBack={() => setShowPurchases(false)} /> : <div>
              <SettingsGroup title={lang === 'ru' ? 'Язык и главная' : 'Limbă și Acasă'}>
              <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                {t("language")} <LangSwitch plain />
              </div>
              <TelegramConnect settings />
              <HomeButtonSettings />
              </SettingsGroup>
              <SettingsGroup title={lang === 'ru' ? 'История и награды' : 'Istoric și premii'}>
              <Button variant="ghost" className="h-auto w-full justify-between rounded-none px-5 py-3.5 text-sm" onClick={() => setShowPurchases(true)}>{lang === 'ru' ? 'История покупок' : 'Istoric cumpărături'}<span aria-hidden>›</span></Button>
              <Link to="/turneu" onClick={() => setOpen(false)} className="flex justify-between px-5 py-3.5 text-sm">{t('prizes')} / {t('winners')}<span aria-hidden>›</span></Link>
              <KwHistory />
              <Link to="/mesaje" search={{ archive:true }} onClick={() => setOpen(false)} className="block px-5 py-3.5 text-sm">{lang === 'ru' ? 'Архив чатов' : 'Arhiva chaturilor'}</Link>
              </SettingsGroup>
              <SettingsGroup title={lang === 'ru' ? 'Уведомления и звонки' : 'Notificări și apeluri'}>
              <PhonePushControl />
              <CallPermissionSettings />
              </SettingsGroup>
              <SettingsGroup title={lang === 'ru' ? 'Аккаунт и безопасность' : 'Cont și securitate'}>
              <AccountSettings />
              {children}
              </SettingsGroup>
              <SettingsGroup title={lang === 'ru' ? 'Правила и конфиденциальность' : 'Reguli și confidențialitate'}>
              <Button variant="ghost" className="h-auto w-full justify-between rounded-none px-5 py-3.5 text-sm" onClick={() => setShowRules((v) => !v)}>
                {t("rules")} <span className={`text-muted-foreground transition-transform ${showRules ? "rotate-90" : ""}`}>›</span>
              </Button>
              {showRules && (
                <div className="space-y-2 px-5 py-3 text-sm">
                  <p className="whitespace-pre-wrap text-muted-foreground">{rules || t("rulesSummary")}</p>
                  <p className="text-destructive">{t("botWarningFull")}</p>
                </div>
              )}
              <Link to="/confidentialitate" onClick={() => setOpen(false)} className="block px-5 py-3.5 text-sm text-primary">{lang === 'ru' ? 'Конфиденциальность' : 'Confidențialitate'}</Link>
              <Link to="/stergere-cont" onClick={() => setOpen(false)} className="block px-5 py-3.5 text-sm text-muted-foreground">{lang === 'ru' ? 'Запросить удаление аккаунта' : 'Solicită ștergerea contului'}</Link>
              </SettingsGroup>
              <div className="pb-6 pt-5"><SettingsLogout /></div>
            </div>}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
