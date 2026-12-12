import { createFileRoute, Link } from '@tanstack/react-router';
import { Gamepad2, RotateCcw } from 'lucide-react';
import { BackButton } from '@/components/exg/BackButton';
import { Button } from '@/components/ui/button';
import { GAME_CATALOG, RETAKES_COVER_URL } from '@/lib/games';
import { useI18n } from '@/lib/i18n';
import wheelCover from '@/assets/lucky-wheel-nexus-cover.jpg';
import racingCover from '@/assets/diamond-racing-cover.jpg';
import pianoCover from '@/assets/piano-tiles-cover.png.asset.json';
import lastZoneCover from '@/assets/last-zone-cover.png.asset.json';
import combatCover from '@/assets/combat/cover.png.asset.json';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Users } from 'lucide-react';
import { getGamePlayCounts } from '@/lib/game-plays.functions';
import { isGameVisible, useGameSchedules } from '@/lib/game-schedule';
import { useAuth } from '@/lib/auth';
import { WheelWinners } from '@/components/exg/WheelWinners';
import runnerCover from '@/assets/ex-runner-cover.webp.asset.json';
import jumpCover from '@/assets/ex-jump-cover.webp.asset.json';
import dashCover from '@/assets/ex-dash-cover.webp.asset.json';
import swingCover from '@/assets/ex-swing-cover.webp.asset.json';
import puzzleCover from '@/assets/ex-puzzle-cover.webp.asset.json';
import draughtsCover from '@/assets/draughts-cover.png.asset.json';
import { useAiHold } from '@/components/exai/AiExplain';

export const Route = createFileRoute('/gaming/')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'Jocuri | EX GAMING' },
    { name: 'description', content: 'Jocuri EX GAMING cu participare gratuită, câștigători și premii Free Fire care intră automat în portofel.' },
    { property: 'og:title', content: 'Jocuri | EX GAMING' },
    { property: 'og:description', content: 'Descoperă jocurile EX GAMING și deschide Roata norocului din cartonașul său de cristal.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: GamingCatalog,
});

function GamingCatalog() {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const { userId } = useAuth();
  const fetchCounts = useServerFn(getGamePlayCounts);
  const { data: counts } = useQuery({ queryKey: ['game-play-counts'], queryFn: () => fetchCounts(), enabled: !!userId, staleTime: 60_000 });
  const schedules = useGameSchedules(true);
  const hold = useAiHold();
  const visibleGames = GAME_CATALOG.filter((game) => isGameVisible(schedules.data, game.id));

  const covers: Record<string, { src: string; ro: string; ru: string }> = {
    'lucky-wheel': { src: wheelCover, ro: 'Roata norocului: 110, 572, 1166 și 2398 diamante', ru: 'Колесо удачи: 110, 572, 1166 и 2398 алмазов' },
    'diamond-racing': { src: racingCover, ro: 'Mașină sport albastră și diamante', ru: 'Синий спортивный автомобиль и алмазы' },
    'ex-runner': { src: runnerCover.url, ro: 'EX Runner: dragon violet care sare peste cristale', ru: 'EX Runner: фиолетовый дракон прыгает через кристаллы' },
    'ex-jump': { src: jumpCover.url, ro: 'EX Flame Jump: foculeț cu mâini și picioare care sare din treaptă în treaptă', ru: 'EX Flame Jump: огонёк с ручками и ножками прыгает по ступенькам' },
    'ex-dash': { src: dashCover.url, ro: 'EX Penguin Dash: pinguin cu fular violet care aleargă pe pârtie printre diamante și oameni de zăpadă', ru: 'EX Penguin Dash: пингвин в фиолетовом шарфе бежит по трассе среди алмазов и снеговиков' },
    'ex-swing': { src: swingCover.url, ro: 'EX Dragon Swing: dragon violet care se leagănă pe o frânghie de lumină printre cristale și diamante', ru: 'EX Dragon Swing: фиолетовый дракон качается на световой верёвке среди кристаллов и алмазов' },
    'ex-puzzle': { src: puzzleCover.url, ro: 'EX Puzzle: portret din piese de puzzle și diamante', ru: 'EX Puzzle: портрет из кусочков пазла и алмазы' },
    'piano-tiles': { src: pianoCover.url, ro: 'Clape de pian, patru coloane și trei coroane', ru: 'Клавиши пианино, четыре дорожки и три короны' },
    'last-zone': { src: lastZoneCover.url, ro: 'EX Last Zone: portal luminos și arenă Battle Royale 3D', ru: 'EX Last Zone: сияющий портал и 3D-арена королевской битвы' },
    'combat-3d': { src: combatCover.url, ro: 'EX COMBAT 3D: soldat animat în arena de antrenament', ru: 'EX COMBAT 3D: боец на тренировочной арене' },
    'russian-draughts': { src: draughtsCover.url, ro: 'Tabla de dame cu piese albe și negre', ru: 'Шашечная доска с белыми и чёрными шашками' },
    'retakes-io': { src: RETAKES_COVER_URL, ro: 'Retakes.io: FPS multiplayer în browser', ru: 'Retakes.io: многопользовательский шутер в браузере' },
  };

  return <main className="relative isolate min-h-dvh px-4 pb-28 pt-3">
    <div className="relative z-10 mx-auto max-w-xl">
      <header className="flex items-center gap-3 py-2">
        <BackButton />
        <h1 className="flex-1 text-center text-2xl italic">{L('JOCURI', 'ИГРЫ')}</h1>
        {userId ? <WheelWinners guided /> : <Gamepad2 className="text-primary" aria-hidden="true" />}
      </header>
      <h2 className="mb-4 mt-5 font-display text-lg">{L('Alege jocul', 'Выбери игру')}</h2>
      <div className="game-catalog" aria-label={L('Jocuri disponibile', 'Доступные игры')}>
        {schedules.isPending ? <p role="status" className="col-span-full p-6 text-center text-sm text-muted-foreground">{L('Se verifică jocurile…', 'Проверяем игры…')}</p> : schedules.isError ? <div role="alert" className="col-span-full p-6 text-center text-sm text-muted-foreground"><p>{L('Jocurile nu au putut fi verificate.', 'Не удалось проверить игры.')}</p><Button variant="ghost" disabled={schedules.isFetching} onClick={() => void schedules.refetch()}>{L('Reîncearcă', 'Повторить')}</Button></div> : visibleGames.length === 0 ? (
          <p className="soft-card col-span-full p-6 text-center text-sm text-muted-foreground">
            {L('Momentan nu sunt jocuri disponibile.', 'Сейчас нет доступных игр.')}
          </p>
        ) : visibleGames.map((game, i) => {
          const cover = covers[game.id];
          const title = lang === 'ru' ? game.titleRu : game.titleRo;
          return <Link key={game.id} to={game.to} {...hold(game.id)} draggable={false} className="game-tile" style={{ ['--i' as string]: i }} aria-label={L(`Deschide ${game.titleRo}`, `Открыть ${game.titleRu}`)}>
            <span className="game-tile-cover">
              {cover ? <img src={cover.src} alt={lang === 'ru' ? cover.ru : cover.ro} width={512} height={512} loading={i < 6 ? 'eager' : 'lazy'} draggable={false} /> : <span className="game-card-neutral" aria-hidden="true"><RotateCcw /></span>}
            </span>
            <span className="game-tile-title">{title}</span>
            {counts && <span className="game-tile-count"><Users className="h-3 w-3 shrink-0" aria-hidden />{counts[game.id] ?? 0}</span>}
          </Link>;
        })}
      </div>
    </div>
  </main>;
}
