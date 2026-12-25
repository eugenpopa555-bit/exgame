import { MaintenanceGate } from '@/components/exg/Maintenance';
import { SCREEN_FIT_SCRIPT } from "@/lib/screen-fit";
import { TempPasswordGate } from "@/components/exg/TempPasswordGate";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { I18nProvider } from "../lib/i18n";
import { AiExplainHost } from "@/components/exai/AiExplain";
import { AiVoiceHost } from "@/components/exai/AiVoiceHost";
import { AppFrame } from "../components/exg/AppFrame";
import { AuthProvider } from "../lib/auth";
import { Toaster } from "../components/ui/sonner";
import { UploadProgressBanner } from "../components/exg/UploadProgress";
import { KwInvitePopup } from "../components/exg/KwInvitePopup";
import { RaceInvitePopup } from "../components/exg/RaceInvitePopup";
import { PhonePush } from "../components/exg/PhonePush";
import { AppUpdateGate } from "../components/exg/AppUpdate";
import { usePcApp } from "../lib/pc-app";
import { SeasonProvider } from '../lib/season-provider';
import { isModuleLoadError, recoverModuleLoad } from '../lib/module-recovery';
import { AppStartup } from '../components/exg/AppLoading';
import { VoiceCallsProvider } from '../components/exg/VoiceCalls';
import { CallPermissionWelcome } from '../components/exg/CallPermissions';
import { MusicDock, MusicProvider } from '../components/exg/MusicPlayer';
import { DraughtsInvites } from '../components/exg/DraughtsInvites';
import { DraughtsRoomReturn } from '../components/exg/DraughtsRoomReturn';
import { PrizeWallet } from '../components/exg/PrizeWallet';
import { FeedbackGate, ReviewPrompt } from '../components/exg/Feedback';
import { EntrySpinGate } from '../components/exg/EntrySpin';
import { TicketCubeGate } from '../components/exg/TicketCube';
import { ReactionTrainingGate } from '../components/exg/ReactionTraining';
import { MissionsIntroGate } from '../components/exg/Missions';
import { OutfitSpinGate } from '../components/exg/OutfitSpin';
import { CardChestGate } from '../components/exg/CardChest';
import { CacheCleanGate } from '../components/exg/CacheClean';
import { AdEntryGate, AdsHost, AdsWebHost } from '../components/exg/Ads';
import { startPerfEngine } from '../lib/perf-engine';

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    recoverModuleLoad(error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              if (isModuleLoadError(error)) {
                window.location.reload();
                return;
              }
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  staticData: { sitemap: false },
  head: ({ matches }) => {
    const isExAi = matches.some((m) => m.pathname === "/exai" || m.pathname.startsWith("/exai/"));
    return {
    meta: [
      { charSet: "utf-8" },
      { name: "google-site-verification", content: "22mZgHFwlaG96rM73_Hm3jOUAezq_nESObpZZ646H84" },
      { name: "viewport", content: "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cut, interactive-widget=resizes-content" },
      { name: "theme-color", content: isExAi ? "#ffffff" : "#080815" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: isExAi ? "EX AI" : "EX GAMING" },
      { title: "EX GAMING" },
      { name: "description", content: "Comunitatea clanurilor Free Fire." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    scripts: [{ children: SCREEN_FIT_SCRIPT }],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: isExAi ? "/exai-icon-192.png" : "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: isExAi ? "/exai-apple-touch-icon.png" : "/apple-touch-icon.png" },
      { rel: "manifest", href: isExAi ? "/exai-manifest.webmanifest" : "/manifest.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Exo+2:wght@400;500;600;700&family=Russo+One&display=swap" },
    ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="ro" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const publicLegalPage = useRouterState({ select: state => state.location.pathname === '/confidentialitate' || state.location.pathname === '/termeni' || state.location.pathname === '/stergere-cont' || state.location.pathname === '/descarca' || state.location.pathname === '/скачать' || state.location.pathname === '/skachat' || state.location.pathname === '/suport' || state.location.pathname.startsWith('/piesa/') || state.location.pathname.startsWith('/traducator/') || state.location.pathname.startsWith('/ex-ai/') || ['/cod', '/exai'].includes(state.location.pathname.replace(/\/+$/, '').toLowerCase()) || state.location.pathname.toLowerCase().startsWith('/exai/') });
  usePcApp(useRouterState({ select: state => state.location.pathname }));
  useEffect(() => { startPerfEngine(); }, []);
  const racing = useRouterState({ select: state => state.location.pathname === '/gaming/diamond-racing' || state.location.pathname === '/gaming/piano-tiles' || state.location.pathname === '/gaming/ex-runner' || state.location.pathname === '/gaming/ex-jump' || state.location.pathname === '/gaming/ex-dash' || state.location.pathname === '/gaming/ex-swing' || state.location.pathname === '/gaming/ex-puzzle' || state.location.pathname === '/gaming/last-zone' || state.location.pathname === '/gaming/combat-3d' || state.location.pathname === '/gaming/dame' || state.location.pathname.startsWith('/gaming/race-room/') });

  useEffect(() => {
    document.documentElement.toggleAttribute('data-game-active', racing);
    return () => document.documentElement.removeAttribute('data-game-active');
  }, [racing]);

  const recoveryPage = useRouterState({ select: state => state.location.pathname === '/reset-password' });
  if (publicLegalPage || recoveryPage) return <QueryClientProvider client={queryClient}><I18nProvider><MaintenanceGate><Outlet /><Toaster position="top-center" /></MaintenanceGate></I18nProvider></QueryClientProvider>;

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <I18nProvider>
        <MaintenanceGate>
        <AppUpdateGate>
        <SeasonProvider>
        <AuthProvider>
          <VoiceCallsProvider>
          <MusicProvider>
          <TempPasswordGate>
          <AppStartup />
          {/* The entry screens hide this wrapper so the app underneath costs nothing while they play. */}
          <div className="entry-under">
          <AppFrame>
            <Outlet />
          </AppFrame>
          </div>
          <MusicDock />
          <DraughtsRoomReturn />
          <PrizeWallet host />
          <DraughtsInvites />
          {!racing && <>
            <CallPermissionWelcome />
            <KwInvitePopup />
            <RaceInvitePopup />
            <PhonePush />
          </>}
          <UploadProgressBanner />
          <AiExplainHost />
          <AiVoiceHost />
          <MissionsIntroGate />
          <CardChestGate />
          <OutfitSpinGate />
          <ReactionTrainingGate />
          <TicketCubeGate />
          <EntrySpinGate />
          <FeedbackGate />
          <CacheCleanGate />
          <ReviewPrompt />
          <AdsHost />
          <AdsWebHost />
          <AdEntryGate />
          </TempPasswordGate>
          <Toaster position="top-center" />
          </MusicProvider>
          </VoiceCallsProvider>
        </AuthProvider>
        </SeasonProvider>
        </AppUpdateGate>
        </MaintenanceGate>
      </I18nProvider>
    </QueryClientProvider>
  );
}
