import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Crosshair,
  Gem,
  Layers,
  Mail,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Swords,
  Target,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { isGameVisible, useGameSchedules } from '@/lib/game-schedule';
import { Button } from '@/components/ui/button';
import { StoredAvatar } from '@/components/exg/Img';
import { LobbyScene } from '@/game/last-zone/LobbyScene';
import { MatchHost } from '@/game/last-zone/MatchHost';
import { ModeSelector } from '@/game/last-zone/ModeSelector';
import { SettingsModal } from '@/game/last-zone/SettingsModal';
import {
  getLastZoneMode,
  loadLastZoneSettings,
  saveLastZoneSettings,
  type LastZoneModeId,
  type LastZoneSettings,
  type SquadSize,
} from '@/game/last-zone/modes';
import '@/game/last-zone/last-zone.css';

export const Route = createFileRoute('/gaming/last-zone')({
  staticData: { sitemap: false },
  ssr: false,
  head: () => ({
    meta: [
      { title: 'EX LAST ZONE | EX GAMING' },
      { name: 'description', content: 'EX LAST ZONE 3D Battle Royale pe tot ecranul, cu lobby 3D, moduri de joc și arenă 3D.' },
      { property: 'og:title', content: 'EX LAST ZONE | EX GAMING' },
      { property: 'og:description', content: 'Intră în lobby-ul 3D EX LAST ZONE, alege modul și pornește în arena Battle Royale.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: LastZonePage,
});

function useLandscape() {
  const [landscape, setLandscape] = useState(true);
  useEffect(() => {
    const query = window.matchMedia('(orientation: landscape)');
    const update = () => setLandscape(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return landscape;
}

function LastZonePage() {
  const { userId, profile, membership } = useAuth();
  const { lang } = useI18n();
  const navigate = useNavigate();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const landscape = useLandscape();
  const schedules = useGameSchedules();
  const visible = isGameVisible(schedules.data, 'last-zone');

  const [modeId, setModeId] = useState<LastZoneModeId>('battle-royale');
  const [squadSize, setSquadSize] = useState<SquadSize>('solo');
  const [showModes, setShowModes] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSquad, setShowSquad] = useState(false);
  const [hasTeammate, setHasTeammate] = useState(false);
  const [matching, setMatching] = useState(false);
  const [matchSeconds, setMatchSeconds] = useState(0);
  const [inMatch, setInMatch] = useState(false);
  const [settings, setSettings] = useState<LastZoneSettings>(() => loadLastZoneSettings(userId));

  const mode = getLastZoneMode(modeId);
  const nickname = profile?.ff_nickname || L('Jucător EX', 'Игрок EX');
  const clanName = membership?.status === 'active' ? membership.clan?.name : null;

  useEffect(() => {
    setSettings(loadLastZoneSettings(userId));
  }, [userId]);

  useEffect(() => {
    if (!landscape && matching) {
      setMatching(false);
    }
  }, [landscape, matching]);

  const updateSettings = (next: LastZoneSettings) => {
    setSettings(next);
    saveLastZoneSettings(userId, next);
  };

  // Matchmaking timer -> auto-enter 3D match
  useEffect(() => {
    if (!matching) {
      setMatchSeconds(0);
      return;
    }
    const tick = window.setInterval(() => {
      setMatchSeconds((s) => {
        if (s >= 2) {
          window.clearInterval(tick);
          setMatching(false);
          setInMatch(true);
          return 0;
        }
        return s + 1;
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, [matching]);

  const handleStart = () => {
    if (!landscape) return;
    if (matching) {
      setMatching(false);
      return;
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & { lock?: (orientation: string) => Promise<void> };
      void orientation.lock?.('landscape');
    } catch {
      /* browsers without orientation locking use the rotation gate */
    }
    if (mode.offlineReady) {
      setInMatch(true);
      return;
    }
    setMatching(true);
  };

  const rotateOverlay = !landscape ? (
    <section className="lz-rotate-screen" role="alert">
      <div className="lz-phone-stage" aria-hidden="true">
        <div className="lz-phone">
          <span />
        </div>
      </div>
      <h1>{L('ÎNTOARCE TELEFONUL', 'ПОВЕРНИ ТЕЛЕФОН')}</h1>
      <p>
        {L(
          'Întoarce telefonul pe orizontală pentru a intra în EX LAST ZONE!',
          'Поверни телефон горизонтально, чтобы войти в EX LAST ZONE!',
        )}
      </p>
      <Button asChild variant="ghost">
        <Link to="/gaming">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
      </Button>
    </section>
  ) : null;

  if (!visible) {
    return (
      <section className="lz-rotate-screen" role="alert">
        <h1>{L('JOC INDISPONIBIL', 'ИГРА НЕДОСТУПНА')}</h1>
        <p>{L('Acest joc este ascuns momentan de administrator.', 'Эта игра временно скрыта администратором.')}</p>
        <Button asChild variant="secondary">
          <Link to="/gaming">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
        </Button>
      </section>
    );
  }

  if (inMatch) {
    return (
      <>
        <MatchHost
          mode={mode}
          settings={settings}
          lang={lang}
          onExit={() => {
            setInMatch(false);
            setMatching(false);
          }}
        />
        {rotateOverlay}
      </>
    );
  }

  return (
    <div className="lz-root">
      <LobbyScene hasTeammate={hasTeammate} graphics={settings.graphics} />
      {rotateOverlay}
      {landscape && (
        <>

      {/* Character nameplate */}
      <div className="lz-char-plate">
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        <span>{nickname}</span>
        {clanName && <span className="text-[10px] text-amber-300">[{clanName}]</span>}
      </div>

      {/* Full-screen Lobby HUD matching IMG_6215..6218 */}
      <div className="lz-lobby-ui">
        {/* TOP BAR */}
        <header className="lz-topbar">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate({ to: '/gaming' })}
              aria-label={L('Înapoi la Jocuri', 'Назад к играм')}
              className="lz-icon-btn shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="lz-profile-chip lz-interactive">
              {profile?.avatar_url ? (
                <StoredAvatar bucket="avatars" path={profile.avatar_url} fallback="EX" className="h-8 w-8 shrink-0 rounded border border-amber-400/70" />
              ) : (
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded border border-amber-400/70 bg-violet-950 font-display text-xs text-amber-300">
                  {nickname.slice(0, 2).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-white">{nickname}</p>
                <p className="truncate text-[10px] text-amber-300">
                  {clanName ? clanName : profile?.ff_uid ? `ID ${profile.ff_uid}` : 'EX GAMING'}
                </p>
              </div>
            </div>
            <span className="lz-currency-pill hidden sm:inline-flex">
              <Gem className="h-3.5 w-3.5 text-sky-400" />
              <span>EX</span>
            </span>
          </div>

          <div className="lz-top-actions">
            <span className="hidden font-display text-sm italic tracking-wider text-white/90 md:inline">
              EX <span className="text-amber-400">LAST ZONE</span>
            </span>
            <button type="button" onClick={() => setShowSquad((v) => !v)} aria-label={L('Echipă', 'Команда')} className="lz-icon-btn">
              <Users className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => navigate({ to: '/notificari' })} aria-label={L('Notificări', 'Уведомления')} className="lz-icon-btn">
              <Bell className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setShowSettings(true)} aria-label={L('Setări', 'Настройки')} className="lz-icon-btn">
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* MIDDLE AREA: Left Menu Stack + Right Squad Invite */}
        <div className="lz-middle">
          <nav className="lz-left-rail" aria-label={L('Meniu Lobby', 'Меню лобби')}>
            <button type="button" onClick={() => navigate({ to: '/profil' })} className="lz-rail-btn">
              <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>{L('PROFIL', 'ПРОФИЛЬ')}</span>
            </button>
            <button type="button" onClick={() => navigate({ to: '/gaming/roata-norocului' })} className="lz-rail-btn">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>{L('JACKPOT', 'ДЖЕКПОТ')}</span>
            </button>
            <button type="button" onClick={() => navigate({ to: '/turneu' })} className="lz-rail-btn">
              <Trophy className="h-3.5 w-3.5 shrink-0 text-violet-300" />
              <span>{L('TURNEU', 'ТУРНИР')}</span>
            </button>
            <button type="button" onClick={() => navigate({ to: '/clanuri' })} className="lz-rail-btn">
              <Shield className="h-3.5 w-3.5 shrink-0 text-sky-300" />
              <span>{L('CLAN', 'КЛАН')}</span>
            </button>
            <button type="button" onClick={() => navigate({ to: '/mesaje', search: { archive: false } })} className="lz-rail-btn">
              <Mail className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
              <span>{L('MESAJE', 'ЧАТ')}</span>
            </button>
          </nav>

          <div className="lz-right-rail">
            <button type="button" onClick={() => setShowSquad((v) => !v)} className="lz-add-friend-btn">
              <UserPlus className="h-4 w-4 text-violet-300" />
              <span>{L('ADAUGĂ', 'ДОБАВИТЬ')}</span>
            </button>
          </div>
        </div>

        {/* BOTTOM BAR: Loadout strip on left, Mode + START on right */}
        <footer className="lz-bottombar">
          <div className="lz-bottom-nav">
            <button type="button" onClick={() => { setModeId('training'); setSquadSize('solo'); setInMatch(true); }} className="lz-bottom-tab">
              <Target className="h-3.5 w-3.5 text-amber-300" />
              <span>{L('POLIGON', 'ПОЛИГОН')}</span>
            </button>
            <button type="button" onClick={() => setShowSettings(true)} className="lz-bottom-tab">
              <Crosshair className="h-3.5 w-3.5 text-sky-300" />
              <span>{L('ARME & HUD', 'ОРУЖИЕ')}</span>
            </button>
            <button type="button" onClick={() => setShowModes(true)} className="lz-bottom-tab">
              <Layers className="h-3.5 w-3.5 text-violet-300" />
              <span>{L('MODURI', 'РЕЖИМЫ')}</span>
            </button>
          </div>

          <div className="lz-start-cluster">
            <button type="button" onClick={() => setShowModes(true)} className="lz-mode-bar">
              <div className="min-w-0">
                <p className="truncate font-display text-xs uppercase tracking-wide text-amber-300">
                  {lang === 'ru' ? mode.titleRu : mode.titleRo}
                </p>
                <p className="truncate text-[10px] text-violet-100/90">
                  {lang === 'ru' ? mode.mapRu : mode.mapRo} · {squadSize.toUpperCase()}
                </p>
              </div>
              <Swords className="h-4 w-4 shrink-0 text-white" />
            </button>

            <button
              type="button"
              onClick={handleStart}
              className={`lz-start-btn ${matching ? 'lz-start-btn--cancel' : ''}`}
            >
              {matching
                ? `${L('ANULEAZĂ', 'ОТМЕНА')} 00:0${matchSeconds + 1}`
                : L('START', 'СТАРТ')}
            </button>
          </div>
        </footer>
      </div>

      {/* Squad / Invite slide-over */}
      {showSquad && (
        <div className="fixed bottom-3 right-3 top-14 z-30 flex w-64 flex-col rounded-lg border border-white/15 bg-[#0e1022]/95 p-3 backdrop-blur">
          <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              {L('ECHIPĂ & PRIETENI', 'КОМАНДА И ДРУЗЬЯ')}
            </span>
            <button type="button" onClick={() => setShowSquad(false)} className="text-slate-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mb-3 text-[11px] text-slate-300">
            {L(
              'Adaugă un coechipier în lobby-ul 3D sau intră direct în arenă.',
              'Добавь напарника в 3D-лобби или сразу выходи на арену.',
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              setHasTeammate((v) => !v);
              setSquadSize((s) => (s === 'solo' ? 'duo' : 'solo'));
            }}
            className="w-full rounded bg-violet-600 px-3 py-2 text-xs font-extrabold uppercase text-white hover:bg-violet-500"
          >
            {hasTeammate ? L('Scoate coechipierul', 'Убрать напарника') : L('+ Adaugă coechipier 3D', '+ Добавить напарника 3D')}
          </button>
        </div>
      )}

      {showModes && (
        <ModeSelector
          lang={lang}
          selectedMode={modeId}
          squadSize={squadSize}
          onSelect={(nextMode, nextSquad) => {
            setModeId(nextMode);
            setSquadSize(nextSquad);
          }}
          onClose={() => setShowModes(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          lang={lang}
          settings={settings}
          onChange={updateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
        </>
      )}
    </div>
  );
}