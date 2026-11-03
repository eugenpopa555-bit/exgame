import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useI18n, type Key } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { useUnread } from "@/lib/unread";
import { StoredAvatar } from "./Img";
import { useLiveSiteData } from "@/lib/live";
import { CrownGroupIcon, PlaneBadgeIcon, HomeDragonIcon, TrophyGemIcon } from "./icons";

const tabs: { to: "/" | "/turneu" | "/mesaje" | "/clanuri" | "/profil"; key: Key }[] = [
  { to: "/", key: "home" },
  { to: "/turneu", key: "tournament" },
  { to: "/mesaje", key: "messages" },
  { to: "/clanuri", key: "clans" },
  { to: "/profil", key: "profile" },
];

export function LangSwitch() {
  const { lang, setLang } = useI18n();
  return (
    <div className="flex rounded-full border border-border bg-card p-0.5 text-xs font-semibold">
      {(["ro", "ru"] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          className={`rounded-full px-2.5 py-1 uppercase transition-colors ${lang === l ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function HomeExMark({ className }: { className?: string }) {
  return (
    <span className={`grid h-7 w-7 place-items-center font-display text-[13px] italic tracking-wide ${className ?? ""}`}>
      EX
    </span>
  );
}

export function Brand() {
  return (
    <span className="font-display text-xl italic">
      <span className="text-primary text-glow">EX</span> GAMING
    </span>
  );
}

function ProfileAvatar() {
  const { profile, membership } = useAuth();
  const clan = membership?.status === "active" ? membership.clan : null;
  if (clan?.logo_url) return <StoredAvatar bucket="clan-logos" path={clan.logo_url} fallback="EX" className="h-7 w-7 border-2 border-current" />;
  if (profile?.avatar_url) return <StoredAvatar bucket="avatars" path={profile.avatar_url} fallback="EX" className="h-7 w-7 border-2 border-current" />;
  return (
    <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-current font-display text-[10px]">
      {(profile?.ff_nickname ?? "EX").slice(0, 2).toUpperCase()}
    </span>
  );
}

export function AppFrame({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const unread = useUnread(path.startsWith("/mesaje"));
  useLiveSiteData();
  if (path.startsWith("/admin")) return <div className="mx-auto min-h-dvh max-w-5xl">{children}</div>;
  return (
    <div className="mx-auto min-h-dvh max-w-md pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      {children}
      <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        <ul className="nav-bar mx-auto grid max-w-md grid-cols-5 rounded-3xl px-1 py-1.5">
          {tabs.map(({ to, key }) => {
            const active = to === "/" ? path === "/" : path.startsWith(to);
            const Icon = { home: HomeDragonIcon, tournament: TrophyGemIcon, messages: PlaneBadgeIcon, clans: CrownGroupIcon, profile: ProfileAvatar }[key as "home"];
            return (
              <li key={to}>
                <Link
                  to={to}
                  aria-label={t(key)}
                  className={`group relative flex flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[10.5px] font-semibold transition-colors duration-300 active:scale-90 ${active ? "text-foreground" : "text-muted-foreground"}`}
                >
                  <span className={`absolute inset-x-1.5 inset-y-0 rounded-2xl bg-primary/15 ring-1 ring-primary/30 transition-all duration-300 ${active ? "scale-100 opacity-100" : "scale-75 opacity-0"}`} />
                  <span className={`relative grid h-8 place-items-center transition-transform duration-300 ease-out ${active ? "-translate-y-0.5 scale-110 drop-shadow-[var(--glow)]" : "group-hover:scale-105"}`}>
                    <Icon className={key === "messages" ? "h-8 w-8" : "h-7 w-7"} />
                    {key === "messages" && unread > 0 && (
                      <span className="absolute -right-2 -top-1 min-w-4 rounded-full bg-destructive px-1 text-[10px] leading-4 text-destructive-foreground ring-2 ring-background">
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
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between bg-background/80 px-4 py-3 backdrop-blur">
      <Brand />
      {right ?? <LangSwitch />}
      {title && <h1 className="sr-only">{title}</h1>}
    </header>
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
