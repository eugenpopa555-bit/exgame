import { createFileRoute, Link } from '@tanstack/react-router';
import { Gamepad2, RotateCcw, Snowflake } from 'lucide-react';
import { BackButton } from '@/components/exg/BackButton';
import { NewYearGarland } from '@/components/exg/NewYearDecor';
import { WinterSnow } from '@/components/exg/WinterShop';
import { Button } from '@/components/ui/button';
import { GAME_CATALOG, RETAKES_COVER_URL } from '@/lib/games';
import { useI18n } from '@/lib/i18n';
import { useWinter } from '@/lib/season-provider';
import wheelCover from '@/assets/lucky-wheel-nexus-cover.jpg';
import racingCover from '@/assets/diamond-racing-cover.jpg';
import racingCdn from '@/assets/diamond-racing-cover.jpg.asset.json';
import pianoCover from '@/assets/piano-tiles-cover.png.asset.json';
import lastZoneCover from '@/assets/last-zone-cover.png.asset.json';
import combatCover from '@/assets/combat/cover.png.asset.json';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Users } from 'lucide-react';
import { GameShare } from '@/components/exg/GameShare';
import { getGamePlayCounts } from '@/lib/game-plays.functions';
import { isGameVisible, useGameSchedules } from '@/lib/game-schedule';
import { useAuth } from '@/lib/auth';
import { WheelWinners } from '@/components/exg/WheelWinners';
import { PrizeWallet } from '@/components/exg/PrizeWallet';
import draughtsCover from '@/assets/draughts-cover.png.asset.json';
import snowCap from '@/assets/winter-snow-cap.png';

export const Route = createFileRoute('/gaming/')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'Jocuri de iarnă | EX GAMING' },
    { name: 'description', content: 'Jocuri EX GAMING cu participare gratuită, câștigători și premii Free Fire livrate manual.' },
    { property: 'og:title', content: 'Jocuri de iarnă | EX GAMING' },
    { property: 'og:description', content: 'Descoperă jocurile EX GAMING și deschide Roata norocului din cartonașul său de cristal.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: GamingCatalog,
});

function GamingCatalog() {
  const winter = useWinter();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const { userId } = useAuth();
  const fetchCounts = useServerFn(getGamePlayCounts);
  const { data: counts } = useQuery({ queryKey: ['game-play-counts'], queryFn: () => fetchCounts(), enabled: !!userId, staleTime: 60_000 });
  const schedules = useGameSchedules(true);
  const visibleGames = GAME_CATALOG.filter((game) => isGameVisible(schedules.data, game.id));

  return <main className="winter-shop relative isolate min-h-dvh px-4 pb-28 pt-3">
    {winter && <WinterSnow />}
    <div className="relative z-10 mx-auto max-w-xl">
      <header className="winter-garland-header relative flex items-center gap-3 py-2">
        <NewYearGarland />
        <BackButton />
        <h1 className="winter-heading flex-1 text-center text-2xl italic">{L('GAMING', 'ИГРЫ')}</h1>
        {userId ? <div className="flex shrink-0 items-center gap-1"><PrizeWallet guided /><WheelWinners guided /></div> : winter ? <Snowflake className="text-secondary" aria-hidden="true" /> : <Gamepad2 className="text-primary" aria-hidden="true" />}
      </header>
      <div className="mb-6 mt-5 text-center">
        <p className="text-xs text-secondary">{winter ? 'EX GAMING · WINTERLANDS' : 'EX GAMING'}</p>
        <h2 className="mt-2 font-display text-2xl">{L('ALEGE JOCUL', 'ВЫБЕРИ ИГРУ')}</h2>
      </div>
      <div className="game-catalog" aria-label={L('Jocuri disponibile', 'Доступные игры')}>
        {schedules.isPending ? <p role="status" className="col-span-full p-6 text-center text-sm text-muted-foreground">{L('Se verifică jocurile…', 'Проверяем игры…')}</p> : schedules.isError ? <div role="alert" className="col-span-full p-6 text-center text-sm text-muted-foreground"><p>{L('Jocurile nu au putut fi verificate.', 'Не удалось проверить игры.')}</p><Button variant="ghost" disabled={schedules.isFetching} onClick={() => void schedules.refetch()}>{L('Reîncearcă', 'Повторить')}</Button></div> : visibleGames.length === 0 ? (
          <p className="glass-card col-span-full p-6 text-center text-sm text-muted-foreground">
            {L('Momentan nu sunt jocuri disponibile.', 'Сейчас нет доступных игр.')}
          </p>
        ) : visibleGames.map(game => <article key={game.id} className="game-card winter-panel relative">
          <Link to={game.to} className="game-card-cover" aria-label={L(`Deschide ${game.titleRo}`, `Открыть ${game.titleRu}`)}>
            {game.id === 'lucky-wheel' && winter
              ? <img src={wheelCover} alt={L('Roata norocului: 110, 572, 1166 și 2398 diamante', 'Колесо удачи: 110, 572, 1166 и 2398 алмазов')} width={768} height={768} />
              : game.id === 'diamond-racing'
                ? <img src={racingCover} alt={L('Mașină sport albastră și diamante pe un traseu de iarnă', 'Синий спортивный автомобиль и алмазы на зимней трассе')} width={1024} height={1024} loading="lazy" />
                : game.id === 'piano-tiles'
                  ? <img src={pianoCover.url} alt={L('Clape de pian, patru coloane și trei coroane', 'Клавиши пианино, четыре дорожки и три короны')} width={1254} height={1254} loading="lazy" />
                  : game.id === 'last-zone'
                    ? <img src={lastZoneCover.url} alt={L('EX Last Zone: portal luminos și arenă Battle Royale 3D', 'EX Last Zone: сияющий портал и 3D-арена королевской битвы')} width={1024} height={1024} loading="lazy" />
                  : game.id === 'combat-3d'
                    ? <img src={combatCover.url} alt={L('EX COMBAT 3D: soldat animat în arena de antrenament', 'EX COMBAT 3D: боец на тренировочной арене')} width={844} height={390} loading="lazy" />
                  : game.id === 'russian-draughts'
                    ? <img src={draughtsCover.url} alt={L('Tabla de dame cu piese albe și negre', 'Шашечная доска с белыми и чёрными шашками')} width={1254} height={1254} loading="lazy" />
                  : game.id === 'retakes-io'
                    ? <img src={RETAKES_COVER_URL} alt={L('Retakes.io: FPS multiplayer în browser', 'Retakes.io: многопользовательский шутер в браузере')} width={380} height={285} loading="lazy" />
                : <span className="game-card-neutral" aria-hidden="true"><RotateCcw /></span>}
          </Link>
          <h3 className="game-card-title">{lang === 'ru' ? game.titleRu : game.titleRo}</h3>
          <p className="game-card-detail">{lang === 'ru' ? game.detailRu : game.detailRo}</p>
          <div className="game-card-community">
            <p className="game-card-count"><Users className="h-4 w-4 shrink-0" aria-hidden /><span>{counts ? `${counts[game.id] ?? 0} ${L('jucători au jucat', 'игроков играли')}` : '—'}</span></p>
            <GameShare path={game.to} title={lang === 'ru' ? game.titleRu : game.titleRo} image={game.id === 'lucky-wheel' ? wheelCover : game.id === 'piano-tiles' ? pianoCover.url : game.id === 'last-zone' ? lastZoneCover.url : game.id === 'combat-3d' ? combatCover.url : game.id === 'russian-draughts' ? draughtsCover.url : game.id === 'retakes-io' ? RETAKES_COVER_URL : racingCdn.url} />
          </div>
          <Button asChild className="game-play">
            <Link to={game.to}>
              {winter && <img src={snowCap} alt="" width={1536} height={512} aria-hidden="true" />}
              {L('JOACĂ', 'ИГРАТЬ')}
            </Link>
          </Button>
        </article>)}
      </div>
    </div>
  </main>;
}
